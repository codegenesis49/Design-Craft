// FormCraft design model shared by the Studio frame, Connections, Backend
// and the runtime. Controls carry a stable internal uid (never shown as the
// programming name) and a learner-visible identifier such as txtFirstName.
// Bindings and events always refer to uids, so renaming never breaks them.

export type BindingMode = 'push' | 'get' | 'readwrite';
export type Binding = {
  mode: BindingMode;
  database: string;
  table: string;
  field: string;
};
export type EventName = 'on_load' | 'on_click' | 'on_submit' | 'on_change';
export type ActionKind =
  | 'validate'
  | 'insert'
  | 'retrieve'
  | 'update'
  | 'set_variable'
  | 'set_value'
  | 'set_label'
  | 'message'
  | 'navigate'
  | 'clear';
export type VisualAction = {
  id: string;
  kind: ActionKind;
  table?: string;
  /** Primary key or filter field for retrieve/update. */
  keyField?: string;
  /** Session key holding the record id. */
  sessionKey?: string;
  /** Target control uid for set_value/set_label, or source for set_variable. */
  control?: string;
  /** Literal text for messages, labels, values and variables. */
  text?: string;
  /** Destination screen id for navigate. */
  screen?: string;
};
export type ScriptEvent = {
  mode: 'visual' | 'code';
  actions: VisualAction[];
  code?: string;
};
export type Control = {
  id: string;
  uid: string;
  name: string;
  nameAuto?: boolean;
  type: string;
  label: string;
  dataType: string | null;
  verification?: string;
  verificationTargetId?: string;
  binding?: Binding;
  events?: Partial<Record<EventName, ScriptEvent>>;
  actions?: { kind: string; target?: string }[];
  [key: string]: unknown;
};
export type Screen = {
  id: string;
  name: string;
  fields: Control[];
  events?: Partial<Record<EventName, ScriptEvent>>;
  device?: unknown;
};
export type Design = {
  screens: Screen[];
  current: string;
  counters: Record<string, number>;
};

export const PREFIX: Record<string, string> = {
  label: 'lbl',
  submit: 'btn',
  select: 'cbo',
  checkbox: 'chk',
  confirm: 'chk',
  radio: 'opt',
  date: 'dtp',
};
export const RESERVED = new Set([
  'def', 'if', 'elif', 'else', 'and', 'or', 'not', 'is', 'in', 'None', 'True',
  'False', 'pass', 'return', 'import', 'from', 'while', 'for', 'class',
  'lambda', 'form', 'db', 'session', 'navigate', 'message', 'print', 'fail',
  'str', 'int', 'float', 'len', 'round', 'record', 'record_id',
]);
export const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]{0,39}$/;

export const isInput = (c: Pick<Control, 'type'>) =>
  !['label', 'submit'].includes(c.type);
export const isButton = (c: Pick<Control, 'type'>) => c.type === 'submit';
export const isLabel = (c: Pick<Control, 'type'>) => c.type === 'label';

/** Values that must never be stored: passwords, confirmations, verification copies. */
export function storable(c: Control) {
  return (
    isInput(c) &&
    !['password', 'confirm'].includes(c.type) &&
    c.verification !== 'doubleEntryLinked' &&
    !/pass(word|code)|confirm|repeat|verify|pin/i.test(c.label)
  );
}

export function suggestName(c: Pick<Control, 'type' | 'label'>) {
  const prefix = PREFIX[c.type] ?? 'txt';
  const words = String(c.label ?? '')
    .replace(/[^A-Za-z0-9 ]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .filter((w) => !/^(new|field|box|text|label)$/i.test(w))
    .slice(0, 4)
    .map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase());
  const body = words.join('').replace(/^[0-9]+/, '');
  return prefix + (body || 'Control');
}

export function identifierProblem(name: string, others: string[]) {
  if (!IDENTIFIER.test(name))
    return 'Use letters, digits and underscores, starting with a letter (40 characters maximum).';
  if (RESERVED.has(name)) return `"${name}" is a reserved word.`;
  if (others.some((o) => o.toLowerCase() === name.toLowerCase()))
    return `Another control is already called ${name}.`;
  return '';
}

export function uniqueName(base: string, taken: Set<string>) {
  const lower = new Set([...taken].map((t) => t.toLowerCase()));
  let name = base;
  for (let i = 2; lower.has(name.toLowerCase()) || RESERVED.has(name); i++)
    name = base + i;
  return name;
}

export const allControls = (d?: Design) =>
  d?.screens.flatMap((s) => s.fields.map((f) => ({ screen: s, control: f }))) ??
  [];

const uuid = () =>
  globalThis.crypto?.randomUUID?.() ??
  'id-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
export const newId = uuid;

const legacyKinds: Record<string, VisualAction['kind']> = {
  'Validate form': 'validate',
  'Insert database record': 'insert',
  'Retrieve record': 'retrieve',
  'Navigate to screen': 'navigate',
  'Display message': 'message',
  'Clear form': 'clear',
};

/**
 * Bring any saved design up to the current model without losing data:
 * uids, unique identifiers, events converted from the older button action
 * list and bindings converted from the older one-table form mapping.
 */
export function normaliseDesign(
  design: Design,
  legacyMapping?: {
    database: string;
    table: string;
    columns: Record<string, string>;
    screen: string;
  },
): Design {
  const d: Design = structuredClone(design);
  const seenUid = new Set<string>();
  const seenId = new Set<string>();
  const names = new Set<string>();
  for (const screen of d.screens) {
    for (const f of screen.fields) {
      if (!f.uid || seenUid.has(f.uid)) f.uid = uuid();
      seenUid.add(f.uid);
      if (seenId.has(f.id)) f.id = f.id + '_' + f.uid.slice(0, 4);
      seenId.add(f.id);
      if (!f.name || identifierProblem(f.name, [...names])) {
        f.name = uniqueName(suggestName(f), names);
        f.nameAuto = true;
      }
      names.add(f.name);
      if (f.actions?.length && !f.events?.on_click) {
        f.events = {
          ...f.events,
          on_click: {
            mode: 'visual',
            actions: f.actions
              .filter((a) => legacyKinds[a.kind])
              .map((a) => {
                const kind = legacyKinds[a.kind];
                return {
                  id: uuid(),
                  kind,
                  ...(kind === 'navigate' ? { screen: a.target } : {}),
                  ...(kind === 'message' ? { text: a.target ?? '' } : {}),
                  ...(kind === 'insert' && legacyMapping
                    ? { table: legacyMapping.table, sessionKey: 'record_id' }
                    : {}),
                  ...(kind === 'retrieve' && legacyMapping
                    ? { table: legacyMapping.table, sessionKey: 'record_id' }
                    : {}),
                } as VisualAction;
              }),
          },
        };
      }
      delete f.actions;
    }
    if (legacyMapping && legacyMapping.screen === screen.id)
      for (const f of screen.fields) {
        const field = legacyMapping.columns[f.id];
        if (field && !f.binding)
          f.binding = {
            mode: 'push',
            database: legacyMapping.database,
            table: legacyMapping.table,
            field,
          };
      }
  }
  return d;
}

export function controlByUid(d: Design | undefined, uid?: string) {
  return allControls(d).find((x) => x.control.uid === uid);
}

export function screenByName(d: Design | undefined, name: string) {
  return d?.screens.find((s) => s.name.toLowerCase() === name.toLowerCase());
}

/** The single project database: the one most bindings use. */
export function projectDatabase(d?: Design, fallback?: string) {
  const counts = new Map<string, number>();
  for (const { control } of allControls(d))
    if (control.binding?.database)
      counts.set(
        control.binding.database,
        (counts.get(control.binding.database) ?? 0) + 1,
      );
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? fallback ?? '';
}
