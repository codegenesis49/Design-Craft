// Boolean expressions: a safe parser (no eval), formatting in GCSE words or
// mathematical notation, truth tables with intermediate columns, equivalence
// checking and conversion between expressions and circuits.
//
// Grammar, lowest precedence first:
//   or   := xor  (("OR" | "+" | "∨" | "NOR") xor)*
//   xor  := and  (("XOR" | "⊕" | "XNOR") and)*
//   and  := not  (("AND" | "·" | "." | "*" | "∧" | "&" | "NAND") not)*
//   not  := ("NOT" | "¬" | "~" | "!") not | atom
//   atom := name | "0" | "1" | "(" or ")"
// AND, OR and NOT are GCSE (J277 2.4). XOR, NAND, NOR and XNOR are enrichment.
import type { GraphNode, Wire } from '../core/sim';
import { COMPONENTS, ENRICHMENT, varOf, type Circuit } from './model';

export type BinOp = 'and' | 'or' | 'xor' | 'nand' | 'nor' | 'xnor';
export type Ast =
  | { kind: 'var'; name: string; span: [number, number]; ref?: string }
  | { kind: 'const'; value: boolean; span: [number, number]; ref?: string }
  | { kind: 'not'; arg: Ast; span: [number, number]; ref?: string }
  | { kind: 'bin'; op: BinOp; left: Ast; right: Ast; span: [number, number]; ref?: string };

export type ParseResult = { ok: true; ast: Ast } | { ok: false; error: string; at: number };

type Tok = { t: string; v: string; at: number; end: number };

const WORDS: Record<string, string> = {
  AND: 'and', OR: 'or', NOT: 'not', XOR: 'xor', NAND: 'nand', NOR: 'nor', XNOR: 'xnor',
};
const SYMBOLS: Record<string, string> = {
  '+': 'or', '∨': 'or', '|': 'or',
  '·': 'and', '.': 'and', '*': 'and', '∧': 'and', '&': 'and', '×': 'and', '⋅': 'and',
  '¬': 'not', '~': 'not', '!': 'not',
  '⊕': 'xor', '^': 'xor',
  '(': '(', ')': ')',
};

function lex(src: string): Tok[] | { error: string; at: number } {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      let j = i + 1;
      while (j < src.length && /[A-Za-z0-9_]/.test(src[j])) j++;
      const word = src.slice(i, j);
      const op = WORDS[word.toUpperCase()];
      // Keywords are recognised in capitals or lower case ("and", "AND").
      if (op && (word === word.toUpperCase() || word === word.toLowerCase())) out.push({ t: op, v: word, at: i, end: j });
      else out.push({ t: 'name', v: word, at: i, end: j });
      i = j;
      continue;
    }
    if (c === '0' || c === '1') {
      out.push({ t: 'const', v: c, at: i, end: i + 1 });
      i++;
      continue;
    }
    if (c === '&' && src[i + 1] === '&') {
      out.push({ t: 'and', v: '&&', at: i, end: i + 2 });
      i += 2;
      continue;
    }
    if (c === '|' && src[i + 1] === '|') {
      out.push({ t: 'or', v: '||', at: i, end: i + 2 });
      i += 2;
      continue;
    }
    const sym = SYMBOLS[c];
    if (sym) {
      out.push({ t: sym, v: c, at: i, end: i + 1 });
      i++;
      continue;
    }
    return { error: `"${c}" is not a Boolean operator. Use AND, OR, NOT and brackets.`, at: i };
  }
  return out;
}

export function parse(src: string): ParseResult {
  const toks = lex(src);
  if (!Array.isArray(toks)) return { ok: false, ...toks };
  if (toks.length === 0) return { ok: false, error: 'Type an expression, for example A AND B.', at: 0 };
  let p = 0;
  const peek = () => toks[p];
  const fail = (error: string, at = peek()?.at ?? src.length): never => {
    throw { error, at };
  };
  let depth = 0;

  const binary = (ops: string[], next: () => Ast) => (): Ast => {
    let left = next();
    while (peek() && ops.includes(peek().t)) {
      const op = toks[p++].t as BinOp;
      if (!peek()) fail(`Something is missing after ${op.toUpperCase()}.`, src.length);
      const right = next();
      left = { kind: 'bin', op, left, right, span: [left.span[0], right.span[1]] };
    }
    return left;
  };
  const atom = (): Ast => {
    const t = peek();
    if (!t) return fail('The expression ends too early.', src.length);
    if (t.t === 'not') {
      p++;
      if (++depth > 200) fail('The expression is nested too deeply.');
      const arg = atom();
      depth--;
      return { kind: 'not', arg, span: [t.at, arg.span[1]] };
    }
    if (t.t === 'name') {
      p++;
      return { kind: 'var', name: t.v, span: [t.at, t.end] };
    }
    if (t.t === 'const') {
      p++;
      return { kind: 'const', value: t.v === '1', span: [t.at, t.end] };
    }
    if (t.t === '(') {
      p++;
      if (++depth > 200) fail('The expression is nested too deeply.');
      const inner = or();
      depth--;
      const close = peek();
      if (!close || close.t !== ')') fail('A bracket is opened but not closed.', close?.at ?? src.length);
      p++;
      // The bracket span covers the brackets so selecting "(B OR C)" finds it.
      return { ...inner, span: [t.at, close!.end] } as Ast;
    }
    if (t.t === ')') return fail('There is a closing bracket without an opening one.', t.at);
    return fail(`${t.v} needs something on its left.`, t.at);
  };
  const and = binary(['and', 'nand'], atom);
  const xor = binary(['xor', 'xnor'], and);
  const or: () => Ast = binary(['or', 'nor'], xor);
  try {
    const ast = or();
    if (p < toks.length) {
      const t = toks[p];
      return t.t === ')'
        ? { ok: false, error: 'There is a closing bracket without an opening one.', at: t.at }
        : { ok: false, error: `Expected AND, OR or the end of the expression before "${t.v}".`, at: t.at };
    }
    return { ok: true, ast };
  } catch (e) {
    const x = e as { error: string; at: number };
    return { ok: false, error: x.error, at: x.at };
  }
}

export function evalAst(a: Ast, env: Record<string, boolean>): boolean {
  switch (a.kind) {
    case 'var':
      // Own properties only: a variable called "constructor" is just a name.
      return Object.prototype.hasOwnProperty.call(env, a.name) && !!env[a.name];
    case 'const':
      return a.value;
    case 'not':
      return !evalAst(a.arg, env);
    case 'bin': {
      const l = evalAst(a.left, env);
      const r = evalAst(a.right, env);
      switch (a.op) {
        case 'and': return l && r;
        case 'or': return l || r;
        case 'xor': return l !== r;
        case 'nand': return !(l && r);
        case 'nor': return !(l || r);
        case 'xnor': return l === r;
      }
    }
  }
}

/** Variable names in order of first appearance. */
export function variables(a: Ast, out: string[] = []): string[] {
  if (a.kind === 'var' && !out.includes(a.name)) out.push(a.name);
  if (a.kind === 'not') variables(a.arg, out);
  if (a.kind === 'bin') {
    variables(a.left, out);
    variables(a.right, out);
  }
  return out;
}

export const gatesUsed = (a: Ast, out = new Set<string>()): Set<string> => {
  if (a.kind === 'not') {
    out.add('not');
    gatesUsed(a.arg, out);
  }
  if (a.kind === 'bin') {
    out.add(a.op);
    gatesUsed(a.left, out);
    gatesUsed(a.right, out);
  }
  return out;
};

export const isGcse = (a: Ast) => [...gatesUsed(a)].every((g) => !ENRICHMENT.has(g));

export type Notation = 'words' | 'math';

const PREC: Record<string, number> = { or: 1, nor: 1, xor: 2, xnor: 2, and: 3, nand: 3, not: 4, var: 5, const: 5 };
const OP_TEXT: Record<Notation, Record<string, string>> = {
  words: { and: 'AND', or: 'OR', xor: 'XOR', nand: 'NAND', nor: 'NOR', xnor: 'XNOR' },
  math: { and: '·', or: '+', xor: '⊕', nand: 'NAND', nor: 'NOR', xnor: 'XNOR' },
};

export type Span = { start: number; end: number; node: Ast };

/**
 * Formats an expression and records where each sub-expression sits in the
 * text, so selecting part of the text can highlight the matching gate.
 * Brackets are added only where precedence needs them, plus around a
 * mixed AND/OR group for readability (GCSE style).
 */
export function format(a: Ast, notation: Notation = 'words', names: Record<string, string> = {}) {
  const spans: Span[] = [];
  let text = '';
  const emit = (s: string) => {
    text += s;
  };
  const walk = (n: Ast, parentPrec: number, bracketMixed: boolean) => {
    const prec = n.kind === 'bin' ? PREC[n.op] : PREC[n.kind];
    const wrap = prec < parentPrec || (bracketMixed && n.kind === 'bin' && prec < 4);
    const start = text.length;
    if (wrap) emit('(');
    if (n.kind === 'var') emit(names[n.name] ?? n.name);
    else if (n.kind === 'const') emit(n.value ? '1' : '0');
    else if (n.kind === 'not') {
      emit(notation === 'math' ? '¬' : 'NOT ');
      walk(n.arg, 4, true);
    } else {
      walk(n.left, prec, n.left.kind === 'bin' && PREC[n.left.op] !== prec);
      emit(` ${OP_TEXT[notation][n.op]} `);
      walk(n.right, prec + (n.op === 'and' || n.op === 'or' || n.op === 'xor' ? 0 : 1), n.right.kind === 'bin' && PREC[n.right.op] !== prec);
    }
    if (wrap) emit(')');
    spans.push({ start, end: text.length, node: n });
  };
  walk(a, 0, false);
  return { text, spans };
}

export const toText = (a: Ast, notation: Notation = 'words', names?: Record<string, string>) => format(a, notation, names).text;

/** The smallest sub-expression whose text contains the selection. */
export function spanAt(spans: { start: number; end: number; node: Ast }[], from: number, to = from) {
  let best: Span | undefined;
  for (const s of spans)
    if (s.start <= from && s.end >= to && (!best || s.end - s.start < best.end - best.start)) best = s as Span;
  return best;
}

export function combinationsOf(vars: string[]) {
  const rows: Record<string, boolean>[] = [];
  for (let i = 0; i < 1 << vars.length; i++) {
    const row: Record<string, boolean> = {};
    vars.forEach((v, j) => (row[v] = !!(i & (1 << (vars.length - 1 - j)))));
    rows.push(row);
  }
  return rows;
}

/** Sub-expressions that make useful intermediate columns, innermost first. */
export function intermediates(a: Ast): Ast[] {
  const out: Ast[] = [];
  const walk = (n: Ast) => {
    if (n.kind === 'not') walk(n.arg);
    if (n.kind === 'bin') {
      walk(n.left);
      walk(n.right);
    }
    if (n !== a && (n.kind === 'bin' || n.kind === 'not')) out.push(n);
  };
  walk(a);
  return out;
}

export function tableOf(a: Ast, vars = variables(a).sort(), notation: Notation = 'words') {
  const mids = intermediates(a);
  return {
    vars,
    columns: mids.map((m) => toText(m, notation)),
    rows: combinationsOf(vars).map((row) => ({
      inputs: row,
      mids: mids.map((m) => evalAst(m, row)),
      out: evalAst(a, row),
    })),
  };
}

/** Truth-table equivalence. Variables missing from one side count as unused. */
export function equivalent(a: Ast, b: Ast, vars?: string[]) {
  const all = vars ?? [...new Set([...variables(a), ...variables(b)])];
  if (all.length > 10) return false;
  return combinationsOf(all).every((row) => evalAst(a, row) === evalAst(b, row));
}

export function outputs(a: Ast, vars: string[]) {
  return combinationsOf(vars).map((row) => evalAst(a, row));
}

// ---------------------------------------------------------------------------
// Circuit to expression

/**
 * Reads the expression that drives an output. Each AST node carries the id
 * of the gate or input it came from. Loops and unconnected inputs become
 * "?" so the pupil can see where the circuit is incomplete.
 */
export function fromCircuit(c: Circuit, outputNode: string, names: (n: GraphNode) => string = (n) => varOf(n)): Ast | null {
  const driver = new Map(c.wires.map((w) => [`${w.to.node}.${w.to.port}`, w.from.node]));
  const byId = new Map(c.nodes.map((n) => [n.id, n]));
  const start = driver.get(`${outputNode}.in`);
  if (!start) return null;
  const visiting = new Set<string>();
  const walk = (id: string | undefined): Ast => {
    if (!id || visiting.has(id)) return { kind: 'var', name: '?', span: [0, 0] };
    const n = byId.get(id);
    const t = n && COMPONENTS[n.type];
    if (!n || !t) return { kind: 'var', name: '?', span: [0, 0] };
    if (t.inputs.length === 0) return { kind: 'var', name: names(n), span: [0, 0], ref: id };
    visiting.add(id);
    const arg = (p: string) => walk(driver.get(`${id}.${p}`));
    let out: Ast;
    if (n.type === 'not') out = { kind: 'not', arg: arg('a'), span: [0, 0], ref: id };
    else out = { kind: 'bin', op: n.type as BinOp, left: arg('a'), right: arg('b'), span: [0, 0], ref: id };
    visiting.delete(id);
    return out;
  };
  return walk(start);
}

// ---------------------------------------------------------------------------
// Expression to circuit

export type InputSpec = { type: string; label?: string; var?: string };

/**
 * Builds a tidy left-to-right circuit for an expression: one input component
 * per variable (shared by every gate that uses it, so wires branch), gates in
 * columns by depth, and one output. Returns which circuit node each
 * sub-expression became, for highlighting.
 */
export function toCircuit(
  a: Ast,
  opts: {
    inputs?: Record<string, InputSpec>;
    output?: { type: string; label?: string };
    origin?: { x: number; y: number };
  } = {},
) {
  const nodes: GraphNode[] = [];
  const wires: Wire[] = [];
  const refs = new Map<Ast, string>();
  const ox = opts.origin?.x ?? 40;
  const oy = opts.origin?.y ?? 40;
  const vars = variables(a);
  const depthOf = (n: Ast): number =>
    n.kind === 'var' || n.kind === 'const' ? 0 : n.kind === 'not' ? depthOf(n.arg) + 1 : Math.max(depthOf(n.left), depthOf(n.right)) + 1;
  const total = depthOf(a);
  const colX = (d: number) => ox + 200 + (d - 1) * 130;
  const rowsAt = new Map<number, number>();
  const inputId = new Map<string, string>();
  vars.forEach((v, i) => {
    const spec = opts.inputs?.[v] ?? { type: 'switch', label: v };
    const id = `in_${v}`;
    inputId.set(v, id);
    nodes.push({ id, type: spec.type, x: ox, y: oy + i * 80, label: spec.label ?? v, props: { var: spec.var ?? v } });
  });
  let k = 0;
  let constId: Record<string, string> = {};
  const build = (n: Ast, yHint: number): string => {
    if (n.kind === 'var') {
      const id = inputId.get(n.name)!;
      refs.set(n, id);
      return id;
    }
    if (n.kind === 'const') {
      const key = n.value ? '1' : '0';
      if (!constId[key]) {
        const id = `const_${key}`;
        constId = { ...constId, [key]: id };
        nodes.push({ id, type: 'switch', x: ox, y: oy + (vars.length + nodes.filter((m) => m.id.startsWith('const_')).length) * 80, label: `Always ${key}`, props: { on: n.value, var: id } });
      }
      refs.set(n, constId[key]);
      return constId[key];
    }
    const d = depthOf(n);
    const id = `g${k++}`;
    const used = rowsAt.get(d) ?? 0;
    rowsAt.set(d, used + 1);
    const y = Math.max(oy + used * 90, Math.round(yHint / 10) * 10);
    const node: GraphNode = { id, type: n.kind === 'not' ? 'not' : n.op, x: colX(d), y };
    nodes.push(node);
    refs.set(n, id);
    if (n.kind === 'not') {
      const s = build(n.arg, y);
      wires.push({ id: `w${wires.length}`, from: { node: s, port: 'out' }, to: { node: id, port: 'a' } });
    } else {
      const l = build(n.left, y - 30);
      const r = build(n.right, y + 30);
      wires.push({ id: `w${wires.length}`, from: { node: l, port: 'out' }, to: { node: id, port: 'a' } });
      wires.push({ id: `w${wires.length}`, from: { node: r, port: 'out' }, to: { node: id, port: 'b' } });
    }
    return id;
  };
  const root = build(a, oy + ((vars.length - 1) * 80) / 2);
  const out = opts.output ?? { type: 'lamp', label: 'Q' };
  const outNode: GraphNode = { id: 'out_Q', type: out.type, x: colX(Math.max(total, 1) + 1) - 20, y: oy + Math.max(0, ((vars.length - 1) * 80) / 2), label: out.label };
  nodes.push(outNode);
  wires.push({ id: `w${wires.length}`, from: { node: root, port: 'out' }, to: { node: outNode.id, port: 'in' } });
  return { circuit: { nodes, wires } as Circuit, refs, output: outNode.id };
}
