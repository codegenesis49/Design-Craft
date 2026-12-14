// Visual actions and ITCraft Script share one representation: visual actions
// are compiled to script, and the script is what runs. Code is converted back
// to visual actions only when the round trip reproduces the same program.
import {
  allControls,
  controlByUid,
  isLabel,
  newId,
  storable,
  type ActionKind,
  type Control,
  type Design,
  type EventName,
  type Screen,
  type ScriptEvent,
  type VisualAction,
} from './design';
import { parse, Int, type Expr, type Stmt } from './script';

export const ACTIONS: { kind: ActionKind; name: string; help: string }[] = [
  { kind: 'validate', name: 'Validate form', help: 'Run every validation and verification check. Stop if any fail.' },
  { kind: 'insert', name: 'Insert record', help: 'Add one record using the controls with Push bindings to the table.' },
  { kind: 'retrieve', name: 'Retrieve record', help: 'Find one record and fill the controls with Get bindings.' },
  { kind: 'update', name: 'Update record', help: 'Change the stored record using the Push bindings on this screen.' },
  { kind: 'set_variable', name: 'Set variable', help: 'Remember a value in the app session, for example the visitor ID.' },
  { kind: 'set_value', name: 'Set control value', help: 'Put a value into an input control.' },
  { kind: 'set_label', name: 'Set label text', help: 'Change the text of a label.' },
  { kind: 'message', name: 'Display message', help: 'Show a message to the user.' },
  { kind: 'navigate', name: 'Navigate to screen', help: 'Open another screen. Its on_load event runs.' },
  { kind: 'clear', name: 'Clear form', help: 'Empty every input on this screen.' },
];

export const EVENTS: Record<EventName, string> = {
  on_load: 'Runs when the screen opens in Preview.',
  on_click: 'Runs when the button is clicked.',
  on_submit: 'Runs when the form is submitted.',
  on_change: 'Runs when the value of the input changes.',
};

export function eventsFor(owner: Control | Screen): EventName[] {
  if (!('type' in owner)) return ['on_load'];
  if (owner.type === 'submit') return ['on_click', 'on_submit'];
  if (isLabel(owner)) return [];
  return ['on_change'];
}

const q = JSON.stringify;
const ref = (d: Design, uid?: string) => controlByUid(d, uid)?.control;
const prop = (c: Control) => (isLabel(c) ? 'text' : 'value');

/** Controls on a screen that write to a table. */
export function pushControls(screen: Screen, table?: string) {
  return screen.fields.filter(
    (f) =>
      storable(f) &&
      f.binding &&
      f.binding.table === table &&
      (f.binding.mode === 'push' || f.binding.mode === 'readwrite'),
  );
}
/** Controls on a screen that display fields of a table. */
export function getControls(screen: Screen, table?: string) {
  return screen.fields.filter(
    (f) =>
      f.binding &&
      f.binding.table === table &&
      (f.binding.mode === 'get' || f.binding.mode === 'readwrite'),
  );
}

function dict(entries: [string, string][], indent: string) {
  if (!entries.length) return '{}';
  return (
    '{\n' +
    entries.map(([k, v]) => `${indent}    ${q(k)}: ${v}`).join(',\n') +
    '\n' +
    indent +
    '}'
  );
}

function actionLines(
  a: VisualAction,
  d: Design,
  screen: Screen,
  indent: string,
): string[] {
  const i = indent;
  switch (a.kind) {
    case 'validate':
      return [
        `${i}if not form.validate():`,
        `${i}    fail("Correct the highlighted fields.")`,
      ];
    case 'insert': {
      const fields = pushControls(screen, a.table).map(
        (c) => [c.binding!.field, `${c.name}.value`] as [string, string],
      );
      const lines = [
        `${i}record_id = db.insert(${q(a.table ?? '')}, ${dict(fields, i)})`,
      ];
      if (a.sessionKey)
        lines.push(`${i}session.set(${q(a.sessionKey)}, record_id)`);
      return lines;
    }
    case 'retrieve': {
      const lookup =
        a.keyField && a.sessionKey
          ? `db.find_one(${q(a.table ?? '')}, {${q(a.keyField)}: session.get(${q(a.sessionKey)})})`
          : `db.find_last(${q(a.table ?? '')})`;
      return [
        `${i}record = ${lookup}`,
        `${i}if record is None:`,
        `${i}    fail("No matching record was found.")`,
        ...getControls(screen, a.table).map(
          (c) => `${i}${c.name}.${prop(c)} = record[${q(c.binding!.field)}]`,
        ),
      ];
    }
    case 'update': {
      const fields = pushControls(screen, a.table).map(
        (c) => [c.binding!.field, `${c.name}.value`] as [string, string],
      );
      return [
        `${i}db.update(${q(a.table ?? '')}, {${q(a.keyField ?? '')}: session.get(${q(a.sessionKey ?? '')})}, ${dict(fields, i)})`,
      ];
    }
    case 'set_variable': {
      const source = ref(d, a.control);
      return [
        `${i}session.set(${q(a.sessionKey ?? '')}, ${source ? `${source.name}.${prop(source)}` : q(a.text ?? '')})`,
      ];
    }
    case 'set_value':
    case 'set_label': {
      const target = ref(d, a.control);
      return target
        ? [`${i}${target.name}.${prop(target)} = ${q(a.text ?? '')}`]
        : [`${i}fail("Choose a control for this action.")`];
    }
    case 'message':
      return [`${i}message(${q(a.text ?? '')})`];
    case 'navigate': {
      const target = d.screens.find((s) => s.id === a.screen);
      return target
        ? [`${i}navigate(${q(target.name)})`]
        : [`${i}fail("Choose a destination screen.")`];
    }
    case 'clear':
      return [`${i}form.clear()`];
  }
}

export function generateCode(
  event: EventName,
  actions: VisualAction[],
  d: Design,
  screen: Screen,
) {
  const body = actions.flatMap((a) => actionLines(a, d, screen, '    '));
  return `def ${event}():\n` + (body.length ? body.join('\n') : '    pass') + '\n';
}

export function eventCode(
  event: EventName,
  e: ScriptEvent | undefined,
  d: Design,
  screen: Screen,
) {
  if (!e) return generateCode(event, [], d, screen);
  return e.mode === 'code' && e.code != null
    ? e.code
    : generateCode(event, e.actions, d, screen);
}

// ------------------------------------------------- code -> visual actions
const lit = (e: Expr | undefined) =>
  e?.k === 'lit' && typeof e.v === 'string' ? e.v : undefined;
const isCall = (e: Expr, obj: string | null, name: string) =>
  e.k === 'call' &&
  (obj === null
    ? e.fn.k === 'name' && e.fn.id === name
    : e.fn.k === 'attr' &&
      e.fn.name === name &&
      e.fn.obj.k === 'name' &&
      e.fn.obj.id === obj);
const args = (e: Expr) => (e.k === 'call' ? e.args : []);
const sessionGet = (e: Expr | undefined) =>
  e && isCall(e, 'session', 'get') ? lit(args(e)[0]) : undefined;

function control(d: Design, e: Expr): Control | undefined {
  if (e.k !== 'attr' || e.obj.k !== 'name') return;
  const id = e.obj.id;
  const c = allControls(d).find((x) => x.control.name === id)?.control;
  return c && e.name === prop(c) ? c : undefined;
}

function parseActions(
  body: Stmt[],
  d: Design,
): VisualAction[] | undefined {
  const out: VisualAction[] = [];
  const id = newId;
  for (let i = 0; i < body.length; i++) {
    const s = body[i];
    if (s.k === 'if' && s.branches.length === 1 && !s.other) {
      const [test, inner] = s.branches[0];
      if (
        test.k === 'unary' &&
        test.op === 'not' &&
        isCall(test.arg, 'form', 'validate') &&
        inner.length === 1
      ) {
        out.push({ id: id(), kind: 'validate' });
        continue;
      }
      return;
    }
    if (s.k === 'assign' && s.target.k === 'name' && s.value.k === 'call') {
      const v = s.value;
      if (s.target.id === 'record_id' && isCall(v, 'db', 'insert')) {
        const next = body[i + 1];
        let sessionKey: string | undefined;
        if (
          next?.k === 'expr' &&
          isCall(next.e, 'session', 'set') &&
          args(next.e)[1]?.k === 'name' &&
          (args(next.e)[1] as { id: string }).id === 'record_id'
        ) {
          sessionKey = lit(args(next.e)[0]);
          i++;
        }
        out.push({ id: id(), kind: 'insert', table: lit(v.args[0]), sessionKey });
        continue;
      }
      if (
        s.target.id === 'record' &&
        (isCall(v, 'db', 'find_one') || isCall(v, 'db', 'find_last'))
      ) {
        const where = v.args[1];
        let keyField: string | undefined;
        let sessionKey: string | undefined;
        if (where?.k === 'dict' && where.items.length === 1) {
          keyField = lit(where.items[0][0]);
          sessionKey = sessionGet(where.items[0][1]);
        }
        // Skip the generated None check and the Get-binding assignments.
        i++;
        while (
          i + 1 < body.length &&
          body[i + 1].k === 'assign' &&
          (body[i + 1] as { value: Expr }).value.k === 'index'
        )
          i++;
        out.push({ id: id(), kind: 'retrieve', table: lit(v.args[0]), keyField, sessionKey });
        continue;
      }
      return;
    }
    if (s.k === 'assign' && s.target.k === 'attr') {
      const c = control(d, s.target);
      const text = lit(s.value);
      if (!c || text === undefined) return;
      out.push({ id: id(), kind: isLabel(c) ? 'set_label' : 'set_value', control: c.uid, text });
      continue;
    }
    if (s.k === 'expr') {
      const e = s.e;
      if (isCall(e, null, 'message')) {
        out.push({ id: id(), kind: 'message', text: lit(args(e)[0]) ?? '' });
        continue;
      }
      if (isCall(e, null, 'navigate')) {
        const name = lit(args(e)[0]);
        const screen = d.screens.find((x) => x.name === name);
        if (!screen) return;
        out.push({ id: id(), kind: 'navigate', screen: screen.id });
        continue;
      }
      if (isCall(e, 'form', 'clear')) {
        out.push({ id: id(), kind: 'clear' });
        continue;
      }
      if (isCall(e, 'session', 'set')) {
        const [k, v] = args(e);
        const c = v && control(d, v);
        out.push({
          id: id(),
          kind: 'set_variable',
          sessionKey: lit(k),
          ...(c ? { control: c.uid } : { text: lit(v) ?? '' }),
        });
        continue;
      }
      if (isCall(e, 'db', 'update')) {
        const where = args(e)[1];
        if (where?.k !== 'dict' || where.items.length !== 1) return;
        out.push({
          id: id(),
          kind: 'update',
          table: lit(args(e)[0]),
          keyField: lit(where.items[0][0]),
          sessionKey: sessionGet(where.items[0][1]),
        });
        continue;
      }
    }
    if (s.k === 'pass') continue;
    return;
  }
  return out;
}

const squash = (code: string) =>
  code
    .split('\n')
    .map((l) => l.replace(/#.*$/, '').trimEnd())
    .filter((l) => l.trim())
    .join('\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*([(){}[\],:])\s*/g, '$1');

/**
 * Try to show code as visual actions. Returns undefined when the code cannot
 * be represented exactly, so nothing is ever silently discarded.
 */
export function codeToActions(
  code: string,
  event: EventName,
  d: Design,
  screen: Screen,
): VisualAction[] | undefined {
  let program: Stmt[];
  try {
    program = parse(code);
  } catch {
    return;
  }
  if (program.length !== 1 || program[0].k !== 'def' || program[0].name !== event)
    return;
  const actions = parseActions(program[0].body, d);
  if (!actions) return;
  return squash(generateCode(event, actions, d, screen)) === squash(code)
    ? actions
    : undefined;
}

export function describe(a: VisualAction, d: Design): string {
  const c = ref(d, a.control);
  switch (a.kind) {
    case 'validate':
      return 'Check every validation rule. Stop if one fails.';
    case 'insert':
      return `Add a record to ${a.table || '(choose table)'}` +
        (a.sessionKey ? ` · save ID as ${a.sessionKey}` : '');
    case 'retrieve':
      return a.keyField
        ? `Find ${a.table || '(table)'} where ${a.keyField} = session ${a.sessionKey || '(key)'}`
        : `Load the most recent ${a.table || '(table)'} record`;
    case 'update':
      return `Update ${a.table || '(table)'} where ${a.keyField || '(field)'} = session ${a.sessionKey || '(key)'}`;
    case 'set_variable':
      return `session ${a.sessionKey || '(name)'} ← ${c ? c.name + '.' + prop(c) : q(a.text ?? '')}`;
    case 'set_value':
    case 'set_label':
      return `${c ? c.name + '.' + prop(c) : '(control)'} ← ${q(a.text ?? '')}`;
    case 'message':
      return q(a.text ?? '');
    case 'navigate':
      return 'Open ' + (d.screens.find((s) => s.id === a.screen)?.name ?? '(choose screen)');
    case 'clear':
      return 'Empty every input on this screen';
  }
}

export { Int };
