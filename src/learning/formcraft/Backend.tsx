import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CircleAlert,
  Database,
  FileCode2,
  GripVertical,
  ListOrdered,
  MessageSquare,
  MousePointerClick,
  Navigation,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Save,
  Search,
  Smartphone,
  SquarePen,
  Trash2,
  Type,
  Variable,
  Eraser,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import {
  allControls,
  controlByUid,
  isInput,
  isLabel,
  newId,
  type ActionKind,
  type Control,
  type Design,
  type EventName,
  type Screen,
  type ScriptEvent,
  type VisualAction,
} from './design';
import {
  ACTIONS,
  EVENTS,
  codeToActions,
  describe,
  eventCode,
  eventsFor,
  generateCode,
  getControls,
  pushControls,
} from './actions';
import { parse } from './script';
import { checkScript, runEvent, type LogLine } from './runtime';
import { learnerDatabase, type Catalog } from './database';
import { ScriptEditor } from './ScriptEditor';

const ICONS: Record<ActionKind, typeof Play> = {
  validate: ShieldCheck,
  insert: Plus,
  retrieve: Search,
  update: SquarePen,
  set_variable: Variable,
  set_value: Type,
  set_label: Type,
  message: MessageSquare,
  navigate: Navigation,
  clear: Eraser,
};

export const DOCS: [string, string][] = [
  ['form.validate()', 'Runs every validation and verification check on this screen. Returns True if all pass and shows the error messages.'],
  ['form.clear()', 'Empties every input on this screen.'],
  ['db.insert(table, values)', 'Adds one record. values is a dictionary of field names. Returns the generated primary key, for example the new VisitorID.'],
  ['db.find_one(table, where)', 'Returns the first record matching every field in where, or None if there is no match.'],
  ['db.find_last(table)', 'Returns the most recently added record, or None.'],
  ['db.find_all(table, where)', 'Returns a list of matching records (up to 200). where is optional.'],
  ['db.update(table, where, values)', 'Changes the matching records and returns how many changed.'],
  ['session.set(name, value)', 'Remembers a value while the app preview is running, for example the visitor ID.'],
  ['session.get(name)', 'Reads a remembered value, or None.'],
  ['navigate(screen)', 'Opens another screen by its name and runs its on_load event. The current event ends.'],
  ['message(text)', 'Shows a message to the user.'],
  ['fail(text)', 'Stops the event with an error message. Later actions do not run.'],
  ['print(value)', 'Writes to the console.'],
  ['str(x), int(x), float(x)', 'Convert between text and numbers. int("abc") is an error.'],
  ['len(x), round(x, places)', 'Length of text, a list or a dictionary; rounding.'],
  ['control.value / label.text', 'Read or change an input value or label text, for example txtFirstName.value.'],
];

type Owner = { screen: Screen; control?: Control };

export function Backend({
  work,
  save,
  store,
  catalog,
  refresh,
  database,
  initial,
}: {
  work: { form?: Design };
  save: (patch: { form: Design }) => void;
  store: string;
  catalog?: Catalog;
  refresh: () => void;
  database: string;
  initial?: { owner?: string; event?: string };
}) {
  const design = work.form;
  const [ownerId, setOwner] = useState(
    initial?.owner ?? design?.screens[0]?.fields.find((f) => f.type === 'submit')?.uid ?? design?.screens[0]?.id ?? '',
  );
  const owner: Owner | undefined = useMemo(() => {
    const screen = design?.screens.find((s) => s.id === ownerId);
    if (screen) return { screen };
    const found = controlByUid(design, ownerId);
    return found ? { screen: found.screen, control: found.control } : undefined;
  }, [design, ownerId]);
  const available = owner ? eventsFor(owner.control ?? owner.screen) : [];
  const [eventName, setEvent] = useState<EventName>(
    (initial?.event as EventName) ?? available[0] ?? 'on_load',
  );
  const event = available.includes(eventName) ? eventName : available[0];
  const [view, setView] = useState<'visual' | 'code'>('visual');
  const [log, setLog] = useState<LogLine[]>([]);
  const [consoleOpen, setConsole] = useState(true);
  const [editing, setEditing] = useState<string>();
  const [notice, setNotice] = useState('');
  const [pass, setPass] = useState(true);
  const [values, setValues] = useState<Record<string, string>>({});
  const insert = useRef<((t: string) => void) | null>(null);
  const dragged = useRef<number>();

  const target = owner?.control ?? owner?.screen;
  const current: ScriptEvent | undefined = event ? target?.events?.[event] : undefined;
  const code = owner && event ? eventCode(event, current, design!, owner.screen) : '';
  const mode = current?.mode ?? 'visual';
  useEffect(() => {
    setView(mode === 'code' ? 'code' : 'visual');
    setEditing(undefined);
    setNotice('');
  }, [ownerId, event]);

  const problems = useMemo(() => {
    if (!owner || !code) return [] as string[];
    try {
      parse(code);
    } catch (e) {
      return [(e as Error).message];
    }
    return checkScript(code, design!, owner.screen.id);
  }, [code, owner, design]);

  if (!design || !owner || !target)
    return (
      <div className="backend empty">
        <h1>Backend</h1>
        <p>Add a screen and a button in the Studio first.</p>
      </div>
    );

  function update(next: ScriptEvent | undefined) {
    const d = structuredClone(design!);
    const found = owner!.control
      ? controlByUid(d, owner!.control.uid)?.control
      : d.screens.find((s) => s.id === owner!.screen.id);
    if (!found || !event) return;
    found.events = { ...found.events, [event]: next };
    if (!next) delete found.events[event];
    save({ form: d });
  }
  const actions = mode === 'visual' ? (current?.actions ?? []) : [];
  const setActions = (list: VisualAction[]) =>
    update({ mode: 'visual', actions: list });
  function move(from: number, to: number) {
    if (to < 0 || to >= actions.length) return;
    const list = [...actions];
    list.splice(to, 0, list.splice(from, 1)[0]);
    setActions(list);
  }
  function switchView(next: 'visual' | 'code') {
    setNotice('');
    if (next === 'code') return setView('code');
    if (mode === 'visual') return setView('visual');
    const parsed = codeToActions(code, event!, design!, owner!.screen);
    if (parsed) {
      update({ mode: 'visual', actions: parsed });
      setView('visual');
    } else
      setNotice(
        'This code uses statements that cannot be shown as visual actions. Your code has been kept. Keep editing in the Code Editor, or reset it to the last visual actions.',
      );
  }
  async function test() {
    setConsole(true);
    setLog([{ level: 'info', text: 'Test run started. It uses a copy of ' + (database || 'no database') + ': nothing is saved.' }]);
    const screenValues: Record<string, unknown> = {};
    for (const f of owner!.screen.fields)
      if (isInput(f)) screenValues[f.uid] = values[f.uid] ?? '';
    const session = new Map<string, unknown>([['visitor_id', 1], ['record_id', 1]]);
    const result = await runEvent({
      design: design!,
      screenId: owner!.screen.id,
      owner: owner!.control?.uid ?? owner!.screen.id,
      event: event!,
      values: screenValues,
      validity: { ok: pass, errors: pass ? [] : ['Simulated validation failure'] },
      session,
      db: database ? learnerDatabase(store, database, true) : null,
    });
    const extra: LogLine[] = [];
    for (const [uid, v] of Object.entries(result.set))
      extra.push({ level: 'info', text: `${controlByUid(design, uid)?.control.name} ← ${String(v)}` });
    if (result.navigate)
      extra.push({ level: 'info', text: 'Would open ' + design!.screens.find((s) => s.id === result.navigate)?.name });
    setLog((l) => [...l, ...result.log, ...extra, { level: result.ok ? 'success' : 'error', text: result.ok ? 'Test run finished.' : 'Test run stopped.' }]);
  }

  const schema = catalog?.find((d) => d.name === database)?.tables ?? [];
  const tables = schema.map((t) => t.name);
  const screenControls = owner.screen.fields;

  return (
    <div className="backend">
      <aside className="backend-nav" aria-label="Screens, components and events">
        <h2>Screens</h2>
        {design.screens.map((s) => (
          <div key={s.id} className="backend-screen">
            <button aria-pressed={ownerId === s.id} onClick={() => setOwner(s.id)}>
              <Smartphone size={15} /> {s.name}
              {s.events?.on_load && <small>on_load</small>}
            </button>
            <ul>
              {s.fields
                .filter((f) => !isLabel(f))
                .map((f) => (
                  <li key={f.uid}>
                    <button aria-pressed={ownerId === f.uid} onClick={() => setOwner(f.uid)}>
                      {f.type === 'submit' ? <MousePointerClick size={14} /> : <Type size={14} />}
                      <code>{f.name}</code>
                      {Object.keys(f.events ?? {}).length > 0 && <small>●</small>}
                    </button>
                  </li>
                ))}
            </ul>
          </div>
        ))}
        <h2>Events</h2>
        {available.length ? (
          available.map((name) => (
            <button key={name} className="event-pick" aria-pressed={name === event} onClick={() => setEvent(name)}>
              <code>{name}()</code>
              <small>{EVENTS[name]}</small>
            </button>
          ))
        ) : (
          <p className="hint">Labels have no events.</p>
        )}
      </aside>

      <section className="backend-main" aria-label="Event editor">
        <header>
          <div>
            <div className="overline">{owner.screen.name}</div>
            <h1>
              <code>{owner.control ? owner.control.name : owner.screen.name}</code> · <code>{event}()</code>
            </h1>
          </div>
          <div className="segments" role="group" aria-label="Editor mode">
            <button aria-pressed={view === 'visual'} onClick={() => switchView('visual')}>
              <ListOrdered size={15} /> Visual Actions
            </button>
            <button aria-pressed={view === 'code'} onClick={() => switchView('code')}>
              <FileCode2 size={15} /> Code Editor
            </button>
          </div>
        </header>
        {notice && (
          <div className="backend-notice" role="alert">
            <CircleAlert size={16} /> {notice}
            {mode === 'code' && (
              <button
                onClick={() =>
                  confirm('Replace your code with the last visual actions? Your code will be lost.') &&
                  (update({ mode: 'visual', actions: current?.actions ?? [] }), setView('visual'), setNotice(''))
                }
              >
                <RotateCcw size={14} /> Reset to visual actions
              </button>
            )}
          </div>
        )}
        {view === 'visual' ? (
          mode === 'code' ? (
            <div className="backend-notice">
              <FileCode2 size={16} /> This event is written in code. Open the Code Editor to change it.
            </div>
          ) : (
            <>
              <ol className="action-list">
                {actions.map((a, i) => {
                  const Icon = ICONS[a.kind];
                  return (
                    <li
                      key={a.id}
                      draggable
                      onDragStart={() => (dragged.current = i)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => dragged.current !== undefined && move(dragged.current, i)}
                    >
                      <div className="action-row">
                        <GripVertical size={16} className="handle" aria-hidden="true" />
                        <span className="step">{i + 1}</span>
                        <Icon size={16} aria-hidden="true" />
                        <strong>{ACTIONS.find((x) => x.kind === a.kind)?.name}</strong>
                        <span className="summary">{describe(a, design)}</span>
                        <button className="icon-btn" aria-label="Move up" onClick={() => move(i, i - 1)}><ArrowUp size={14} /></button>
                        <button className="icon-btn" aria-label="Move down" onClick={() => move(i, i + 1)}><ArrowDown size={14} /></button>
                        <button className="icon-btn" aria-label={'Edit ' + a.kind} onClick={() => setEditing(editing === a.id ? undefined : a.id)}><Pencil size={14} /></button>
                        <button className="icon-btn" aria-label={'Remove ' + a.kind} onClick={() => setActions(actions.filter((x) => x.id !== a.id))}><Trash2 size={14} /></button>
                      </div>
                      {editing === a.id && (
                        <ActionForm
                          action={a}
                          design={design}
                          screen={owner.screen}
                          tables={tables}
                          schema={schema}
                          onChange={(next) => setActions(actions.map((x) => (x.id === a.id ? next : x)))}
                        />
                      )}
                    </li>
                  );
                })}
              </ol>
              {!actions.length && <p className="hint">No actions yet. Add the first action below.</p>}
              <label className="add-action">
                <Plus size={15} /> Add action
                <select
                  value=""
                  onChange={(e) => {
                    const kind = e.target.value as ActionKind;
                    if (!kind) return;
                    const fresh: VisualAction = {
                      id: newId(),
                      kind,
                      ...(['insert', 'retrieve', 'update'].includes(kind) ? { table: tables[0] ?? '' } : {}),
                      ...(kind === 'insert' ? { sessionKey: 'record_id' } : {}),
                    };
                    setActions([...actions, fresh]);
                    setEditing(fresh.id);
                  }}
                >
                  <option value="">Choose an action…</option>
                  {ACTIONS.map((x) => (
                    <option key={x.kind} value={x.kind}>{x.name}</option>
                  ))}
                </select>
              </label>
              <details className="code-preview" open>
                <summary>Generated code</summary>
                <pre>{generateCode(event!, actions, design, owner.screen)}</pre>
              </details>
            </>
          )
        ) : (
          <div className="code-area">
            <ScriptEditor
              key={ownerId + event}
              value={code}
              label={'Code for ' + event}
              insert={insert}
              onChange={(text) => update({ mode: 'code', actions: current?.actions ?? [], code: text })}
            />
          </div>
        )}
        <div className="backend-run">
          <span className={problems.length ? 'syntax bad' : 'syntax ok'} role="status">
            {problems.length ? <CircleAlert size={15} /> : <CheckCircle2 size={15} />}
            {problems.length ? problems[0] : 'Syntax checked: no errors'}
          </span>
          <label className="s-check">
            <input type="checkbox" checked={pass} onChange={(e) => setPass(e.target.checked)} /> Validation passes in this test
          </label>
          <button className="primary" onClick={test} disabled={!!problems.length}>
            <Play size={15} /> Test event
          </button>
        </div>
        {owner.screen.fields.some(isInput) && (
          <details className="test-values">
            <summary>Test values for this screen</summary>
            {owner.screen.fields.filter(isInput).map((f) => (
              <label key={f.uid}>
                <code>{f.name}.value</code>
                <input value={values[f.uid] ?? ''} onChange={(e) => setValues({ ...values, [f.uid]: e.target.value })} />
              </label>
            ))}
          </details>
        )}
        <section className={'backend-console' + (consoleOpen ? ' open' : '')} aria-label="Console">
          <button className="console-head" aria-expanded={consoleOpen} onClick={() => setConsole(!consoleOpen)}>
            Console {consoleOpen ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
            {log.length > 0 && (
              <span onClick={(e) => (e.stopPropagation(), setLog([]))} role="button" aria-label="Clear console" tabIndex={0}>Clear</span>
            )}
          </button>
          {consoleOpen && (
            <div className="console-lines" role="log">
              {log.length ? log.map((l, i) => <p key={i} className={'line ' + l.level}>{l.text}</p>) : <p className="line info">Run a test to see what the event does.</p>}
            </div>
          )}
        </section>
      </section>

      <aside className="backend-help" aria-label="Reference">
        <h2>Control identifiers</h2>
        <ul className="identifiers">
          {screenControls.map((f) => {
            const text = `${f.name}.${isLabel(f) || f.type === 'submit' ? 'text' : 'value'}`;
            return (
              <li key={f.uid}>
                <button onClick={() => (view === 'code' ? insert.current?.(text) : navigator.clipboard?.writeText(text))} title={view === 'code' ? 'Insert into code' : 'Copy'}>
                  <code>{text}</code>
                </button>
                {f.binding && <small>{f.binding.mode} {f.binding.table}.{f.binding.field}</small>}
              </li>
            );
          })}
        </ul>
        {allControls(design).some((x) => x.screen.id !== owner.screen.id) && (
          <p className="hint">Controls on other screens are not available here. Pass values between screens with session.set() and session.get().</p>
        )}
        <h2>
          <Database size={15} /> {database || 'No database selected'}
          <button className="icon-btn" aria-label="Refresh schema" onClick={refresh}><RefreshCw size={14} /></button>
        </h2>
        {schema.map((t) => (
          <details key={t.name} open={schema.length < 3}>
            <summary><code>{t.name}</code></summary>
            <ul className="schema">
              {t.columns.map((c) => (
                <li key={c.name}>
                  <code>{c.name}</code> <small>{c.type || 'TEXT'}{c.pk ? ' · primary key' : ''}{c.notnull ? ' · required' : ''}</small>
                </li>
              ))}
            </ul>
          </details>
        ))}
        <h2>Functions</h2>
        <dl className="docs">
          {DOCS.map(([name, text]) => (
            <div key={name}>
              <dt><code>{name}</code></dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
        <p className="hint">
          ITCraft Script is a small Python-style language for this lab. It supports variables, text, whole and real numbers, True/False, dictionaries, comparisons and if/elif/else. Loops, imports and other Python features are not available.
        </p>
      </aside>
    </div>
  );
}

function ActionForm({
  action,
  design,
  screen,
  tables,
  schema,
  onChange,
}: {
  action: VisualAction;
  design: Design;
  screen: Screen;
  tables: string[];
  schema: { name: string; columns: { name: string; pk: boolean }[] }[];
  onChange: (a: VisualAction) => void;
}) {
  const set = (patch: Partial<VisualAction>) => onChange({ ...action, ...patch });
  const fields = schema.find((t) => t.name === action.table)?.columns ?? [];
  const tableSelect = (
    <label>
      Table
      <select value={action.table ?? ''} onChange={(e) => set({ table: e.target.value })}>
        <option value="">Choose table</option>
        {tables.map((t) => <option key={t}>{t}</option>)}
      </select>
    </label>
  );
  const sessionInput = (label: string) => (
    <label>
      {label}
      <input value={action.sessionKey ?? ''} placeholder="visitor_id" onChange={(e) => set({ sessionKey: e.target.value.replace(/[^A-Za-z0-9_]/g, '') })} />
    </label>
  );
  const controlSelect = (filter: (c: Control) => boolean, label: string) => (
    <label>
      {label}
      <select value={action.control ?? ''} onChange={(e) => set({ control: e.target.value || undefined })}>
        <option value="">Choose control</option>
        {screen.fields.filter(filter).map((c) => <option key={c.uid} value={c.uid}>{c.name}</option>)}
      </select>
    </label>
  );
  const textInput = (label: string) => (
    <label>
      {label}
      <input value={action.text ?? ''} onChange={(e) => set({ text: e.target.value })} />
    </label>
  );
  let body;
  switch (action.kind) {
    case 'insert':
      body = (
        <>
          {tableSelect}
          {sessionInput('Save the new ID in session as')}
          <p className="hint">
            Writes {pushControls(screen, action.table).map((c) => c.name).join(', ') || 'no controls yet. Add Push bindings in the Studio.'}
          </p>
        </>
      );
      break;
    case 'retrieve':
    case 'update':
      body = (
        <>
          {tableSelect}
          <label>
            Find the record where
            <select value={action.keyField ?? ''} onChange={(e) => set({ keyField: e.target.value || undefined })}>
              <option value="">{action.kind === 'retrieve' ? 'Most recent record' : 'Choose field'}</option>
              {fields.map((c) => <option key={c.name} value={c.name}>{c.name}{c.pk ? ' (primary key)' : ''}</option>)}
            </select>
          </label>
          {action.keyField && sessionInput('equals the session value')}
          <p className="hint">
            {action.kind === 'retrieve'
              ? 'Fills ' + (getControls(screen, action.table).map((c) => c.name).join(', ') || 'no controls yet. Add Get bindings in the Studio.')
              : 'Writes ' + (pushControls(screen, action.table).map((c) => c.name).join(', ') || 'no controls yet.')}
          </p>
        </>
      );
      break;
    case 'set_variable':
      body = (
        <>
          {sessionInput('Session name')}
          {controlSelect((c) => c.type !== 'submit', 'Value from control (optional)')}
          {!action.control && textInput('Or fixed text')}
        </>
      );
      break;
    case 'set_value':
      body = (<>{controlSelect((c) => isInput(c), 'Control')}{textInput('Value')}</>);
      break;
    case 'set_label':
      body = (<>{controlSelect((c) => isLabel(c), 'Label')}{textInput('Text')}</>);
      break;
    case 'message':
      body = textInput('Message');
      break;
    case 'navigate':
      body = (
        <label>
          Screen
          <select value={action.screen ?? ''} onChange={(e) => set({ screen: e.target.value })}>
            <option value="">Choose screen</option>
            {design.screens.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
      );
      break;
    default:
      body = <p className="hint">{ACTIONS.find((x) => x.kind === action.kind)?.help}</p>;
  }
  return (
    <div className="action-form">
      {body}
      <small>
        <Save size={12} /> Saved automatically
      </small>
    </div>
  );
}
