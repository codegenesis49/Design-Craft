import { useMemo } from 'react';
import { usePanels, panes, typeIcons } from './panels';
import QueryEditor, { type EditorInsert } from './QueryEditor';
import QueryVisualiser from './QueryVisualiser';
import {
  Database,
  Plus,
  Lock,
  ChevronRight,
  ChevronDown,
  Table2,
  KeyRound,
  Braces,
  ListChecks,
  Play,
  Maximize2,
  Link2,
  CheckCircle,
  Ellipsis,
} from 'lucide-react';
import { useWorkspace } from '../data/workspace';
import { selectTable, teachingIdentifier } from './teachingSql';
import { useEffect, useRef, useState } from 'react';
import Papa from 'papaparse';
import { StudioEngine, studioStorage, type Reply, type Saved } from './engine';
import { databases, type DatabaseId } from './databases';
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
export default function SQLCraft({
  target,
  targetTable,
  suggested,
  initialDatabase = 'music',
  initialQuery,
  onSelect,
  onQuery,
}: {
  target?: string;
  targetTable?: string;
  suggested?: string;
  initialDatabase?: DatabaseId;
  initialQuery?: string;
  onSelect?: (name: string, table?: string) => void;
  onQuery?: (sql: string) => void;
}) {
  const { panel, setPanel, expanded, setExpanded, widths, grid, divider } =
    usePanels();
  const insert = useRef<EditorInsert | null>(null);
  const modal = useRef<HTMLDialogElement>(null);
  const [duplicate, setDuplicate] = useState(false);
  const [closed, setClosed] = useState(false);
  const [visual, setVisual] = useState('');
  const [selected, setSelected] = useState(targetTable);
  const [add, setAdd] = useState(false);
  const workspace = useWorkspace();
  const drafts = 'sql.workspace.' + (suggested ?? 'default') + '.';
  function draft(key: string, fallback: string) {
    try {
      return workspace.storage.getItem(drafts + key) ?? fallback;
    } catch {
      return fallback;
    }
  }

  const { listProjects, saveProject, deleteProject } = studioStorage(
    workspace.database,
  );
  const ref = useRef<StudioEngine | undefined>(undefined);
  const [practice, setPractice] = useState<DatabaseId | null>(initialDatabase);
  const [name, setName] = useState<string>(databases[initialDatabase].title);
  const [draftName, setDraftName] = useState('MyDatabase');
  const [saved, setSaved] = useState<Saved[]>([]);
  const [reply, setReply] = useState<Reply>();
  const [query, setQuery] = useState(
    initialQuery ??
      draft(
        target ? 'saved:' + target : suggested ? 'empty' : initialDatabase,
        target
          ? targetTable
            ? selectTable(targetTable)
            : ''
          : !suggested && initialDatabase === 'music'
            ? queryDemo
            : '',
      ),
  );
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
        const last = items.find((d) => d.name === target);
        if (target && !last)
          setError(
            'The selected database could not be found. Choose it in My databases or create a new one.',
          );
        const result = await engine.run(
          'open',
          last
            ? { bytes: last.bytes }
            : target || suggested
              ? {}
              : { practice: initialDatabase },
        );
        if (!live) return;
        setPractice(last || target || suggested ? null : initialDatabase);
        setName(
          last?.name ??
            (target || suggested ? '' : databases[initialDatabase].title),
        );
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
  const schema = useMemo(
    () =>
      Object.fromEntries(
        (reply?.schema ?? []).map((t) => [
          t.name,
          t.columns.map((c) => String(c[1])),
        ]),
      ),
    [reply?.schema],
  );
  useEffect(() => {
    if (!busy && name)
      try {
        workspace.storage.setItem(
          drafts + (practice ?? 'saved:' + name),
          query,
        );
      } catch {
        setStorage('Could not save draft.');
      }
  }, [query, busy, name, practice]);
  function create(copy = false) {
    setDuplicate(copy);
    setDraftName(copy ? name + ' copy' : (suggested ?? ''));
    modal.current?.showModal();
  }
  function design() {
    setTab('design');
    setCsv(undefined);
    setTable('NewTable');
    setFields(initialFields);
    setPanel('Editor');
    setExpanded(undefined);
  }
  useEffect(() => {
    if (!storage.startsWith('Local saving failed')) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [storage]);
  const activeTable = reply?.schema.find((t) => t.name === selected);
  function choose(table: string) {
    setSelected(table);
    setAdd(false);
    if (!practice) onSelect?.(name, table);
  }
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
    setVisual('');
    setReply((old) => old && { ...old, results: [] });
    try {
      const data = await ref.current.run(op, payload);
      setAdd(false);
      if (op === 'retrieve') {
        setReply(
          (previous) => previous && { ...previous, results: data.results },
        );
        setStatus('Query completed');
        return true;
      }
      if (op === 'open') {
        setPractice(source);
        setClosed(false);
        setSelected(undefined);
        setError('');
        if (!source) {
          setQuery(
            draft(
              'saved:' + project,
              duplicate && payload && 'bytes' in (payload as object)
                ? query
                : '',
            ),
          );
          onSelect?.(project);
        }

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
      if (op === 'open' && saved.some((s) => s.name === project)) {
        setStorage('Opened from this browser');
        return true;
      }
      try {
        await saveProject(
          project,
          data.bytes,
          saved.find((s) => s.name === project)?.updated ?? null,
        );
        setSaved(await listProjects());
        setStorage('Saved on this browser');
        if (
          op === 'query' &&
          /^\s*select\b/i.test((payload as { sql: string }).sql) &&
          data.results.length
        )
          onQuery?.((payload as { sql: string }).sql);
      } catch {
        setStorage('Local saving failed. Export your database.');
        setError(
          'Storage is full or this database changed in another tab. Export before leaving.',
        );
        return false;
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
    if (!sql.trim() || !name) return;
    setPanel('Results');
    setExpanded(undefined);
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
        setQuery((current) =>
          current === query ? draft(id, sample) : current,
        );
    }
  }
  async function openNew(duplicate = false) {
    const n = draftName.trim();
    if (!n || saved.some((s) => s.name === n) || n === name) {
      setError('Choose a new, unique database name.');
      return;
    }
    if (duplicate && !reply) return;
    if (
      await execute('open', duplicate ? { bytes: reply!.bytes } : {}, n, null)
    ) {
      modal.current?.close();
      setPanel('Editor');
    }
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
        setPanel('Editor');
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

  function expand(which: 'Editor' | 'Results') {
    return (
      <button
        aria-label={expanded ? 'Restore panels' : 'Expand ' + which}
        onClick={() => setExpanded(expanded ? undefined : which)}
      >
        <Maximize2 size={16} />
      </button>
    );
  }
  function tree(
    id: string,
    label: string,
    source?: DatabaseId,
    bytes?: Uint8Array,
  ) {
    const current = source ? practice === source : !practice && name === label;
    return (
      <div key={id}>
        <button
          className="tree-row"
          aria-expanded={current && !closed}
          disabled={busy}
          onClick={() => {
            if (current) setClosed(!closed);
            else if (source) void openPractice(source);
            else void execute('open', { bytes }, label, null);
          }}
        >
          {current && !closed ? <ChevronDown /> : <ChevronRight />}
          <Database />
          {label}
          {source && <Lock aria-label="Protected" />}
        </button>
        {current && !closed && (
          <div className="branches">
            {reply?.schema.map((t) => (
              <details key={id + t.name} open={selected === t.name}>
                <summary onClick={() => choose(t.name)}>
                  <Table2 size={15} /> {t.name}
                </summary>
                <div className="sql-tools">
                  <button onClick={() => run(selectTable(t.name, 200))}>
                    View records
                  </button>
                  <button
                    onClick={() => {
                      setQuery(selectTable(t.name));
                      setPanel('Editor');
                      setTab('query');
                    }}
                  >
                    Open query
                  </button>
                  {!source && (
                    <button
                      onClick={() => {
                        choose(t.name);
                        setAdd(true);
                        setTab('query');
                        setPanel('Editor');
                      }}
                    >
                      Add record
                    </button>
                  )}
                </div>
                <small>
                  Table structure {source ? ' · ' + t.records + ' records' : ''}
                </small>
                {t.columns.map((c) => {
                  const col = String(c[1]),
                    type = String(c[2]),
                    Icon = c[5]
                      ? KeyRound
                      : t.foreignKeys.includes(col)
                        ? Link2
                        : (typeIcons[type as keyof typeof typeIcons] ?? Braces);
                  return (
                    <button
                      className="tree-row"
                      key={col}
                      onClick={() => insert.current?.(teachingIdentifier(col))}
                    >
                      <Icon />
                      {col}
                      <small>
                        {type}
                        {c[5] ? ' PK' : ''}
                        {c[3] ? ' *' : ''}
                      </small>
                    </button>
                  );
                })}
              </details>
            ))}
            {source ? (
              <div className="sql-tools">
                <button disabled={busy} onClick={() => create(true)}>
                  Duplicate database
                </button>
                <button disabled={busy} onClick={() => openPractice(source)}>
                  Reset practice database
                </button>
              </div>
            ) : (
              <>
                <button onClick={design}>
                  <Plus size={14} /> Create table
                </button>
                <details>
                  <summary>
                    <Ellipsis size={16} /> Manage
                  </summary>
                  <button disabled={busy} onClick={() => create(true)}>
                    Duplicate database
                  </button>
                  <button
                    disabled={busy}
                    onClick={async () => {
                      if (!confirm('Delete ' + name + ' from this browser?'))
                        return;
                      try {
                        await deleteProject(name);
                        setSaved(await listProjects());
                        await openPractice('music');
                      } catch {
                        setError('Could not delete database.');
                      }
                    }}
                  >
                    Delete database
                  </button>
                </details>
              </>
            )}
          </div>
        )}
      </div>
    );
  }
  return (
    <section className="sc unified">
      <dialog ref={modal} aria-labelledby="db-heading">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void openNew(duplicate);
          }}
        >
          <h2 id="db-heading">
            {duplicate ? 'Duplicate database' : 'Create database'}
          </h2>
          <label>
            Database name
            <input
              autoFocus
              required
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <div className="sql-tools">
            <button type="button" onClick={() => modal.current?.close()}>
              Cancel
            </button>
            <button
              className="sc-primary"
              disabled={
                busy ||
                !draftName.trim() ||
                saved.some((x) => x.name === draftName.trim())
              }
            >
              {duplicate ? 'Duplicate' : 'Create database'}
            </button>
          </div>
        </form>
      </dialog>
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
      <div className="sql-mobile-tabs sql-tools" aria-label="Workspace panels">
        {panes.map((pane) => (
          <button
            key={pane}
            aria-pressed={panel === pane}
            onClick={() => setPanel(pane)}
          >
            {pane}
          </button>
        ))}
      </div>
      <div
        ref={grid}
        className="sql-grid"
        data-panel={expanded ?? panel}
        data-expanded={expanded}
        style={{
          gridTemplateColumns: expanded
            ? 'minmax(0, 1fr)'
            : `minmax(0, ${widths[0]}fr) 8px minmax(0, ${widths[1]}fr) 8px minmax(0, ${100 - widths[0] - widths[1]}fr)`,
        }}
      >
        <aside className="sql-pane" data-pane="Explorer">
          <header>
            <h2>
              <Database size={18} /> Database Explorer
            </h2>
            <button
              title="Create database"
              aria-label="Create database"
              disabled={busy}
              onClick={() => create()}
            >
              <Plus size={18} />
            </button>
          </header>
          <h3>Practice databases</h3>
          {Object.entries(databases).map(([key, d]) =>
            tree(key, d.title, key as DatabaseId),
          )}
          <h3>My databases</h3>
          {!saved.length && (
            <>
              <p>No databases created yet.</p>
              <button disabled={busy} onClick={() => create()}>
                Create database
              </button>
            </>
          )}
          {saved.map((d) =>
            tree('saved:' + d.name, d.name, undefined, d.bytes),
          )}
          <details>
            <summary>Import and export</summary>
            <div className="sql-tools">
              {' '}
              <button
                disabled={!name || busy || !!practice}
                onClick={() => csvInput.current?.click()}
              >
                Import CSV
              </button>
              <button disabled={busy} onClick={() => dbInput.current?.click()}>
                Open SQLite
              </button>
              <button
                disabled={!name || !reply || busy}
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
          </details>
          <details>
            <summary>SQL learning guide</summary>
            <p>
              FROM chooses a table. WHERE filters records. SELECT chooses which
              fields to show.
            </p>
            <pre>
              {"SELECT Title, Artist\nFROM tblMusic\nWHERE Genre = 'Pop';"}
            </pre>
            <p>
              Duplicate a practice database before using INSERT, UPDATE or
              DELETE.
            </p>
          </details>
          <details>
            <summary>Query history</summary>{' '}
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
          </details>
        </aside>
        {divider(0)}
        <section className="sql-pane sql-editor-pane" data-pane="Editor">
          <header>
            <h2>
              <Braces size={18} /> SQL Editor
            </h2>
            {expand('Editor')}
          </header>
          <small>
            {name || 'Choose or create a database'}
            {selected ? ' / ' + selected : ''}{' '}
            {practice && ' · Practice database — read-only'}
          </small>
          {name && !practice && (
            <div className="sc-tabs">
              <button
                aria-pressed={tab === 'query'}
                onClick={() => {
                  setTab('query');
                  setAdd(false);
                }}
              >
                SQL Editor
              </button>
              <button
                aria-pressed={tab === 'design'}
                onClick={() => setTab('design')}
              >
                Table Designer
              </button>
              {activeTable && (
                <button onClick={() => run(selectTable(activeTable.name))}>
                  Records
                </button>
              )}
            </div>
          )}
          {tab === 'design' ? (
            <>
              <h2>{csv ? 'Configure CSV import' : 'Create table'}</h2>
              <small>
                String → TEXT · Whole number → INTEGER · Decimal → REAL ·
                BOOLEAN uses 0 or 1.
              </small>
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
              <details>
                <summary>SQL preview</summary>
                <pre>{generated || 'Complete the field definitions.'}</pre>
              </details>
              <button onClick={() => setTab('query')}>Cancel</button>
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
                    choose(table);
                    setQuery(selectTable(table));
                    setTab('query');
                  }
                }}
              >
                {csv ? 'Import records and create table' : 'Create table'}
              </button>
            </>
          ) : add && activeTable ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const values = Object.fromEntries(
                  new FormData(e.currentTarget),
                );
                if (
                  await execute('insert', { table: activeTable.name, values })
                )
                  await run(selectTable(activeTable.name));
              }}
            >
              <h2>Add record</h2>
              {activeTable.columns
                .filter((c) => !(c[5] && c[2] === 'INTEGER'))
                .map((c) => (
                  <label key={String(c[1])}>
                    {String(c[1])} · {String(c[2])}
                    <input name={String(c[1])} required={!!c[3]} />
                  </label>
                ))}
              <button type="button" onClick={() => setAdd(false)}>
                Cancel
              </button>
              <button disabled={busy}>Insert record</button>
            </form>
          ) : (
            <>
              {!name ? (
                <button onClick={() => create()}>Create database</button>
              ) : (
                !practice &&
                !reply?.schema.length && (
                  <button onClick={design}>Create your first table</button>
                )
              )}
              <QueryEditor
                value={query}
                onChange={setQuery}
                onRun={() => run()}
                schema={schema}
                insertRef={insert}
              />
              <div className="sql-tools">
                <button
                  className="sc-primary"
                  disabled={!name || busy || !query.trim()}
                  onClick={() => run()}
                >
                  <Play size={15} /> Run SQL
                </button>
                <button onClick={() => setQuery('')}>Clear</button>
                <button
                  onClick={() =>
                    setQuery(
                      practice === 'music'
                        ? queryDemo
                        : selected
                          ? selectTable(selected)
                          : '',
                    )
                  }
                >
                  Reset query
                </button>
                {practice && (
                  <button onClick={() => setVisual(visual ? '' : query)}>
                    Visualise Query
                  </button>
                )}
              </div>
            </>
          )}
        </section>
        {divider(1)}
        <section className="sql-pane" data-pane="Results">
          <header>
            <h2>
              <ListChecks size={18} /> Results
            </h2>
            {expand('Results')}
          </header>
          <p role="status">
            {!!reply?.results.length && <CheckCircle size={16} />} {status}
          </p>
          {error && (
            <div className="sc-error" role="alert">
              <strong>{explainError(error)}</strong>
              <details>
                <summary>Original message</summary>
                {error}
              </details>
            </div>
          )}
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
          {!error && !reply?.results.length && (
            <p className="sc-muted">Run a SQL query to see results.</p>
          )}

          {visual && practice && (
            <QueryVisualiser key={visual} query={visual} database={practice} />
          )}
        </section>
      </div>
      <small>
        {practice ? 'Practice data · Duplicate to edit' : storage} · Use
        fictional data only
      </small>
    </section>
  );
}
