import initSqlJs, { type Database, type SqlValue } from 'sql.js';
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url';
import { createTable, identifier, MUSIC, type Field } from './model';
const engine = initSqlJs({ locateFile: () => wasmUrl });
let db: Database | undefined;
const worker = self as unknown as {
  onmessage: ((event: MessageEvent) => void) | null;
  postMessage: (message: unknown) => void;
};
worker.onmessage = async ({ data }) => {
  const { id, op, payload } = data;
  let backup: Uint8Array | undefined;
  try {
    const SQL = await engine;
    if (op === 'open') {
      const candidate = payload.bytes
        ? new SQL.Database(payload.bytes)
        : new SQL.Database();
      try {
        candidate.run('PRAGMA foreign_keys=ON');
        candidate.exec('SELECT name FROM sqlite_master LIMIT 1');
        if (payload.demo) candidate.run(MUSIC);
      } catch (e) {
        candidate.close();
        throw e;
      }
      db?.close();
      db = candidate;
    }
    if (!db) throw new Error('Open a database first.');
    let results = [] as ReturnType<Database['exec']>;
    let changed = 0;
    if (op === 'query' || op === 'import' || op === 'create') {
      backup = db.export();
      db.run('PRAGMA foreign_keys=ON');
      if (op === 'query') {
        // Explicit transactions are managed by the studio, not by pupils.
        results = db.exec(payload.sql);
        changed = db.getRowsModified();
      } else if (op === 'create') {
        db.run(createTable(payload.name, payload.fields));
      } else {
        const fields: Field[] = payload.fields;
        db.run('BEGIN');
        db.run(createTable(payload.name, fields));
        const insert = db.prepare(
          `INSERT INTO ${identifier(payload.name)} (${fields.map((f) => identifier(f.name)).join(',')}) VALUES (${fields.map(() => '?').join(',')})`,
        );
        try {
          for (const row of payload.rows as string[][]) {
            if (row.length !== fields.length)
              throw new Error('CSV row has the wrong number of fields.');
            const vals: SqlValue[] = row.map((value, i) => {
              const f = fields[i];
              if (value === '') {
                if (f.required || f.pk)
                  throw new Error(`${f.name} requires a value.`);
                return null;
              }
              if (f.type === 'INTEGER' || f.type === 'REAL') {
                const n = Number(value);
                if (
                  !Number.isFinite(n) ||
                  (f.type === 'INTEGER' && !Number.isSafeInteger(n))
                )
                  throw new Error(`${f.name}: invalid ${f.type} value.`);
                return n;
              }
              if (f.type === 'BOOLEAN') {
                if (/^(true|1|yes)$/i.test(value)) return 1;
                if (/^(false|0|no)$/i.test(value)) return 0;
                throw new Error(`${f.name}: use true/false or 1/0.`);
              }
              return value;
            });
            insert.run(vals);
          }
        } finally {
          insert.free();
        }
        db.run('COMMIT');
        changed = payload.rows.length;
      }
    }
    // Export after successful operation: a snapshot is the unit of persistence.
    const tables =
      db
        .exec(
          "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
        )[0]
        ?.values.map((r) => String(r[0])) ?? [];
    const schema = tables.map((name) => ({
      name,
      columns:
        db!.exec(`PRAGMA table_info(${identifier(name)})`)[0]?.values ?? [],
    }));
    const bytes = db.export();
    db.run('PRAGMA foreign_keys=ON');
    worker.postMessage({ id, ok: true, results, changed, schema, bytes });
  } catch (e) {
    if (backup) {
      try {
        const SQL = await engine;
        db?.close();
        db = new SQL.Database(backup);
        db.run('PRAGMA foreign_keys=ON');
      } catch {
        db = undefined;
      }
    }
    worker.postMessage({
      id,
      ok: false,
      error: e instanceof Error ? e.message : String(e),
    });
  }
};
