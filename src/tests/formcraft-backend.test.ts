import { describe, expect, it, beforeAll } from 'vitest';
import initSqlJs, { type Database } from 'sql.js';
import { parse, Interpreter, builtins, ScriptError, show, type Value } from '../learning/formcraft/script';
import { normaliseDesign, type Design, type Control } from '../learning/formcraft/design';
import { generateCode, codeToActions } from '../learning/formcraft/actions';
import { runEvent, type LearnerDb } from '../learning/formcraft/runtime';
import { findRecords, insertRecord, tables, updateRecords } from '../sqlcraft/records';

async function run(code: string, extra: [string, Value][] = []) {
  const out: string[] = [];
  const g = builtins((t) => out.push(t));
  for (const [k, v] of extra) g.set(k, v);
  await new Interpreter(g).run(parse(code));
  return out;
}

describe('ITCraft Script', () => {
  it('evaluates Python-style arithmetic, strings, dicts and conditions', async () => {
    expect(await run(`
x = 7
y = 2
print(x / y, x // y, x % y, x * 1.5)
name = "Ada"
if len(name) > 2 and not False:
    print("Hello, " + name.upper())
elif x == 7:
    print("no")
else:
    print("never")
d = {"FirstName": "Ada", "Age": 15}
d["Age"] = d["Age"] + 1
print(d["Age"], "Age" in d, d is None, int("42") + 1, float("2.5"), str(3) + "!")
`)).toEqual(['3.5 3 1 10.5', 'Hello, ADA', '16 True False 43 2.5 3!']);
  });

  it('explains common learner mistakes with line numbers', async () => {
    await expect(run('x = "Age: " + 15')).rejects.toThrow(/Line 1: Cannot join str and int/);
    await expect(run('print(y)')).rejects.toThrow(/"y" is not defined/);
    await expect(run('if True:\nprint(1)')).rejects.toThrow(/Indent/);
    await expect(run('x = 1 / 0')).rejects.toThrow(/divide by zero/);
    await expect(run('int("abc")')).rejects.toThrow(/cannot convert/);
  });

  it('rejects unsafe language features before running anything', () => {
    for (const code of ['import os', 'while True:\n    pass', 'x.__class__', 'eval("1")', 'for i in x:\n    pass', 'lambda: 1'])
      expect(() => parse(code)).toThrow(ScriptError);
  });

  it('cannot reach JavaScript objects or globals', async () => {
    await expect(run('print(window)')).rejects.toThrow(/not defined/);
    await expect(run('print(constructor)')).rejects.toThrow(/not defined/);
    await expect(run('x = "a"\nprint(x.constructor)')).rejects.toThrow(/no method/);
    await expect(run('d = {}\nprint(d.toString)')).rejects.toThrow(/no property/);
    await expect(run('print = 1')).rejects.toThrow(/built-in/);
  });

  it('stops runaway scripts with a step limit', async () => {
    const big = Array.from({ length: 3 }, () => 'x = 1' + ' + 1'.repeat(1500)).join('\n');
    await expect(run(big)).rejects.toThrow(/too many steps/);
    await expect(run('x = "a" * 100000')).rejects.toThrow(/too long/);
  });

  it('runs a def handler for the named event', async () => {
    const g = builtins(() => {});
    const seen: string[] = [];
    g.set('print', { kind: 'function', name: 'print', call: (a) => (seen.push(show(a[0])), null) });
    await new Interpreter(g).run(parse('def on_click():\n    print("clicked")\n'), 'on_click');
    expect(seen).toEqual(['clicked']);
  });
});

// ----------------------------------------------------------------- runtime
let SQL: Awaited<ReturnType<typeof initSqlJs>>;
beforeAll(async () => {
  SQL = await initSqlJs();
});
function memoryDb(db: Database): LearnerDb {
  return {
    name: 'NovaFestDB',
    schema: async () => tables(db),
    insert: async (t, v) => insertRecord(db, t, v),
    find: async (t, f, o) => findRecords(db, t, f, o?.limit, o?.last),
    update: async (t, f, v) => updateRecords(db, t, f, v),
  };
}
const control = (over: Partial<Control>): Control => ({
  id: over.name!, uid: over.name! + '-uid', type: 'text', label: over.name!, dataType: 'String', ...over,
} as Control);

function novaFest(): Design {
  const bind = (field: string, mode = 'push') => ({ mode, database: 'NovaFestDB', table: 'tblVisitors', field }) as Control['binding'];
  return normaliseDesign({
    current: 'reg',
    counters: {},
    screens: [
      {
        id: 'reg', name: 'Registration', fields: [
          control({ name: 'txtFirstName', binding: bind('FirstName') }),
          control({ name: 'txtSurname', binding: bind('Surname') }),
          control({ name: 'txtAge', dataType: 'Integer', binding: bind('Age') }),
          control({ name: 'txtPassword', type: 'password', label: 'Password' }),
          control({
            name: 'btnRegister', type: 'submit', label: 'Register',
            events: { on_click: { mode: 'visual', actions: [
              { id: '1', kind: 'validate' },
              { id: '2', kind: 'insert', table: 'tblVisitors', sessionKey: 'visitor_id' },
              { id: '3', kind: 'navigate', screen: 'wel' },
            ] } },
          }),
        ],
      },
      {
        id: 'wel', name: 'Welcome', fields: [
          control({ name: 'lblFirstName', type: 'label', label: '', binding: bind('FirstName', 'get') }),
        ],
        events: { on_load: { mode: 'visual', actions: [
          { id: '4', kind: 'retrieve', table: 'tblVisitors', keyField: 'VisitorID', sessionKey: 'visitor_id' },
        ] } },
      },
    ],
  });
}

describe('FormCraft events against an isolated SQLite database', () => {
  it('rejects invalid data without inserting, then inserts one record and welcomes the visitor', async () => {
    const db = new SQL.Database();
    db.run('CREATE TABLE tblVisitors (VisitorID INTEGER PRIMARY KEY, FirstName TEXT NOT NULL, Surname TEXT NOT NULL, Age INTEGER)');
    const design = novaFest();
    const session = new Map<string, unknown>();
    const values = { 'txtFirstName-uid': 'Ada', 'txtSurname-uid': 'Lovelace', 'txtAge-uid': '15', 'txtPassword-uid': 'secret123' };
    const click = (ok: boolean) => runEvent({
      design, screenId: 'reg', owner: 'btnRegister-uid', event: 'on_click', values,
      validity: { ok, errors: ok ? [] : ['Age must be a whole number'] }, session, db: memoryDb(db),
    });
    const bad = await click(false);
    expect(bad.ok).toBe(false);
    expect(bad.navigate).toBeUndefined();
    expect(findRecords(db, 'tblVisitors')).toHaveLength(0);

    const good = await click(true);
    expect(good.ok).toBe(true);
    expect(good.navigate).toBe('wel');
    expect(good.log.map((l) => l.text)).toEqual(expect.arrayContaining([
      'Validation started.', 'Validation passed.', 'Record inserted successfully.', 'Generated VisitorID: 1', 'Opening Welcome screen.',
    ]));
    expect(findRecords(db, 'tblVisitors')).toEqual([{ VisitorID: 1, FirstName: 'Ada', Surname: 'Lovelace', Age: 15 }]);
    expect(session.get('visitor_id')).toBe(1);
    expect(JSON.stringify(findRecords(db, 'tblVisitors'))).not.toContain('secret123');

    const load = await runEvent({
      design, screenId: 'wel', owner: 'wel', event: 'on_load', values: {},
      validity: { ok: true, errors: [] }, session, db: memoryDb(db),
    });
    expect(load.ok).toBe(true);
    expect(load.set['lblFirstName-uid']).toBe('Ada');
  });

  it('reports a failed database operation and does not navigate', async () => {
    const db = new SQL.Database();
    db.run('CREATE TABLE tblVisitors (VisitorID INTEGER PRIMARY KEY, FirstName TEXT NOT NULL, Surname TEXT NOT NULL, Age INTEGER)');
    const design = novaFest();
    const r = await runEvent({
      design, screenId: 'reg', owner: 'btnRegister-uid', event: 'on_click',
      values: { 'txtFirstName-uid': 'Ada', 'txtSurname-uid': 'L', 'txtAge-uid': 'fifteen' },
      validity: { ok: true, errors: [] }, session: new Map(), db: memoryDb(db),
    });
    expect(r.ok).toBe(false);
    expect(r.navigate).toBeUndefined();
    expect(r.log.some((l) => /Age must be a whole number/.test(l.text))).toBe(true);
    expect(findRecords(db, 'tblVisitors')).toHaveLength(0);
  });

  it('refuses scripts that store password fields', async () => {
    const db = new SQL.Database();
    db.run('CREATE TABLE tblVisitors (VisitorID INTEGER PRIMARY KEY, FirstName TEXT, Pw TEXT)');
    const design = novaFest();
    design.screens[0].fields[4].events = { on_click: { mode: 'code', actions: [], code:
      'def on_click():\n    db.insert("tblVisitors", {"FirstName": txtFirstName.value, "Pw": txtPassword.value})\n' } };
    const r = await runEvent({ design, screenId: 'reg', owner: 'btnRegister-uid', event: 'on_click',
      values: {}, validity: { ok: true, errors: [] }, session: new Map(), db: memoryDb(db) });
    expect(r.ok).toBe(false);
    expect(findRecords(db, 'tblVisitors')).toHaveLength(0);
  });

  it('validates table and field names and uses bound parameters', async () => {
    const db = new SQL.Database();
    db.run('CREATE TABLE tblVisitors (VisitorID INTEGER PRIMARY KEY, FirstName TEXT)');
    expect(() => insertRecord(db, 'tblVisitors; DROP TABLE x', {})).toThrow(/does not exist/);
    expect(() => insertRecord(db, 'tblVisitors', { 'FirstName) VALUES (1); --': 'x' })).toThrow(/no field/);
    insertRecord(db, 'tblVisitors', { FirstName: "Robert'); DROP TABLE tblVisitors; --" });
    expect(findRecords(db, 'tblVisitors', { FirstName: "Robert'); DROP TABLE tblVisitors; --" })).toHaveLength(1);
  });
});

describe('visual actions and code stay in step', () => {
  it('generates the documented registration code and converts it back', () => {
    const design = novaFest();
    const reg = design.screens[0];
    const button = reg.fields[4];
    const code = generateCode('on_click', button.events!.on_click!.actions, design, reg);
    expect(code).toContain('if not form.validate():');
    expect(code).toContain('record_id = db.insert("tblVisitors", {');
    expect(code).toContain('"FirstName": txtFirstName.value');
    expect(code).not.toContain('txtPassword');
    expect(code).toContain('session.set("visitor_id", record_id)');
    expect(code).toContain('navigate("Welcome")');
    const back = codeToActions(code, 'on_click', design, reg)!;
    expect(back.map((a) => a.kind)).toEqual(['validate', 'insert', 'navigate']);
    const welcome = design.screens[1];
    const load = generateCode('on_load', welcome.events!.on_load!.actions, design, welcome);
    expect(load).toContain('record = db.find_one("tblVisitors", {"VisitorID": session.get("visitor_id")})');
    expect(load).toContain('lblFirstName.text = record["FirstName"]');
    expect(codeToActions(load, 'on_load', design, welcome)?.map((a) => a.kind)).toEqual(['retrieve']);
  });

  it('keeps hand-written code that cannot be shown visually', () => {
    const design = novaFest();
    const code = 'def on_click():\n    if int(txtAge.value) < 13:\n        message("Too young")\n';
    expect(codeToActions(code, 'on_click', design, design.screens[0])).toBeUndefined();
  });

  it('gives every control a stable uid and a unique identifier', () => {
    const d = normaliseDesign({ current: 'a', counters: {}, screens: [
      { id: 'a', name: 'A', fields: [{ id: 'txt_1', type: 'text', label: 'First name', dataType: 'String' } as Control] },
      { id: 'b', name: 'B', fields: [{ id: 'txt_1', type: 'text', label: 'First name', dataType: 'String' } as Control,
        { id: 'label_1', type: 'label', label: 'Welcome', dataType: null } as Control] },
    ] });
    const [a, b, c] = d.screens.flatMap((s) => s.fields);
    expect(a.name).toBe('txtFirstName');
    expect(b.name).toBe('txtFirstName2');
    expect(c.name).toBe('lblWelcome');
    expect(new Set([a.uid, b.uid, c.uid]).size).toBe(3);
    expect(a.id).not.toBe(b.id);
  });
});
