// A world store: holds one environment's state outside React and runs its
// clock on animation frames. Only the scene subscribes to every frame; the
// editor subscribes to the sensor readings, which notify only when a reading
// actually changes. This keeps the circuit editor still while the scene
// animates (the cause of the old canvas flicker and per-frame re-renders).
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { readDevice, sensorByType } from '../../core/devices';
import { ENVIRONMENTS, type EnvId } from '../environments';
import { WORLDS, type Control, type Outputs, type WorldDef } from './models';

export type Readings = { values: Record<string, boolean | number>; conditions: Record<string, boolean> };

const boolOf = (env: EnvId, values: Record<string, boolean | number>) => {
  const out: Record<string, boolean> = {};
  for (const v of ENVIRONMENTS[env].vars) out[v.id] = readDevice(sensorByType.get(v.sensor), values[v.id]);
  return out;
};

export class WorldStore<S = unknown> {
  readonly env: EnvId;
  readonly def: WorldDef<S>;
  state: S;
  outputs: Outputs = {};
  readings: Readings;
  private frameSubs = new Set<() => void>();
  private readSubs = new Set<() => void>();
  private readKey = '';
  private raf = 0;
  private last = 0;
  private running = false;
  speed = 1;

  constructor(env: EnvId) {
    this.env = env;
    this.def = WORLDS[env] as WorldDef<S>;
    this.state = this.def.initial();
    this.readings = this.read();
    this.readKey = JSON.stringify(this.readings.values);
  }

  private read(): Readings {
    const values = this.def.sense(this.state);
    return { values, conditions: boolOf(this.env, values) };
  }

  private commit(next: S) {
    if (next === this.state) return;
    this.state = next;
    const r = this.read();
    const key = JSON.stringify(r.values);
    if (key !== this.readKey) {
      this.readKey = key;
      this.readings = r;
      this.readSubs.forEach((f) => f());
    }
    this.frameSubs.forEach((f) => f());
    this.wake();
  }

  /** Advance the clock by dt seconds (used by the frame loop and by tests). */
  tick(dt: number) {
    this.commit(this.def.step(this.state, this.outputs, dt * this.speed));
  }

  setOutputs(o: Outputs) {
    const changed = Object.keys({ ...o, ...this.outputs }).some((k) => o[k] !== this.outputs[k]);
    if (!changed) return;
    this.outputs = o;
    this.frameSubs.forEach((f) => f());
    this.wake();
  }

  set = (id: string, value: boolean) => this.commit(this.def.set(this.state, id, value));
  toggle = (id: string) => this.set(id, !this.readings.conditions[id]);
  apply = (c: Control<S>) => this.commit(c.apply(this.state));
  controls = (): Control<S>[] => this.def.controls(this.state);
  notice = (): string | null => this.def.notice?.(this.state, this.outputs) ?? null;
  reset = () => this.commit(this.def.initial());

  subscribeFrame = (f: () => void) => {
    this.frameSubs.add(f);
    return () => void this.frameSubs.delete(f);
  };
  subscribeReadings = (f: () => void) => {
    this.readSubs.add(f);
    return () => void this.readSubs.delete(f);
  };

  /** Start the clock; it sleeps by itself whenever nothing is moving. */
  start() {
    this.running = true;
    this.wake();
  }
  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }
  private inLoop = false;
  private wake() {
    if (!this.running || this.raf || this.inLoop || typeof requestAnimationFrame === 'undefined') return;
    this.last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      this.raf = 0;
      this.inLoop = true;
      try {
        this.commit(this.def.step(this.state, this.outputs, dt * this.speed));
      } finally {
        this.inLoop = false;
      }
      // Keep running while something moves; otherwise sleep until the next change.
      if (this.running && (this.def.busy?.(this.state) ?? true)) this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }
}

/** One store per environment for the lifetime of the component. */
export function useWorldStore(env: EnvId, paused: boolean, reduced: boolean): WorldStore {
  const store = useMemo(() => new WorldStore(env), [env]);
  useEffect(() => {
    store.speed = reduced ? 0.6 : 1;
  }, [store, reduced]);
  useEffect(() => {
    if (paused) return;
    store.start();
    return () => store.stop();
  }, [store, paused]);
  return store;
}

/** Sensor readings; re-renders only when a reading changes. */
export function useReadings(store: WorldStore): Readings {
  return useSyncExternalStore(store.subscribeReadings, () => store.readings, () => store.readings);
}

/** The full world state; re-renders on every frame. Use only in the scene. */
export function useWorldFrame<S>(store: WorldStore<S>): { state: S; outputs: Outputs } {
  const ref = useRef<{ state: S; outputs: Outputs }>({ state: store.state, outputs: store.outputs });
  const get = () => {
    if (ref.current.state !== store.state || ref.current.outputs !== store.outputs) ref.current = { state: store.state, outputs: store.outputs };
    return ref.current;
  };
  return useSyncExternalStore(store.subscribeFrame, get, get);
}

/** The part of a world the editor, truth table and demo tools use. */
export type World = {
  env: EnvId;
  values: Record<string, boolean | number>;
  conditions: Record<string, boolean>;
  set: (id: string, value: boolean) => void;
  toggle: (id: string) => void;
  reset: () => void;
  store: WorldStore;
};

export function useWorld(env: EnvId, paused: boolean, reduced: boolean): World {
  const store = useWorldStore(env, paused, reduced);
  const r = useReadings(store);
  return useMemo(() => ({ env, values: r.values, conditions: r.conditions, set: store.set, toggle: store.toggle, reset: store.reset, store }), [env, r, store]);
}
