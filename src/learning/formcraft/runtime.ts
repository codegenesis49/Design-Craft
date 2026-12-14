// Runs one FormCraft event. The script sees only the objects created here:
// controls on the current screen (by identifier), form, db, session and a
// few helpers. Database calls go to the learner's own SQLite database
// through LearnerDb; nothing can reach Supabase, storage or the network.
import {
  allControls,
  isLabel,
  screenByName,
  storable,
  type Design,
  type EventName,
} from './design';
import { eventCode } from './actions';
import {
  builtins,
  Dict,
  fn,
  fromValue,
  int,
  Interpreter,
  parse,
  ScriptError,
  show,
  toValue,
  type Expr,
  type HostObject,
  type Stmt,
  type Value,
} from './script';
import type { TableInfo } from '../../sqlcraft/records';

export type LearnerDb = {
  name: string;
  schema(): Promise<TableInfo[]>;
  insert(
    table: string,
    values: Record<string, unknown>,
  ): Promise<{ id: unknown; key: string }>;
  find(
    table: string,
    filter: Record<string, unknown>,
    options?: { last?: boolean; limit?: number },
  ): Promise<Record<string, unknown>[]>;
  update(
    table: string,
    filter: Record<string, unknown>,
    values: Record<string, unknown>,
  ): Promise<number>;
};

export type LogLine = { level: 'info' | 'success' | 'error'; text: string };
export type RunResult = {
  ok: boolean;
  log: LogLine[];
  /** New values by control uid. */
  set: Record<string, unknown>;
  navigate?: string;
  messages: string[];
  clear: boolean;
  showValidation: boolean;
  inserted: boolean;
};
export type RunInput = {
  design: Design;
  screenId: string;
  owner: string; // control uid, or the screen id for on_load
  event: EventName;
  values: Record<string, unknown>;
  validity: { ok: boolean; errors: string[] };
  session: Map<string, unknown>;
  db: LearnerDb | null;
};

class Stop extends Error {}

/** Refuse scripts that would store passwords or confirmation copies. */
function storedSecrets(program: Stmt[], design: Design, screenId: string) {
  const screen = design.screens.find((s) => s.id === screenId);
  const secret = new Set(
    (screen?.fields ?? [])
      .filter((f) => !isLabel(f) && f.type !== 'submit' && !storable(f))
      .map((f) => f.name),
  );
  const problems: string[] = [];
  function uses(e: Expr): string | undefined {
    switch (e.k) {
      case 'attr':
        return e.obj.k === 'name' && secret.has(e.obj.id) ? e.obj.id : uses(e.obj);
      case 'call':
        return [e.fn, ...e.args].map(uses).find(Boolean);
      case 'dict':
        return e.items.flat().map(uses).find(Boolean);
      case 'list':
        return e.items.map(uses).find(Boolean);
      case 'bin':
        return uses(e.l) ?? uses(e.r);
      case 'unary':
        return uses(e.arg);
      case 'index':
        return uses(e.obj) ?? uses(e.key);
      default:
        return;
    }
  }
  function walkExpr(e: Expr) {
    if (
      e.k === 'call' &&
      e.fn.k === 'attr' &&
      e.fn.obj.k === 'name' &&
      e.fn.obj.id === 'db' &&
      ['insert', 'update'].includes(e.fn.name)
    ) {
      const found = e.args.map(uses).find(Boolean);
      if (found)
        problems.push(
          `Line ${e.line}: ${found} is a password, confirmation or verification control. Its value must not be stored in the database.`,
        );
    }
    if (e.k === 'call') e.args.forEach(walkExpr);
  }
  function walk(body: Stmt[]) {
    for (const s of body) {
      if (s.k === 'def') walk(s.body);
      else if (s.k === 'if') {
        s.branches.forEach(([t, b]) => (walkExpr(t), walk(b)));
        if (s.other) walk(s.other);
      } else if (s.k === 'expr') walkExpr(s.e);
      else if (s.k === 'assign') walkExpr(s.value);
    }
  }
  walk(program);
  return problems;
}

export function checkScript(code: string, design: Design, screenId: string) {
  try {
    const program = parse(code);
    return storedSecrets(program, design, screenId);
  } catch (e) {
    return [(e as Error).message];
  }
}

export async function runEvent(input: RunInput): Promise<RunResult> {
  const { design, screenId, event, db } = input;
  const screen = design.screens.find((s) => s.id === screenId);
  const result: RunResult = {
    ok: false,
    log: [],
    set: {},
    messages: [],
    clear: false,
    showValidation: false,
    inserted: false,
  };
  const log = (text: string, level: LogLine['level'] = 'info') =>
    result.log.push({ level, text });
  if (!screen) {
    log('This screen no longer exists.', 'error');
    return result;
  }
  const owner =
    input.owner === screen.id
      ? screen
      : screen.fields.find((f) => f.uid === input.owner);
  if (!owner) {
    log('This control no longer exists.', 'error');
    return result;
  }
  const code = eventCode(event, owner.events?.[event], design, screen);

  const values = new Map(Object.entries(input.values));
  const globals = builtins((text) => log(text));
  const schema = db ? await db.schema().catch(() => [] as TableInfo[]) : [];

  // Controls on this screen, exposed by their identifier.
  for (const control of screen.fields) {
    const property = isLabel(control) || control.type === 'submit' ? 'text' : 'value';
    const object: HostObject = {
      kind: 'object',
      name: control.name,
      get(prop, line) {
        if (prop === property)
          return toValue(
            values.has(control.uid)
              ? values.get(control.uid)
              : property === 'text'
                ? control.label
                : '',
          );
        if (prop === 'name') return control.name;
        throw new ScriptError(
          `${control.name} has no property "${prop}". Use ${control.name}.${property}.`,
          line,
        );
      },
      set(prop, value, line) {
        if (prop !== property)
          throw new ScriptError(
            `Set ${control.name}.${property}, not ${control.name}.${prop}.`,
            line,
          );
        const plain = value === null ? '' : property === 'text' ? show(value) : fromValue(value);
        values.set(control.uid, plain);
        result.set[control.uid] = plain;
      },
    };
    globals.set(control.name, object);
  }
  // Controls elsewhere are reported clearly rather than as "not defined".
  for (const { screen: s, control } of allControls(design))
    if (s.id !== screen.id && !globals.has(control.name))
      globals.set(control.name, {
        kind: 'object',
        name: control.name,
        get: (_p, line) => {
          throw new ScriptError(
            `${control.name} is on the ${s.name} screen. Save the value with session.set() and read it on that screen.`,
            line,
          );
        },
      });

  const requireTable = (name: Value, line: number) => {
    if (typeof name !== 'string')
      throw new ScriptError('Give the table name as text, for example "tblVisitors".', line);
    if (!db) throw new ScriptError('Choose a database for this form in Connections first.', line);
    const table = schema.find((t) => t.name === name);
    if (!table)
      throw new ScriptError(`${db.name} has no table called ${name}. Refresh the schema or check the spelling.`, line);
    return table;
  };
  const fields = (table: TableInfo, v: Value, line: number, what: string) => {
    if (!(v instanceof Dict)) throw new ScriptError(`Give the ${what} as a dictionary, for example {"FirstName": txtFirstName.value}.`, line);
    const out: Record<string, unknown> = {};
    for (const [k, x] of v.map) {
      if (!table.columns.some((c) => c.name === k))
        throw new ScriptError(`${table.name} has no field called ${k}.`, line);
      out[k] = fromValue(x);
    }
    return out;
  };
  const dbCall = async <T,>(line: number, work: () => Promise<T>) => {
    try {
      return await work();
    } catch (e) {
      if (e instanceof ScriptError) throw e;
      throw new ScriptError((e as Error).message, line);
    }
  };

  globals.set('db', {
    kind: 'object',
    name: 'db',
    methods: {
      insert: fn('insert', async ([t, v], line) => {
        const table = requireTable(t, line);
        const record = fields(table, v, line, 'values');
        const { id, key } = await dbCall(line, () => db!.insert(table.name, record));
        result.inserted = true;
        log('Record inserted successfully.', 'success');
        log(`Generated ${key}: ${id}`, 'success');
        return toValue(id);
      }),
      find_one: fn('find_one', async ([t, w], line) => {
        const table = requireTable(t, line);
        const filter = fields(table, w ?? new Dict(), line, 'search condition');
        if (Object.values(filter).some((x) => x === null || x === undefined))
          throw new ScriptError('The search value is None. Check that session.set() stored the ID on the previous screen.', line);
        const rows = await dbCall(line, () => db!.find(table.name, filter, { limit: 1 }));
        log(rows.length ? 'Record retrieved successfully.' : 'No matching record found.', rows.length ? 'success' : 'info');
        return rows.length ? toValue(rows[0]) : null;
      }),
      find_last: fn('find_last', async ([t], line) => {
        const table = requireTable(t, line);
        const rows = await dbCall(line, () => db!.find(table.name, {}, { last: true, limit: 1 }));
        log(rows.length ? 'Most recent record retrieved.' : 'The table has no records yet.', rows.length ? 'success' : 'info');
        return rows.length ? toValue(rows[0]) : null;
      }),
      find_all: fn('find_all', async ([t, w], line) => {
        const table = requireTable(t, line);
        const filter = w === undefined ? {} : fields(table, w, line, 'search condition');
        const rows = await dbCall(line, () => db!.find(table.name, filter, { limit: 200 }));
        log(`${rows.length} record${rows.length === 1 ? '' : 's'} retrieved.`, 'success');
        return toValue(rows);
      }),
      update: fn('update', async ([t, w, v], line) => {
        const table = requireTable(t, line);
        const filter = fields(table, w, line, 'search condition');
        const changes = fields(table, v, line, 'new values');
        const n = await dbCall(line, () => db!.update(table.name, filter, changes));
        log(`${n} record${n === 1 ? '' : 's'} updated.`, n ? 'success' : 'info');
        return int(n);
      }),
    },
  });
  globals.set('form', {
    kind: 'object',
    name: 'form',
    methods: {
      validate: fn('validate', () => {
        log('Validation started.');
        result.showValidation = true;
        if (input.validity.ok) log('Validation passed.', 'success');
        else
          for (const e of input.validity.errors.slice(0, 6))
            log('Validation failed: ' + e, 'error');
        return input.validity.ok;
      }),
      clear: fn('clear', () => {
        result.clear = true;
        for (const f of screen.fields)
          if (!isLabel(f) && f.type !== 'submit') values.set(f.uid, '');
        log('Form cleared.');
        return null;
      }),
    },
  });
  globals.set('session', {
    kind: 'object',
    name: 'session',
    methods: {
      get: fn('get', ([k]) => toValue(typeof k === 'string' ? input.session.get(k) : undefined)),
      set: fn('set', ([k, v], line) => {
        if (typeof k !== 'string' || !/^[A-Za-z_][A-Za-z0-9_]{0,39}$/.test(k))
          throw new ScriptError('Name the session value with letters, digits and underscores.', line);
        if (input.session.size >= 50 && !input.session.has(k))
          throw new ScriptError('Too many session values.', line);
        input.session.set(k, fromValue(v));
        return null;
      }),
    },
  });
  globals.set('navigate', fn('navigate', ([name], line) => {
    const target = typeof name === 'string' ? screenByName(design, name) : undefined;
    if (!target) throw new ScriptError(`There is no screen called ${show(name)}.`, line);
    result.navigate = target.id;
    log(`Opening ${target.name} screen.`);
    throw new Stop();
  }));
  globals.set('message', fn('message', ([text]) => {
    const t = show(text ?? '');
    result.messages.push(t);
    log('Message: ' + t);
    return null;
  }));
  globals.set('fail', fn('fail', ([text]) => {
    throw new ScriptError(show(text ?? 'The event stopped.'));
  }));

  try {
    const program = parse(code);
    const secrets = storedSecrets(program, design, screen.id);
    if (secrets.length) throw new ScriptError(secrets[0].replace(/^Line \d+: /, ''));
    await new Interpreter(globals).run(program, event);
    result.ok = true;
  } catch (e) {
    if (e instanceof Stop) result.ok = true;
    else {
      log((e as Error).message, 'error');
      log('The event stopped. Later actions did not run.', 'error');
    }
  }
  return result;
}
