// Signal animation. The circuit is evaluated instantly by the engine; this
// only decides what the screen shows while a change travels through it.
// Each "front" step reveals one propagation level: inputs first, then the
// wires leaving them (with a travelling pulse), then the gates they feed,
// and so on until the output device responds. Because the displayed values
// are always taken from two fully settled snapshots, the animation speed can
// never produce a wrong result.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Signal } from '../core/sim';
import { COMPONENTS, evaluate, type Circuit } from './model';
import { levels } from './analyse';

export type Snapshot = {
  ports: Record<string, Signal>;
  inputs: Record<string, Signal>;
  wires: Record<string, Signal>;
};

const EMPTY: Snapshot = { ports: {}, inputs: {}, wires: {} };

/** Mixes two settled snapshots: nodes below the front show the new values. */
export function blend(prev: Snapshot, next: Snapshot, c: Circuit, lv: Map<string, number>, front: number): Snapshot {
  const ports: Record<string, Signal> = {};
  const inputs: Record<string, Signal> = {};
  const wires: Record<string, Signal> = {};
  const shown = (node: string) => (lv.get(node) ?? 0) < front;
  for (const k of Object.keys(next.ports)) ports[k] = shown(k.slice(0, k.lastIndexOf('.'))) ? next.ports[k] : (prev.ports[k] ?? false);
  for (const w of c.wires) wires[w.id] = shown(w.from.node) ? next.wires[w.id] : (prev.wires[w.id] ?? false);
  const driverWire = new Map(c.wires.map((w) => [`${w.to.node}.${w.to.port}`, w.id]));
  const kind = new Map(c.nodes.map((n) => [n.id, COMPONENTS[n.type]?.kind]));
  for (const k of Object.keys(next.inputs)) {
    const node = k.slice(0, k.lastIndexOf('.'));
    const w = driverWire.get(k);
    // Output devices respond one step after the wire reaching them changes.
    if (kind.get(node) === 'output') inputs[k] = shown(node) ? next.inputs[k] : (prev.inputs[k] ?? false);
    else inputs[k] = w ? wires[w] : next.inputs[k];
  }
  return { ports, inputs, wires };
}

/** Wires whose value changes as the front reaches them (for pulses). */
export function changingWires(prev: Snapshot, next: Snapshot, c: Circuit, lv: Map<string, number>, front: number) {
  return c.wires.filter((w) => (lv.get(w.from.node) ?? 0) === front - 1 && !!prev.wires[w.id] !== !!next.wires[w.id]).map((w) => w.id);
}

export const SPEEDS = { slow: 900, normal: 320, fast: 110 } as const;
export type Speed = keyof typeof SPEEDS;

const sig = (s: Snapshot) => JSON.stringify([s.ports, s.wires]);

/**
 * Settles the circuit for the current inputs and animates the change.
 * `outputNodes` lets the output devices be read from the displayed values.
 */
export function usePropagation(
  circuit: Circuit,
  env: Record<string, boolean | number>,
  opts: { paused: boolean; speed: Speed; reduced: boolean; holdBefore?: Set<string> },
) {
  // Worlds rebuild their readings every frame, so key on the values, not the object.
  const envKey = JSON.stringify(env);
  const next = useMemo(() => {
    const r = evaluate(circuit, JSON.parse(envKey) as Record<string, boolean | number>);
    return { snap: { ports: r.ports, inputs: r.inputs, wires: r.wires } as Snapshot, out: r.out, stable: r.stable };
  }, [circuit, envKey]);
  const lv = useMemo(() => levels(circuit), [circuit]);
  const [state, setState] = useState<{ prev: Snapshot; target: Snapshot; front: number; key: number }>(() => ({
    prev: next.snap,
    target: next.snap,
    front: Number.POSITIVE_INFINITY,
    key: 0,
  }));
  const shownRef = useRef<Snapshot>(EMPTY);

  // A new settled state starts a new wave from the inputs.
  useEffect(() => {
    setState((s) => {
      if (sig(s.target) === sig(next.snap)) return s;
      const current = Number.isFinite(s.front) ? shownRef.current : s.target;
      const instant = opts.reduced && !opts.paused;
      return { prev: current, target: next.snap, front: instant ? Number.POSITIVE_INFINITY : 1, key: s.key + 1 };
    });
  }, [next.snap]); // eslint-disable-line react-hooks/exhaustive-deps

  const done = state.front > lv.max;
  // Teacher "pause before output": stop just before an output device responds.
  const holdAt = opts.holdBefore && opts.holdBefore.size ? Math.min(...[...opts.holdBefore].map((id) => lv.of.get(id) ?? 0)) : Number.POSITIVE_INFINITY;
  const held = !done && state.front >= holdAt && state.front <= lv.max;

  useEffect(() => {
    if (done || opts.paused || held) return;
    const t = setTimeout(() => setState((s) => ({ ...s, front: s.front + 1 })), SPEEDS[opts.speed]);
    return () => clearTimeout(t);
  }, [state.front, state.key, done, opts.paused, opts.speed, held]);

  const display = useMemo(
    () => (done ? state.target : blend(state.prev, state.target, circuit, lv.of, state.front)),
    [state, circuit, lv, done],
  );
  shownRef.current = display;
  const pulses = useMemo(
    () => (done || opts.reduced ? [] : changingWires(state.prev, state.target, circuit, lv.of, state.front)),
    [state, circuit, lv, done, opts.reduced],
  );
  return {
    display,
    settled: next.snap,
    out: next.out,
    stable: next.stable,
    front: state.front,
    max: lv.max,
    levels: lv.of,
    busy: !done,
    held,
    pulses,
    waveKey: state.key,
    step: () => setState((s) => ({ ...s, front: Math.min(s.front + 1, lv.max + 1) })),
    finish: () => setState((s) => ({ ...s, front: Number.POSITIVE_INFINITY })),
    stepMs: SPEEDS[opts.speed],
  };
}
