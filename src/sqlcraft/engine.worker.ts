import { workbook } from './year11';
import initSqlJs, { type Database, type SqlValue } from 'sql.js';
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url';
import { createTable, identifier, type Field } from './model';
import { practiceSeed } from './databases';
import { challenges, compareResults } from './challenges';
import { retrieve } from './retrieval';
import {
  findRecords,
  insertRecord,
  tables as schemaOf,
  updateRecords,
} from './records';
const engine = initSqlJs({ locateFile: () => wasmUrl });
let db: Database | undefined;
let readOnly = false;
const worker = self as unknown as {
  onmessage: ((event: MessageEvent) => void) | null;
  postMessage: (message: unknown) => void;
};
worker.onmessage = async ({ data }) => {
  const { id, op, payload } = data;
  let backup: Uint8Array | undefined;
  try {
    const SQL = await engine;
    if (op === 'mark') {
      const challenge = [...challenges, ...workbook.slice(1)].find(
        (task) => task.id === payload.id,
      );
      if (!challenge) throw new Error('Challenge unavailable.');
      let result;
      let elapsed = 0;
      let feedback: string | null = null;
      for (const alternate of [false, true]) {
        const copy = new SQL.Database();
        try {
          copy.run(practiceSeed(challenge.database, alternate));
          copy.run('PRAGMA query_only=ON');
          const start = performance.now();
          const actual = retrieve(copy, payload.sql);
          if (!alternate) {
            elapsed = performance.now() - start;
            result = actual;
          }
          feedback = compareResults(
            actual,
            retrieve(copy, challenge.solution),
            challenge.ordered,
          );
          if (feedback) {
            if (alternate)
              feedback =
                'The query matched the visible data but did not generalise to another dataset. Check that it uses the requested conditions.';
            break;
          }
        } finally {
          copy.close();
        }
      }
      worker.postMessage({
        id,
        ok: true,
        results: [result],
        elapsed,
        feedback,
      });
      return;
    }
    if (op === 'records') {
      // Parameterised record operations for FormCraft events.
      if (!db) throw new Error('Open a database first.');
      const write = payload.action === 'insert' || payload.action === 'update';
      if (write && readOnly)
        throw new Error('Practice databases are read-only. Duplicate to edit.');
      if (write) backup = db.export();
      let value: unknown = null;
      if (payload.action === 'schema') value = schemaOf(db);
      else if (payload.action === 'insert')
        value = insertRecord(db, payload.table, payload.values);
      else if (payload.action === 'update')
        value = updateRecords(db, payload.table, payload.filter, payload.values);
      else if (payload.action === 'find')
        value = findRecords(db, payload.table, payload.filter, payload.limit, payload.last);
      else throw new Error('Unknown record operation.');
      worker.postMessage({
        id,
        ok: true,
        results: [],
        schema: [],
        changed: write ? 1 : 0,
        value,
        bytes: write ? db.export() : undefined,
      });
      return;
    }
    if (readOnly && ['query', 'import', 'create', 'insert'].includes(op))
      throw new Error('Practice databases are read-only. Duplicate to edit.');
    if (op === 'retrieve') {
      if (!db) throw new Error('Open a database first.');
      const start = performance.now();
      db.run('PRAGMA query_only=ON');
      try {
        const result = retrieve(db, payload.sql);
        worker.postMessage({
          id,
          ok: true,
          results: [result],
          elapsed: performance.now() - start,
        });
      } finally {
        if (!readOnly) db.run('PRAGMA query_only=OFF');
      }
      return;
    }
    if (op === 'open') {
      if (payload.bytes && payload.practice)
        throw new Error('Cannot seed a saved database.');
      const candidate = payload.bytes
        ? new SQL.Database(payload.bytes)
        : new SQL.Database();
      try {
        candidate.run('PRAGMA foreign_keys=ON');
        candidate.exec('SELECT name FROM sqlite_master LIMIT 1');
        if (payload.practice) candidate.run(practiceSeed(payload.practice));
      } catch (e) {
        candidate.close();
        throw e;
      }
      db?.close();
      db = candidate;
      readOnly = !!(payload.practice || payload.readOnly);
    }
    if (!db) throw new Error('Open a database first.');
    let results = [] as ReturnType<Database['exec']>;
    let changed = 0;
    if (
      op === 'insert' ||
      op === 'query' ||
      op === 'import' ||
      op === 'create'
    ) {
      backup = db.export();
      db.run('PRAGMA foreign_keys=ON');
      if (op === 'insert') {
        const names = Object.keys(payload.values);
        const table = identifier(payload.table);
        if (
          !db.exec(
            "SELECT name FROM sqlite_master WHERE type='table' AND name=?",
            [payload.table],
          ).length
        )
          throw new Error('Destination table unavailable.');
        const sql = names.length
          ? 'INSERT INTO ' +
            table +
            ' (' +
            names.map(identifier).join(', ') +
            ') VALUES (' +
            names.map(() => '?').join(', ') +
            ')'
          : 'INSERT INTO ' + table + ' DEFAULT VALUES';
        db.run(
          sql,
          names.map((key) =>
            payload.values[key] === '' ? null : payload.values[key],
          ),
        );
        changed = db.getRowsModified();
        if (changed !== 1)
          throw new Error('The database did not accept the record.');
      } else if (op === 'query') {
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
      records: payload.practice
        ? Number(
            db!.exec(`SELECT COUNT(*) FROM ${identifier(name)}`)[0]
              .values[0][0],
          )
        : 0,
      foreignKeys:
        db!
          .exec(`PRAGMA foreign_key_list(${identifier(name)})`)[0]
          ?.values.map((row) => String(row[3])) ?? [],
      name,
      columns:
        db!.exec(`PRAGMA table_info(${identifier(name)})`)[0]?.values ?? [],
    }));
    const bytes = db.export();
    db.run('PRAGMA foreign_keys=ON');
    if (readOnly) db.run('PRAGMA query_only=ON');
    worker.postMessage({
      id,
      ok: true,
      results,
      changed,
      schema,
      bytes,
      readOnly,
    });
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
