import { useWorkspace } from '../data/workspace';
import { selectTable, teachingIdentifier } from './teachingSql';
import { useEffect, useRef, useState } from 'react';
import Papa from 'papaparse';
import { StudioEngine, type Reply, type Saved } from './engine';
import { databases, type DatabaseId } from './databases';
import CloudStatus from '../components/CloudStatus';
import {
  createTable,
  explainError,
  csvCell,
  TYPES,
  type Field,
  type Result,
} from './model';
import './sqlcraft.css';
const initialFields: Field[] = [
  { name: 'ID', type: 'INTEGER', pk: true, required: true },
  { name: 'Name', type: 'TEXT', pk: false, required: true },
];
const primaryTables: Partial<Record<DatabaseId, string>> = {
  music: 'tblMusic',
  wildlife: 'tblAnimals',
  football: 'tblPlayers',
  space: 'tblPlanets',
};
const queryDemo = "SELECT Title, Artist\nFROM tblMusic\nWHERE Genre = 'Pop';";
function download(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function exportResult(result: Result) {
  download(
    'query-results.csv',
    new Blob(
      [
        [
          result.columns.map(csvCell).join(','),
          ...result.values.map((row) => row.map(csvCell).join(',')),
        ].join('\r\n'),
      ],
      { type: 'text/csv;charset=utf-8' },
    ),
  );
}
export default function SQLCraft() {
  const workspace = useWorkspace();
  const { listProjects, saveProject, deleteProject } = workspace.databases;
  const inAccount = !!workspace.databaseCloud;
  const ref = useRef<StudioEngine | undefined>(undefined);
  const [practice, setPractice] = useState<DatabaseId | null>('music');
  const [name, setName] = useState(databases.music.title);
  const [draftName, setDraftName] = useState('MyDatabase');
  const [saved, setSaved] = useState<Saved[]>([]);
  const [reply, setReply] = useState<Reply>();
  const [query, setQuery] = useState(queryDemo);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [storage, setStorage] = useState('');
  const [status, setStatus] = useState('Loading SQLite…');
  const [tab, setTab] = useState<'query' | 'design'>('query');
  const [table, setTable] = useState('NewTable');
  const [fields, setFields] = useState<Field[]>(initialFields);
  const [csv, setCsv] = useState<string[][]>();
  const [history, setHistory] = useState<string[]>([]);
  const [preview, setPreview] = useState(false);
  const csvInput = useRef<HTMLInputElement>(null);
  const dbInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const engine = new StudioEngine();
    ref.current = engine;
    let live = true;
    (async () => {
      try {
        let items: Saved[] = [];
        try {
          items = await listProjects();
        } catch {
          if (live)
            setStorage(
              'Local storage unavailable. Export your work before closing.',
            );
        }
        if (!live) return;
        setSaved(items);
        const last = items.sort((a, b) => b.updated - a.updated)[0];
        const result = await engine.run(
          'open',
          last ? { bytes: last.bytes } : { practice: 'music' },
        );
        if (!live) return;
        setPractice(last ? null : 'music');
        setName(last?.name ?? databases.music.title);
        setReply(result);
        setStatus('SQLite ready');
      } catch (e) {
        if (live) setError(String(e instanceof Error ? e.message : e));
      } finally {
        if (live) setBusy(false);
      }
    })();
    return () => {
      live = false;
      engine.dispose();
    };
  }, []);
  async function execute(
    op: string,
    payload: unknown,
    project = name,
    source: DatabaseId | null = practice,
  ) {
    if (!ref.current || busy) return false;
    setBusy(true);
    setError('');
    setStatus('Running…');
    try {
      const data = await ref.current.run(op, payload);
      if (op === 'retrieve') {
        setReply(
          (previous) => previous && { ...previous, results: data.results },
        );
        setStatus('Query completed');
        return true;
      }
      if (op === 'open') {
        setPractice(source);
        setTab('query');
        setCsv(undefined);
      }
      setReply(data);
      setName(project);
      setStatus(
        op === 'query'
          ? data.results.length
            ? `${data.results.length} result set(s) returned`
            : 'SQL completed successfully'
          : 'Database ready',
      );
      if (source) return true;
      try {
        await saveProject(project, data.bytes);
        setSaved(await listProjects());
        setStorage(inAccount ? '' : 'Saved on this browser');
      } catch {
        setStorage('Local saving failed. Export your database.');
      }
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setStatus('Operation failed');
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function run(sql = query) {
    if (!sql.trim()) return;
    setTab('query');
    setQuery(sql);
    if (await execute(practice ? 'retrieve' : 'query', { sql }))
      setHistory((h) => [sql, ...h.filter((x) => x !== sql)].slice(0, 12));
  }
  async function openPractice(id: DatabaseId) {
    if (await execute('open', { practice: id }, databases[id].title, id)) {
      const main = primaryTables[id] ?? databases[id].tables[0].name;
      const sample = id === 'music' ? queryDemo : selectTable(main);
      if (id !== practice)
        setQuery((current) => (current === query ? sample : current));
    }
  }
  async function openNew(duplicate = false) {
    const n = draftName.trim();
    if (!n || saved.some((s) => s.name === n) || n === name) {
      setError('Choose a new, unique database name.');
      return;
    }
    if (duplicate && !reply) return;
    await execute('open', duplicate ? { bytes: reply!.bytes } : {}, n, null);
  }
  function changeField(i: number, patch: Partial<Field>) {
    setFields((old) =>
      old.map((f, j) =>
        j === i ? { ...f, ...patch } : patch.pk ? { ...f, pk: false } : f,
      ),
    );
  }
  function loadCsv(file: File) {
    setError('');
    if (file.size > 5 * 1024 * 1024) {
      setError('CSV files must be smaller than 5 MB in this starter.');
      return;
    }
    Papa.parse<string[]>(file, {
      skipEmptyLines: 'greedy',
      complete: ({ data, errors }) => {
        if (errors.length || data.length < 1 || data[0].length < 1) {
          setError(errors[0]?.message ?? 'CSV is empty.');
          return;
        }
        const [header, ...rows] = data;
        if (rows.length > 10000) {
          setError('CSV limit: 10,000 records.');
          return;
        }
        const used = new Set<string>();
        const configured = header.map((h, i) => {
          let n = h.trim() || `Field${i + 1}`;
          while (used.has(n.toLowerCase())) n += '_' + (i + 1);
          used.add(n.toLowerCase());
          return { name: n, type: 'TEXT', pk: false, required: false };
        });
        setFields(configured);
        setTable(file.name.replace(/\.csv$/i, ''));
        setCsv(rows);
        setTab('design');
      },
      error: (e) => setError(e.message),
    });
  }
  let generated = '';
  try {
    generated = createTable(table, fields, teachingIdentifier);
  } catch {
    /* show validation on submit */
  }
  return (
    <section className="sc" aria-label="SQLCraft database studio">
      <header className="sc-heading">
        <div>
          <span className="sc-kicker">ITCRAFTLAB / DATABASE STUDIO</span>
          <h1>
            SQLCraft <small>Starter</small>
          </h1>
          <p>Explore databases, design tables and run real SQLite queries.</p>
        </div>
        <span className="sc-pill">
          {busy
            ? 'Working…'
            : practice
              ? 'Read-only practice database'
              : inAccount
                ? 'SQLite · Saved to your account'
                : 'SQLite · Local workspace'}
        </span>
      </header>
      <div className="sc-tools">
        <label>
          New database{' '}
          <input
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
          />
        </label>
        <button disabled={busy} onClick={() => void openNew()}>
          Create empty
        </button>
        {practice && (
          <>
            <button
              disabled={busy || !reply}
              onClick={() => void openNew(true)}
            >
              Duplicate to edit
            </button>
            <button disabled={busy} onClick={() => void openPractice(practice)}>
              Reset practice database
            </button>
          </>
        )}
        <button
          disabled={busy || !!practice}
          onClick={() => csvInput.current?.click()}
        >
          Import CSV
        </button>
        <button disabled={busy} onClick={() => dbInput.current?.click()}>
          Open SQLite
        </button>
        <button
          disabled={!reply || busy}
          onClick={() =>
            reply &&
            download(
              name + '.sqlite',
              new Blob([new Uint8Array(reply.bytes)], {
                type: 'application/x-sqlite3',
              }),
            )
          }
        >
          Export database
        </button>
      </div>
      <input
        hidden
        ref={csvInput}
        type="file"
        accept=".csv,text/csv"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) loadCsv(f);
          e.target.value = '';
        }}
      />
      <input
        hidden
        ref={dbInput}
        type="file"
        accept=".sqlite,.sqlite3,.db"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          if (f.size > 20 * 1024 * 1024) {
            setError('SQLite file limit: 20 MB.');
            return;
          }
          let n = f.name.replace(/\.[^.]+$/, '');
          while (saved.some((s) => s.name === n) || n === name)
            n += ' (import)';
          await execute(
            'open',
            { bytes: new Uint8Array(await f.arrayBuffer()) },
            n,
            null,
          );
        }}
      />
      {error && (
        <div className="sc-error" role="alert">
          <strong>{explainError(error)}</strong>
          <details>
            <summary>Original message</summary>
            {error}
          </details>
        </div>
      )}
      <div className="sc-layout">
        <aside className="sc-panel sc-explorer">
          <h2>Database explorer</h2>
          <label>
            Database
            <select
              value={practice ?? 'saved:' + name}
              disabled={busy}
              onChange={(e) => {
                const value = e.target.value;
                if (!value.startsWith('saved:')) {
                  void openPractice(value as DatabaseId);
                  return;
                }
                const p = saved.find((s) => s.name === value.slice(6));
                if (p) void execute('open', { bytes: p.bytes }, p.name, null);
              }}
            >
              <optgroup label="Practice databases · read-only">
                {Object.entries(databases).map(([id, db]) => (
                  <option key={id} value={id}>
                    {db.title}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Saved databases">
                {!practice && !saved.some((s) => s.name === name) && (
                  <option value={'saved:' + name}>{name}</option>
                )}
                {saved.map((s) => (
                  <option key={s.name} value={'saved:' + s.name}>
                    {s.name}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>
          <button
            disabled={busy || !!practice || !saved.some((s) => s.name !== name)}
            onClick={async () => {
              const other = saved.find((s) => s.name !== name);
              if (
                other &&
                window.confirm(
                  `Delete local database ${name}? Export a backup first.`,
                )
              ) {
                const old = name;
                if (await execute('open', { bytes: other.bytes }, other.name)) {
                  try {
                    await deleteProject(old);
                    setSaved(await listProjects());
                  } catch {
                    setStorage('Could not remove local database.');
                  }
                }
              }
            }}
          >
            Delete current database
          </button>
          <hr />
          <h3>Tables ({reply?.schema.length ?? 0})</h3>
          {reply?.schema.map((t) => (
            <details key={t.name} open>
              <summary>{t.name}</summary>
              <button
                disabled={busy}
                onClick={() => void run(selectTable(t.name, 200))}
              >
                Browse records
              </button>
              {t.columns.map((c, i) => (
                <div className="sc-field" key={i}>
                  <span>
                    {c[5] ? '🔑 ' : ''}
                    {String(c[1])}
                  </span>
                  <small>{String(c[2])}</small>
                </div>
              ))}
            </details>
          ))}
          <button
            disabled={busy || !!practice}
            onClick={() => {
              setCsv(undefined);
              setFields(initialFields);
              setTable('NewTable');
              setTab('design');
            }}
          >
            + Create table
          </button>
          <hr />
          <h3>Query history</h3>
          {history.map((q) => (
            <button
              className="sc-history"
              key={q}
              disabled={busy}
              onClick={() => {
                setQuery(q);
                setTab('query');
              }}
            >
              {q}
            </button>
          ))}
        </aside>
        <div className="sc-panel sc-workspace">
          <div className="sc-tabs">
            <button
              aria-pressed={tab === 'query'}
              onClick={() => setTab('query')}
            >
              SQL editor
            </button>
            <button
              disabled={!!practice}
              aria-pressed={tab === 'design'}
              onClick={() => setTab('design')}
            >
              Table designer
            </button>
          </div>
          {tab === 'query' ? (
            <>
              <label htmlFor="sc-query">Write your SQL</label>
              <textarea
                id="sc-query"
                className="sc-editor"
                spellCheck={false}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                rows={8}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                    e.preventDefault();
                    void run();
                  }
                }}
              />
              <div className="sc-tools">
                <button
                  className="sc-primary"
                  disabled={busy || !query.trim()}
                  onClick={() => void run()}
                >
                  ▶ Run SQL
                </button>
                <button disabled={busy} onClick={() => setQuery('')}>
                  Clear
                </button>
                <button onClick={() => setPreview((v) => !v)}>
                  SQL learning guide
                </button>
              </div>
              {preview && (
                <div className="sc-guide">
                  <strong>Logical processing of a simple SELECT query</strong>
                  <p>
                    <b>FROM</b> identifies the source table → <b>WHERE</b>{' '}
                    filters records → <b>SELECT</b> chooses fields. SQL is
                    written in a different order.
                  </p>
                  <p>
                    Try <code>SELECT * FROM tblMusic;</code> then add{' '}
                    <code>WHERE Genre = 'Pop'</code> before the semicolon.
                  </p>
                  <p>
                    Use INSERT, UPDATE and DELETE to edit records. SQLite
                    accepts flexible types; the CSV importer checks numeric and
                    Boolean values.
                  </p>
                </div>
              )}
              <h2>Results</h2>
              {reply?.results.map((r, i) => (
                <div className="sc-result" key={i}>
                  <div className="sc-tools">
                    <span>
                      {r.values.length} records · {r.columns.length} fields
                      {r.values.length > 200 ? ' · showing first 200' : ''}
                    </span>
                    <button onClick={() => exportResult(r)}>Export CSV</button>
                  </div>
                  <div className="sc-scroll">
                    <table>
                      <thead>
                        <tr>
                          {r.columns.map((c, j) => (
                            <th key={j}>{c}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {r.values.slice(0, 200).map((row, j) => (
                          <tr key={j}>
                            {row.map((c, k) => (
                              <td key={k}>
                                {c === null ? (
                                  <i>NULL</i>
                                ) : c instanceof Uint8Array ? (
                                  '[BLOB]'
                                ) : (
                                  String(c)
                                )}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
              {!reply?.results.length && (
                <p className="sc-muted">
                  Run a SELECT query to see records here.
                </p>
              )}
            </>
          ) : (
            <>
              <h2>{csv ? 'Configure CSV import' : 'Design a table'}</h2>
              <label>
                Table name
                <input
                  value={table}
                  onChange={(e) => setTable(e.target.value)}
                />
              </label>
              {csv && (
                <p>
                  {csv.length} records ready to import. Empty cells become NULL.
                  Check field types before creating the table.
                </p>
              )}
              <div className="sc-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Field name</th>
                      <th>Data type</th>
                      <th>Primary key</th>
                      <th>Required</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {fields.map((f, i) => (
                      <tr key={i}>
                        <td>
                          <input
                            aria-label={`Field ${i + 1} name`}
                            value={f.name}
                            onChange={(e) =>
                              changeField(i, { name: e.target.value })
                            }
                          />
                        </td>
                        <td>
                          <select
                            aria-label={`Field ${i + 1} type`}
                            value={f.type}
                            onChange={(e) =>
                              changeField(i, { type: e.target.value })
                            }
                          >
                            {TYPES.map((t) => (
                              <option key={t}>{t}</option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <input
                            aria-label={`Field ${i + 1} primary key`}
                            type="checkbox"
                            checked={f.pk}
                            onChange={(e) =>
                              changeField(i, { pk: e.target.checked })
                            }
                          />
                        </td>
                        <td>
                          <input
                            aria-label={`Field ${i + 1} required`}
                            type="checkbox"
                            checked={f.required}
                            onChange={(e) =>
                              changeField(i, { required: e.target.checked })
                            }
                          />
                        </td>
                        <td>
                          <button
                            disabled={!!csv || fields.length === 1}
                            onClick={() =>
                              setFields((old) => old.filter((_, j) => j !== i))
                            }
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="sc-tools">
                <button
                  disabled={!!csv}
                  onClick={() =>
                    setFields((old) => [
                      ...old,
                      {
                        name: `Field${old.length + 1}`,
                        type: 'TEXT',
                        pk: false,
                        required: false,
                      },
                    ])
                  }
                >
                  + Add field
                </button>
                {csv && (
                  <button onClick={() => setCsv(undefined)}>
                    Cancel import
                  </button>
                )}
              </div>
              <h3>Generated SQL</h3>
              <pre>{generated || 'Complete the field definitions.'}</pre>
              {csv && (
                <>
                  <h3>Preview (first five records)</h3>
                  <div className="sc-scroll">
                    <table>
                      <thead>
                        <tr>
                          {fields.map((f, i) => (
                            <th key={i}>{f.name}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {csv.slice(0, 5).map((r, i) => (
                          <tr key={i}>
                            {r.map((c, j) => (
                              <td key={j}>{c}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
              <button
                className="sc-primary"
                disabled={busy || !!practice || !generated}
                onClick={async () => {
                  if (
                    await execute(csv ? 'import' : 'create', {
                      name: table,
                      fields,
                      rows: csv,
                    })
                  ) {
                    setCsv(undefined);
                    setQuery(selectTable(table));
                    setTab('query');
                  }
                }}
              >
                {csv ? 'Import records and create table' : 'Create table'}
              </button>
            </>
          )}
        </div>
      </div>
      <footer className="sc-status" role="status">
        {name} · {status} ·{' '}
        {practice
          ? 'Read-only · Duplicate to edit'
          : storage ||
            (inAccount
              ? 'Saved to your account'
              : 'Local only — export backups regularly')}
      </footer>
      <p className="sc-muted">
        Streams and track lengths are practice values. Do not enter real pupil
        data.{' '}
        {inAccount
          ? 'Databases are saved to your account and open on any device where you sign in.'
          : 'Browser projects are not synced between devices or preview URLs. Sign in to save them to your account.'}
      </p>
      <CloudStatus />
    </section>
  );
}
