/**
 * ITCraft Script: a small, documented Python-style language for FormCraft
 * events. It is parsed into an AST and evaluated by this interpreter. Nothing
 * here uses eval, the Function constructor or JavaScript property access on
 * learner-controlled names: every value a script can touch is created by the
 * host environment and every callable is an explicit whitelist entry.
 *
 * Supported: variables, strings, integers, reals, booleans, None, lists and
 * dictionaries, + - * / // %, comparisons, and/or/not, `is None`,
 * if/elif/else, def blocks for event handlers, pass and return. There are no
 * loops, imports, classes or attribute access other than the documented API,
 * so a script cannot reach the page, storage, the network or other learners.
 */

export class ScriptError extends Error {
  constructor(
    message: string,
    public line = 0,
  ) {
    super(line ? `Line ${line}: ${message}` : message);
  }
}

// ---------------------------------------------------------------- lexer
type Token =
  | { t: 'name'; v: string; line: number }
  | { t: 'num'; v: number; int: boolean; line: number }
  | { t: 'str'; v: string; line: number }
  | { t: 'op'; v: string; line: number }
  | { t: 'newline'; line: number }
  | { t: 'indent'; line: number }
  | { t: 'dedent'; line: number }
  | { t: 'eof'; line: number };

const KEYWORDS = new Set([
  'def', 'if', 'elif', 'else', 'and', 'or', 'not', 'is', 'in', 'None',
  'True', 'False', 'pass', 'return',
]);
const FORBIDDEN = new Set([
  'import', 'from', 'while', 'for', 'class', 'lambda', 'exec', 'eval',
  'global', 'nonlocal', 'with', 'yield', 'async', 'await', 'try', 'except',
  'raise', 'del', 'open', '__import__',
]);
const OPS = ['//', '==', '!=', '<=', '>=', '+', '-', '*', '/', '%', '<', '>',
  '=', '(', ')', '[', ']', '{', '}', ',', ':', '.'];

export const MAX_SOURCE = 20_000;

export function tokenize(source: string): Token[] {
  if (source.length > MAX_SOURCE)
    throw new ScriptError('The script is too long.');
  const tokens: Token[] = [];
  const indents = [0];
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  let depth = 0; // bracket depth: newlines inside brackets are ignored
  for (let n = 0; n < lines.length; n++) {
    const line = n + 1;
    const text = lines[n];
    let i = 0;
    if (depth === 0) {
      const body = text.replace(/#.*$/, '');
      if (!body.trim()) continue;
      const indent = text.match(/^[ \t]*/)![0];
      if (indent.includes('\t'))
        throw new ScriptError('Use spaces, not tabs, to indent.', line);
      const width = indent.length;
      if (width > indents[indents.length - 1]) {
        indents.push(width);
        tokens.push({ t: 'indent', line });
      } else {
        while (width < indents[indents.length - 1]) {
          indents.pop();
          tokens.push({ t: 'dedent', line });
        }
        if (width !== indents[indents.length - 1])
          throw new ScriptError('The indentation does not line up.', line);
      }
      i = width;
    }
    while (i < text.length) {
      const c = text[i];
      if (c === ' ' || c === '\t') { i++; continue; }
      if (c === '#') break;
      if (/[A-Za-z_]/.test(c)) {
        const m = text.slice(i).match(/^[A-Za-z_][A-Za-z0-9_]*/)![0];
        if (FORBIDDEN.has(m) || m.startsWith('__'))
          throw new ScriptError(`"${m}" is not available in ITCraft Script.`, line);
        tokens.push({ t: 'name', v: m, line });
        i += m.length;
        continue;
      }
      if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(text[i + 1] ?? ''))) {
        const m = text.slice(i).match(/^(\d+\.\d*|\.\d+|\d+)/)![0];
        tokens.push({ t: 'num', v: Number(m), int: !m.includes('.'), line });
        i += m.length;
        continue;
      }
      if (c === '"' || c === "'") {
        let j = i + 1;
        let value = '';
        while (j < text.length && text[j] !== c) {
          if (text[j] === '\\') {
            const e = text[j + 1];
            value += e === 'n' ? '\n' : e === 't' ? '\t' : (e ?? '');
            j += 2;
          } else value += text[j++];
        }
        if (j >= text.length)
          throw new ScriptError('A string is missing its closing quote.', line);
        tokens.push({ t: 'str', v: value, line });
        i = j + 1;
        continue;
      }
      const op = OPS.find((o) => text.startsWith(o, i));
      if (!op) throw new ScriptError(`Unexpected character "${c}".`, line);
      if ('([{'.includes(op)) depth++;
      if (')]}'.includes(op)) depth = Math.max(0, depth - 1);
      tokens.push({ t: 'op', v: op, line });
      i += op.length;
    }
    if (depth === 0) tokens.push({ t: 'newline', line });
  }
  if (depth) throw new ScriptError('A bracket is not closed.', lines.length);
  while (indents.length > 1) {
    indents.pop();
    tokens.push({ t: 'dedent', line: lines.length });
  }
  tokens.push({ t: 'eof', line: lines.length });
  return tokens;
}

// ---------------------------------------------------------------- parser
export type Expr =
  | { k: 'lit'; v: Value; line: number }
  | { k: 'name'; id: string; line: number }
  | { k: 'attr'; obj: Expr; name: string; line: number }
  | { k: 'index'; obj: Expr; key: Expr; line: number }
  | { k: 'call'; fn: Expr; args: Expr[]; line: number }
  | { k: 'dict'; items: [Expr, Expr][]; line: number }
  | { k: 'list'; items: Expr[]; line: number }
  | { k: 'unary'; op: string; arg: Expr; line: number }
  | { k: 'bin'; op: string; l: Expr; r: Expr; line: number };
export type Stmt =
  | { k: 'def'; name: string; body: Stmt[]; line: number }
  | { k: 'assign'; target: Expr; value: Expr; line: number }
  | { k: 'expr'; e: Expr; line: number }
  | { k: 'if'; branches: [Expr, Stmt[]][]; other?: Stmt[]; line: number }
  | { k: 'pass'; line: number }
  | { k: 'return'; line: number };

export function parse(source: string): Stmt[] {
  const tokens = tokenize(source);
  let p = 0;
  const peek = () => tokens[p];
  const next = () => tokens[p++];
  const isOp = (v: string) => peek().t === 'op' && (peek() as { v: string }).v === v;
  const isName = (v: string) => peek().t === 'name' && (peek() as { v: string }).v === v;
  const fail = (msg: string): never => {
    throw new ScriptError(msg, peek().line);
  };
  function expectOp(v: string) {
    if (!isOp(v)) fail(`Expected "${v}".`);
    next();
  }
  function block(): Stmt[] {
    expectOp(':');
    if (peek().t !== 'newline') fail('Start the block on a new, indented line.');
    next();
    if (peek().t !== 'indent') fail('Indent the lines inside this block.');
    next();
    const body: Stmt[] = [];
    while (peek().t !== 'dedent' && peek().t !== 'eof') body.push(statement());
    if (peek().t === 'dedent') next();
    return body;
  }
  function statement(): Stmt {
    const t = peek();
    const line = t.line;
    if (t.t === 'indent') fail('Unexpected indentation.');
    if (isName('def')) {
      next();
      const name = next();
      if (name.t !== 'name') fail('Name the function, for example on_click.');
      expectOp('(');
      expectOp(')');
      return { k: 'def', name: (name as { v: string }).v, body: block(), line };
    }
    if (isName('if')) {
      next();
      const branches: [Expr, Stmt[]][] = [[expression(), block()]];
      let other: Stmt[] | undefined;
      while (isName('elif')) {
        next();
        branches.push([expression(), block()]);
      }
      if (isName('else')) {
        next();
        other = block();
      }
      return { k: 'if', branches, other, line };
    }
    let s: Stmt;
    if (isName('pass')) { next(); s = { k: 'pass', line }; }
    else if (isName('return')) { next(); s = { k: 'return', line }; }
    else {
      const e = expression();
      if (isOp('=')) {
        next();
        if (!['name', 'attr', 'index'].includes(e.k))
          fail('You can only assign to a variable, a control property or a dictionary key.');
        s = { k: 'assign', target: e, value: expression(), line };
      } else s = { k: 'expr', e, line };
    }
    if (peek().t === 'newline') next();
    else if (peek().t !== 'eof' && peek().t !== 'dedent') fail('Put each statement on its own line.');
    return s;
  }
  function expression(): Expr { return or(); }
  function or(): Expr {
    let l = and();
    while (isName('or')) { const line = next().line; l = { k: 'bin', op: 'or', l, r: and(), line }; }
    return l;
  }
  function and(): Expr {
    let l = not();
    while (isName('and')) { const line = next().line; l = { k: 'bin', op: 'and', l, r: not(), line }; }
    return l;
  }
  function not(): Expr {
    if (isName('not')) { const line = next().line; return { k: 'unary', op: 'not', arg: not(), line }; }
    return comparison();
  }
  function comparison(): Expr {
    let l = sum();
    for (;;) {
      const line = peek().line;
      if (['==', '!=', '<', '<=', '>', '>='].some(isOp)) {
        const op = (next() as { v: string }).v;
        l = { k: 'bin', op, l, r: sum(), line };
      } else if (isName('is')) {
        next();
        let op = 'is';
        if (isName('not')) { next(); op = 'is not'; }
        l = { k: 'bin', op, l, r: sum(), line };
      } else if (isName('in')) {
        next();
        l = { k: 'bin', op: 'in', l, r: sum(), line };
      } else if (isName('not') && tokens[p + 1]?.t === 'name' && (tokens[p + 1] as { v: string }).v === 'in') {
        next(); next();
        l = { k: 'bin', op: 'not in', l, r: sum(), line };
      } else return l;
    }
  }
  function sum(): Expr {
    let l = term();
    while (isOp('+') || isOp('-')) {
      const t = next() as { v: string; line: number };
      l = { k: 'bin', op: t.v, l, r: term(), line: t.line };
    }
    return l;
  }
  function term(): Expr {
    let l = unary();
    while (['*', '/', '//', '%'].some(isOp)) {
      const t = next() as { v: string; line: number };
      l = { k: 'bin', op: t.v, l, r: unary(), line: t.line };
    }
    return l;
  }
  function unary(): Expr {
    if (isOp('-')) { const line = next().line; return { k: 'unary', op: '-', arg: unary(), line }; }
    return postfix();
  }
  function postfix(): Expr {
    let e = atom();
    for (;;) {
      const line = peek().line;
      if (isOp('.')) {
        next();
        const n = next();
        if (n.t !== 'name') fail('Expected a property or method name after "."');
        e = { k: 'attr', obj: e, name: (n as { v: string }).v, line };
      } else if (isOp('(')) {
        next();
        const args: Expr[] = [];
        while (!isOp(')')) {
          args.push(expression());
          if (!isOp(')')) expectOp(',');
        }
        next();
        e = { k: 'call', fn: e, args, line };
      } else if (isOp('[')) {
        next();
        const key = expression();
        expectOp(']');
        e = { k: 'index', obj: e, key, line };
      } else return e;
    }
  }
  function atom(): Expr {
    const t = next();
    const line = t.line;
    if (t.t === 'num') return { k: 'lit', v: t.int ? int(t.v) : t.v, line };
    if (t.t === 'str') return { k: 'lit', v: t.v, line };
    if (t.t === 'name') {
      if (t.v === 'True') return { k: 'lit', v: true, line };
      if (t.v === 'False') return { k: 'lit', v: false, line };
      if (t.v === 'None') return { k: 'lit', v: null, line };
      if (KEYWORDS.has(t.v)) { p--; fail(`Unexpected "${t.v}".`); }
      return { k: 'name', id: t.v, line };
    }
    if (t.t === 'op' && t.v === '(') {
      const e = expression();
      expectOp(')');
      return e;
    }
    if (t.t === 'op' && t.v === '[') {
      const items: Expr[] = [];
      while (!isOp(']')) {
        items.push(expression());
        if (!isOp(']')) expectOp(',');
      }
      next();
      return { k: 'list', items, line };
    }
    if (t.t === 'op' && t.v === '{') {
      const items: [Expr, Expr][] = [];
      while (!isOp('}')) {
        const key = expression();
        expectOp(':');
        items.push([key, expression()]);
        if (!isOp('}')) expectOp(',');
      }
      next();
      return { k: 'dict', items, line };
    }
    p--;
    return fail(t.t === 'eof' ? 'The script ended unexpectedly.' : 'Unexpected symbol.');
  }
  const program: Stmt[] = [];
  while (peek().t !== 'eof') {
    if (peek().t === 'newline') { next(); continue; }
    program.push(statement());
  }
  return program;
}

// ---------------------------------------------------------------- values
/** Integers are boxed so that 7 / 2 == 3.5 but 7 // 2 == 3, as in Python. */
export class Int {
  constructor(public v: number) {}
}
export const int = (v: number) => new Int(Math.trunc(v));
export type Value =
  | null
  | boolean
  | number
  | string
  | Int
  | Value[]
  | Dict
  | HostObject
  | HostFunction;
export class Dict {
  constructor(public map = new Map<string, Value>()) {}
}
/** A host object exposes only the properties and methods it declares. */
export type HostObject = {
  kind: 'object';
  name: string;
  get?: (prop: string, line: number) => Value;
  set?: (prop: string, value: Value, line: number) => void;
  methods?: Record<string, HostFunction>;
};
export type HostFunction = {
  kind: 'function';
  name: string;
  call: (args: Value[], line: number) => Value | Promise<Value>;
};
export const fn = (
  name: string,
  call: HostFunction['call'],
): HostFunction => ({ kind: 'function', name, call });

const isHost = (v: Value | undefined) =>
  !!v && typeof v === 'object' && 'kind' in v;
const isNum = (v: Value): v is number | Int => typeof v === 'number' || v instanceof Int;
const num = (v: number | Int) => (v instanceof Int ? v.v : v);
export function typeName(v: Value): string {
  if (v === null) return 'None';
  if (typeof v === 'boolean') return 'bool';
  if (v instanceof Int) return 'int';
  if (typeof v === 'number') return 'float';
  if (typeof v === 'string') return 'str';
  if (Array.isArray(v)) return 'list';
  if (v instanceof Dict) return 'dict';
  return v.kind === 'function' ? 'function' : v.name;
}
export function show(v: Value): string {
  if (v === null) return 'None';
  if (v === true) return 'True';
  if (v === false) return 'False';
  if (v instanceof Int) return String(v.v);
  if (typeof v === 'number') return Number.isInteger(v) ? v.toFixed(1) : String(v);
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) return '[' + v.map(repr).join(', ') + ']';
  if (v instanceof Dict)
    return '{' + [...v.map].map(([k, x]) => repr(k) + ': ' + repr(x)).join(', ') + '}';
  return '<' + v.name + '>';
}
const repr = (v: Value) => (typeof v === 'string' ? JSON.stringify(v) : show(v));
export function truthy(v: Value): boolean {
  if (v === null || v === false || v === '' ) return false;
  if (isNum(v)) return num(v) !== 0;
  if (Array.isArray(v)) return v.length > 0;
  if (v instanceof Dict) return v.map.size > 0;
  return true;
}
function equal(a: Value, b: Value): boolean {
  if (isNum(a) && isNum(b)) return num(a) === num(b);
  if (Array.isArray(a) && Array.isArray(b))
    return a.length === b.length && a.every((x, i) => equal(x, b[i]));
  if (a instanceof Dict && b instanceof Dict)
    return a.map.size === b.map.size && [...a.map].every(([k, x]) => b.map.has(k) && equal(x, b.map.get(k)!));
  return a === b;
}

// ---------------------------------------------------------------- interpreter
export type Limits = { steps: number; ms: number; maxString: number; maxItems: number };
export const DEFAULT_LIMITS: Limits = { steps: 5000, ms: 3000, maxString: 10_000, maxItems: 1000 };

class Return {}

export class Interpreter {
  private steps = 0;
  private started = Date.now();
  constructor(
    private globals: Map<string, Value>,
    private limits: Limits = DEFAULT_LIMITS,
  ) {}

  private tick(line: number) {
    if (++this.steps > this.limits.steps)
      throw new ScriptError('The script ran too many steps and was stopped.', line);
    if (Date.now() - this.started > this.limits.ms)
      throw new ScriptError('The script took too long and was stopped.', line);
  }

  async run(program: Stmt[], entry?: string) {
    const defs = program.filter((s): s is Extract<Stmt, { k: 'def' }> => s.k === 'def');
    const top = program.filter((s) => s.k !== 'def');
    try {
      await this.block(top, this.globals);
      if (entry) {
        const handler = defs.find((d) => d.name === entry);
        if (handler) await this.block(handler.body, new Map(), true);
        else if (defs.length)
          throw new ScriptError(`Define the event as "def ${entry}():".`, defs[0].line);
      }
    } catch (e) {
      if (!(e instanceof Return)) throw e;
    }
  }

  private locals?: Map<string, Value>;
  private async block(body: Stmt[], scope: Map<string, Value>, fresh = false) {
    const previous = this.locals;
    if (fresh) this.locals = scope;
    try {
      for (const s of body) await this.exec(s);
    } finally {
      if (fresh) this.locals = previous;
    }
  }

  private lookup(id: string, line: number): Value {
    if (this.locals?.has(id)) return this.locals.get(id)!;
    if (this.globals.has(id)) return this.globals.get(id)!;
    throw new ScriptError(`"${id}" is not defined. Check the spelling of the variable or control identifier.`, line);
  }

  private async exec(s: Stmt): Promise<void> {
    this.tick(s.line);
    switch (s.k) {
      case 'pass': return;
      case 'return': throw new Return();
      case 'def': throw new ScriptError('Define event functions at the top level only.', s.line);
      case 'expr': await this.eval(s.e); return;
      case 'if': {
        for (const [test, body] of s.branches)
          if (truthy(await this.eval(test))) return this.block(body, this.locals ?? this.globals);
        if (s.other) await this.block(s.other, this.locals ?? this.globals);
        return;
      }
      case 'assign': {
        const value = this.check(await this.eval(s.value), s.line);
        const t = s.target;
        if (t.k === 'name') {
          if (isHost(this.globals.get(t.id)))
            throw new ScriptError(`"${t.id}" is a built-in name and cannot be replaced.`, s.line);
          (this.locals ?? this.globals).set(t.id, value);
        } else if (t.k === 'attr') {
          const obj = await this.eval(t.obj);
          if (!obj || typeof obj !== 'object' || !('kind' in obj) || obj.kind !== 'object' || !obj.set)
            throw new ScriptError(`You cannot set "${t.name}" here.`, s.line);
          obj.set(t.name, value, s.line);
        } else if (t.k === 'index') {
          const obj = await this.eval(t.obj);
          const key = await this.eval(t.key);
          if (obj instanceof Dict) {
            if (typeof key !== 'string') throw new ScriptError('Dictionary keys must be strings.', s.line);
            obj.map.set(key, value);
            if (obj.map.size > this.limits.maxItems) throw new ScriptError('The dictionary is too large.', s.line);
          } else if (Array.isArray(obj) && key instanceof Int) {
            if (key.v < 0 || key.v >= obj.length) throw new ScriptError('List index out of range.', s.line);
            obj[key.v] = value;
          } else throw new ScriptError('Only dictionaries and lists support [ ] assignment.', s.line);
        }
        return;
      }
    }
  }

  private check(v: Value, line: number): Value {
    if (typeof v === 'string' && v.length > this.limits.maxString)
      throw new ScriptError('The text is too long.', line);
    if (Array.isArray(v) && v.length > this.limits.maxItems)
      throw new ScriptError('The list is too large.', line);
    if (typeof v === 'number' && !Number.isFinite(v))
      throw new ScriptError('The calculation did not produce a valid number.', line);
    return v;
  }

  async eval(e: Expr): Promise<Value> {
    this.tick(e.line);
    switch (e.k) {
      case 'lit': return e.v;
      case 'name': return this.lookup(e.id, e.line);
      case 'list': {
        const out: Value[] = [];
        for (const x of e.items) out.push(await this.eval(x));
        return this.check(out, e.line);
      }
      case 'dict': {
        const d = new Dict();
        for (const [k, v] of e.items) {
          const key = await this.eval(k);
          if (typeof key !== 'string') throw new ScriptError('Dictionary keys must be strings.', e.line);
          d.map.set(key, await this.eval(v));
        }
        return d;
      }
      case 'attr': {
        const obj = await this.eval(e.obj);
        if (typeof obj === 'string') {
          const method = Object.prototype.hasOwnProperty.call(stringMethods, e.name)
            ? stringMethods[e.name]
            : undefined;
          if (!method) throw new ScriptError(`Text has no method "${e.name}".`, e.line);
          return fn(e.name, (args) => method(obj, args, e.line));
        }
        if (obj && typeof obj === 'object' && 'kind' in obj && obj.kind === 'object') {
          if (obj.methods && Object.prototype.hasOwnProperty.call(obj.methods, e.name)) return obj.methods[e.name];
          if (obj.get) return obj.get(e.name, e.line);
        }
        throw new ScriptError(`${typeName(obj)} has no property "${e.name}".`, e.line);
      }
      case 'index': {
        const obj = await this.eval(e.obj);
        const key = await this.eval(e.key);
        if (obj instanceof Dict) {
          if (typeof key !== 'string') throw new ScriptError('Dictionary keys must be strings.', e.line);
          if (!obj.map.has(key)) throw new ScriptError(`The key "${key}" does not exist. Check the field name.`, e.line);
          return obj.map.get(key)!;
        }
        if ((Array.isArray(obj) || typeof obj === 'string') && key instanceof Int) {
          const i = key.v < 0 ? obj.length + key.v : key.v;
          if (i < 0 || i >= obj.length) throw new ScriptError('Index out of range.', e.line);
          return obj[i];
        }
        if (obj === null) throw new ScriptError('The value is None. Check that a record was found before reading it.', e.line);
        throw new ScriptError(`${typeName(obj)} cannot be indexed with [ ].`, e.line);
      }
      case 'call': {
        const f = await this.eval(e.fn);
        if (!f || typeof f !== 'object' || !('kind' in f) || f.kind !== 'function')
          throw new ScriptError(`${typeName(f)} is not a function.`, e.line);
        const args: Value[] = [];
        for (const a of e.args) args.push(await this.eval(a));
        return this.check(await f.call(args, e.line), e.line);
      }
      case 'unary': {
        const v = await this.eval(e.arg);
        if (e.op === 'not') return !truthy(v);
        if (v instanceof Int) return int(-v.v);
        if (typeof v === 'number') return -v;
        throw new ScriptError(`Cannot make ${typeName(v)} negative.`, e.line);
      }
      case 'bin': {
        if (e.op === 'and') { const l = await this.eval(e.l); return truthy(l) ? this.eval(e.r) : l; }
        if (e.op === 'or') { const l = await this.eval(e.l); return truthy(l) ? l : this.eval(e.r); }
        const l = await this.eval(e.l);
        const r = await this.eval(e.r);
        return this.check(binary(e.op, l, r, e.line), e.line);
      }
    }
  }
}

function binary(op: string, l: Value, r: Value, line: number): Value {
  switch (op) {
    case '==': return equal(l, r);
    case '!=': return !equal(l, r);
    case 'is': return l === r || (l === null && r === null);
    case 'is not': return !(l === r || (l === null && r === null));
    case 'in':
    case 'not in': {
      let found: boolean;
      if (typeof r === 'string' && typeof l === 'string') found = r.includes(l);
      else if (Array.isArray(r)) found = r.some((x) => equal(x, l));
      else if (r instanceof Dict && typeof l === 'string') found = r.map.has(l);
      else throw new ScriptError(`Cannot use "in" with ${typeName(r)}.`, line);
      return op === 'in' ? found : !found;
    }
  }
  if (['<', '<=', '>', '>='].includes(op)) {
    let a: number | string, b: number | string;
    if (isNum(l) && isNum(r)) { a = num(l); b = num(r); }
    else if (typeof l === 'string' && typeof r === 'string') { a = l; b = r; }
    else throw new ScriptError(`Cannot compare ${typeName(l)} with ${typeName(r)}. Convert text with int() or float() first.`, line);
    return op === '<' ? a < b : op === '<=' ? a <= b : op === '>' ? a > b : a >= b;
  }
  if (op === '+' && typeof l === 'string' && typeof r === 'string') return l + r;
  if (op === '+' && Array.isArray(l) && Array.isArray(r)) return [...l, ...r];
  if (op === '*' && typeof l === 'string' && r instanceof Int) {
    if (r.v * l.length > 10_000) throw new ScriptError('The text is too long.', line);
    return l.repeat(Math.max(0, r.v));
  }
  if (isNum(l) && isNum(r)) {
    const a = num(l), b = num(r);
    const ints = l instanceof Int && r instanceof Int;
    if ((op === '/' || op === '//' || op === '%') && b === 0)
      throw new ScriptError('You cannot divide by zero.', line);
    switch (op) {
      case '+': return ints ? int(a + b) : a + b;
      case '-': return ints ? int(a - b) : a - b;
      case '*': return ints ? int(a * b) : a * b;
      case '/': return a / b;
      case '//': return ints ? int(Math.floor(a / b)) : Math.floor(a / b);
      case '%': { const m = ((a % b) + b) % b; return ints ? int(m) : m; }
    }
  }
  if (op === '+' && (typeof l === 'string' || typeof r === 'string'))
    throw new ScriptError(`Cannot join ${typeName(l)} and ${typeName(r)} with +. Use str() to convert the number first.`, line);
  throw new ScriptError(`Cannot use "${op}" with ${typeName(l)} and ${typeName(r)}.`, line);
}

const stringMethods: Record<string, (s: string, args: Value[], line: number) => Value> = {
  upper: (s) => s.toUpperCase(),
  lower: (s) => s.toLowerCase(),
  strip: (s) => s.trim(),
  startswith: (s, [x], line) => {
    if (typeof x !== 'string') throw new ScriptError('startswith() needs text.', line);
    return s.startsWith(x);
  },
  endswith: (s, [x], line) => {
    if (typeof x !== 'string') throw new ScriptError('endswith() needs text.', line);
    return s.endsWith(x);
  },
};

/** Python-style conversion and helper functions available to every script. */
export function builtins(print: (text: string) => void): Map<string, Value> {
  const arity = (name: string, args: Value[], n: number, line: number) => {
    if (args.length !== n)
      throw new ScriptError(`${name}() takes ${n} value${n === 1 ? '' : 's'}.`, line);
  };
  return new Map<string, Value>([
    ['print', fn('print', (args) => { print(args.map(show).join(' ')); return null; })],
    ['str', fn('str', (args, line) => { arity('str', args, 1, line); return show(args[0]); })],
    ['int', fn('int', (args, line) => {
      arity('int', args, 1, line);
      const v = args[0];
      if (v instanceof Int) return v;
      if (typeof v === 'number') return int(v);
      if (typeof v === 'boolean') return int(v ? 1 : 0);
      if (typeof v === 'string' && /^\s*[-+]?\d+\s*$/.test(v)) return int(Number(v));
      throw new ScriptError(`int() cannot convert ${repr(v)} to a whole number.`, line);
    })],
    ['float', fn('float', (args, line) => {
      arity('float', args, 1, line);
      const v = args[0];
      if (isNum(v)) return num(v);
      if (typeof v === 'string' && v.trim() && Number.isFinite(Number(v))) return Number(v);
      throw new ScriptError(`float() cannot convert ${repr(v)} to a number.`, line);
    })],
    ['len', fn('len', (args, line) => {
      arity('len', args, 1, line);
      const v = args[0];
      if (typeof v === 'string' || Array.isArray(v)) return int(v.length);
      if (v instanceof Dict) return int(v.map.size);
      throw new ScriptError(`len() does not work with ${typeName(v)}.`, line);
    })],
    ['round', fn('round', (args, line) => {
      const [v, places] = args;
      if (!isNum(v)) throw new ScriptError('round() needs a number.', line);
      if (places === undefined) return int(Math.round(num(v)));
      if (!(places instanceof Int)) throw new ScriptError('round() places must be a whole number.', line);
      const f = 10 ** places.v;
      return Math.round(num(v) * f) / f;
    })],
  ]);
}

/** Convert a host value (from a database or control) to a script value. */
export function toValue(v: unknown): Value {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return Number.isInteger(v) ? int(v) : v;
  if (typeof v === 'string' || typeof v === 'boolean') return v;
  if (Array.isArray(v)) return v.map(toValue);
  if (typeof v === 'object') {
    const d = new Dict();
    for (const [k, x] of Object.entries(v)) d.map.set(k, toValue(x));
    return d;
  }
  return null;
}
/** Convert a script value to a plain host value. */
export function fromValue(v: Value): unknown {
  if (v instanceof Int) return v.v;
  if (Array.isArray(v)) return v.map(fromValue);
  if (v instanceof Dict) return Object.fromEntries([...v.map].map(([k, x]) => [k, fromValue(x)]));
  if (v && typeof v === 'object') return undefined;
  return v;
}
