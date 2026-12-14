import original from '../sqlcraft/tblMusic_Starter_Script.sql?raw';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Reply } from '../sqlcraft/engine';
import { csvCell, type Field } from '../sqlcraft/model';

type WorkerResponse =
  (Reply & { id: number; ok: true }) | { id: number; ok: false; error: string };

vi.mock('sql.js/dist/sql-wasm.wasm?url', async () => {
  const { createRequire } = await import('node:module');
  return {
    default: createRequire(import.meta.url).resolve(
      'sql.js/dist/sql-wasm.wasm',
    ),
  };
});

const worker = {
  onmessage: vi.fn(),
  postMessage: vi.fn<(reply: WorkerResponse) => void>(),
};
let id = 0;

async function send(op: string, payload: unknown) {
  const requestId = ++id;
  await worker.onmessage({ data: { id: requestId, op, payload } });
  const response = worker.postMessage.mock.lastCall?.[0];
  expect(response?.id).toBe(requestId);
  return response!;
}

async function run(op: string, payload: unknown) {
  const response = await send(op, payload);
  if (!response.ok) throw new Error(response.error);
  return response;
}

async function openMusicCopy() {
  const source = await run('open', { practice: 'music' });
  return run('open', { bytes: source.bytes });
}

describe('SQLCraft SQLite worker', () => {
  beforeAll(async () => {
    vi.stubGlobal('self', worker);
    try {
      await import('../sqlcraft/engine.worker');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('matches the supplied script exactly on load and reset, keeping edits in copies', async () => {
    // Run the original script only on a fresh in-memory test database.
    await run('open', {});
    const expected = await run('query', { sql: original });
    const sql = 'SELECT * FROM tblMusic ORDER BY TrackID;';
    const tracks = (await run('query', { sql })).results;
    for (let pass = 0; pass < 2; pass++) {
      const source = await run('open', { practice: 'music' });
      expect(source.schema.find((t) => t.name === 'tblMusic')?.columns).toEqual(
        expected.schema[0].columns,
      );
      expect((await run('retrieve', { sql })).results).toEqual(tracks);
      for (const [filter, count] of [
        ['', 20],
        [" WHERE Genre = 'Pop'", 6],
        [" WHERE Genre = 'AfroBeats'", 6],
        [" WHERE Artist = 'Stormzy'", 3],
      ] as const) {
        const result = await run('retrieve', {
          sql: 'SELECT * FROM tblMusic' + filter + ';',
        });
        expect(result.results[0].values).toHaveLength(count);
      }
      for (const statement of [
        'DROP TABLE tblMusic',
        'ALTER TABLE tblMusic RENAME TO other',
        'DELETE FROM tblMusic',
        'WITH t AS (SELECT 1) DELETE FROM tblMusic RETURNING *',
      ]) {
        for (const op of ['query', 'retrieve'])
          expect((await send(op, { sql: statement })).ok).toBe(false);
      }
      for (const op of ['create', 'import'])
        expect(await send(op, {})).toMatchObject({
          ok: false,
          error: expect.stringMatching(/read-only/),
        });
      await run('open', { bytes: source.bytes });
      await run('query', { sql: 'DELETE FROM tblMusic WHERE TrackID=1;' });
      expect((await run('retrieve', { sql })).results[0].values).toHaveLength(
        19,
      );
    }
  });

  it('filters the sample database and reopens the exported SQLite bytes', async () => {
    const opened = await openMusicCopy();
    expect(opened.schema.map(({ name }) => name)).toEqual([
      'tblArtists',
      'tblMusic',
    ]);
    expect(
      (await run('query', { sql: 'SELECT * FROM tblMusic' })).results[0].values,
    ).toHaveLength(20);
    await run('open', { bytes: opened.bytes });
    const query = await run('query', {
      sql: "SELECT Title FROM tblMusic WHERE Genre = 'Pop' ORDER BY TrackID",
    });
    expect(query.results[0].values).toEqual([
      ['Shape of You'],
      ['Perfect'],
      ['Hello'],
      ['Bad Guy'],
      ['Flowers'],
      ['Espresso'],
    ]);
  });

  it('rolls back a rejected CSV import and accepts a valid retry', async () => {
    await openMusicCopy();
    const fields: Field[] = [
      { name: 'ID', type: 'INTEGER', pk: true, required: true },
      { name: 'Title', type: 'TEXT', pk: false, required: true },
    ];
    const rejected = await send('import', {
      name: 'Imported Tracks',
      fields,
      rows: [
        ['1', 'First'],
        ['1', 'Duplicate'],
      ],
    });
    expect(rejected).toMatchObject({
      ok: false,
      error: expect.stringMatching(/unique constraint/i),
    });

    const afterFailure = await run('query', {
      sql: 'SELECT COUNT(*) FROM tblMusic',
    });
    expect(afterFailure.schema.map(({ name }) => name)).toEqual([
      'tblArtists',
      'tblMusic',
    ]);
    expect(afterFailure.results[0].values).toEqual([[20]]);

    await run('import', {
      name: 'Imported Tracks',
      fields,
      rows: [['1', 'Song, Part II']],
    });
    const imported = await run('query', {
      sql: 'SELECT * FROM "Imported Tracks"',
    });
    expect(imported.results[0].values).toEqual([[1, 'Song, Part II']]);
  });
});

it('quotes CSV fields and escapes spreadsheet formulas', () => {
  expect(csvCell('Song, "Part II"')).toBe('"Song, ""Part II"""');
  expect(csvCell('=1+1')).toBe('"\'=1+1"');
  expect(csvCell(-42)).toBe('"-42"');
});

describe('SQLCraft V2 practice and marking', () => {
  beforeAll(async () => {
    vi.stubGlobal('self', worker);
    try {
      await import('../sqlcraft/engine.worker');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('loads all practice databases with linked tables and a substantial main table', async () => {
    const { databases } = await import('../sqlcraft/databases');
    for (const practice of Object.keys(databases)) {
      const result = await run('open', { practice });
      expect(result.schema.map((table) => table.name).sort()).toEqual(
        databases[practice as keyof typeof databases].tables
          .map((table) => table.name)
          .sort(),
      );
      expect(result.schema.some((table) => table.records >= 15)).toBe(true);
      if (practice === 'music') {
        const joined = await run('retrieve', {
          sql: 'SELECT * FROM tblMusic JOIN tblArtists USING (Artist);',
        });
        expect(joined.results[0].values).toHaveLength(20);
        continue;
      }
      expect(result.schema.some((table) => table.foreignKeys.length > 0)).toBe(
        true,
      );
    }
  });

  it.each([
    ['football', 'tblPlayerStats', 'tblPlayers', 'PlayerID', 15],
    ['wildlife', 'tblSightings', 'tblAnimals', 'AnimalID', 18],
    ['space', 'tblMoons', 'tblPlanets', 'PlanetID', 15],
  ] as const)(
    'links every new %s practice record',
    async (practice, detail, parent, key, count) => {
      await run('open', { practice });
      const joined = await run('retrieve', {
        sql: `SELECT * FROM ${detail} JOIN ${parent} USING (${key});`,
      });
      expect(joined.results[0].values).toHaveLength(count);
    },
  );

  it('uses real SQLite for all Year 11 SQL marks', async () => {
    const { workbook } = await import('../sqlcraft/year11');
    for (const task of workbook.slice(1)) {
      const result = await run('mark', { id: task.id, sql: task.solution });
      expect(result.feedback, task.title).toBeNull();
      expect(result.results[0].values.length).toBeGreaterThan(0);
    }
    expect(
      (
        await run('mark', {
          id: 107,
          sql: "SELECT Title,Artist,TrackLength FROM tblMusic WHERE Genre='R&B' OR TrackLength>3;",
        })
      ).feedback,
    ).toBeTruthy();
  });
  it('binds form values as data and rejects writes to the built-in library', async () => {
    await run('open', { practice: 'music' });
    expect(
      (await send('insert', { table: 'tblMusic', values: { Title: 'Change' } }))
        .ok,
    ).toBe(false);
    await run('open', {});
    await run('query', {
      sql: 'CREATE TABLE "Visitors" (ID INTEGER PRIMARY KEY,"First Name" TEXT NOT NULL);',
    });
    const input = "O'Brien; sample";
    await run('insert', { table: 'Visitors', values: { 'First Name': input } });
    expect(
      (
        await send('insert', {
          table: 'Visitors',
          values: { 'First Name': '' },
        })
      ).ok,
    ).toBe(false);
    expect(
      (await run('retrieve', { sql: 'SELECT * FROM Visitors;' })).results[0]
        .values,
    ).toEqual([[1, input]]);
  });
  it('accepts equivalent SQL, checks aliases and ordering, and marks every reference answer', async () => {
    const { challenges } = await import('../sqlcraft/challenges');
    for (const task of challenges) {
      const marked = await run('mark', { id: task.id, sql: task.solution });
      expect(marked.feedback, task.title).toBeNull();
    }
    expect(
      (
        await run('mark', {
          id: 2,
          sql: ' select   TITLE from tblMusic order by TrackID desc; ',
        })
      ).feedback,
    ).toBeNull();
    expect(
      (
        await run('mark', {
          id: 14,
          sql: 'SELECT Title FROM tblGames ORDER BY Title DESC',
        })
      ).feedback,
    ).toMatch(/different order/);
    expect(
      (
        await run('mark', {
          id: 21,
          sql: 'SELECT COUNT(*) AS Total FROM tblProducts',
        })
      ).feedback,
    ).toMatch(/output fields/);
    expect(
      (await run('mark', { id: 21, sql: 'SELECT 15 AS ProductCount' }))
        .feedback,
    ).toMatch(/did not generalise/);
  });

  it('rejects writes and multiple statements, and keeps Studio state separate', async () => {
    const opened = await openMusicCopy();
    expect(
      (
        await send('mark', {
          id: 1,
          sql: 'SELECT * FROM tblMusic; DELETE FROM tblMusic',
        })
      ).ok,
    ).toBe(false);
    expect(
      (
        await send('mark', {
          id: 1,
          sql: 'WITH t AS (SELECT 1) DELETE FROM tblMusic RETURNING *',
        })
      ).ok,
    ).toBe(false);
    const result = await run('query', { sql: 'SELECT * FROM tblMusic' });
    expect(result.results[0].values).toHaveLength(20);
    expect(result.schema.map((table) => table.name)).toEqual(
      opened.schema.map((table) => table.name),
    );
    const semicolon = await run('retrieve', {
      sql: "SELECT ';' AS punctuation; -- trailing comment",
    });
    expect(semicolon.results[0].values).toEqual([[';']]);
  });

  it('preserves duplicates and distinguishes NULL from zero', async () => {
    const { compareResults } = await import('../sqlcraft/challenges');
    const expected = { columns: ['value'], values: [[null], [0], [0]] };
    expect(
      compareResults(
        { columns: ['VALUE'], values: [[0], [null], [0]] },
        expected,
        false,
      ),
    ).toBeNull();
    expect(
      compareResults(
        { columns: ['value'], values: [[null], [null], [0]] },
        expected,
        false,
      ),
    ).toMatch(/values differ/);
  });
});

it('visualises only supported SELECT statements and keeps the logical processing order', async () => {
  const { queryStages } = await import('../sqlcraft/QueryVisualiser');
  const sql =
    "SELECT Title FROM tblMusic WHERE Genre = 'Pop' ORDER BY Title DESC;";
  expect(queryStages(sql)?.map((stage) => stage.clause)).toEqual([
    'FROM tblMusic',
    "WHERE Genre = 'Pop'",
    'SELECT Title',
    'ORDER BY Title DESC',
  ]);
  expect(queryStages('SELECT COUNT(*) FROM tblMusic')).toBeNull();
  expect(
    queryStages(
      'SELECT * FROM tblMusic JOIN tblArtists ON tblMusic.Artist = tblArtists.Artist',
    ),
  ).toBeNull();
});
