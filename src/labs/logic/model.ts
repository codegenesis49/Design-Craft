// LogicCraft component library and circuit analysis, built on the shared
// signal-graph engine. Pure: used by the editor, the marker and the tests.
import { settle, truthy, type ComponentType, type Graph, type Signal } from '../core/sim';
import { ACTUATORS, SENSORS, readDevice, type ActuatorDef, type SensorDef } from '../core/devices';

const b = (v: Signal | undefined) => truthy(v);

/** Inputs that are addressed by their own id unless given a variable. */
const SELF_ADDRESSED = new Set(['switch', 'button']);

/** Variables that were renamed after circuits using them had been saved. */
const RENAMED = new Map([['amara', 'stoneA'], ['finn', 'stoneB']]);
const current = (v: string) => RENAMED.get(v) ?? v;

/** The environment variable an input component reads. */
export function varOf(n: { id: string; type: string; props?: Record<string, Signal | string> }) {
  const t = COMPONENTS[n.type];
  return current(String(n.props?.var ?? (SELF_ADDRESSED.has(n.type) ? n.id : (t?.senses ?? n.id))));
}

/**
 * Input components read their value from the environment when the
 * environment names their variable (a scenario drives it), otherwise from
 * their own "on" property (the pupil toggles it in the sandbox). Threshold
 * sensors turn a numeric reading into 0 or 1.
 */
const source = (d: SensorDef): ComponentType => ({
  type: d.type,
  label: d.label,
  kind: d.category === 'inputs' ? 'input' : 'sensor',
  inputs: [],
  outputs: ['out'],
  senses: d.senses,
  description: `${d.description} ${d.meaning}; ${d.zero}.`,
  evaluate: (_i, { props, env }) => {
    const v = current(String(props.var ?? (SELF_ADDRESSED.has(d.type) ? '' : d.senses)));
    return { out: v && v in env ? readDevice(d, env[v], props) : b(props.on as Signal) };
  },
});

const output = (a: ActuatorDef): ComponentType => ({
  type: a.type,
  label: a.label,
  kind: 'output',
  inputs: ['in'],
  outputs: [],
  description: a.description,
  evaluate: () => ({}),
});

const gate = (type: string, label: string, inputs: string[], description: string, f: (a: boolean, c: boolean) => boolean): ComponentType => ({
  type,
  label,
  kind: 'gate',
  inputs,
  outputs: ['out'],
  description,
  evaluate: (i) => ({ out: f(b(i.a), b(i.b)) }),
});

export const GATES: Record<string, ComponentType> = {
  and: gate('and', 'AND gate', ['a', 'b'], 'Outputs 1 only when both inputs are 1.', (x, y) => x && y),
  or: gate('or', 'OR gate', ['a', 'b'], 'Outputs 1 when either input, or both, is 1.', (x, y) => x || y),
  not: gate('not', 'NOT gate', ['a'], 'Outputs the opposite of its input.', (x) => !x),
  // Beyond GCSE J277: offered as enrichment.
  nand: gate('nand', 'NAND gate', ['a', 'b'], 'Enrichment (beyond J277): NOT AND. Outputs 0 only when both inputs are 1.', (x, y) => !(x && y)),
  nor: gate('nor', 'NOR gate', ['a', 'b'], 'Enrichment (beyond J277): NOT OR. Outputs 1 only when both inputs are 0.', (x, y) => !(x || y)),
  xor: gate('xor', 'XOR gate', ['a', 'b'], 'Enrichment (beyond J277): outputs 1 when exactly one input is 1.', (x, y) => x !== y),
  xnor: gate('xnor', 'XNOR gate', ['a', 'b'], 'Enrichment (beyond J277): outputs 1 when both inputs are the same.', (x, y) => x === y),
};

export const COMPONENTS: Record<string, ComponentType> = {
  ...Object.fromEntries(SENSORS.map((d) => [d.type, source(d)])),
  ...GATES,
  ...Object.fromEntries(ACTUATORS.map((a) => [a.type, output(a)])),
};

/** Gates beyond the J277 specification. */
export const ENRICHMENT = new Set(['xor', 'nand', 'nor', 'xnor']);
export const CORE_GATES = ['and', 'or', 'not'];

export type Variable = { id: string; label: string; on: string; off: string };

export type Circuit = Graph;

/** Variables a circuit depends on, in a stable order (A, B, C...). */
export function circuitInputs(c: Circuit) {
  const seen: { id: string; node: string; label: string }[] = [];
  for (const n of c.nodes) {
    const t = COMPONENTS[n.type];
    if (!t || t.outputs.length === 0 || t.inputs.length > 0) continue;
    const v = varOf(n);
    if (!seen.some((s) => s.id === v)) seen.push({ id: v, node: n.id, label: n.label ?? t.label });
  }
  return seen;
}

export function outputsOf(c: Circuit) {
  return c.nodes.filter((n) => COMPONENTS[n.type]?.kind === 'output');
}

/** Env that sets every switch by its own id, used for truth tables. */
function envFor(c: Circuit, values: Record<string, boolean | number>) {
  const env: Record<string, Signal> = { ...values };
  return env;
}

export function evaluate(c: Circuit, values: Record<string, boolean | number>) {
  // Switches without a var are addressed by node id.
  const graph: Circuit = {
    ...c,
    nodes: c.nodes.map((n) =>
      SELF_ADDRESSED.has(n.type) && n.props?.var === undefined ? { ...n, props: { ...n.props, var: n.id } } : n,
    ),
  };
  const s = settle(graph, COMPONENTS, envFor(graph, values));
  const out: Record<string, boolean> = {};
  for (const n of outputsOf(c)) out[n.id] = b(s.inputs[`${n.id}.in`]);
  return { ...s, out };
}

export function combinations(vars: string[]) {
  const rows: Record<string, boolean>[] = [];
  for (let i = 0; i < 1 << vars.length; i++) {
    const row: Record<string, boolean> = {};
    vars.forEach((v, j) => (row[v] = !!(i & (1 << (vars.length - 1 - j)))));
    rows.push(row);
  }
  return rows;
}

export const comboKey = (vars: string[], row: Record<string, boolean>) =>
  vars.map((v) => (row[v] ? '1' : '0')).join('');

export function truthTable(c: Circuit, vars = circuitInputs(c).map((v) => v.id)) {
  const outs = outputsOf(c);
  return combinations(vars).map((row) => {
    const r = evaluate(c, row);
    return { inputs: row, outputs: outs.map((o) => r.out[o.id]) };
  });
}

/** Does the output at node depend on the variable at all? */
export function dependsOn(c: Circuit, outputNode: string, variable: string, vars: string[]) {
  return combinations(vars.filter((v) => v !== variable)).some((row) => {
    const a = evaluate(c, { ...row, [variable]: false }).out[outputNode];
    const z = evaluate(c, { ...row, [variable]: true }).out[outputNode];
    return a !== z;
  });
}

/** Counts gates, for "fewest gates" feedback. */
export const gateCount = (c: Circuit) => c.nodes.filter((n) => COMPONENTS[n.type]?.kind === 'gate').length;

/** Removes wires that point at missing nodes or ports, and duplicate drivers. */
export function clean(c: Circuit): Circuit {
  const ids = new Set(c.nodes.map((n) => n.id));
  const seen = new Set<string>();
  const wires = c.wires.filter((w) => {
    if (!ids.has(w.from.node) || !ids.has(w.to.node)) return false;
    const k = `${w.to.node}.${w.to.port}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return { nodes: c.nodes, wires };
}

/** Boolean expression for an output, e.g. "(D AND M)". Handy for feedback. */
export function expression(c: Circuit, outputNode: string, names: Record<string, string> = {}): string {
  const driver = new Map(c.wires.map((w) => [`${w.to.node}.${w.to.port}`, w.from.node]));
  const node = new Map(c.nodes.map((n) => [n.id, n]));
  const walk = (id: string | undefined, depth: number): string => {
    if (!id || depth > 12) return '0';
    const n = node.get(id)!;
    const t = COMPONENTS[n.type];
    if (!t) return '?';
    if (t.inputs.length === 0) {
      const v = varOf(n);
      return names[v] ?? n.label ?? t.label;
    }
    const arg = (p: string) => walk(driver.get(`${id}.${p}`), depth + 1);
    if (n.type === 'not') return `NOT ${arg('a')}`;
    if (t.kind !== 'gate') return '?';
    return `(${arg('a')} ${n.type.toUpperCase()} ${arg('b')})`;
  };
  return walk(driver.get(`${outputNode}.in`), 0);
}
