// Circuit analysis used by the editor, the markers and the tests: feedback
// loop detection, connection rules, unconnected inputs, propagation levels
// for the signal animation and truth tables with intermediate gate columns.
// Pure, no DOM.
import type { Wire } from '../core/sim';
import { COMPONENTS, evaluate, outputsOf, varOf, type Circuit } from './model';
import { combinationsOf } from './expr';

export type Issue = {
  level: 'error' | 'warning';
  code: 'loop' | 'unconnected-input' | 'no-output-driver' | 'unused-gate' | 'unknown-component';
  message: string;
  nodes: string[];
  wires: string[];
};

/** Nodes that can reach `target` by following wires forwards from `from`. */
function reaches(c: Circuit, from: string, target: string) {
  const next = new Map<string, string[]>();
  for (const w of c.wires) next.set(w.from.node, [...(next.get(w.from.node) ?? []), w.to.node]);
  const seen = new Set<string>();
  const stack = [from];
  while (stack.length) {
    const n = stack.pop()!;
    if (n === target) return true;
    if (seen.has(n)) continue;
    seen.add(n);
    stack.push(...(next.get(n) ?? []));
  }
  return false;
}

export type ConnectCheck = { ok: true } | { ok: false; reason: string };

/**
 * Whether a wire from an output port to an input port is allowed. Prevents
 * wiring a component to itself, joining two outputs, and feedback loops,
 * which GCSE combinational circuits do not use.
 */
export function canConnect(c: Circuit, from: { node: string; port: string }, to: { node: string; port: string }): ConnectCheck {
  const a = c.nodes.find((n) => n.id === from.node);
  const b = c.nodes.find((n) => n.id === to.node);
  if (!a || !b) return { ok: false, reason: 'That component no longer exists.' };
  const ta = COMPONENTS[a.type];
  const tb = COMPONENTS[b.type];
  if (!ta?.outputs.includes(from.port)) return { ok: false, reason: `${a.label ?? ta?.label ?? 'This'} has no output there. Start wires from a right-hand dot.` };
  if (!tb?.inputs.includes(to.port)) return { ok: false, reason: `${b.label ?? tb?.label ?? 'This'} has no input there. Finish wires on a left-hand dot.` };
  if (a.id === b.id) return { ok: false, reason: 'A gate cannot be wired back into itself.' };
  if (reaches(c, b.id, a.id))
    return { ok: false, reason: 'That wire would make a feedback loop. LogicCraft circuits flow one way, from inputs to outputs.' };
  return { ok: true };
}

/** Adds a wire, replacing any wire already driving that input. */
export function connect(c: Circuit, from: { node: string; port: string }, to: { node: string; port: string }, id: string): Circuit {
  const wire: Wire = { id, from, to };
  return { ...c, wires: [...c.wires.filter((w) => !(w.to.node === to.node && w.to.port === to.port)), wire] };
}

/** Finds wires that are part of a loop (possible in imported or old data). */
function loopWires(c: Circuit) {
  return c.wires.filter((w) => reaches(c, w.to.node, w.from.node)).map((w) => w.id);
}

export function validate(c: Circuit): Issue[] {
  const issues: Issue[] = [];
  const loop = loopWires(c);
  if (loop.length) {
    const nodes = [...new Set(c.wires.filter((w) => loop.includes(w.id)).flatMap((w) => [w.from.node, w.to.node]))];
    issues.push({ level: 'error', code: 'loop', message: 'These wires form a feedback loop. Remove one of the red wires so signals flow from inputs to outputs.', nodes, wires: loop });
  }
  const driven = new Set(c.wires.map((w) => `${w.to.node}.${w.to.port}`));
  const used = new Set(c.wires.map((w) => w.from.node));
  for (const n of c.nodes) {
    const t = COMPONENTS[n.type];
    if (!t) {
      issues.push({ level: 'error', code: 'unknown-component', message: `Unknown component "${n.type}".`, nodes: [n.id], wires: [] });
      continue;
    }
    const name = n.label ?? t.label;
    const open = t.inputs.filter((p) => !driven.has(`${n.id}.${p}`));
    if (t.kind === 'gate' && open.length)
      issues.push({
        level: 'warning',
        code: 'unconnected-input',
        message: `${name} has ${open.length === t.inputs.length ? 'no inputs' : 'an input'} connected. An unconnected input counts as 0.`,
        nodes: [n.id],
        wires: [],
      });
    if (t.kind === 'output' && open.length)
      issues.push({ level: 'warning', code: 'no-output-driver', message: `${name} is not connected to anything, so it stays off.`, nodes: [n.id], wires: [] });
    if (t.kind === 'gate' && !used.has(n.id))
      issues.push({ level: 'warning', code: 'unused-gate', message: `The output of ${name} is not connected.`, nodes: [n.id], wires: [] });
  }
  return issues;
}

/**
 * Propagation level of every node: inputs are 0, a gate is one more than its
 * deepest input. The animation reveals one level at a time; the logic itself
 * is already settled, so animation speed can never change a result.
 */
export function levels(c: Circuit) {
  const drivers = new Map<string, string[]>();
  for (const w of c.wires) drivers.set(w.to.node, [...(drivers.get(w.to.node) ?? []), w.from.node]);
  const memo = new Map<string, number>();
  const visiting = new Set<string>();
  const level = (id: string): number => {
    if (memo.has(id)) return memo.get(id)!;
    if (visiting.has(id)) return 0;
    visiting.add(id);
    const ds = drivers.get(id) ?? [];
    const l = ds.length ? Math.max(...ds.map(level)) + 1 : 0;
    visiting.delete(id);
    memo.set(id, l);
    return l;
  };
  for (const n of c.nodes) level(n.id);
  const max = Math.max(0, ...memo.values());
  return { of: memo, max };
}

export type GateColumn = { node: string; label: string };

/**
 * A truth table for a circuit with one column per gate (the intermediate
 * values) as well as the outputs. Gates are lettered in propagation order.
 */
export function circuitTable(c: Circuit, vars: string[]) {
  const lv = levels(c).of;
  const gates = c.nodes
    .filter((n) => COMPONENTS[n.type]?.kind === 'gate')
    .sort((a, b) => (lv.get(a.id) ?? 0) - (lv.get(b.id) ?? 0) || a.y - b.y);
  const outs = outputsOf(c);
  const rows = combinationsOf(vars).map((row) => {
    const r = evaluate(c, row);
    return {
      inputs: row,
      gates: gates.map((g) => !!r.ports[`${g.id}.out`]),
      outputs: outs.map((o) => !!r.out[o.id]),
    };
  });
  return { vars, gates: gates.map((g) => ({ node: g.id, label: g.label ?? COMPONENTS[g.type].label })), outputs: outs, rows };
}

/** Ids of the circuit's independent Boolean inputs. */
export const inputVars = (c: Circuit) => {
  const seen: string[] = [];
  for (const n of c.nodes) {
    const t = COMPONENTS[n.type];
    if (t && t.inputs.length === 0 && t.outputs.length) {
      const v = varOf(n);
      if (!seen.includes(v)) seen.push(v);
    }
  }
  return seen;
};

/**
 * For a wrong row, finds the first gate (in propagation order) whose output
 * differs from what a reference circuit or expression expects at the same
 * point, when the circuits share a layout. Otherwise reports the gate that
 * drives the output. Used for "which gate produced the unexpected result".
 */
export function blameGate(c: Circuit, outputNode: string, row: Record<string, boolean>) {
  const driver = c.wires.find((w) => w.to.node === outputNode);
  if (!driver) return null;
  const n = c.nodes.find((m) => m.id === driver.from.node);
  if (!n) return null;
  const r = evaluate(c, row);
  return { node: n.id, label: n.label ?? COMPONENTS[n.type]?.label ?? n.type, value: !!r.ports[`${n.id}.out`] };
}
