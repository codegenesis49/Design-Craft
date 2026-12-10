import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import {
  CircleHelp,
  CircleAlert,
  CircleCheck,
  Medal,
  ListChecks,
  Braces,
  Type,
  Hash,
  ToggleLeft,
  CalendarDays,
  Database,
  KeyRound,
  Link2,
  Maximize2,
  Play,
  RotateCcw,
  Table2,
} from 'lucide-react';
import { StudioEngine, type Reply } from './engine';
import { databases, type DatabaseId } from './databases';
import { explainError } from './model';
import { selectTable, teachingIdentifier } from './teachingSql';
import QueryEditor, { type EditorInsert } from './QueryEditor';
import QueryVisualiser, { ResultTable } from './QueryVisualiser';
import { usePreference } from './preferences';
import { applicationHints, type Challenge } from './challenges';

const sandboxQuery =
  "SELECT Title, Artist\nFROM tblMusic\nWHERE Genre = 'Pop';";
const typeIcons = {
  INTEGER: Hash,
  REAL: Hash,
  TEXT: Type,
  DATE: CalendarDays,
  BOOLEAN: ToggleLeft,
  BLOB: Braces,
};
const panes = ['Explorer', 'Editor', 'Results'] as const;
const validWidths = (value: unknown): value is number[] =>
  Array.isArray(value) &&
  value.length === 2 &&
  value.every((n) => typeof n === 'number' && n >= 18) &&
  value[0] + value[1] <= 74;

type Props = {
  initialDatabase?: DatabaseId;
  initialQuery?: string;
  challenge?: Challenge;
  previouslyAttempted?: boolean;
  onAttempt?: (complete: boolean) => void;
  onHint?: () => void;
};

export default function Workspace({
  initialDatabase = 'music',
  initialQuery,
  challenge,
  previouslyAttempted = false,
  onAttempt,
  onHint,
}: Props) {
  const [database, setDatabase] = useState(
    challenge?.database ?? initialDatabase,
  );
  const starter =
    challenge?.starter ??
    initialQuery ??
    (database === 'music' ? sandboxQuery : '');
  const [query, setQuery] = useState(starter);
  const [schema, setSchema] = useState<Reply['schema']>([]);
  const [reply, setReply] = useState<Reply>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const [ready, setReady] = useState(false);
  const [reset, setReset] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [passed, setPassed] = useState(false);
  const [hint, setHint] = useState(0);
  const [attempted, setAttempted] = useState(previouslyAttempted);
  const [solution, setSolution] = useState(false);
  const [visualised, setVisualised] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [panel, setPanel] = useState<(typeof panes)[number]>('Editor');
  const [expanded, setExpanded] = useState<'Editor' | 'Results'>();
  const [widths, setWidths] = usePreference(
    'sqlcraft.panel-widths.v2',
    [22, 38],
    validWidths,
  );
  const grid = useRef<HTMLDivElement>(null);
  const engine = useRef<StudioEngine>();
  const insert = useRef<EditorInsert | null>(null);
  const autocomplete = useMemo(
    () =>
      Object.fromEntries(
        schema.map((table) => [
          table.name,
          table.columns.map((column) => String(column[1])),
        ]),
      ),
    [schema],
  );

  useEffect(() => {
    const session = new StudioEngine();
    engine.current = session;
    let live = true;
    setReady(false);
    setBusy(true);
    setError('');
    setSchema([]);
    void session
      .run('open', { practice: database })
      .then((data) => {
        if (live) {
          setSchema(data.schema);
          setReady(true);
        }
      })
      .catch((e) => {
        if (live) setError(String(e.message ?? e));
      })
      .finally(() => {
        if (live) setBusy(false);
      });
    return () => {
      live = false;
      session.dispose();
      engine.current = undefined;
    };
  }, [database, reset]);

  function clearResults() {
    setReply(undefined);
    setVisualised('');
    setError('');
    setFeedback('');
    setPassed(false);
  }

  async function execute(sql = query, mark = false) {
    if (!ready || busy || !sql.trim() || !engine.current) return;
    const session = engine.current;
    setBusy(true);
    setPanel('Results');
    clearResults();
    try {
      const result = await session.run(mark ? 'mark' : 'retrieve', {
        sql,
        id: challenge?.id,
      });
      if (engine.current !== session) return;
      setReply(result);
      setHistory((previous) =>
        [sql, ...previous.filter((text) => text !== sql)].slice(0, 12),
      );
      if (mark) {
        setAttempted(true);
        const correct = !result.feedback;
        setPassed(correct);
        onAttempt?.(correct);
        setFeedback(
          result.feedback ??
            'Well done! Your query returned the expected result.',
        );
      }
    } catch (e) {
      if (engine.current !== session) return;
      setError(e instanceof Error ? e.message : String(e));
      if (mark) {
        setAttempted(true);
        onAttempt?.(false);
      }
    } finally {
      if (engine.current === session) setBusy(false);
    }
  }

  function resize(index: number, delta: number, start = widths) {
    const max = index === 0 ? start[0] + start[1] - 18 : 74 - start[0];
    const next = Math.min(max, Math.max(18, start[index] + delta));
    setWidths(
      index === 0 ? [next, start[0] + start[1] - next] : [start[0], next],
    );
  }

  function beginResize(event: PointerEvent<HTMLDivElement>, index: number) {
    const divider = event.currentTarget;
    const start = event.clientX;
    const pixels = grid.current?.clientWidth ?? 1;
    divider.setPointerCapture(event.pointerId);
    divider.onpointermove = (movement) =>
      resize(index, (100 * (movement.clientX - start)) / pixels, widths);
    divider.onlostpointercapture = () => {
      divider.onpointermove = null;
    };
  }

  function divider(index: number) {
    return (
      <div
        className="sql-divider"
        role="separator"
        tabIndex={0}
        aria-orientation="vertical"
        aria-label={
          index === 0 ? 'Resize database explorer' : 'Resize results viewer'
        }
        aria-valuemin={18}
        aria-valuemax={
          index === 0 ? widths[0] + widths[1] - 18 : 74 - widths[0]
        }
        aria-valuenow={Math.round(widths[index])}
        onPointerDown={(event) => beginResize(event, index)}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
          event.preventDefault();
          resize(index, event.key === 'ArrowLeft' ? -2 : 2);
        }}
      />
    );
  }

  return (
    <>
      {challenge && (
        <section className="sql-task">
          <h2>
            {challenge.id}. {challenge.title}
          </h2>
          <p>{challenge.output}</p>
          {hint > 0 && (
            <p>
              <strong>Hint {hint} of 3</strong>{' '}
              {hint === 1 ? (
                challenge.concept
              ) : hint === 2 ? (
                applicationHints[challenge.id - 1]
              ) : (
                <code>{challenge.partial}</code>
              )}
            </p>
          )}
          {attempted && (
            <button onClick={() => setSolution(!solution)}>
              {solution ? 'Hide worked solution' : 'Show worked solution'}
            </button>
          )}
          {solution && <pre>{challenge.solution}</pre>}
        </section>
      )}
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
        <section
          className="sql-pane"
          data-pane="Explorer"
          aria-label="Database explorer"
        >
          <h2>
            <Database
              size={16}
              className="sql-icon-accent"
              aria-hidden="true"
            />{' '}
            Database explorer
          </h2>
          <label>
            Practice database{' '}
            <select
              value={database}
              disabled={!!challenge || busy}
              onChange={(event) => {
                const id = event.target.value as DatabaseId;
                setDatabase(id);
                setQuery(id === 'music' ? sandboxQuery : '');
                clearResults();
              }}
            >
              {Object.entries(databases).map(([id, value]) => (
                <option key={id} value={id}>
                  {value.title}
                </option>
              ))}
            </select>
          </label>
          <p>{databases[database].description}</p>
          {!challenge && (
            <button
              disabled={busy}
              onClick={() => {
                clearResults();
                setReset((count) => count + 1);
              }}
            >
              <RotateCcw size={14} /> Reset practice database
            </button>
          )}
          <div className="sql-schema">
            {schema.map((table) => (
              <details open={schema.length === 1} key={table.name}>
                <summary>
                  <Table2
                    size={14}
                    className="sql-icon-accent"
                    aria-hidden="true"
                  />{' '}
                  {table.name}
                </summary>
                <p>
                  {table.records} records · {table.columns.length} fields
                </p>
                <button
                  disabled={busy}
                  onClick={() => {
                    const sql = selectTable(table.name);
                    setQuery(sql);
                    void execute(sql);
                  }}
                >
                  View table data
                </button>
                <ul>
                  {table.columns.map((column) => {
                    const name = String(column[1]);
                    const dataType = String(column[2]);
                    const TypeIcon =
                      typeIcons[dataType as keyof typeof typeIcons] ?? Braces;
                    return (
                      <li key={name}>
                        <button
                          onClick={() => {
                            setPanel('Editor');
                            requestAnimationFrame(() =>
                              insert.current?.(teachingIdentifier(name)),
                            );
                          }}
                        >
                          {column[5] ? (
                            <KeyRound
                              size={13}
                              role="img"
                              className="sql-icon-key"
                              aria-label="Primary key"
                            />
                          ) : null}
                          {table.foreignKeys.includes(name) ? (
                            <Link2
                              size={13}
                              role="img"
                              className="sql-icon-accent"
                              aria-label="Foreign key"
                            />
                          ) : null}
                          {name}
                        </button>
                        <small className="sql-icon-label">
                          <TypeIcon size={13} aria-hidden="true" /> {dataType}
                        </small>
                      </li>
                    );
                  })}
                </ul>
              </details>
            ))}
          </div>
          {!challenge && history.length > 0 && (
            <details>
              <summary>Query history</summary>
              {history.map((sql) => (
                <button
                  className="sql-history"
                  key={sql}
                  onClick={() => {
                    setQuery(sql);
                    setPanel('Editor');
                  }}
                >
                  {sql}
                </button>
              ))}
            </details>
          )}
        </section>
        {divider(0)}
        <section
          className="sql-pane sql-editor-pane"
          data-pane="Editor"
          aria-label="SQL editor"
        >
          <header>
            <h2>
              <Braces
                size={16}
                className="sql-icon-accent"
                aria-hidden="true"
              />{' '}
              SQL editor
            </h2>
            <button
              aria-label={expanded ? 'Restore panels' : 'Expand editor'}
              onClick={() => setExpanded(expanded ? undefined : 'Editor')}
            >
              <Maximize2 size={15} />
            </button>
          </header>
          <QueryEditor
            value={query}
            onChange={setQuery}
            onRun={() => void execute()}
            schema={autocomplete}
            insertRef={insert}
          />
          <div className="sql-tools">
            <button
              className="sql-primary"
              disabled={busy || !ready || !query.trim()}
              onClick={() => void execute()}
            >
              <Play size={14} /> Run SQL
            </button>
            <button onClick={() => setQuery('')}>Clear</button>
            <button onClick={() => setQuery(starter)}>Reset query</button>
            {challenge && (
              <button
                className="sql-primary"
                disabled={busy || !ready || !query.trim()}
                onClick={() => void execute(query, true)}
              >
                Check Answer
              </button>
            )}
            {challenge && (
              <button
                disabled={hint >= 3}
                onClick={() => {
                  setHint(hint + 1);
                  onHint?.();
                }}
              >
                <CircleHelp size={14} /> Hint
              </button>
            )}
          </div>
          <small>Ctrl+Enter to run</small>
        </section>
        {divider(1)}
        <section
          className="sql-pane"
          data-pane="Results"
          aria-label="Results viewer"
        >
          <header>
            <h2>
              <ListChecks
                size={16}
                className="sql-icon-accent"
                aria-hidden="true"
              />{' '}
              Results
            </h2>
            <button
              aria-label={expanded ? 'Restore panels' : 'Expand results'}
              onClick={() => setExpanded(expanded ? undefined : 'Results')}
            >
              <Maximize2 size={15} />
            </button>
          </header>
          <p
            role="status"
            className={reply ? 'sql-icon-label sql-success' : undefined}
          >
            {reply && <CircleCheck size={16} aria-hidden="true" />}
            {busy
              ? ready
                ? 'Running query…'
                : 'Loading practice database…'
              : error
                ? 'Query could not complete.'
                : reply
                  ? `Query ran · ${reply.results[0].values.length} records · ${reply.results[0].columns.length} fields · ${reply.elapsed?.toFixed(1)} ms`
                  : 'Run a SELECT query to see results.'}
          </p>
          {error && (
            <div role="alert" className="sql-error">
              <p className="sql-icon-label">
                <CircleAlert size={16} aria-hidden="true" />{' '}
                {explainError(error)}
              </p>
              <details>
                <summary>SQLite details</summary>
                {error}
              </details>
            </div>
          )}
          {feedback && (
            <p
              className={
                passed
                  ? 'sql-feedback sql-achievement'
                  : 'sql-feedback sql-icon-label'
              }
              role="status"
            >
              {passed ? (
                <Medal size={17} aria-hidden="true" />
              ) : (
                <CircleHelp size={16} aria-hidden="true" />
              )}
              {passed && <strong>Challenge complete.</strong>} {feedback}
            </p>
          )}
          {reply && <ResultTable result={reply.results[0]} />}
          {!challenge && (
            <button
              disabled={!ready || busy || !query.trim()}
              onClick={() => setVisualised(visualised ? '' : query)}
            >
              {visualised ? 'Close visualisation' : 'Visualise Query'}
            </button>
          )}
          {visualised && (
            <QueryVisualiser
              key={visualised}
              query={visualised}
              database={database}
            />
          )}
        </section>
      </div>
    </>
  );
}
