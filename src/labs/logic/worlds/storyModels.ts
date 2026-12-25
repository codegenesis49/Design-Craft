// Pure world models for the story scenes: traffic light (with the duck
// family), traffic light timer, zebra crossing, train barrier, castle
// rescue and corridor at night. Same contract as models.ts; positions are in scene units (800 × 480).
import { toward, walkTo, type WorldDef } from './kit';

// A signal takes a moment to travel through the circuit, so a wrong output is
// only reported once it has lasted this long (seconds).
const GRACE = 1.4;

// ---------------------------------------------------------------------------
// Traffic light: cars drive left to right, ducks cross the road towards us.

export const TRAFFIC = { stop: 340, pad: { from: 280, to: 410 }, crossX: 520, kerb: 322, far: 452, road: { from: 334, to: 440 }, ducks: 4, gap: 30 };
export type Lamps = 'off' | 'red' | 'redamber' | 'green' | 'amber';
export type RoadCar = { id: number; x: number; waiting: number; away: boolean };
export type TrafficState = { t: number; cars: RoadCar[]; next: number; ducks: number | null; lamps: Lamps; lampT: number; brake: number };

const CAR_SPEED = 170;
const CAR_GAP = 150;

/** Moves a queue of cars (front car first); `go` lets the front one past the stop position. */
function drive(cars: RoadCar[], go: boolean, dt: number): RoadCar[] {
  const out: RoadCar[] = [];
  for (const c of cars) {
    const ahead = out[out.length - 1];
    let x = c.x + CAR_SPEED * dt;
    let { away, waiting } = c;
    if (!away && x >= TRAFFIC.stop) {
      // A driver takes a moment to react to the green light.
      if (go && (c.x < TRAFFIC.stop || waiting === 0 || waiting > 0.5)) away = true;
      else x = TRAFFIC.stop;
    }
    if (ahead) x = Math.min(x, Math.max(c.x, ahead.x - CAR_GAP));
    waiting = x === c.x ? waiting + dt : 0;
    if (x < 900) out.push({ ...c, x, away, waiting });
  }
  return out;
}

const addCar = (cars: RoadCar[], id: number): RoadCar[] => [...cars, { id, x: Math.min(-70, (cars[cars.length - 1]?.x ?? 0) - CAR_GAP), waiting: 0, away: false }];

/** Where duck `i` stands, given how far the mother duck has walked. */
export const duckY = (lead: number, i: number) => Math.max(TRAFFIC.kerb - 14, lead - i * TRAFFIC.gap);
const ducksOnRoad = (lead: number | null) =>
  lead !== null && Array.from({ length: TRAFFIC.ducks }, (_, i) => duckY(lead, i)).some((y) => y > TRAFFIC.kerb && y < TRAFFIC.far);

/** The lamps pass through amber, as on a real road: red, red and amber, green, amber, red. */
function nextLamps(lamps: Lamps, lampT: number, go: boolean | undefined): Lamps {
  if (go === undefined) return 'off';
  if (lamps === 'off') return go ? 'green' : 'red';
  if (go) return lamps === 'red' || lamps === 'amber' ? 'redamber' : lamps === 'redamber' && lampT > 0.45 ? 'green' : lamps;
  return lamps === 'green' || lamps === 'redamber' ? 'amber' : lamps === 'amber' && lampT > 0.45 ? 'red' : lamps;
}

export const trafficWorld: WorldDef<TrafficState> = {
  noticeAt: 'top',
  initial: () => ({ t: 0, cars: [{ id: 1, x: 60, waiting: 0, away: false }], next: 2, ducks: null, lamps: 'off', lampT: 0, brake: 0 }),
  step(s, out, dt) {
    const lamps = nextLamps(s.lamps, s.lampT, out.go);
    const lead = s.ducks === null ? null : s.ducks + 42 * dt;
    const ducks = lead !== null && lead - (TRAFFIC.ducks - 1) * TRAFFIC.gap > 520 ? null : lead;
    const crossing = ducksOnRoad(ducks);
    // Drivers never hit the ducks: on a wrong green light they brake instead.
    const cars = drive(s.cars, lamps === 'green' && !crossing, dt);
    const brake = out.go && crossing ? s.brake + dt : 0;
    return { ...s, t: s.t + dt, cars, ducks, lamps, lampT: lamps === s.lamps ? s.lampT + dt : 0, brake };
  },
  sense: (s) => ({ car: s.cars.some((c) => c.x + 62 > TRAFFIC.pad.from && c.x - 62 < TRAFFIC.pad.to), ducks: ducksOnRoad(s.ducks) }),
  set(s, id, value) {
    if (id === 'ducks') return { ...s, ducks: value ? TRAFFIC.kerb + 40 : null };
    if (id === 'car') return value ? { ...s, cars: [{ id: s.next, x: TRAFFIC.stop, waiting: 0.01, away: false }], next: s.next + 1 } : { ...s, cars: [] };
    return s;
  },
  controls: (s) => [
    { id: 'ducks', label: 'Ducks cross the road', uses: ['ducks'], pressed: s.ducks !== null, apply: (x) => (x.ducks === null ? { ...x, ducks: TRAFFIC.kerb - 14 } : x) },
    { id: 'car', label: 'Send a car', apply: (x) => (x.cars.length < 5 ? { ...x, cars: addCar(x.cars, x.next), next: x.next + 1 } : x) },
  ],
  notice(s, out) {
    if (s.brake > GRACE) return 'Watch out! The light is green while the ducks are crossing.';
    const waiting = s.cars.some((c) => !c.away && c.waiting > 2.5);
    if (waiting && s.ducks === null && out.go === false) return 'Beep beep! The road is clear but the light is still red.';
    if (waiting && ducksOnRoad(s.ducks)) return 'The drivers wait while the ducks waddle across.';
    return null;
  },
  busy: (s) => s.ducks !== null || s.cars.length > 0 || s.lamps === 'amber' || s.lamps === 'redamber',
};

// ---------------------------------------------------------------------------
// Traffic light timer: a two-bit counter, A then B, through the UK sequence.

export type SequenceState = { t: number; phase: number; phaseT: number; running: boolean; cars: RoadCar[]; next: number };
export const PHASES = ['Red: stop', 'Red and amber: get ready', 'Green: go', 'Amber: stop if you can'];
const PHASE_TIME = [2.6, 1.6, 3.6, 1.8];
export const timers = (phase: number) => ({ timerA: phase >= 2, timerB: phase % 2 === 1 });

/** What each lamp shows. Lamps the pupil has not built are run by the controller, except green. */
export const sequenceLamps = (phase: number, out: Record<string, boolean | undefined>) => {
  const t = timers(phase);
  return { red: out.red ?? !t.timerA, amber: out.amber ?? t.timerB, green: out.green ?? false };
};

export const sequenceWorld: WorldDef<SequenceState> = {
  noticeAt: 'top',
  initial: () => ({ t: 0, phase: 0, phaseT: 0, running: false, cars: [{ id: 1, x: 120, waiting: 0, away: false }], next: 2 }),
  step(s, out, dt) {
    let { phase, phaseT, cars, next } = s;
    phaseT += dt;
    if (s.running && phaseT > PHASE_TIME[phase]) [phase, phaseT] = [(phase + 1) % 4, 0];
    const l = sequenceLamps(phase, out);
    cars = drive(cars, l.green && !l.red && !l.amber, dt);
    if (cars.length < 3 && (cars[cars.length - 1]?.x ?? 999) > 130) cars = addCar(cars, next++);
    return { ...s, t: s.t + dt, phase, phaseT, cars, next };
  },
  sense: (s) => timers(s.phase),
  set(s, id, value) {
    const t = { ...timers(s.phase), [id]: value };
    return { ...s, running: false, phase: (t.timerA ? 2 : 0) + (t.timerB ? 1 : 0), phaseT: 0 };
  },
  controls: (s) => [
    { id: 'next', label: 'Next step', apply: (x) => ({ ...x, running: false, phase: (x.phase + 1) % 4, phaseT: 0 }) },
    { id: 'run', label: s.running ? 'Pause the timer' : 'Run the timer', pressed: s.running, apply: (x) => ({ ...x, running: !x.running, phaseT: 0 }) },
  ],
  notice(s, out) {
    const l = sequenceLamps(s.phase, out);
    if (s.phaseT < GRACE) return null;
    if (l.green && l.red) return 'Red and green together! The drivers do not know what to do.';
    if (l.green && l.amber) return 'Green and amber together! That is not part of the sequence.';
    if (s.phase === 2 && out.green === false) return 'No lamp is lit in step 3. The drivers are stuck.';
    return null;
  },
  busy: () => true,
};

// ---------------------------------------------------------------------------
// Zebra crossing: walkers cross from side to side, the road runs towards us.

export const ZEBRA = { left: 172, right: 628, road: { from: 250, to: 550 }, pad: 34, stop: 1 };
export type Crosser = { id: number; kind: 'child' | 'grandad'; from: 'left' | 'right'; x: number; phase: 'coming' | 'waiting' | 'crossing' | 'leaving'; waited: number };
/** `d` is the distance travelled towards us: 0 at the horizon, 1 at the crossing, 2 off the scene. */
export type DepthCar = { id: number; d: number; kind: 'car' | 'ambulance' };
export type ZebraState = { t: number; people: Crosser[]; cars: DepthCar[]; next: number; spawn: number; siren: boolean; blocked: number; idle: number };

const onCrossing = (p: Crosser) => p.x > ZEBRA.road.from - 20 && p.x < ZEBRA.road.to + 20;
const onPad = (p: Crosser, side: 'left' | 'right') => Math.abs(p.x - ZEBRA[side]) <= ZEBRA.pad && p.from === side;

const addPerson = (s: ZebraState, from: 'left' | 'right'): ZebraState =>
  s.people.some((p) => p.from === from && p.phase !== 'leaving')
    ? s
    : { ...s, people: [...s.people, { id: s.next, kind: from === 'left' ? 'child' : 'grandad', from, x: from === 'left' ? -40 : 840, phase: 'coming', waited: 0 }], next: s.next + 1 };

export const zebraWorld: WorldDef<ZebraState> = {
  noticeAt: 'top',
  initial: () => ({ t: 0, people: [], cars: [{ id: 1, d: 0.3, kind: 'car' }], next: 2, spawn: 0, siren: false, blocked: 0, idle: 0 }),
  step(s, out, dt) {
    const lights = !!out.lights;
    const busyRoad = s.people.some((p) => p.phase === 'crossing' && onCrossing(p));
    // Cars, nearest first. They stop for flashing lights and for anyone on the crossing.
    const cars: DepthCar[] = [];
    let siren = s.siren;
    let blocked = 0;
    for (const c of s.cars) {
      const speed = (c.kind === 'ambulance' ? 0.34 : 0.36) * (0.45 + c.d);
      let d = c.d + speed * dt;
      const limit = 0.94;
      if ((lights || busyRoad) && c.d <= limit && d > limit) d = limit;
      const ahead = cars[cars.length - 1];
      if (ahead && ahead.d < 1.2) d = Math.min(d, Math.max(c.d, ahead.d - 0.36));
      if (c.kind === 'ambulance' && d === c.d && lights) blocked = s.blocked + dt;
      if (d < 2.1) cars.push({ ...c, d });
      else if (c.kind === 'ambulance') siren = false;
    }
    let { next } = s;
    let spawn = s.spawn + dt;
    if (spawn > 4 && cars.length < 3 && (cars[cars.length - 1]?.d ?? 1) > 0.42) {
      cars.push({ id: next++, d: 0, kind: 'car' });
      spawn = 0;
    }
    const clear = cars.every((c) => c.d < 0.3 || c.d > 1.45 || (lights && c.d <= 0.94 && c.kind === 'car'));
    const people = s.people
      .map((p): Crosser => {
        const dir = p.from === 'left' ? 1 : -1;
        if (p.phase === 'coming') {
          const x = walkTo(p.x, ZEBRA[p.from], 130, dt);
          return { ...p, x, phase: x === ZEBRA[p.from] ? 'waiting' : 'coming' };
        }
        if (p.phase === 'waiting') return { ...p, waited: p.waited + dt, phase: lights && clear && p.waited > 1.4 ? 'crossing' : 'waiting' };
        return { ...p, x: p.x + dir * 105 * dt, phase: 'crossing' };
      })
      .filter((p) => p.x > -60 && p.x < 860);
    return { ...s, t: s.t + dt, people, cars, next, spawn, siren, blocked, idle: lights && !siren && !people.length ? s.idle + dt : 0 };
  },
  sense: (s) => ({ left: s.people.some((p) => onPad(p, 'left')), right: s.people.some((p) => onPad(p, 'right')), ambulance: s.siren }),
  set(s, id, value) {
    if (id === 'ambulance') return { ...s, siren: value, cars: value ? [{ id: s.next, d: 0.1, kind: 'ambulance' }] : s.cars.filter((c) => c.kind === 'car'), next: s.next + 1 };
    if (id !== 'left' && id !== 'right') return s;
    const people = s.people.filter((p) => p.from !== id);
    return { ...s, next: s.next + 1, people: value ? [...people, { id: s.next, kind: id === 'left' ? 'child' : 'grandad', from: id, x: ZEBRA[id], phase: 'waiting', waited: 0 }] : people };
  },
  controls: (s) => [
    { id: 'left', label: 'Child arrives on the left', uses: ['left'], apply: (x) => addPerson(x, 'left') },
    { id: 'right', label: 'Grandad arrives on the right', uses: ['right'], apply: (x) => addPerson(x, 'right') },
    { id: 'ambulance', label: 'Call an ambulance', uses: ['ambulance'], pressed: s.siren, apply: (x) => (x.siren ? x : { ...x, siren: true, cars: [...x.cars, { id: x.next, d: Math.min(0, (x.cars[x.cars.length - 1]?.d ?? 1) - 0.36), kind: 'ambulance' }], next: x.next + 1 }) },
  ],
  notice(s, out) {
    if (s.blocked > GRACE) return 'The ambulance is stuck behind the flashing lights. It needs to get through!';
    if (s.idle > GRACE) return 'The lights are flashing but nobody wants to cross.';
    if (s.siren && s.people.some((p) => p.phase === 'waiting')) return 'Nee-naw! Everyone waits for the ambulance to pass.';
    if (!out.lights && s.people.some((p) => p.phase === 'waiting' && p.waited > 2.5)) return 'The drivers have not noticed anyone waiting. The lights should flash.';
    if (s.people.some((p) => p.phase === 'crossing')) return 'The cars have stopped. It is safe to cross.';
    return null;
  },
  busy: () => true,
};

// ---------------------------------------------------------------------------
// Train barrier: the train passes from left to right, the road runs away from
// us, and the crossing keeper walks to the switch.

export const TRAIN = { length: 470, road: { from: 250, to: 470 }, speed: 180, sensorFrom: -100, switchX: 690, home: 590, stopY: 428, trackY: 318 };
export type TrainState = {
  t: number;
  /** Front of the train, or null. */
  train: number | null;
  sw: boolean;
  keeper: { x: number; goal: number; press: boolean; pressT: number };
  barrier: number;
  cars: { id: number; y: number; waiting: number }[];
  next: number;
  unsafe: number;
  idle: number;
};
const trainOnRoad = (x: number | null) => x !== null && x > TRAIN.road.from && x - TRAIN.length < TRAIN.road.to;

export const trainWorld: WorldDef<TrainState> = {
  noticeAt: 'top',
  initial: () => ({ t: 0, train: null, sw: false, keeper: { x: TRAIN.home, goal: TRAIN.home, press: false, pressT: 0 }, barrier: 0, cars: [], next: 1, unsafe: 0, idle: 0 }),
  step(s, out, dt) {
    let train = s.train === null ? null : s.train + TRAIN.speed * dt;
    if (train !== null && train - TRAIN.length > 860) train = null;
    const k = s.keeper;
    const x = walkTo(k.x, k.goal, 200, dt);
    const pressing = k.press && x === k.goal;
    const keeper = { ...k, x, press: k.press && !pressing, pressT: pressing ? 0.45 : Math.max(0, k.pressT - dt) };
    const barrier = toward(s.barrier, out.barrier ? 1 : 0, dt * 1.7);
    const onRoad = trainOnRoad(train);
    // Drivers also stop if they see the train, so nobody is ever hurt.
    const closed = barrier > 0.05 || !!out.barrier || onRoad || (train !== null && train < TRAIN.road.to && train > 60);
    const cars: TrainState['cars'] = [];
    for (const c of s.cars) {
      const ahead = cars[cars.length - 1];
      const stopAt = Math.max(closed && c.y >= TRAIN.stopY ? TRAIN.stopY : -1, ahead ? ahead.y + 62 : -1);
      const y = Math.max(c.y - 70 * dt, Math.min(c.y, stopAt));
      if (y > 236) cars.push({ ...c, y, waiting: y === c.y ? c.waiting + dt : 0 });
    }
    return { ...s, t: s.t + dt, train, sw: pressing ? !s.sw : s.sw, keeper, barrier, cars, unsafe: onRoad && barrier < 0.5 ? s.unsafe + dt : 0, idle: out.barrier && train === null && !s.sw ? s.idle + dt : 0 };
  },
  sense: (s) => ({ train: s.train !== null && s.train > TRAIN.sensorFrom && s.train - TRAIN.length < TRAIN.road.to + 20, keeper: s.sw }),
  set(s, id, value) {
    if (id === 'keeper') return { ...s, sw: value };
    if (id === 'train') return { ...s, train: value ? 40 : null };
    return s;
  },
  controls: (s) => [
    { id: 'train', label: 'Train is coming', uses: ['train'], pressed: s.train !== null, apply: (x) => (x.train === null ? { ...x, train: -160 } : x) },
    { id: 'keeper', label: 'Keeper presses the switch', uses: ['keeper'], pressed: s.sw, apply: (x) => ({ ...x, keeper: { ...x.keeper, goal: TRAIN.switchX - 34, press: true } }) },
    { id: 'car', label: 'Send a car', apply: (x) => (x.cars.length < 3 ? { ...x, cars: [...x.cars, { id: x.next, y: Math.max(540, (x.cars[x.cars.length - 1]?.y ?? 0) + 62), waiting: 0 }], next: x.next + 1 } : x) },
  ],
  notice(s, out) {
    if (s.unsafe > 1) return 'Safety test failed: the train is crossing the road and the barrier is up!';
    if (s.idle > GRACE) return 'The barrier is down but no train is coming. The drivers are getting bored.';
    if (s.cars.some((c) => c.waiting > 0.4) && out.barrier) return 'The barrier is down. The cars wait safely.';
    return null;
  },
  busy: (s) => s.train !== null || s.cars.length > 0 || s.keeper.x !== s.keeper.goal || s.keeper.press || s.keeper.pressT > 0 || (s.idle > 0 && s.idle < 2) || (s.barrier > 0 && s.barrier < 1),
};

// ---------------------------------------------------------------------------
// Castle rescue: Bella and Max, two dogs, stand on the stones, the gate lifts
// and their friend Biscuit runs out. When the gate drops, Biscuit is caged
// again. In the harder challenge a dragon must stay asleep.

export const CASTLE = { stones: { stoneA: 170, stoneB: 405 }, start: { stoneA: 40, stoneB: 303 }, door: 575, dragon: 712, meet: 500 };
type Stone = 'stoneA' | 'stoneB';
export type CastleState = { t: number; x: Record<Stone, number>; goal: Record<Stone, number>; awake: boolean; door: number; puppy: number; stuck: number; wrong: number };

const onStone = (s: CastleState, f: Stone) => Math.abs(s.x[f] - CASTLE.stones[f]) < 12;

export const castleWorld: WorldDef<CastleState> = {
  noticeAt: 'top',
  initial: () => ({ t: 0, x: { ...CASTLE.start }, goal: { ...CASTLE.start }, awake: false, door: 0, puppy: CASTLE.door, stuck: 0, wrong: 0 }),
  step(s, out, dt) {
    const x = { stoneA: walkTo(s.x.stoneA, s.goal.stoneA, 170, dt), stoneB: walkTo(s.x.stoneB, s.goal.stoneB, 170, dt) };
    // Biscuit is out only while the circuit holds the gate up. When the output
    // drops to 0, Biscuit scampers back in and the gate falls behind.
    const puppy = out.door ? (s.door > 0.75 ? walkTo(s.puppy, CASTLE.meet, 130, dt) : s.puppy) : walkTo(s.puppy, CASTLE.door, 320, dt);
    const held = !out.door && puppy < CASTLE.door;
    const door = held ? s.door : toward(s.door, out.door ? 1 : 0, dt * (out.door ? 0.9 : 1.6));
    const one = onStone(s, 'stoneA') !== onStone(s, 'stoneB');
    return { ...s, t: s.t + dt, x, door, puppy, stuck: one && !out.door && door === 0 ? s.stuck + dt : 0, wrong: out.door && (s.awake || !(onStone(s, 'stoneA') && onStone(s, 'stoneB'))) ? s.wrong + dt : 0 };
  },
  sense: (s) => ({ stoneA: onStone(s, 'stoneA'), stoneB: onStone(s, 'stoneB'), awake: s.awake }),
  set(s, id, value) {
    if (id === 'awake') return { ...s, awake: value };
    if (id !== 'stoneA' && id !== 'stoneB') return s;
    const at = value ? CASTLE.stones[id] : CASTLE.start[id];
    return { ...s, x: { ...s.x, [id]: at }, goal: { ...s.goal, [id]: at } };
  },
  controls: (s) => {
    const walk = (f: Stone, name: string, stone: string) => {
      const going = s.goal[f] === CASTLE.stones[f];
      return { id: f, label: going ? `${name} steps off stone ${stone}` : `${name} steps on stone ${stone}`, uses: [f], pressed: going, apply: (x: CastleState) => ({ ...x, goal: { ...x.goal, [f]: x.goal[f] === CASTLE.stones[f] ? CASTLE.start[f] : CASTLE.stones[f] } }) };
    };
    return [
      walk('stoneA', 'Bella', 'A'),
      walk('stoneB', 'Max', 'B'),
      { id: 'awake', label: s.awake ? 'Sing the dragon to sleep' : 'Wake the dragon', uses: ['awake'], pressed: s.awake, apply: (x) => ({ ...x, awake: !x.awake }) },
      { id: 'again', label: 'Play again', apply: () => castleWorld.initial() },
    ];
  },
  notice(s, out) {
    const both = onStone(s, 'stoneA') && onStone(s, 'stoneB');
    if (s.wrong > GRACE && s.awake) return 'Oh no! The gate opened while the dragon was awake.';
    if (s.wrong > GRACE && !both) return 'The gate opened without both dogs on the stones. The magic is not right yet.';
    if (s.puppy === CASTLE.meet) return 'Woof! Biscuit is free, as long as the gate stays open.';
    if (!out.door && (s.puppy < CASTLE.door || s.door > 0.1)) return 'The gate is closing, so Biscuit is caged again.';
    if (both && s.awake) return 'The dragon is watching, so the gate stays shut. Shhh!';
    if (s.stuck > 0.8) return 'The gate rattles but will not move. One dog is not enough.';
    return null;
  },
  busy: (s) => s.x.stoneA !== s.goal.stoneA || s.x.stoneB !== s.goal.stoneB || (s.door > 0 && s.door < 1) || (s.puppy < CASTLE.door && s.puppy !== CASTLE.meet) || (s.stuck > 0 && s.stuck < 1) || (s.wrong > 0 && s.wrong < 2),
};

// ---------------------------------------------------------------------------
// Corridor at night: a child walks from the bedroom to the bathroom past a
// movement sensor. Without the night-light they step on a toy brick.

export const CORRIDOR = { bed: 110, bath: 690, zone: { from: 235, to: 575 }, brick: 470, speed: 95 };
export type CorridorState = { t: number; child: { x: number; goal: number }; cat: number | null; dark: number; ouch: number; idle: number };
const inZone = (x: number) => x > CORRIDOR.zone.from && x < CORRIDOR.zone.to;

export const corridorWorld: WorldDef<CorridorState> = {
  noticeAt: 'top',
  initial: () => ({ t: 0, child: { x: CORRIDOR.bed, goal: CORRIDOR.bed }, cat: null, dark: 0, ouch: 0, idle: 0 }),
  step(s, out, dt) {
    const x = walkTo(s.child.x, s.child.goal, CORRIDOR.speed, dt);
    const cat = s.cat === null || s.cat > 860 ? null : s.cat + 120 * dt;
    const crossed = x !== s.child.x && (s.child.x - CORRIDOR.brick) * (x - CORRIDOR.brick) <= 0;
    const ouch = crossed && !out.led ? 1.8 : Math.max(0, s.ouch - dt);
    const motion = inZone(x) || (cat !== null && inZone(cat));
    return { ...s, t: s.t + dt, child: { ...s.child, x }, cat, ouch, dark: motion && !out.led ? s.dark + dt : 0, idle: out.led && !motion ? s.idle + dt : 0 };
  },
  sense: (s) => ({ motion: inZone(s.child.x) || (s.cat !== null && inZone(s.cat)) }),
  set(s, id, value) {
    if (id !== 'motion') return s;
    const x = value ? 380 : CORRIDOR.bed;
    return { ...s, child: { x, goal: x }, cat: null };
  },
  controls: (s) => {
    const back = s.child.goal === CORRIDOR.bath;
    return [
      { id: 'child', label: back ? 'Child goes back to bed' : 'Child walks to the bathroom', uses: ['motion'], apply: (x) => ({ ...x, child: { ...x.child, goal: x.child.goal === CORRIDOR.bath ? CORRIDOR.bed : CORRIDOR.bath } }) },
      { id: 'cat', label: 'Cat wanders past', uses: ['motion'], pressed: s.cat !== null, apply: (x) => (x.cat === null ? { ...x, cat: -40 } : x) },
    ];
  },
  notice(s) {
    if (s.ouch > 0) return 'Ouch! It was too dark to see the toy brick.';
    if (s.dark > GRACE) return 'Someone is moving in the dark. The night-light should come on.';
    if (s.idle > GRACE) return 'The night-light is on but nobody is moving.';
    return null;
  },
  busy: (s) => s.child.x !== s.child.goal || s.cat !== null || s.ouch > 0 || (s.dark > 0 && s.dark < 2) || (s.idle > 0 && s.idle < 2),
};
