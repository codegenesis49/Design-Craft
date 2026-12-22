// Pure world models for the LogicCraft environments.
//
// Every world follows the same contract (WorldDef): an initial state, a step
// function that advances time using the outputs of the pupil's circuit, the
// readings its sensors take, a way to force a condition (truth-table rows,
// clicking a sensor) and the controls offered to the pupil. Scenes only draw
// a state; nothing here knows the correct answer to a challenge. Positions are
// in scene units (800 × 330), shared by drawing and detection.

import { street, shop, greenhouse, type StreetState, type ShopState, type GreenState, DOORWAY, type EnvId } from '../environments';

export type Outputs = Record<string, boolean | undefined>;

export type Control<S> = {
  id: string;
  label: string;
  apply: (s: S) => S;
  pressed?: boolean;
  /** Sensor ids this control is about; hidden when a challenge uses none of them. Empty = always shown. */
  uses?: string[];
};

export type WorldDef<S> = {
  initial: () => S;
  /** dt in seconds. Pure. */
  step: (s: S, out: Outputs, dt: number) => S;
  sense: (s: S) => Record<string, boolean | number>;
  set: (s: S, id: string, value: boolean) => S;
  controls: (s: S) => Control<S>[];
  /** A short message about what is happening, e.g. a consequence of a wrong circuit. */
  notice?: (s: S, out: Outputs) => string | null;
  /** True while something is moving, so the clock must run. */
  busy?: (s: S) => boolean;
};

const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const toward = (v: number, target: number, rate: number) => (Math.abs(target - v) <= rate ? target : v + Math.sign(target - v) * rate);
const walkTo = (x: number, target: number, speed: number, dt: number) => toward(x, target, speed * dt);

// ---------------------------------------------------------------------------
// Home (beginner challenges): a person walks to a wall switch and presses it.

export const HOME = { switches: { A: 120, B: 200, C: 280 } as Record<string, number>, mat: { from: 610, to: 720 }, start: 470, reach: 34 };

export type HomeState = {
  t: number;
  sw: Record<string, boolean>;
  person: { x: number; goal: number; then: string | null; pressT: number };
  onMat: boolean;
  light: number;
  lightTarget: number;
};

export const home: WorldDef<HomeState> = {
  initial: () => ({ t: 0, sw: { A: false, B: false, C: false }, person: { x: HOME.start, goal: HOME.start, then: null, pressT: 0 }, onMat: false, light: 90, lightTarget: 90 }),
  step(s, _out, dt) {
    let { x, goal, then, pressT } = s.person;
    let sw = s.sw;
    x = walkTo(x, goal, 260, dt);
    pressT = Math.max(0, pressT - dt);
    if (x === goal && then) {
      if (then.startsWith('switch:')) {
        const k = then.slice(7);
        sw = { ...sw, [k]: !sw[k] };
        pressT = 0.4;
      }
      then = null;
    }
    const onMat = x >= HOME.mat.from && x <= HOME.mat.to;
    return { ...s, t: s.t + dt, sw, person: { x, goal, then, pressT }, onMat, light: toward(s.light, s.lightTarget, 50 * dt) };
  },
  sense: (s) => ({ A: s.sw.A, B: s.sw.B, C: s.sw.C, weight: s.onMat, bright: s.light }),
  set(s, id, value) {
    if (id in s.sw) return { ...s, sw: { ...s.sw, [id]: value } };
    if (id === 'weight') {
      const x = value ? (HOME.mat.from + HOME.mat.to) / 2 : HOME.start;
      return { ...s, onMat: value, person: { ...s.person, x, goal: x, then: null } };
    }
    if (id === 'bright') return { ...s, light: value ? 90 : 5, lightTarget: value ? 90 : 5 };
    return s;
  },
  controls: (s) => [
    ...['A', 'B', 'C'].map((k) => ({
      id: `press-${k}`,
      label: `Press wall switch ${k}`,
      uses: [k],
      pressed: s.sw[k],
      apply: (x: HomeState) => ({ ...x, person: { ...x.person, goal: HOME.switches[k] + HOME.reach, then: `switch:${k}` } }),
    })),
    { id: 'mat', label: s.onMat || s.person.goal === 610 + 50 ? 'Step off the doormat' : 'Walk onto the doormat', uses: ['weight'], pressed: s.onMat, apply: (x) => ({ ...x, person: { ...x.person, goal: x.onMat || x.person.goal === 660 ? HOME.start : 660, then: null } }) },
    { id: 'day', label: 'Day', uses: ['bright'], pressed: s.lightTarget > 50, apply: (x) => ({ ...x, lightTarget: 90 }) },
    { id: 'night', label: 'Night', uses: ['bright'], pressed: s.lightTarget < 50, apply: (x) => ({ ...x, lightTarget: 5 }) },
  ],
  busy: (s) => s.person.x !== s.person.goal || s.light !== s.lightTarget || s.person.pressT > 0,
};

// ---------------------------------------------------------------------------
// Streetlight: wraps the street model (detection zone faces the approach).

export const streetWorld: WorldDef<StreetState> = {
  initial: () => street.initial(false),
  step: (s, _o, dt) => street.step(s, dt),
  sense: (s) => street.sense(s),
  set(s, id, value) {
    if (id === 'dark' || id === 'bright') {
      const night = id === 'dark' ? value : !value;
      return { ...s, light: night ? 5 : 90, target: night ? 5 : 90 };
    }
    if (id === 'motion') return value ? { ...s, forced: true } : { ...s, forced: false, walkers: s.walkers.filter((w) => !street.detects(w)) };
    if (id === 'sound') return { ...s, noise: value ? 1e9 : 0 };
    if (id === 'override') return { ...s, override: value };
    return s;
  },
  controls: (s) => [
    { id: 'day', label: 'Day', uses: ['dark', 'bright'], pressed: s.target > 50, apply: (x) => ({ ...x, target: 90 }) },
    { id: 'night', label: 'Night', uses: ['dark', 'bright'], pressed: s.target < 50, apply: (x) => ({ ...x, target: 5 }) },
    { id: 'cat', label: 'Release cat', uses: ['motion'], apply: (x) => street.release(x, 'cat') },
    { id: 'pedestrian', label: 'Pedestrian', uses: ['motion'], apply: (x) => street.release(x, 'pedestrian') },
    { id: 'bicycle', label: 'Cyclist', uses: ['motion', 'sound'], apply: (x) => street.release(x, 'bicycle') },
    { id: 'car', label: 'Passing car', uses: ['motion'], apply: (x) => street.release(x, 'car') },
    { id: 'noise', label: 'Make a noise', uses: ['sound'], apply: (x) => ({ ...x, noise: 2.5 }) },
    { id: 'override', label: s.override ? 'Override off' : 'Override on', uses: ['override'], pressed: s.override, apply: (x) => ({ ...x, override: !x.override }) },
  ],
  busy: (s) => s.walkers.length > 0 || s.light !== s.target || s.noise > 0,
};

// ---------------------------------------------------------------------------
// Supermarket doors: shoppers with bags walk up, wait, go in and come out.

export const doorWorld: WorldDef<ShopState & { flags: Record<string, boolean> }> = {
  initial: () => ({ ...shop.initial(), flags: { shop: true } }),
  step: (s, out, dt) => ({ ...s, ...shop.step(s, !!out.doors, dt) }),
  sense(s) {
    const near = shop.sense(s);
    const motion = s.customers.some((c) => Math.abs(c.x - (DOORWAY.from + DOORWAY.to) / 2) < 170);
    return { shop: !!s.flags.shop, lock: !!s.flags.lock, outside: near.outside || !!s.flags.outside, inside: near.inside || !!s.flags.inside, motion: motion || !!s.flags.motion };
  },
  set(s, id, value) {
    if ((id === 'outside' || id === 'inside' || id === 'motion') && !value) return { ...s, flags: { ...s.flags, [id]: false }, customers: s.customers.filter((c) => (id === 'motion' ? false : c.from !== id)) };
    return { ...s, flags: { ...s.flags, [id]: value } };
  },
  controls: (s) => [
    { id: 'arrive', label: 'Shopper arrives', uses: ['motion', 'outside'], apply: (x) => ({ ...x, ...shop.add(x, 'outside') }) },
    { id: 'leave', label: 'Shopper leaves', uses: ['motion', 'inside'], apply: (x) => ({ ...x, ...shop.add(x, 'inside') }) },
    { id: 'lock', label: s.flags.lock ? 'Unlock the entrance' : 'Lock the entrance', uses: ['lock'], pressed: !!s.flags.lock, apply: (x) => ({ ...x, flags: { ...x.flags, lock: !x.flags.lock } }) },
    { id: 'shop', label: s.flags.shop ? 'Close the shop' : 'Open the shop', uses: ['shop'], pressed: !!s.flags.shop, apply: (x) => ({ ...x, flags: { ...x.flags, shop: !x.flags.shop } }) },
  ],
  notice(s, out) {
    if (s.customers.some((c) => c.waiting > 1.2)) return 'A shopper is waiting outside a closed door.';
    if (out.doors && !s.customers.length) return 'The doors are open with nobody there.';
    if (out.doors && s.flags.lock) return 'The doors opened while the entrance was locked.';
    return null;
  },
  busy: (s) => s.customers.length > 0 || (s.door > 0 && s.door < 1),
};

// ---------------------------------------------------------------------------
// Restaurant: diners walk up to the door. If it stays shut while the
// restaurant is closed they read the sign and go home.

export type DinerState = ShopState & { open: boolean; turned: number };

export const restaurantWorld: WorldDef<DinerState> = {
  initial: () => ({ ...shop.initial(), open: true, turned: 0 }),
  step(s, out, dt) {
    const next = shop.step(s, !!out.doors, dt);
    let turned = s.turned;
    const customers = next.customers.map((c) => {
      if (c.from === 'outside' && c.waiting > 1.6) {
        if (!s.open) turned += 1;
        // Turn round and walk away (an 'inside' walker moves left).
        return { ...c, from: 'inside' as const, waiting: 0, x: c.x - 1 };
      }
      return c;
    });
    return { ...s, ...next, customers, turned };
  },
  sense: (s) => ({ open: s.open, motion: s.customers.some((c) => Math.abs(c.x - (DOORWAY.from + DOORWAY.to) / 2) < 170) }),
  set(s, id, value) {
    if (id === 'open') return { ...s, open: value };
    if (id === 'motion') return value ? { ...s, customers: [...s.customers, { id: s.next, from: 'outside' as const, x: DOORWAY.from - 60, waiting: 0 }], next: s.next + 1 } : { ...s, customers: [] };
    return s;
  },
  controls: (s) => [
    { id: 'arrive', label: 'Diners arrive', uses: ['motion'], apply: (x) => ({ ...x, ...shop.add(x, 'outside') }) },
    { id: 'leave', label: 'Diner leaves', uses: ['motion'], apply: (x) => ({ ...x, ...shop.add(x, 'inside') }) },
    { id: 'open', label: s.open ? 'Close the restaurant' : 'Open the restaurant', uses: ['open'], pressed: s.open, apply: (x) => ({ ...x, open: !x.open }) },
  ],
  notice(s, out) {
    if (out.doors && !s.open) return 'The door opened while the restaurant is closed.';
    if (s.customers.some((c) => c.from === 'outside' && c.waiting > 0.6) && s.open) return 'Hungry diners are waiting at a closed door.';
    if (s.turned && !s.open) return 'The diners read the CLOSED sign and went home.';
    return null;
  },
  busy: (s) => s.customers.length > 0 || (s.door > 0 && s.door < 1),
};

// ---------------------------------------------------------------------------
// Fire alarm: burnt toast makes smoke; a pan fire makes smoke and heat. When
// the bell rings, everyone walks out of the fire exit.

export type FireState = { t: number; smoke: number; temp: number; source: 'toast' | 'pan' | null; test: boolean; pupils: number[]; out: number; silent: number; falseAlarm: number; ringing: boolean };
export const FIRE = { exit: 740, desks: [180, 300, 420], threshold: 0.35 };

export const fireWorld: WorldDef<FireState> = {
  initial: () => ({ t: 0, smoke: 0, temp: 21, source: null, test: false, pupils: [...FIRE.desks], out: 0, silent: 0, falseAlarm: 0, ringing: false }),
  step(s, o, dt) {
    const making = s.source === 'toast' ? 0.25 : s.source === 'pan' ? 0.4 : -0.12;
    const smoke = clamp(s.smoke + making * dt);
    const temp = clamp(s.temp + (s.source === 'pan' ? 9 : -(s.temp - 21) * 0.4) * dt, 15, 60);
    const ringing = !!o.bell;
    let pupils = s.pupils;
    let out = s.out;
    if (ringing) {
      pupils = [];
      for (const x of s.pupils) {
        const nx = x + 150 * dt;
        if (nx >= FIRE.exit) out++;
        else pupils.push(nx);
      }
    }
    const fire = smoke > FIRE.threshold || temp > 25;
    return { ...s, t: s.t + dt, smoke, temp, pupils, out, ringing, silent: fire && !ringing ? s.silent + dt : 0, falseAlarm: ringing && !fire && !s.test ? s.falseAlarm + dt : 0 };
  },
  sense: (s) => ({ smoke: s.smoke > FIRE.threshold, hot: s.temp, test: s.test }),
  set(s, id, value) {
    if (id === 'smoke') return { ...s, smoke: value ? 0.6 : 0, source: value ? s.source ?? 'toast' : s.source === 'toast' ? null : s.source };
    if (id === 'hot') return { ...s, temp: value ? 45 : 21, source: value ? 'pan' : s.source === 'pan' ? null : s.source };
    if (id === 'test') return { ...s, test: value };
    return s;
  },
  controls: (s) => [
    { id: 'toast', label: 'Burn the toast', uses: ['smoke'], pressed: s.source === 'toast', apply: (x) => ({ ...x, source: 'toast' }) },
    { id: 'pan', label: 'Pan catches fire', uses: ['hot'], pressed: s.source === 'pan', apply: (x) => ({ ...x, source: 'pan' }) },
    { id: 'out', label: 'Put it out', uses: ['smoke', 'hot'], apply: (x) => ({ ...x, source: null }) },
    { id: 'test', label: 'Press the test button', uses: ['test'], pressed: s.test, apply: (x) => ({ ...x, test: !x.test }) },
    { id: 'back', label: 'Pupils back inside', uses: ['smoke', 'hot'], apply: (x) => ({ ...x, pupils: [...FIRE.desks], out: 0 }) },
  ],
  notice(s) {
    if (s.silent > 1) return s.temp > 25 && s.smoke <= FIRE.threshold ? 'The room is dangerously hot but the bell is silent!' : 'There is smoke in the room but the bell is silent!';
    if (s.falseAlarm > 1) return 'False alarm: the bell is ringing with no smoke or heat.';
    if (s.out && !s.pupils.length) return 'Everyone is safely outside at the assembly point.';
    return null;
  },
  busy: (s) => s.source !== null || s.test || (s.ringing && s.pupils.length > 0) || s.falseAlarm > 0 || s.silent > 0 || s.smoke > 0 || s.temp > 21.05 || s.pupils.some((x) => !FIRE.desks.includes(x)),
};

// ---------------------------------------------------------------------------
// Alarm clock: the clock runs one minute per second from 6:55. At 7:00 the
// alarm should ring; the sleeper wakes after it has rung for a moment.
// Snooze silences it for five minutes.

export type BedState = { t: number; clock: number; snoozeUntil: number; ringing: number; awake: number; late: number; night: number };
export const BED = { wake: 7 * 60, start: 6 * 60 + 55, snooze: 5 };

export const bedWorld: WorldDef<BedState> = {
  initial: () => ({ t: 0, clock: BED.start, snoozeUntil: 0, ringing: 0, awake: 0, late: 0, night: 0 }),
  step(s, o, dt) {
    const clock = Math.min(9 * 60, s.clock + dt);
    const ringing = o.alarm ? s.ringing + dt : 0;
    // Wakes after 1.5 s of ringing; drifts back to sleep slowly otherwise.
    const awake = clamp(ringing > 1.5 ? s.awake + dt * 2 : s.awake - dt * (clock >= BED.wake ? 0.05 : 0.6));
    const due = clock >= BED.wake && clock >= s.snoozeUntil;
    return { ...s, t: s.t + dt, clock, ringing, awake, late: due && !o.alarm && awake < 0.5 ? s.late + dt : 0, night: o.alarm && clock < BED.wake ? s.night + dt : 0 };
  },
  sense: (s) => ({ time: s.clock >= BED.wake, snooze: s.clock < s.snoozeUntil }),
  set(s, id, value) {
    if (id === 'time') return { ...s, clock: value ? BED.wake + 1 : BED.start, snoozeUntil: value ? s.snoozeUntil : 0 };
    if (id === 'snooze') return { ...s, snoozeUntil: value ? s.clock + BED.snooze : 0 };
    return s;
  },
  controls: (s) => [
    { id: 'skip', label: 'Skip to 6:59', uses: ['time'], apply: (x) => ({ ...x, clock: Math.max(x.clock, BED.wake - 1) }) },
    { id: 'snooze', label: 'Press snooze', uses: ['snooze'], pressed: s.clock < s.snoozeUntil, apply: (x) => ({ ...x, snoozeUntil: x.clock + BED.snooze, awake: 0 }) },
    { id: 'bed', label: 'Back to bedtime', uses: ['time'], apply: () => bedWorld.initial() },
  ],
  notice(s) {
    if (s.night > 0.6) return 'The alarm went off before 7:00 and woke everyone up!';
    if (s.late > 2) return 'It is past 7:00 and the alarm is silent. They will be late for school!';
    if (s.awake >= 1) return 'Good morning! Time to get up.';
    return null;
  },
  busy: (s) => s.clock < 9 * 60,
};

// ---------------------------------------------------------------------------
// Burglar alarm: a burglar tries a window or the door; the homeowner returns.

export type Character = { x: number; goal: number; phase: 'idle' | 'walking' | 'at' | 'fleeing' | 'inside'; target: 'door' | 'window' | null };
export type AlarmState = {
  t: number;
  armed: boolean;
  door: boolean;
  window: boolean;
  motion: boolean;
  smoke: boolean;
  button: boolean;
  quiet: boolean;
  burglar: Character | null;
  owner: Character | null;
  sounded: number;
};
export const ALARM = { door: 395, window: 520, start: -40 };

export const alarmWorld: WorldDef<AlarmState> = {
  initial: () => ({ t: 0, armed: true, door: false, window: false, motion: false, smoke: false, button: false, quiet: false, burglar: null, owner: null, sounded: 0 }),
  step(s, out, dt) {
    let { door, window } = s;
    const move = (c: Character | null, who: 'burglar' | 'owner'): Character | null => {
      if (!c) return null;
      if (c.phase === 'fleeing') {
        const x = c.x - 260 * dt;
        return x < -80 ? null : { ...c, x };
      }
      const x = walkTo(c.x, c.goal, 110, dt);
      if (x === c.goal && c.phase === 'walking') {
        if (c.target === 'door') door = true;
        if (c.target === 'window') window = true;
        return { ...c, x, phase: who === 'owner' && c.target === 'door' ? 'inside' : 'at' };
      }
      return { ...c, x };
    };
    let burglar = move(s.burglar, 'burglar');
    const owner = move(s.owner, 'owner');
    const sounding = !!out.siren;
    // A burglar runs off once the siren has been sounding for a moment.
    const sounded = sounding ? s.sounded + dt : 0;
    if (burglar && burglar.phase === 'at' && sounded > 0.8) burglar = { ...burglar, phase: 'fleeing' };
    return { ...s, t: s.t + dt, door, window, burglar, owner, sounded };
  },
  sense: (s) => ({ armed: s.armed, door: s.door, window: s.window, motion: s.motion || s.owner?.phase === 'inside', smoke: s.smoke, button: s.button, quiet: s.quiet }),
  set: (s, id, value) => ({ ...s, [id]: value }),
  controls: (s) => [
    { id: 'arm', label: s.armed ? 'Disarm the alarm' : 'Arm the alarm', uses: ['armed'], pressed: s.armed, apply: (x) => ({ ...x, armed: !x.armed }) },
    { id: 'burglar-window', label: 'Burglar tries a window', uses: ['window'], apply: (x) => ({ ...x, burglar: { x: ALARM.start, goal: ALARM.window - 20, phase: 'walking', target: 'window' } }) },
    { id: 'burglar-door', label: 'Burglar tries the door', uses: ['door'], apply: (x) => ({ ...x, burglar: { x: ALARM.start, goal: ALARM.door - 30, phase: 'walking', target: 'door' } }) },
    { id: 'owner', label: 'Homeowner comes home', uses: ['door'], apply: (x) => ({ ...x, owner: { x: ALARM.start, goal: ALARM.door - 30, phase: 'walking', target: 'door' } }) },
    { id: 'close', label: 'Close door and windows', uses: ['door', 'window'], apply: (x) => ({ ...x, door: false, window: false, burglar: x.burglar && x.burglar.phase !== 'fleeing' ? { ...x.burglar, phase: 'fleeing' } : x.burglar, owner: null }) },
    { id: 'motion', label: s.motion ? 'Nobody moving inside' : 'Someone moves inside', uses: ['motion'], pressed: s.motion, apply: (x) => ({ ...x, motion: !x.motion }) },
    { id: 'smoke', label: s.smoke ? 'Clear the smoke' : 'Burn the toast', uses: ['smoke'], pressed: s.smoke, apply: (x) => ({ ...x, smoke: !x.smoke }) },
    { id: 'bell', label: s.button ? 'Release the doorbell' : 'Press the doorbell', uses: ['button'], pressed: s.button, apply: (x) => ({ ...x, button: !x.button }) },
    { id: 'quiet', label: s.quiet ? 'Quiet mode off' : 'Quiet mode on', uses: ['quiet'], pressed: s.quiet, apply: (x) => ({ ...x, quiet: !x.quiet }) },
  ],
  notice(s, out) {
    if (out.siren && !s.armed) return 'The siren is sounding but the alarm is not armed.';
    if (s.burglar?.phase === 'at' && !out.siren) return 'The burglar got in and the alarm stayed silent.';
    if (s.burglar?.phase === 'fleeing') return 'The siren scared the burglar away.';
    if (s.owner?.phase === 'inside' && !s.armed && !out.siren) return 'The homeowner is home. The alarm was disarmed, so it stayed quiet.';
    return null;
  },
  busy: (s) => !!s.burglar || !!(s.owner && s.owner.phase !== 'inside'),
};

// ---------------------------------------------------------------------------
// Smart garden: sun dries the soil, rain and the sprinkler wet it, plants wilt.

export type GardenState = { t: number; moisture: number; raining: boolean; health: number; wasted: number; sun: boolean };

export const gardenWorld: WorldDef<GardenState> = {
  initial: () => ({ t: 0, moisture: 50, raining: false, health: 85, wasted: 0, sun: true }),
  step(s, out, dt) {
    let moisture = s.moisture - dt * (s.raining ? 0 : s.sun ? 4 : 1.5);
    if (s.raining) moisture += dt * 9;
    if (out.sprinkler) moisture += dt * 14;
    moisture = clamp(moisture, 0, 100);
    const good = moisture >= 30 && moisture <= 85;
    const health = clamp(s.health + dt * (good ? 5 : -7), 0, 100);
    const wasted = s.wasted + (out.sprinkler && (s.raining || s.moisture > 70) ? dt : 0);
    return { ...s, t: s.t + dt, moisture, health, wasted };
  },
  sense: (s) => ({ dry: s.moisture, rain: s.raining }),
  set(s, id, value) {
    if (id === 'dry') return { ...s, moisture: value ? 18 : 60 };
    if (id === 'rain') return { ...s, raining: value };
    return s;
  },
  controls: (s) => [
    { id: 'sun', label: 'Hot sunny day', uses: ['dry'], pressed: s.sun && !s.raining, apply: (x) => ({ ...x, sun: true, raining: false }) },
    { id: 'rain', label: s.raining ? 'Stop the rain' : 'Start rain', uses: ['rain'], pressed: s.raining, apply: (x) => ({ ...x, raining: !x.raining, sun: x.raining }) },
    { id: 'dry', label: 'Dry spell', uses: ['dry'], apply: (x) => ({ ...x, moisture: 15, raining: false, sun: true }) },
  ],
  notice(s, out) {
    if (out.sprinkler && s.raining) return 'The sprinkler is watering in the rain: wasted water.';
    if (out.sprinkler && s.moisture > 80) return 'The soil is soaked and the sprinkler is still on.';
    if (s.health < 45) return 'The plants are wilting.';
    return null;
  },
  busy: () => true,
};

// ---------------------------------------------------------------------------
// Pet feeder: a dog comes to its bowl; the feeder dispenses food; the dog eats.

export const FEEDER = { bowl: 470, bed: 120 };
export type PetState = { t: number; dog: { x: number; goal: number }; food: number; spilled: number; dispensing: boolean };

export const petWorld: WorldDef<PetState> = {
  initial: () => ({ t: 0, dog: { x: FEEDER.bed, goal: FEEDER.bed }, food: 0, spilled: 0, dispensing: false }),
  step(s, out, dt) {
    const x = walkTo(s.dog.x, s.dog.goal, 120, dt);
    const atBowl = Math.abs(x - FEEDER.bowl) < 40;
    let food = s.food;
    let spilled = s.spilled;
    if (out.feeder) {
      food += dt * 0.6;
      if (food > 1) {
        spilled += food - 1;
        food = 1;
      }
    }
    if (atBowl && food > 0) food = Math.max(0, food - dt * 0.22);
    return { ...s, t: s.t + dt, dog: { ...s.dog, x }, food, spilled, dispensing: !!out.feeder };
  },
  sense: (s) => ({ pet: Math.abs(s.dog.x - FEEDER.bowl) < 40, empty: s.food < 0.04 }),
  set(s, id, value) {
    if (id === 'pet') {
      const x = value ? FEEDER.bowl : FEEDER.bed;
      return { ...s, dog: { x, goal: x } };
    }
    if (id === 'empty') return { ...s, food: value ? 0 : 0.8 };
    return s;
  },
  controls: (s) => [
    { id: 'come', label: 'Dog comes to eat', uses: ['pet'], pressed: s.dog.goal === FEEDER.bowl, apply: (x) => ({ ...x, dog: { ...x.dog, goal: FEEDER.bowl } }) },
    { id: 'go', label: 'Dog walks away', uses: ['pet'], pressed: s.dog.goal === FEEDER.bed, apply: (x) => ({ ...x, dog: { ...x.dog, goal: FEEDER.bed } }) },
    { id: 'fill', label: 'Fill the bowl by hand', uses: ['empty'], apply: (x) => ({ ...x, food: 0.9 }) },
    { id: 'empty', label: 'Empty the bowl', uses: ['empty'], apply: (x) => ({ ...x, food: 0 }) },
  ],
  notice(s, out) {
    if (s.spilled > 0.05) return 'The bowl overflowed: food spilled on the floor.';
    if (out.feeder && Math.abs(s.dog.x - FEEDER.bowl) >= 40) return 'Food is being dispensed but the dog is not there.';
    if (Math.abs(s.dog.x - FEEDER.bowl) < 40 && s.food < 0.04 && !out.feeder) return 'The dog is waiting at an empty bowl.';
    return null;
  },
  busy: () => true,
};

// ---------------------------------------------------------------------------
// Railway level crossing: trains from either side, warning lights, barriers.

export const RAIL = { road: 400, length: 300, zone: 330, track: 260, stopLine: 345 };
export type Train = { id: number; x: number; dir: 1 | -1 };
export type Car = { id: number; y: number; waiting: number };
export type RailState = { t: number; trains: Train[]; barrier: number; cars: Car[]; next: number; unsafe: number };

/** A train is detected while any part of it is within `zone` units of the road, on its own approach side or over the road. */
export const trainNear = (tr: Train) => {
  const tail = tr.x - tr.dir * RAIL.length;
  const lo = Math.min(tr.x, tail);
  const hi = Math.max(tr.x, tail);
  return hi > RAIL.road - RAIL.zone && lo < RAIL.road + RAIL.zone;
};

export const railWorld: WorldDef<RailState> = {
  initial: () => ({ t: 0, trains: [], barrier: 0, cars: [], next: 1, unsafe: 0 }),
  step(s, out, dt) {
    const trains = s.trains.map((tr) => ({ ...tr, x: tr.x + tr.dir * 230 * dt })).filter((tr) => (tr.dir > 0 ? tr.x - RAIL.length < 900 : tr.x + RAIL.length > -100));
    const barrier = toward(s.barrier, out.crossing ? 1 : 0, dt * 1.6);
    const trainOnRoad = trains.some((tr) => {
      const tail = tr.x - tr.dir * RAIL.length;
      return Math.min(tr.x, tail) < RAIL.road + 40 && Math.max(tr.x, tail) > RAIL.road - 40;
    });
    // Cars drive up the road and stop at the line if the lights flash or a train is in sight.
    const mustStop = barrier > 0.05 || !!out.crossing || trainOnRoad;
    const cars: Car[] = [];
    for (const c of [...s.cars].sort((a, b) => a.y - b.y)) {
      // Queue behind the car in front; stop at the line while the crossing is closed.
      const ahead = cars[cars.length - 1];
      const stopAt = Math.max(mustStop ? RAIL.stopLine : -1e9, ahead ? ahead.y + 75 : -1e9);
      let y = c.y - 90 * dt;
      let waiting = c.waiting;
      if (c.y >= stopAt && y < stopAt) {
        y = stopAt;
        waiting += dt;
      }
      if (y > -80) cars.push({ ...c, y, waiting });
    }
    const unsafe = s.unsafe + (trainOnRoad && barrier < 0.5 ? dt : 0);
    return { ...s, t: s.t + dt, trains, barrier, cars, unsafe };
  },
  sense: (s) => ({ left: s.trains.some((tr) => tr.dir > 0 && trainNear(tr)), right: s.trains.some((tr) => tr.dir < 0 && trainNear(tr)) }),
  set(s, id, value) {
    if (!value) return { ...s, trains: s.trains.filter((tr) => (id === 'left' ? tr.dir < 0 : tr.dir > 0)) };
    const tr: Train = id === 'left' ? { id: s.next, x: RAIL.road - 60, dir: 1 } : { id: s.next, x: RAIL.road + 60, dir: -1 };
    return { ...s, trains: [...s.trains.filter((t) => t.dir !== tr.dir), tr], next: s.next + 1 };
  },
  controls: () => [
    { id: 'left', label: 'Train from the left', uses: ['left'], apply: (x) => ({ ...x, trains: [...x.trains, { id: x.next, x: -60, dir: 1 }], next: x.next + 1 }) },
    { id: 'right', label: 'Train from the right', uses: ['right'], apply: (x) => ({ ...x, trains: [...x.trains, { id: x.next, x: 860, dir: -1 }], next: x.next + 1 }) },
    { id: 'car', label: 'Send a car', apply: (x) => ({ ...x, cars: [...x.cars, { id: x.next, y: 520, waiting: 0 }], next: x.next + 1 }) },
  ],
  notice(s, out) {
    if (s.unsafe > 0.1) return 'Safety test failed: a train reached the road with the barriers up.';
    if (out.crossing && !s.trains.length) return 'The barriers are down with no train coming.';
    if (s.cars.some((c) => c.waiting > 0)) return 'Cars are waiting safely at the crossing.';
    return null;
  },
  busy: (s) => s.trains.length > 0 || s.cars.length > 0 || (s.barrier > 0 && s.barrier < 1),
};

// ---------------------------------------------------------------------------
// Football stadium: floodlights for evening matches.

export type StadiumState = { t: number; light: number; target: number; match: boolean; ball: { x: number; y: number }; phase: number };

export const stadiumWorld: WorldDef<StadiumState> = {
  initial: () => ({ t: 0, light: 90, target: 90, match: false, ball: { x: 400, y: 200 }, phase: 0 }),
  step(s, _o, dt) {
    const phase = s.match ? s.phase + dt : s.phase;
    const ball = s.match ? { x: 400 + Math.sin(phase * 0.9) * 230, y: 200 + Math.sin(phase * 1.7) * 45 } : { x: 400, y: 200 };
    return { ...s, t: s.t + dt, light: toward(s.light, s.target, 40 * dt), phase, ball };
  },
  sense: (s) => ({ dark: s.light, match: s.match }),
  set(s, id, value) {
    if (id === 'dark') return { ...s, light: value ? 5 : 90, target: value ? 5 : 90 };
    if (id === 'match') return { ...s, match: value };
    return s;
  },
  controls: (s) => [
    { id: 'day', label: 'Afternoon', uses: ['dark'], pressed: s.target > 50, apply: (x) => ({ ...x, target: 90 }) },
    { id: 'night', label: 'Evening', uses: ['dark'], pressed: s.target < 50, apply: (x) => ({ ...x, target: 5 }) },
    { id: 'kick', label: s.match ? 'Full time' : 'Kick off', uses: ['match'], pressed: s.match, apply: (x) => ({ ...x, match: !x.match }) },
  ],
  notice(s, out) {
    if (out.floodlights && !s.match) return 'The floodlights are on with no match: wasted energy.';
    if (out.floodlights && s.light > 50) return 'The floodlights are on in daylight.';
    if (s.match && s.light < 30 && !out.floodlights) return 'The players cannot see the ball!';
    return null;
  },
  busy: (s) => s.match || s.light !== s.target,
};

// ---------------------------------------------------------------------------
// Smart window: the room heats in the sun; open the window, but not in rain.

export type RoomState = { t: number; temp: number; sun: boolean; raining: boolean; open: number; wet: number };

export const roomWorld: WorldDef<RoomState> = {
  initial: () => ({ t: 0, temp: 21, sun: true, raining: false, open: 0, wet: 0 }),
  step(s, out, dt) {
    const open = toward(s.open, out.window ? 1 : 0, dt * 1.2);
    const outside = s.raining ? 14 : s.sun ? 24 : 18;
    const heat = s.sun && !s.raining ? 1.1 : 0;
    const temp = s.temp + dt * (heat - open * (s.temp - outside) * 0.35 - (s.temp - outside) * 0.03);
    const wet = clamp(s.wet + (s.raining && open > 0.3 ? dt * 0.25 : -dt * 0.05), 0, 1);
    return { ...s, t: s.t + dt, temp: clamp(temp, 10, 38), open, wet };
  },
  sense: (s) => ({ hot: s.temp, rain: s.raining }),
  set(s, id, value) {
    if (id === 'hot') return { ...s, temp: value ? 29 : 20 };
    if (id === 'rain') return { ...s, raining: value };
    return s;
  },
  controls: (s) => [
    { id: 'sun', label: 'Sunny', uses: ['hot'], pressed: s.sun && !s.raining, apply: (x) => ({ ...x, sun: true, raining: false }) },
    { id: 'cloud', label: 'Cloudy', uses: ['hot'], pressed: !s.sun && !s.raining, apply: (x) => ({ ...x, sun: false }) },
    { id: 'rain', label: s.raining ? 'Stop the rain' : 'Start rain', uses: ['rain'], pressed: s.raining, apply: (x) => ({ ...x, raining: !x.raining, sun: x.raining ? x.sun : false }) },
    { id: 'heat', label: 'Heatwave', uses: ['hot'], apply: (x) => ({ ...x, temp: 30, sun: true, raining: false }) },
  ],
  notice(s, out) {
    if (out.window && s.raining) return 'The window is open in the rain: the floor is getting wet.';
    if (s.temp > 28 && !out.window) return 'The room is getting very hot.';
    if (out.window && s.temp < 22) return 'The window is open and the room is getting cold.';
    return null;
  },
  busy: () => true,
};

// ---------------------------------------------------------------------------
// School crossing: the pupil presses the button; the traffic controller stops
// the traffic; the circuit decides when the green figure shows.

export type CrossState = {
  t: number;
  pressed: boolean;
  light: 'green' | 'amber' | 'red';
  phaseT: number;
  cars: { id: number; x: number }[];
  pupil: { x: number; y: number; phase: 'none' | 'walking' | 'waiting' | 'crossing' | 'across' };
  next: number;
  unsafe: number;
  spawn: number;
};
export const CROSS = { kerb: 330, line: 250, road: { top: 190, bottom: 330 }, crossX: 360, start: { x: 90, y: 372 }, far: 160 };

export const crossWorld: WorldDef<CrossState> = {
  initial: () => ({ t: 0, pressed: false, light: 'green', phaseT: 0, cars: [{ id: 1, x: 80 }], pupil: { x: CROSS.start.x, y: CROSS.start.y, phase: 'none' }, next: 2, unsafe: 0, spawn: 0 }),
  step(s, out, dt) {
    // Traffic controller (part of the world, not the pupil's circuit).
    let { light, phaseT, pressed } = s;
    phaseT += dt;
    if (light === 'green' && pressed && phaseT > 1.5) [light, phaseT] = ['amber', 0];
    else if (light === 'amber' && phaseT > 1.5) [light, phaseT] = ['red', 0];
    else if (light === 'red' && phaseT > 7) [light, phaseT, pressed] = ['green', 0, false];
    const stopped = light === 'red' && phaseT > 0.6;
    let spawn = s.spawn + dt;
    let cars = s.cars
      .map((c) => {
        let x = c.x + 150 * dt;
        if (light !== 'green' && c.x <= CROSS.line && x > CROSS.line) x = CROSS.line;
        return { ...c, x };
      })
      .filter((c) => c.x < 860);
    // Keep a gap between cars.
    cars = cars.map((c, i) => (i > 0 && cars[i - 1].x - c.x < 80 ? { ...c, x: cars[i - 1].x - 80 } : c));
    let next = s.next;
    if (spawn > 3.2 && (!cars.length || cars[cars.length - 1].x > 60)) {
      cars = [...cars, { id: next++, x: -60 }];
      spawn = 0;
    }
    let pupil = s.pupil;
    if (pupil.phase === 'walking') {
      const x = walkTo(pupil.x, CROSS.kerb, 90, dt);
      pupil = { ...pupil, x, phase: x === CROSS.kerb ? 'waiting' : 'walking' };
      if (x === CROSS.kerb) pressed = true;
    } else if (pupil.phase === 'waiting') {
      // A waiting pupil presses again if the request has been used up.
      if (!pressed && light === 'green') pressed = true;
      // The pupil only crosses on the green figure AND when the cars have really stopped.
      if (out.walk && stopped) pupil = { ...pupil, phase: 'crossing', x: CROSS.crossX };
    } else if (pupil.phase === 'crossing') {
      const y = pupil.y - 70 * dt;
      pupil = y <= CROSS.far ? { ...pupil, y: CROSS.far, phase: 'across' } : { ...pupil, y };
    }
    const unsafe = s.unsafe + (out.walk && !stopped ? dt : 0);
    return { ...s, t: s.t + dt, light, phaseT, pressed, cars, pupil, next, unsafe, spawn };
  },
  sense: (s) => ({ button: s.pressed, stopped: s.light === 'red' && s.phaseT > 0.6 }),
  set(s, id, value) {
    if (id === 'button') return { ...s, pressed: value };
    if (id === 'stopped') return { ...s, light: value ? 'red' : 'green', phaseT: value ? 1 : 0 };
    return s;
  },
  controls: (s) => [
    { id: 'pupil', label: 'Pupil walks to the crossing', uses: ['button'], apply: (x) => ({ ...x, pupil: { x: CROSS.start.x, y: CROSS.start.y, phase: 'walking' } }) },
    { id: 'press', label: 'Press the button', uses: ['button'], pressed: s.pressed, apply: (x) => ({ ...x, pressed: true }) },
  ],
  notice(s, out) {
    if (s.unsafe > 0.05) return 'Unsafe signal: the green figure showed while traffic was moving. The pupil waited safely.';
    if (s.pupil.phase === 'waiting' && s.light === 'red' && s.phaseT > 2 && !out.walk) return 'The traffic has stopped but the green figure has not appeared.';
    if (s.pupil.phase === 'across') return 'The pupil crossed safely.';
    return null;
  },
  busy: () => true,
};

// ---------------------------------------------------------------------------
// Rollercoaster: passengers board; the ride only leaves when it is safe.

export type CoasterState = {
  t: number;
  boarded: number;
  queue: number;
  barrier: boolean;
  restraint: boolean;
  operator: number;
  estop: boolean;
  lap: number;
  failed: string | null;
};

export const coasterWorld: WorldDef<CoasterState> = {
  initial: () => ({ t: 0, boarded: 0, queue: 4, barrier: false, restraint: false, operator: 0, estop: false, lap: -1, failed: null }),
  step(s, out, dt) {
    const operator = Math.max(0, s.operator - dt);
    let { lap, failed } = s;
    const safe = s.barrier && s.restraint && !s.estop;
    if (out.ride && lap < 0) {
      // The pupil's circuit asked the motor to run. The ride's own safety
      // test refuses an unsafe start (no accident is ever shown).
      if (safe && s.boarded > 0) lap = 0;
      else if (!failed) failed = !s.barrier ? 'the station gate was open' : !s.restraint ? 'a restraint was not locked' : s.estop ? 'the emergency stop was pressed' : 'nobody had boarded';
    }
    if (lap >= 0) lap += dt / 6;
    if (lap >= 1) lap = -1;
    if (s.estop && lap >= 0) lap = -1;
    return { ...s, t: s.t + dt, operator, lap, failed };
  },
  sense: (s) => ({ barrier: s.barrier, restraint: s.restraint, operator: s.operator > 0, estop: s.estop }),
  set(s, id, value) {
    if (id === 'operator') return { ...s, operator: value ? 1e9 : 0 };
    return { ...s, [id]: value };
  },
  controls: (s) => [
    { id: 'board', label: 'Passengers board', apply: (x) => ({ ...x, boarded: Math.min(4, x.boarded + x.queue), queue: 0, failed: null }) },
    { id: 'gate', label: s.barrier ? 'Open the gate' : 'Close the gate', uses: ['barrier'], pressed: s.barrier, apply: (x) => ({ ...x, barrier: !x.barrier, failed: null }) },
    { id: 'restraint', label: s.restraint ? 'Unlock restraints' : 'Lock restraints', uses: ['restraint'], pressed: s.restraint, apply: (x) => ({ ...x, restraint: !x.restraint, failed: null }) },
    { id: 'start', label: 'Press start', uses: ['operator'], pressed: s.operator > 0, apply: (x) => ({ ...x, operator: 1.5, failed: null }) },
    { id: 'estop', label: s.estop ? 'Reset emergency stop' : 'Emergency stop', uses: ['estop'], pressed: s.estop, apply: (x) => ({ ...x, estop: !x.estop, failed: null }) },
    { id: 'unload', label: 'Passengers get off', apply: (x) => ({ ...x, boarded: 0, queue: 4, restraint: false, barrier: false }) },
  ],
  notice(s) {
    if (s.failed) return `Safety test failed: the motor tried to start while ${s.failed}. The brakes held the train.`;
    if (s.lap >= 0) return 'The ride is running.';
    return null;
  },
  busy: (s) => s.lap >= 0 || s.operator > 0,
};

// ---------------------------------------------------------------------------
// Car interior: the driver starts the engine and fastens the seat belt.

export type CabinState = { t: number; engine: boolean; belt: boolean; door: boolean; dark: boolean; rain: boolean; beltPos: number; doorPos: number };

export const cabinWorld: WorldDef<CabinState> = {
  initial: () => ({ t: 0, engine: false, belt: false, door: false, dark: false, rain: false, beltPos: 0, doorPos: 0 }),
  step: (s, _o, dt) => ({ ...s, t: s.t + dt, beltPos: toward(s.beltPos, s.belt ? 1 : 0, dt * 2.5), doorPos: toward(s.doorPos, s.door ? 1 : 0, dt * 2.5) }),
  sense: (s) => ({ engine: s.engine, belt: s.belt, door: s.door, dark: s.dark ? 5 : 90, rain: s.rain }),
  set: (s, id, value) => ({ ...s, [id]: value }),
  controls: (s) => [
    { id: 'engine', label: s.engine ? 'Switch the engine off' : 'Start the engine', uses: ['engine'], pressed: s.engine, apply: (x) => ({ ...x, engine: !x.engine }) },
    { id: 'belt', label: s.belt ? 'Unfasten seat belt' : 'Fasten seat belt', uses: ['belt'], pressed: s.belt, apply: (x) => ({ ...x, belt: !x.belt }) },
    { id: 'door', label: s.door ? 'Close the door' : 'Open the door', uses: ['door'], pressed: s.door, apply: (x) => ({ ...x, door: !x.door }) },
    { id: 'dark', label: s.dark ? 'Daytime' : 'Night drive', uses: ['dark'], pressed: s.dark, apply: (x) => ({ ...x, dark: !x.dark }) },
    { id: 'rain', label: s.rain ? 'Stop the rain' : 'Start rain', uses: ['rain'], pressed: s.rain, apply: (x) => ({ ...x, rain: !x.rain }) },
  ],
  notice(s, out) {
    if (out.warning && s.belt) return 'The warning is on although the belt is fastened.';
    if (s.engine && !s.belt && !out.warning) return 'The engine is running, the belt is off and there is no warning.';
    if (out.warning && !s.engine) return 'The warning is on with the engine off.';
    return null;
  },
  busy: (s) => s.beltPos !== (s.belt ? 1 : 0) || s.doorPos !== (s.door ? 1 : 0),
};

// ---------------------------------------------------------------------------
// Simple condition worlds (classroom, vending) and the greenhouse model.

export type FlagState = { t: number; flags: Record<string, boolean> };
export const flagWorld = (ids: string[], labels: Record<string, [string, string]>): WorldDef<FlagState> => ({
  initial: () => ({ t: 0, flags: {} }),
  step: (s, _o, dt) => ({ ...s, t: s.t + dt }),
  sense: (s) => Object.fromEntries(ids.map((id) => [id, !!s.flags[id]])),
  set: (s, id, value) => ({ ...s, flags: { ...s.flags, [id]: value } }),
  controls: (s) => ids.map((id) => ({ id, label: s.flags[id] ? labels[id]?.[1] ?? id : labels[id]?.[0] ?? id, uses: [id], pressed: !!s.flags[id], apply: (x: FlagState) => ({ ...x, flags: { ...x.flags, [id]: !x.flags[id] } }) })),
  busy: () => false,
});

export const greenWorld: WorldDef<GreenState> = {
  initial: () => greenhouse.initial(),
  step: (s, out, dt) => greenhouse.step(s, { sprinkler: !!out.sprinkler, vent: !!out.vent }, dt * 0.5),
  sense: (s) => greenhouse.sense(s),
  set(s, id, value) {
    if (id === 'dry') return { ...s, moisture: value ? 20 : 60 };
    if (id === 'water') return { ...s, tank: value ? 70 : 10 };
    if (id === 'rain') return { ...s, raining: value };
    if (id === 'hot') return { ...s, temp: value ? 31 : 18 };
    return s;
  },
  controls: (s) => [
    { id: 'rain', label: s.raining ? 'Stop the rain' : 'Start rain', uses: ['rain'], pressed: s.raining, apply: (x) => ({ ...x, raining: !x.raining }) },
    { id: 'dry', label: 'Dry out the soil', uses: ['dry'], apply: (x) => ({ ...x, moisture: 20 }) },
    { id: 'hot', label: 'Heatwave', uses: ['hot'], apply: (x) => ({ ...x, temp: 31 }) },
    { id: 'cool', label: 'Cool down', uses: ['hot'], apply: (x) => ({ ...x, temp: 18 }) },
    { id: 'fill', label: 'Fill the tank', uses: ['water'], apply: (x) => ({ ...x, tank: 70 }) },
    { id: 'empty', label: 'Empty the tank', uses: ['water'], apply: (x) => ({ ...x, tank: 10 }) },
  ],
  busy: () => true,
};

const classroom = flagWorld(['occupied', 'dark', 'hot', 'rain', 'lesson', 'teacher'], {
  occupied: ['Pupils come in', 'Everyone leaves'],
  dark: ['Close the blinds (dark)', 'Open the blinds'],
  hot: ['Room warms up', 'Room cools down'],
  rain: ['Start rain', 'Stop the rain'],
  lesson: ['Lesson starts', 'Lesson ends'],
  teacher: ['Teacher switch on', 'Teacher switch off'],
});
const vending = flagWorld(['selected', 'paid', 'stock'], {
  selected: ['Press a product button', 'Release the button'],
  paid: ['Tap a card', 'Cancel payment'],
  stock: ['Restock the snack', 'Sell out the snack'],
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const WORLDS: Record<EnvId, WorldDef<any>> = {
  bench: home,
  streetlight: streetWorld,
  supermarket: doorWorld,
  alarm: alarmWorld,
  garden: gardenWorld,
  petfeeder: petWorld,
  railway: railWorld,
  stadium: stadiumWorld,
  smartroom: roomWorld,
  crossing: crossWorld,
  restaurant: restaurantWorld,
  firealarm: fireWorld,
  bedroom: bedWorld,
  themepark: coasterWorld,
  car: cabinWorld,
  greenhouse: greenWorld,
  classroom,
  vending,
};
