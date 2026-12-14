import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Link2,
  ArrowRight,
  CircleCheck,
  CircleAlert,
  Type,
} from 'lucide-react';
import { StudioEngine, studioStorage, type Reply } from '../sqlcraft/engine';
import { identifier } from '../sqlcraft/model';
import { useWorkspace } from '../data/workspace';
import { persistable, type Mapping, type Control, type Work } from './model';
type Table = Reply['schema'][number];
const generated = (c: Table['columns'][number]) =>
  !!c[5] && String(c[2]).toUpperCase() === 'INTEGER';
function compatible(control: Control, field: Table['columns'][number]) {
  const type = String(field[2]).toUpperCase();
  if (control.dataType === 'Integer')
    return ['INTEGER', 'REAL', 'INT', 'NUMERIC'].includes(type);
  if (control.dataType === 'Boolean')
    return ['BOOLEAN', 'INTEGER'].includes(type);
  if (['Real', 'Currency', 'Decimal', 'Percentage'].includes(control.dataType))
    return ['REAL', 'NUMERIC', 'DECIMAL', 'FLOAT'].includes(type);
  return /TEXT|VARCHAR|CHAR|DATE|TIME/.test(type);
}
export function validateMapping(
  fields: Control[],
  table: Table | undefined,
  columns: Mapping['columns'],
) {
  if (!table) throw Error('Choose an existing table.');
  const pairs = Object.entries(columns).filter(([, name]) => name);
  if (!pairs.length) throw Error('Map at least one input.');
  const seen = new Set<string>();
  for (const [id, name] of pairs) {
    const control = fields.find((f) => f.id === id && persistable(f)),
      col = table.columns.find((c) => c[1] === name);
    if (!control || !col || generated(col))
      throw Error(
        'Invalid mapping. Refresh the schema and check ' + name + '.',
      );
    if (seen.has(name))
      throw Error('Each database field can only be mapped once.');
    if (!compatible(control, col))
      throw Error('Check the data type for ' + name + '.');
    seen.add(name);
  }
  for (const col of table.columns)
    if (
      !generated(col) &&
      (col[3] || col[5]) &&
      col[4] == null &&
      !seen.has(String(col[1]))
    )
      throw Error('Missing required field ' + col[1] + '.');
  return pairs;
}
export async function inspect<T>(
  store: string,
  name: string,
  fn: (engine: StudioEngine, reply: Reply, updated: number) => Promise<T>,
) {
  const db = new StudioEngine();
  try {
    const file = (await studioStorage(store).listProjects()).find(
      (x) => x.name === name,
    );
    if (!file) throw Error('Select a saved database in this workspace.');
    return await fn(
      db,
      await db.run('open', { bytes: file.bytes }),
      file.updated,
    );
  } finally {
    db.dispose();
  }
}
export async function simulate(
  store: string,
  work: Work,
  screen: string,
  kind: string,
  input: Record<string, string | boolean>,
  dryRun = false,
) {
  const map = work.connection,
    source = work.form?.screens.find((s) => s.id === screen);
  if (!map || !source || map.screen !== screen)
    throw Error('Save a connection for this screen first.');
  return inspect(store, map.database, async (db, opened, updated) => {
    const table = opened.schema.find((t) => t.name === map.table);
    const pairs = validateMapping(source.fields, table, map.columns);
    if (kind === 'retrieve') {
      const row = (
        await db.run('retrieve', {
          sql:
            'SELECT ' +
            pairs.map(([, key]) => identifier(key)).join(', ') +
            ' FROM ' +
            identifier(map.table) +
            ' ORDER BY rowid DESC LIMIT 1;',
        })
      ).results[0].values[0];
      if (!row) throw Error('No records yet.');
      return Object.fromEntries(pairs.map(([id], i) => [id, row[i] ?? '']));
    }
    if (kind !== 'insert') throw Error('Unknown action.');
    const values = Object.fromEntries(
      pairs.map(([id, column]) => {
        const value = input[id];
        if (value === undefined) throw Error('Missing input for ' + column);
        const type = String(
          table!.columns.find((c) => c[1] === column)?.[2],
        ).toUpperCase();
        if (typeof value === 'boolean') return [column, Number(value)];
        if (value !== '' && /REAL|INT|DECIMAL|NUMERIC|FLOAT/.test(type)) {
          const n = Number(value.replace(/^[£$€₦]/, ''));
          if (
            !Number.isFinite(n) ||
            (/INT/.test(type) && !Number.isSafeInteger(n))
          )
            throw Error('Check the number in ' + column);
          return [column, n];
        }
        return [column, value];
      }),
    );
    const result = await db.run('insert', { table: map.table, values });
    if (!dryRun)
      await studioStorage(store).saveProject(
        map.database,
        result.bytes,
        updated,
      );
    return {};
  });
}
export function Connection({
  work,
  save,
  sql,
}: {
  work: Work;
  save: (w: Partial<Work>) => void;
  sql: string;
}) {
  const { database } = useWorkspace();
  const [files, setFiles] = useState<string[]>([]),
    [tables, setTables] = useState<Table[]>([]),
    [version, refresh] = useState(0);
  const [map, setMap] = useState<Mapping>(
    work.connection ?? {
      screen: work.form?.screens[0].id ?? '',
      database: work.database ?? '',
      table: work.table ?? '',
      columns: {},
    },
  );
  const [message, set] = useState(''),
    [error, fail] = useState('');
  const screen = work.form?.screens.find((s) => s.id === map.screen),
    fields = screen?.fields.filter(persistable) ?? [],
    target = tables.find((t) => t.name === map.table);
  function edit(p: Partial<Mapping>) {
    setMap({ ...map, ...p });
    fail('');
    set('');
  }
  useEffect(() => {
    let live = true;
    setTables([]);
    studioStorage(database)
      .listProjects()
      .then(async (rows) => {
        if (!live) return;
        setFiles(rows.map((d) => d.name));
        if (map.database)
          await inspect(database, map.database, async (_, r) => {
            if (live) setTables(r.schema);
          });
      })
      .catch((e) => {
        if (live) fail(e.message);
      });
    return () => {
      live = false;
    };
  }, [database, map.database, version]);
  async function check(commit: boolean) {
    set('');
    fail('');
    try {
      const count = await inspect(
        database,
        map.database,
        async (_, r) =>
          validateMapping(
            fields,
            r.schema.find((t) => t.name === map.table),
            map.columns,
          ).length,
      );
      if (commit)
        save({ connection: map, database: map.database, table: map.table });
      set(
        (commit ? 'Connected' : 'Test passed') +
          ' · ' +
          count +
          ' fields · ' +
          map.database +
          ' / ' +
          map.table,
      );
    } catch (e) {
      fail((e as Error).message);
    }
  }
  return (
    <div className="learning mapping">
      <h1>
        <Link2 /> Database connection
      </h1>
      <p>
        Connect your form fields to a database table created in SQLCraft. Use
        fictional details only.
      </p>
      <section className="panel">
        <label>
          Screen
          <select
            value={map.screen}
            onChange={(e) => edit({ screen: e.target.value, columns: {} })}
          >
            {work.form?.screens.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <div className="split">
          <label>
            Database
            <select
              value={map.database}
              onChange={(e) =>
                edit({ database: e.target.value, table: '', columns: {} })
              }
            >
              <option value="">Select database</option>
              {files.map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </label>
          <label>
            Destination table
            <select
              value={map.table}
              onChange={(e) => edit({ table: e.target.value, columns: {} })}
            >
              <option value="">Select table</option>
              {tables.map((t) => (
                <option key={t.name}>{t.name}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="actions">
          <Link
            to={
              sql +
              (sql.includes('?') ? '' : '?') +
              new URLSearchParams({ db: map.database, table: map.table })
            }
          >
            {map.database ? 'Open in SQLCraft' : 'Create database'}
          </Link>
          <button
            onClick={() => {
              set('');
              fail('');
              refresh(version + 1);
            }}
          >
            Refresh schema
          </button>
        </div>
        <div className="overline">Form field → Database field</div>
        {!fields.length && (
          <p>
            Add inputs in FormCraft first. Passwords and confirmation fields are
            excluded.
          </p>
        )}
        {fields.map((f) => {
          const column = target?.columns.find(
            (c) => c[1] === map.columns[f.id],
          );
          return (
            <label key={f.id} className="mapping-line">
              <span>
                <Type size={16} /> {f.label} · {f.dataType}
              </span>
              <ArrowRight size={16} />
              <select
                value={map.columns[f.id] ?? ''}
                onChange={(e) =>
                  edit({ columns: { ...map.columns, [f.id]: e.target.value } })
                }
              >
                <option value="">Skip field</option>
                {target?.columns
                  .filter((c) => !generated(c))
                  .map((c) => (
                    <option key={String(c[1])} value={String(c[1])}>
                      {String(c[1])} · {String(c[2])}
                      {c[3] ? ' (required)' : ''}
                    </option>
                  ))}
              </select>
              {column && compatible(f, column) ? (
                <CircleCheck color="var(--success)" aria-label="Compatible" />
              ) : column ? (
                <CircleAlert
                  aria-label="Type mismatch"
                  color="var(--warning)"
                />
              ) : (
                <small>Unmapped</small>
              )}
            </label>
          );
        })}
        <small>
          {target?.columns
            .filter(generated)
            .map((c) => c[1] + ' is database-generated. ')}
        </small>
        <p>{Object.values(map.columns).filter(Boolean).length} mapped fields</p>
        {error && <p role="alert">{error}</p>}
        <p role="status">
          {message || 'Test the mapping to check compatibility.'}
        </p>
        <div className="actions">
          <button onClick={() => check(false)}>Test connection</button>
          <button className="primary" onClick={() => check(true)}>
            Save connection
          </button>
        </div>
      </section>
      <h2>Button actions</h2>
      <p>Configure the sequence in FormCraft by selecting a button.</p>
      {screen?.fields
        .filter((f) => f.type === 'submit')
        .map((f) => (
          <div className="panel" key={f.id}>
            <strong>{f.label}</strong>
            <ol>
              {f.actions?.map((a, i) => (
                <li key={i}>
                  {a.kind}{' '}
                  {a.kind === 'Navigate to screen'
                    ? work.form?.screens.find((s) => s.id === a.target)?.name
                    : ''}
                </li>
              ))}
            </ol>
          </div>
        ))}
    </div>
  );
}
