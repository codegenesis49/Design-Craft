import { describe, expect, it } from 'vitest';
import { CHALLENGES } from '../labs/logic/challenges';
import { combinationsOf } from '../labs/logic/expr';
import { ENVIRONMENTS, POLE, ZONE, street, type EnvId } from '../labs/logic/environments';
import { WORLDS, home, HOME, railWorld, crossWorld, coasterWorld, gardenWorld, petWorld, FEEDER, restaurantWorld, fireWorld, FIRE, bedWorld, BED, type FireState } from '../labs/logic/worlds/models';
import { WorldStore } from '../labs/logic/worlds/store';
import { exitQuestion, starsEarned } from '../labs/logic/ui/Exit';
import { markChallenge, startCircuit } from '../labs/logic/challenges';

describe('LogicCraft world engine', () => {
  it('has a world model for every environment', () => {
    for (const id of Object.keys(ENVIRONMENTS) as EnvId[]) expect(WORLDS[id], id).toBeDefined();
  });

  it('can put every challenge environment into every truth-table row', () => {
    for (const c of CHALLENGES.filter((x) => x.kind === 'build' || x.kind === 'debug' || x.kind === 'optimise')) {
      for (const row of combinationsOf(c.vars)) {
        const s = new WorldStore(c.env);
        for (const v of c.vars) s.set(v, row[v]);
        for (const v of c.vars) expect(s.readings.conditions[v], `${c.id} ${v} in ${JSON.stringify(row)}`).toBe(row[v]);
      }
    }
  });

  it('only tells the editor about readings that actually change', () => {
    const s = new WorldStore('streetlight');
    let reads = 0;
    let frames = 0;
    s.subscribeReadings(() => reads++);
    s.subscribeFrame(() => frames++);
    for (let i = 0; i < 20; i++) s.tick(0.05); // clouds drift: frames, but no new readings
    expect(frames).toBeGreaterThan(0);
    expect(reads).toBe(0);
    s.apply(s.controls().find((c) => c.id === 'night')!);
    for (let i = 0; i < 80; i++) s.tick(0.05);
    expect(reads).toBeGreaterThan(0);
    expect(s.readings.conditions.dark).toBe(true);
  });
});

describe('streetlight motion sensor', () => {
  it('sits on the pole and looks towards walkers before they reach the lamp', () => {
    const lamp = POLE.x - 62;
    expect(ZONE.from).toBeLessThan(lamp - 100);
    expect(ZONE.to).toBeGreaterThanOrEqual(POLE.x);
  });
  it('detects a walker on approach, keeps detecting beneath the light and clears after', () => {
    let s = street.release(street.initial(true), 'pedestrian');
    const seen: { x: number; m: boolean }[] = [];
    while (s.walkers.length) {
      s = street.step(s, 0.05);
      const w = s.walkers[0];
      if (w) seen.push({ x: w.x, m: !!street.sense(s).motion });
    }
    const first = seen.find((p) => p.m)!;
    expect(first.x).toBeLessThan(POLE.x - 62 - 100); // well before the lamp
    expect(seen.filter((p) => p.x > POLE.x - 100 && p.x < POLE.x).every((p) => p.m)).toBe(true); // under the light
    expect(seen.filter((p) => p.x > ZONE.to + 5).every((p) => !p.m)).toBe(true); // clears once past
  });
  it('ignores cars on the road', () => {
    let s = street.release(street.initial(true), 'car');
    for (let i = 0; i < 60; i++) {
      s = street.step(s, 0.05);
      expect(street.sense(s).motion).toBe(false);
    }
  });
});

describe('scenario worlds', () => {
  it('home: the person walks to the wall switch and presses it', () => {
    let s = home.initial();
    s = home.controls(s).find((c) => c.id === 'press-A')!.apply(s);
    for (let i = 0; i < 60; i++) s = home.step(s, {}, 0.05);
    expect(s.sw.A).toBe(true);
    expect(Math.abs(s.person.x - (HOME.switches.A + HOME.reach))).toBeLessThan(1);
    s = home.controls(s).find((c) => c.id === 'press-A')!.apply(s);
    for (let i = 0; i < 10; i++) s = home.step(s, {}, 0.05);
    expect(s.sw.A).toBe(false);
  });
  it('railway: a train from either side is detected and an unsafe crossing fails the safety test', () => {
    let s = railWorld.controls(railWorld.initial()).find((c) => c.id === 'right')!.apply(railWorld.initial());
    let saw = false;
    for (let i = 0; i < 120; i++) {
      s = railWorld.step(s, { crossing: false }, 0.05);
      saw ||= !!railWorld.sense(s).right;
    }
    expect(saw).toBe(true);
    expect(s.unsafe).toBeGreaterThan(0);
    expect(railWorld.notice!(s, {})).toMatch(/Safety test failed/);
  });
  it('school crossing: the pupil only crosses when the circuit and the traffic allow it', () => {
    let s = crossWorld.controls(crossWorld.initial()).find((c) => c.id === 'pupil')!.apply(crossWorld.initial());
    for (let i = 0; i < 300; i++) s = crossWorld.step(s, { walk: false }, 0.05);
    expect(s.pupil.phase).toBe('waiting'); // never crosses on red
    for (let i = 0; i < 200; i++) s = crossWorld.step(s, { walk: !!crossWorld.sense(s).stopped && !!crossWorld.sense(s).button }, 0.05);
    expect(['crossing', 'across']).toContain(s.pupil.phase);
  });
  it('rollercoaster: a wrong circuit triggers a failed safety test, never an unsafe ride', () => {
    let s = { ...coasterWorld.initial(), boarded: 4, queue: 0 };
    s = coasterWorld.step(s, { ride: true }, 0.1);
    expect(s.lap).toBe(-1);
    expect(coasterWorld.notice!(s, {})).toMatch(/Safety test failed/);
    s = { ...s, failed: null, barrier: true, restraint: true };
    s = coasterWorld.step(s, { ride: true }, 0.1);
    expect(s.lap).toBeGreaterThanOrEqual(0);
  });
  it('garden: sprinkling in the rain is shown as wasted water', () => {
    let s = { ...gardenWorld.initial(), raining: true };
    for (let i = 0; i < 20; i++) s = gardenWorld.step(s, { sprinkler: true }, 0.1);
    expect(s.wasted).toBeGreaterThan(0);
    expect(gardenWorld.notice!(s, { sprinkler: true })).toMatch(/wasted/);
  });
  it('pet feeder: the dog eats the food that is dispensed', () => {
    let s = petWorld.set(petWorld.initial(), 'pet', true);
    expect(s.dog.x).toBe(FEEDER.bowl);
    for (let i = 0; i < 10; i++) s = petWorld.step(s, { feeder: true }, 0.1);
    expect(petWorld.sense(s).empty).toBe(false);
    for (let i = 0; i < 100; i++) s = petWorld.step(s, { feeder: false }, 0.1);
    expect(petWorld.sense(s).empty).toBe(true);
  });
});

describe('exit questions and stars', () => {
  const run = <S,>(def: { step: (s: S, o: Record<string, boolean>, dt: number) => S }, s: S, out: (s: S) => Record<string, boolean>, secs: number) => {
    for (let i = 0; i < secs * 20; i++) s = def.step(s, out(s), 0.05);
    return s;
  };

  it('restaurant: diners walk in when it is open and go home when it is closed', () => {
    const circuit = (s: ReturnType<typeof restaurantWorld.initial>) => { const c = restaurantWorld.sense(s); return { doors: !!c.motion && !!c.open }; };
    let s = restaurantWorld.controls(restaurantWorld.initial()).find((c) => c.id === 'arrive')!.apply(restaurantWorld.initial());
    s = run(restaurantWorld, s, circuit, 3);
    expect(s.door).toBeGreaterThan(0.9);
    s = run(restaurantWorld, s, circuit, 8);
    expect(s.customers).toHaveLength(0);
    let closed = restaurantWorld.set(restaurantWorld.initial(), 'open', false);
    closed = restaurantWorld.controls(closed).find((c) => c.id === 'arrive')!.apply(closed);
    closed = run(restaurantWorld, closed, circuit, 6);
    expect(closed.door).toBe(0);
    expect(closed.turned).toBe(1);
    expect(restaurantWorld.notice!(closed, { doors: false })).toMatch(/went home/);
  });

  it('fire alarm: burnt toast gives smoke, a pan fire gives heat, and everyone leaves when the bell rings', () => {
    const bell = (s: ReturnType<typeof fireWorld.initial>) => { const c = fireWorld.sense(s); return { bell: !!c.smoke || (c.hot as number) > 25 }; };
    let s: FireState = { ...fireWorld.initial(), source: 'toast' };
    s = run(fireWorld, s, bell, 2);
    expect(fireWorld.sense(s).smoke).toBe(true);
    s = run(fireWorld, s, bell, 6);
    expect(s.pupils).toHaveLength(0);
    expect(s.out).toBe(FIRE.desks.length);
    let pan: FireState = { ...fireWorld.initial(), source: 'pan' };
    pan = run(fireWorld, pan, () => ({ bell: false }), 2);
    expect(fireWorld.sense(pan).hot as number).toBeGreaterThan(25);
    expect(fireWorld.notice!(pan, { bell: false })).toMatch(/silent/);
  });

  it('alarm clock: rings at 7:00, the sleeper wakes, and snooze gives five quiet minutes', () => {
    const alarm = (s: ReturnType<typeof bedWorld.initial>) => { const c = bedWorld.sense(s); return { alarm: !!c.time && !c.snooze }; };
    let s = run(bedWorld, bedWorld.initial(), alarm, 4);
    expect(bedWorld.sense(s).time).toBe(false);
    expect(s.awake).toBe(0);
    s = run(bedWorld, s, alarm, 4);
    expect(s.clock).toBeGreaterThanOrEqual(BED.wake);
    expect(s.awake).toBe(1);
    s = bedWorld.controls(s).find((c) => c.id === 'snooze')!.apply(s);
    expect(alarm(s).alarm).toBe(false);
    s = run(bedWorld, s, alarm, 6);
    expect(alarm(s).alarm).toBe(true);
    const wrong = run(bedWorld, bedWorld.initial(), () => ({ alarm: true }), 1);
    expect(bedWorld.notice!(wrong, { alarm: true })).toMatch(/before 7:00/);
  });

  it('every circuit challenge has a well-formed exit question', () => {
    for (const c of CHALLENGES.filter((x) => x.kind === 'build' || x.kind === 'debug' || x.kind === 'optimise')) {
      const q = exitQuestion(c);
      expect(q.options.length, c.id).toBeGreaterThanOrEqual(2);
      expect(q.answer, c.id).toBeGreaterThanOrEqual(0);
      expect(q.answer).toBeLessThan(q.options.length);
      expect(new Set(q.options).size, c.id).toBe(q.options.length);
      expect(q.explain.length).toBeGreaterThan(10);
    }
  });
  it('gives one star for a working circuit, two when every case was tried, three with the exit question', () => {
    const c = CHALLENGES.find((x) => x.n === 11)!;
    const w = { circuit: startCircuit(CHALLENGES.find((x) => x.n === 31)!), tested: [] as string[] };
    expect(starsEarned(c, w, false)).toBe(0);
    expect(starsEarned(c, w, true)).toBe(1);
    expect(starsEarned(c, { ...w, tested: ['00', '01', '10', '11'] }, true)).toBe(2);
    expect(starsEarned(c, { ...w, tested: ['00', '01', '10', '11'], exit: true }, true)).toBe(3);
  });
  it('feedback for an OR streetlight describes the daytime mistake and asks a question', () => {
    const c = CHALLENGES.find((x) => x.n === 11)!;
    const r = markChallenge(c, { circuit: startCircuit(CHALLENGES.find((x) => x.n === 31)!), tested: [] });
    const logic = r.criteria.find((x) => x.id === 'logic')!;
    expect(logic.met).toBe(false);
    expect(logic.feedback).toMatch(/daylight/);
    expect(logic.feedback).toMatch(/both of its inputs are 1\?/);
  });
});
