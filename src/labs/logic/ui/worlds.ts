// Live environment state for the simulation view. Timed environments step
// their pure world model on animation frames (paused with the simulation);
// the others are sets of conditions the pupil or teacher switches. Every
// world offers the same API so the studio, the truth table ("select a row")
// and the circuit (clicking a sensor) can drive any of them.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ENVIRONMENTS, greenhouse, shop, street, type EnvId, type GreenState, type ShopState, type StreetState } from '../environments';
import { readDevice, sensorByType } from '../../core/devices';

export type WorldAction = { id: string; label: string; run: () => void; pressed?: boolean; disabled?: boolean };

export type World = {
  env: EnvId;
  /** Values the sensors read: Booleans, or numbers for threshold sensors. */
  values: Record<string, boolean | number>;
  /** The Boolean meaning of each condition, using the sensors' default thresholds. */
  conditions: Record<string, boolean>;
  set: (id: string, value: boolean) => void;
  toggle: (id: string) => void;
  actions: WorldAction[];
  street?: StreetState;
  shop?: ShopState;
  green?: GreenState;
  flags: Record<string, boolean>;
  reset: () => void;
};

function useFrames(run: boolean, step: (dt: number) => void) {
  const ref = useRef(step);
  ref.current = step;
  useEffect(() => {
    if (!run) return;
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      ref.current(dt);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [run]);
}

const boolOf = (env: EnvId, values: Record<string, boolean | number>) => {
  const out: Record<string, boolean> = {};
  for (const v of ENVIRONMENTS[env].vars) out[v.id] = readDevice(sensorByType.get(v.sensor), values[v.id]);
  return out;
};

/**
 * @param outputs Displayed state of each environment output (from the circuit).
 * @param paused  Freezes the world clock (the toolbar's Pause).
 */
export function useWorld(env: EnvId, outputs: Record<string, boolean>, paused: boolean, reduced: boolean): World {
  const [flags, setFlags] = useState<Record<string, boolean>>({});
  const [st, setSt] = useState<StreetState>(() => street.initial(false));
  const [sh, setSh] = useState<ShopState>(() => shop.initial());
  const [gr, setGr] = useState<GreenState>(() => greenhouse.initial());
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (ms: number, f: () => void) => timers.current.push(window.setTimeout(f, ms));

  const outRef = useRef(outputs);
  outRef.current = outputs;
  const timed = env === 'streetlight' || env === 'supermarket' || env === 'greenhouse';
  useFrames(timed && !paused, (dt) => {
    if (env === 'streetlight') setSt((s) => street.step(s, reduced ? dt * 0.6 : dt));
    if (env === 'supermarket') setSh((s) => shop.step(s, !!outRef.current.doors, dt));
    if (env === 'greenhouse') setGr((s) => greenhouse.step(s, { sprinkler: !!outRef.current.sprinkler, vent: !!outRef.current.vent }, dt * 0.5));
  });

  let values: Record<string, boolean | number>;
  if (env === 'streetlight') values = street.sense(st);
  else if (env === 'supermarket') {
    const s = shop.sense(sh);
    values = { shop: !!flags.shop, lock: !!flags.lock, outside: s.outside || !!flags.outside, inside: s.inside || !!flags.inside };
  } else if (env === 'greenhouse') values = greenhouse.sense(gr);
  else values = Object.fromEntries(ENVIRONMENTS[env].vars.map((v) => [v.id, !!flags[v.id]]));

  const set = useCallback(
    (id: string, value: boolean) => {
      if (env === 'streetlight') {
        setSt((s) => {
          if (id === 'dark' || id === 'bright') {
            const night = id === 'dark' ? value : !value;
            return { ...s, light: night ? 5 : 90, target: night ? 5 : 90 };
          }
          if (id === 'motion') return value ? { ...s, forced: true } : { ...s, forced: false, walkers: s.walkers.filter((w) => !street.inBeam(w.x)) };
          if (id === 'sound') return { ...s, noise: value ? 1e9 : 0 };
          if (id === 'override') return { ...s, override: value };
          return s;
        });
        return;
      }
      if (env === 'greenhouse') {
        setGr((s) => {
          if (id === 'dry') return { ...s, moisture: value ? 20 : 60 };
          if (id === 'water') return { ...s, tank: value ? 70 : 10 };
          if (id === 'rain') return { ...s, raining: value };
          if (id === 'hot') return { ...s, temp: value ? 31 : 18 };
          return s;
        });
        return;
      }
      if (env === 'supermarket' && (id === 'outside' || id === 'inside') && !value) setSh((s) => ({ ...s, customers: s.customers.filter((c) => c.from !== id) }));
      setFlags((f) => ({ ...f, [id]: value }));
    },
    [env],
  );

  const conditions = boolOf(env, values);
  const toggle = useCallback((id: string) => set(id, !conditions[id]), [set, conditions]); // eslint-disable-line react-hooks/exhaustive-deps

  const reset = () => {
    timers.current.forEach(clearTimeout);
    setFlags({});
    setSt(street.initial(false));
    setSh(shop.initial());
    setGr(greenhouse.initial());
  };

  const actions: WorldAction[] = [];
  const flip = (id: string, label: [string, string]) => ({ id, label: conditions[id] ? label[1] : label[0], run: () => toggle(id), pressed: conditions[id] });
  if (env === 'streetlight') {
    const night = conditions.dark;
    actions.push(
      { id: 'day', label: 'Change to day', run: () => setSt((s) => ({ ...s, target: 90 })), pressed: !night },
      { id: 'night', label: 'Change to night', run: () => setSt((s) => ({ ...s, target: 5 })), pressed: night },
      { id: 'cat', label: 'Release cat', run: () => setSt((s) => street.release(s, 'cat')) },
      { id: 'pedestrian', label: 'Introduce pedestrian', run: () => setSt((s) => street.release(s, 'pedestrian')) },
      { id: 'bicycle', label: 'Passing bicycle', run: () => setSt((s) => street.release(s, 'bicycle')) },
      { id: 'motion', label: 'Trigger motion', run: () => set('motion', true), pressed: st.forced },
      { id: 'still', label: 'Remove movement', run: () => setSt((s) => ({ ...s, forced: false, walkers: [] })) },
      { id: 'brighter', label: 'Increase brightness', run: () => setSt((s) => ({ ...s, target: Math.min(100, s.target + 25), light: Math.min(100, s.light + 25) })) },
      { id: 'noise', label: 'Make a noise', run: () => setSt((s) => ({ ...s, noise: 2.5 })) },
      { id: 'override', label: st.override ? 'Disable manual override' : 'Enable manual override', run: () => set('override', !st.override), pressed: st.override },
    );
  } else if (env === 'supermarket') {
    actions.push(
      { id: 'out', label: 'Customer arrives outside', run: () => setSh((s) => shop.add(s, 'outside')) },
      { id: 'in', label: 'Customer leaves from inside', run: () => setSh((s) => shop.add(s, 'inside')) },
      flip('shop', ['Open the shop', 'Close the shop']),
      flip('lock', ['Turn maintenance lock on', 'Turn maintenance lock off']),
    );
  } else if (env === 'greenhouse') {
    actions.push(
      { id: 'rain', label: gr.raining ? 'Stop the rain' : 'Start rain', run: () => set('rain', !gr.raining), pressed: gr.raining },
      { id: 'dry', label: 'Dry out the soil', run: () => set('dry', true) },
      { id: 'hot', label: 'Heatwave', run: () => set('hot', true) },
      { id: 'cool', label: 'Cool down', run: () => set('hot', false) },
      { id: 'fill', label: 'Fill the tank', run: () => set('water', true) },
      { id: 'empty', label: 'Empty the tank', run: () => set('water', false) },
    );
  } else if (env === 'alarm') {
    actions.push(
      flip('armed', ['Set the alarm', 'Unset the alarm']),
      { id: 'visitor-door', label: 'Visitor opens the door', run: () => { set('door', true); later(2600, () => set('door', false)); } },
      { id: 'visitor-window', label: 'Visitor opens a window', run: () => { set('window', true); later(2600, () => set('window', false)); } },
      flip('motion', ['Someone walks inside', 'Nobody moving inside']),
      flip('smoke', ['Burn the toast (smoke)', 'Clear the smoke']),
      { id: 'bell', label: 'Ring the doorbell', run: () => { set('button', true); later(900, () => set('button', false)); } },
      flip('quiet', ['Quiet mode on', 'Quiet mode off']),
    );
  } else {
    for (const v of ENVIRONMENTS[env].vars) actions.push({ id: v.id, label: v.label, run: () => toggle(v.id), pressed: conditions[v.id] });
  }

  return { env, values, conditions, set, toggle, actions, street: st, shop: sh, green: gr, flags, reset };
}
