// LogicCraft component library and circuit analysis, built on the shared
// signal-graph engine. Pure: used by the editor, the marker and the tests.
import { settle, truthy, type ComponentType, type Graph, type Signal } from '../core/sim';

const b = (v: Signal | undefined) => truthy(v);

/**
 * Input components read their value from the environment when the
 * environment names their variable (a scenario drives it), otherwise from
 * their own "on" property (the pupil toggles it in the sandbox).
 */
const source = (type: string, label: string, senses: string, description: string, kind: 'input' | 'sensor'): ComponentType => ({
  type,
  label,
  kind,
  inputs: [],
  outputs: ['out'],
  senses,
  description,
  evaluate: (_i, { props, env }) => {
    const v = String(props.var ?? senses);
    return { out: v in env ? b(env[v]) : b(props.on as Signal) };
  },
});

const output = (type: string, label: string, description: string): ComponentType => ({
  type,
  label,
  kind: 'output',
  inputs: ['in'],
  outputs: [],
  description,
  evaluate: () => ({}),
});

export const COMPONENTS: Record<string, ComponentType> = {
  switch: source('switch', 'Switch', 'switch', 'A toggle switch. Click it to change between 0 and 1.', 'input'),
  ldr: source('ldr', 'Darkness sensor', 'dark', 'A light-dependent resistor. Outputs 1 when it is dark.', 'sensor'),
  pir: source('pir', 'Motion sensor', 'motion', 'A passive infrared (PIR) sensor. Outputs 1 when it detects movement.', 'sensor'),
  proximity: source('proximity', 'Proximity sensor', 'near', 'Outputs 1 when a person is close to the door.', 'sensor'),
  thermo: source('thermo', 'Temperature sensor', 'hot', 'Outputs 1 when the temperature is above its threshold.', 'sensor'),
  window: source('window', 'Window sensor', 'open', 'A magnetic contact. Outputs 1 when the window is open.', 'sensor'),
  rain: source('rain', 'Rain sensor', 'rain', 'Outputs 1 when it is raining.', 'sensor'),
  armed: source('armed', 'Alarm set switch', 'armed', 'Outputs 1 when the owner has set the alarm.', 'input'),
  and: {
    type: 'and',
    label: 'AND gate',
    kind: 'gate',
    inputs: ['a', 'b'],
    outputs: ['out'],
    description: 'Outputs 1 only when both inputs are 1.',
    evaluate: (i) => ({ out: b(i.a) && b(i.b) }),
  },
  or: {
    type: 'or',
    label: 'OR gate',
    kind: 'gate',
    inputs: ['a', 'b'],
    outputs: ['out'],
    description: 'Outputs 1 when either input, or both, is 1.',
    evaluate: (i) => ({ out: b(i.a) || b(i.b) }),
  },
  not: {
    type: 'not',
    label: 'NOT gate',
    kind: 'gate',
    inputs: ['a'],
    outputs: ['out'],
    description: 'Outputs the opposite of its input.',
    evaluate: (i) => ({ out: !b(i.a) }),
  },
  // Beyond GCSE: offered only in the sandbox, marked as enrichment.
  xor: {
    type: 'xor',
    label: 'XOR gate',
    kind: 'gate',
    inputs: ['a', 'b'],
    outputs: ['out'],
    description: 'Enrichment (beyond J277): outputs 1 when exactly one input is 1.',
    evaluate: (i) => ({ out: b(i.a) !== b(i.b) }),
  },
  lamp: output('lamp', 'Lamp', 'Lights up when its input is 1.'),
  buzzer: output('buzzer', 'Alarm', 'Sounds when its input is 1.'),
  motor: output('motor', 'Motor', 'Turns when its input is 1.'),
  door: output('door', 'Door motor', 'Opens the door when its input is 1.'),
  vent: output('vent', 'Vent motor', 'Opens the vent when its input is 1.'),
};

export const ENRICHMENT = new Set(['xor']);

export type Variable = { id: string; label: string; on: string; off: string };

export type Circuit = Graph;

/** Variables a circuit depends on, in a stable order (A, B, C...). */
export function circuitInputs(c: Circuit) {
  const seen: { id: string; node: string; label: string }[] = [];
  for (const n of c.nodes) {
    const t = COMPONENTS[n.type];
    if (!t || t.outputs.length === 0 || t.inputs.length > 0) continue;
    const v = String(n.props?.var ?? (n.type === 'switch' ? n.id : t.senses));
    if (!seen.some((s) => s.id === v)) seen.push({ id: v, node: n.id, label: n.label ?? t.label });
  }
  return seen;
}

export function outputsOf(c: Circuit) {
  return c.nodes.filter((n) => COMPONENTS[n.type]?.kind === 'output');
}

/** Env that sets every switch by its own id, used for truth tables. */
function envFor(c: Circuit, values: Record<string, boolean>) {
  const env: Record<string, Signal> = { ...values };
  return env;
}

export function evaluate(c: Circuit, values: Record<string, boolean>) {
  // Switches without a var are addressed by node id.
  const graph: Circuit = {
    ...c,
    nodes: c.nodes.map((n) =>
      n.type === 'switch' && n.props?.var === undefined ? { ...n, props: { ...n.props, var: n.id } } : n,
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
      const v = String(n.props?.var ?? (n.type === 'switch' ? n.id : t.senses));
      return names[v] ?? n.label ?? t.label;
    }
    const arg = (p: string) => walk(driver.get(`${id}.${p}`), depth + 1);
    if (n.type === 'not') return `NOT ${arg('a')}`;
    return `(${arg('a')} ${n.type.toUpperCase()} ${arg('b')})`;
  };
  return walk(driver.get(`${outputNode}.in`), 0);
}
