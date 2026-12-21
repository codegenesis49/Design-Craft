// Shared simulation engine.
//
// Two layers, both pure (no DOM) so the same code drives the animated UI,
// the automated tests and the markers:
//
// 1. Signal graphs: components with typed input/output ports joined by wires.
//    settle() propagates values until the graph is stable. LogicCraft uses it
//    for digital circuits, and the same component model can carry numbers
//    (sensor readings) for embedded and IoT systems.
// 2. Timed systems: a World model (room, greenhouse, junction) stepped in
//    fixed ticks by a controller (thermostat rules, IoT automation rules, a
//    pupil's program). run() records a trace that the UI replays and the
//    marker inspects, so the animation always shows what was computed.

export type Signal = boolean | number;
export type PortRef = { node: string; port: string };
export type GraphNode = {
  id: string;
  type: string;
  x: number;
  y: number;
  label?: string;
  props?: Record<string, Signal | string>;
};
export type Wire = { id: string; from: PortRef; to: PortRef };
export type Graph = { nodes: GraphNode[]; wires: Wire[] };

export type ComponentKind = 'input' | 'sensor' | 'gate' | 'output';

export type ComponentType = {
  type: string;
  label: string;
  kind: ComponentKind;
  inputs: string[];
  outputs: string[];
  description: string;
  /** Environment key a sensor reads, such as "dark" or "motion". */
  senses?: string;
  evaluate: (
    ins: Record<string, Signal>,
    ctx: { props: Record<string, Signal | string>; env: Record<string, Signal> },
  ) => Record<string, Signal>;
};

export type Settled = {
  /** Value on every output port, keyed "node.port". */
  ports: Record<string, Signal>;
  /** Value carried by each wire. */
  wires: Record<string, Signal>;
  /** Value arriving at each input port, keyed "node.port". */
  inputs: Record<string, Signal>;
  stable: boolean;
  iterations: number;
};

const key = (r: PortRef) => `${r.node}.${r.port}`;

export function settle(
  graph: Graph,
  types: Record<string, ComponentType>,
  env: Record<string, Signal> = {},
  maxIterations = 64,
): Settled {
  const ports: Record<string, Signal> = {};
  const driver = new Map<string, string>();
  for (const w of graph.wires) driver.set(key(w.to), key(w.from));
  for (const n of graph.nodes)
    for (const p of types[n.type]?.outputs ?? []) ports[`${n.id}.${p}`] = false;

  let stable = false;
  let i = 0;
  const inputs: Record<string, Signal> = {};
  for (; i < maxIterations && !stable; i++) {
    stable = true;
    for (const n of graph.nodes) {
      const t = types[n.type];
      if (!t) continue;
      const ins: Record<string, Signal> = {};
      for (const p of t.inputs) {
        const src = driver.get(`${n.id}.${p}`);
        ins[p] = src === undefined ? false : (ports[src] ?? false);
        inputs[`${n.id}.${p}`] = ins[p];
      }
      const out = t.evaluate(ins, { props: n.props ?? {}, env });
      for (const p of t.outputs) {
        const k = `${n.id}.${p}`;
        if (ports[k] !== out[p]) {
          ports[k] = out[p] ?? false;
          stable = false;
        }
      }
    }
  }
  const wires: Record<string, Signal> = {};
  for (const w of graph.wires) wires[w.id] = ports[key(w.from)] ?? false;
  return { ports, wires, inputs, stable, iterations: i };
}

export const truthy = (v: Signal | undefined) => v === true || (typeof v === 'number' && v !== 0);

// ---------------------------------------------------------------------------
// Timed systems

export type LogEntry = {
  t: number;
  source: string;
  message: string;
  level: 'info' | 'change' | 'warn' | 'error';
};

export type World<S, A> = {
  initial: () => S;
  /** Readings available to the controller (what the sensors report). */
  sense: (state: S, t: number) => Record<string, number | boolean>;
  /** Advances the physical model by dt seconds under the actuator settings. */
  step: (state: S, actuators: A, dt: number, t: number) => S;
};

export type Controller<A> = (
  sensors: Record<string, number | boolean>,
  t: number,
  previous: A,
) => A;

export type Frame<S, A> = {
  t: number;
  state: S;
  sensors: Record<string, number | boolean>;
  actuators: A;
};

export type Trace<S, A> = { frames: Frame<S, A>[]; log: LogEntry[] };

export function run<S, A extends Record<string, unknown>>(opts: {
  world: World<S, A>;
  controller: Controller<A>;
  initialActuators: A;
  dt: number;
  duration: number;
  /** Optional human-readable names for actuator changes in the log. */
  describe?: (name: string, value: unknown) => string;
}): Trace<S, A> {
  const { world, controller, dt, duration } = opts;
  let state = world.initial();
  let act = opts.initialActuators;
  const frames: Frame<S, A>[] = [];
  const log: LogEntry[] = [];
  for (let t = 0; t <= duration + 1e-9; t += dt) {
    const sensors = world.sense(state, t);
    let next: A;
    try {
      next = controller(sensors, t, act);
    } catch (e) {
      log.push({ t, source: 'controller', level: 'error', message: String(e) });
      break;
    }
    for (const k of Object.keys(next))
      if (next[k] !== act[k])
        log.push({
          t,
          source: k,
          level: 'change',
          message: opts.describe?.(k, next[k]) ?? `${k} → ${String(next[k])}`,
        });
    act = next;
    frames.push({ t, state, sensors, actuators: act });
    state = world.step(state, act, dt, t);
  }
  return { frames, log };
}

/** Formats simulated seconds as a 24-hour clock, for day-long simulations. */
export function clock(seconds: number) {
  const m = Math.floor(seconds / 60) % (24 * 60);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
