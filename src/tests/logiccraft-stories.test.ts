import { describe, expect, it } from 'vitest';
import { CHALLENGES } from '../labs/logic/challenges';
import { evalAst } from '../labs/logic/expr';
import { expectedAst } from '../labs/logic/challenges';
import type { WorldDef, Outputs } from '../labs/logic/worlds/kit';
import { castleWorld, sequenceLamps, sequenceWorld, trafficWorld, trainWorld, zebraWorld, CASTLE } from '../labs/logic/worlds/storyModels';

const press = <S,>(w: WorldDef<S>, s: S, id: string) => w.controls(s).find((c) => c.id === id)!.apply(s);

/** Runs a world for some seconds with a circuit whose signal takes `lag` seconds to arrive. Collects the notices. */
function play<S>(w: WorldDef<S>, start: S, circuit: (c: Record<string, boolean>) => Outputs, secs: number, lag = 1) {
  let s = start;
  const queue: Outputs[] = Array.from({ length: Math.round(lag * 20) }, () => circuit(w.sense(start) as Record<string, boolean>));
  const notices = new Set<string>();
  for (let i = 0; i < secs * 20; i++) {
    queue.push(circuit(w.sense(s) as Record<string, boolean>));
    const out = queue.shift()!;
    s = w.step(s, out, 0.05);
    const n = w.notice?.(s, out);
    if (n) notices.add(n);
  }
  return { s, notices: [...notices].join(' | ') };
}
const right = (n: number) => {
  const c = CHALLENGES.find((x) => x.n === n)!;
  return (r: Record<string, boolean>) => ({ [c.output]: evalAst(expectedAst(c), Object.fromEntries(c.vars.map((v) => [v, !!r[v]]))) });
};

describe('LogicCraft story scenes', () => {
  it('traffic light: cars wait for the ducks, then drive on', () => {
    const { s, notices } = play(trafficWorld, press(trafficWorld, press(trafficWorld, trafficWorld.initial(), 'ducks'), 'car'), right(54), 16);
    expect(notices).toMatch(/wait while the ducks/);
    expect(notices).not.toMatch(/Watch out/);
    expect(s.ducks).toBeNull();
    expect(s.cars).toHaveLength(0);
  });
  it('traffic light: a light that ignores the ducks is reported, and no car drives over them', () => {
    let s = press(trafficWorld, trafficWorld.initial(), 'ducks');
    let warned = false;
    for (let i = 0; i < 100; i++) {
      s = trafficWorld.step(s, { go: true }, 0.05);
      warned ||= /Watch out/.test(trafficWorld.notice!(s, { go: true }) ?? '');
    }
    expect(warned).toBe(true);
  });
  it('smart traffic light: a waiting car gets a green light and the light returns to red', () => {
    const { s } = play(trafficWorld, trafficWorld.initial(), right(55), 10);
    expect(s.cars).toHaveLength(0);
    expect(s.lamps).toBe('red');
  });
  it('timer: the four steps show the UK sequence', () => {
    const lit = [0, 1, 2, 3].map((p) => {
      const s = { ...sequenceWorld.initial(), phase: p };
      const l = sequenceLamps(p, right(58)(sequenceWorld.sense(s) as Record<string, boolean>));
      return (['red', 'amber', 'green'] as const).filter((k) => l[k]).join('+');
    });
    expect(lit).toEqual(['red', 'red+amber', 'green', 'amber']);
  });
  it('zebra crossing: the child crosses only when the lights flash', () => {
    const start = press(zebraWorld, zebraWorld.initial(), 'left');
    const wrong = play(zebraWorld, start, () => ({ lights: false }), 10);
    expect(wrong.s.people[0].phase).toBe('waiting');
    expect(wrong.notices).toMatch(/not noticed/);
    expect(play(zebraWorld, start, right(52), 14).s.people).toHaveLength(0);
  });
  it('zebra crossing: the ambulance drives through a correct circuit and is blocked by a wrong one', () => {
    const start = press(zebraWorld, press(zebraWorld, zebraWorld.initial(), 'left'), 'ambulance');
    const good = play(zebraWorld, start, right(56), 20);
    expect(good.notices).not.toMatch(/stuck/);
    expect(good.s.siren).toBe(false);
    expect(good.s.people).toHaveLength(0);
    expect(play(zebraWorld, start, () => ({ lights: true }), 12).notices).toMatch(/ambulance is stuck/);
  });
  it('train barrier: comes down in time, and an open barrier fails the safety test', () => {
    const start = press(trainWorld, press(trainWorld, trainWorld.initial(), 'car'), 'train');
    const good = play(trainWorld, start, right(53), 14);
    expect(good.notices).not.toMatch(/failed/);
    expect(good.s.train).toBeNull();
    expect(good.s.cars).toHaveLength(0);
    expect(play(trainWorld, start, () => ({ barrier: false }), 10).notices).toMatch(/Safety test failed/);
  });
  it('train barrier: the keeper walks to the switch and presses it', () => {
    const { s } = play(trainWorld, press(trainWorld, trainWorld.initial(), 'keeper'), right(53), 4);
    expect(s.sw).toBe(true);
    expect(s.barrier).toBe(1);
  });
  it('castle: one friend is not enough, both free the puppy, and an OR gate is noticed', () => {
    const one = press(castleWorld, castleWorld.initial(), 'amara');
    const alone = play(castleWorld, one, right(51), 5);
    expect(alone.s.puppy).toBe(CASTLE.door);
    expect(alone.notices).toMatch(/One friend is not enough/);
    expect(play(castleWorld, press(castleWorld, one, 'finn'), right(51), 7).s.puppy).toBe(CASTLE.meet);
    expect(play(castleWorld, one, (c) => ({ door: c.amara || c.finn }), 6).notices).toMatch(/without both friends/);
  });
  it('castle: the door stays shut while the dragon is awake', () => {
    const start = ['amara', 'finn', 'awake'].reduce((s, id) => press(castleWorld, s, id), castleWorld.initial());
    const shut = play(castleWorld, start, right(57), 6);
    expect(shut.s.door).toBe(0);
    expect(play(castleWorld, press(castleWorld, shut.s, 'awake'), right(57), 6).s.puppy).toBe(CASTLE.meet);
    expect(play(castleWorld, start, (c) => ({ door: c.amara && c.finn }), 6).notices).toMatch(/dragon was awake/);
  });
});
