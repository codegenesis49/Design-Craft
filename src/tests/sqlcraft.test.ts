import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Reply } from '../sqlcraft/engine';
import { csvCell, type Field } from '../sqlcraft/model';

type WorkerResponse = Reply & { id: number; ok: true } | { id: number; ok: false; error: string };

vi.mock('sql.js/dist/sql-wasm.wasm?url', async () => {
  const { createRequire } = await import('node:module');
  return { default: createRequire(import.meta.url).resolve('sql.js/dist/sql-wasm.wasm') };
});

const worker = { onmessage: vi.fn(), postMessage: vi.fn<(reply: WorkerResponse) => void>() };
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

describe('SQLCraft SQLite worker', () => {
  beforeAll(async () => {
    vi.stubGlobal('self', worker);
    try {
      await import('../sqlcraft/engine.worker');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('filters the sample database and reopens the exported SQLite bytes', async () => {
    const opened = await run('open', { demo: true });
    expect(opened.schema.map(({ name }) => name)).toEqual(['tblMusic']);
    expect((await run('query', { sql: 'SELECT * FROM tblMusic' })).results[0].values).toHaveLength(5);
    await run('open', { bytes: opened.bytes });
    const query = await run('query', {
      sql: "SELECT Title FROM tblMusic WHERE Genre = 'Pop' ORDER BY TrackID",
    });
    expect(query.results[0].values).toEqual([['Hello'], ['As It Was'], ['Shape of You']]);
  });

  it('rolls back a rejected CSV import and accepts a valid retry', async () => {
    await run('open', { demo: true });
    const fields: Field[] = [
      { name: 'ID', type: 'INTEGER', pk: true, required: true },
      { name: 'Title', type: 'TEXT', pk: false, required: true },
    ];
    const rejected = await send('import', {
      name: 'Imported Tracks', fields, rows: [['1', 'First'], ['1', 'Duplicate']],
    });
    expect(rejected).toMatchObject({ ok: false, error: expect.stringMatching(/unique constraint/i) });

    const afterFailure = await run('query', { sql: 'SELECT COUNT(*) FROM tblMusic' });
    expect(afterFailure.schema.map(({ name }) => name)).toEqual(['tblMusic']);
    expect(afterFailure.results[0].values).toEqual([[5]]);

    await run('import', { name: 'Imported Tracks', fields, rows: [['1', 'Song, Part II']] });
    const imported = await run('query', { sql: 'SELECT * FROM "Imported Tracks"' });
    expect(imported.results[0].values).toEqual([[1, 'Song, Part II']]);
  });
});

it('quotes CSV fields and escapes spreadsheet formulas', () => {
  expect(csvCell('Song, "Part II"')).toBe('"Song, ""Part II"""');
  expect(csvCell('=1+1')).toBe('"\'=1+1"');
  expect(csvCell(-42)).toBe('"-42"');
});
