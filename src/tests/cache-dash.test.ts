import { describe, expect, it } from 'vitest';
import { allItems } from '../examprep/bank';
import { createGame, GATE_AHEAD, HEARTS, RACE_QUESTIONS, readingTime, reward, zoneAt, type Game, type Options } from '../runner/engine';
import { askAbout, askMatch, clean, deal, gather, suits, toGates, type GateQuestion } from '../runner/questions';
import { fresh, read, write } from '../runner/save';
import type { Item } from '../examprep/types';

const questions: GateQuestion[] = Array.from({ length: 12 }, (_, i) => ({
  id: 'q' + i, topic: 't', ask: 'Which one?', options: i % 3 === 0 ? ['yes', null, 'no'] : ['a', 'b', 'c'], answer: i % 3 === 0 ? 2 : i % 3, why: 'Because.',
}));
const race: Options = { mode: 'race', pace: 'normal', untimed: false };
const endless: Options = { mode: 'endless', pace: 'normal', untimed: false };

/** Plays one step the way a careful player would. */
function steer(g: Game, answer: (q: GateQuestion) => number) {
  if (g.phase === 'read') {
    g.choose(answer(g.question!));
    g.go();
  }
  if (g.phase !== 'run') return;
  const near = g.things.filter((t) => t.kind !== 'coin' && t.gone === undefined && t.z > g.dist && t.z < g.dist + 13);
  const z = Math.min(...near.map((t) => t.z));
  const row = near.filter((t) => t.z === z);
  const clear = [0, 1, 2].filter((l) => !row.some((t) => t.lane === l));
  if (!row.length) return;
  if (clear.length) {
    if (!clear.includes(g.lane)) (clear[0] > g.lane ? g.right_ : g.left_)();
  } else if (row[0].kind === 'low' && z - g.dist < 3.6) g.jump();
  else if (row[0].kind === 'high' && z - g.dist < 3) g.slide();
}
function play(g: Game, until: () => boolean, answer = (q: GateQuestion) => q.answer) {
  g.start();
  const events: string[] = [];
  for (let i = 0; i < 60000 && !until(); i++) {
    if (g.phase === 'explain') g.resume();
    steer(g, answer);
    events.push(...g.step(0.02));
  }
  return events;
}
const wrong = (q: GateQuestion) => q.options.findIndex((o, i) => o !== null && i !== q.answer);

describe('Cache Dash rules', () => {
  it('can always be run without a bump, at every speed', () => {
    for (const pace of ['gentle', 'normal', 'fast'] as const)
      for (let seed = 1; seed <= 12; seed++) {
        const g = createGame(questions, { ...endless, pace }, seed);
        const events = play(g, () => g.answered.length >= 20);
        expect(events.filter((e) => e === 'hit'), `${pace} ${seed}`).toEqual([]);
        expect(g.coins).toBeGreaterThan(100);
      }
  });
  it('never blocks all three lanes with something that cannot be jumped or slid under', () => {
    for (let seed = 1; seed < 40; seed++) {
      const g = createGame(questions, endless, seed);
      play(g, () => {
        for (const t of g.things.filter((x) => x.kind === 'block')) expect(g.things.filter((x) => x.kind === 'block' && x.z === t.z).length).toBeLessThan(3);
        return g.answered.length >= 3;
      });
    }
  });
  it('finishes a race after eight questions, and right answers decide the place', () => {
    const places = (answer: (q: GateQuestion) => number) =>
      Array.from({ length: 10 }, (_, seed) => {
        const g = createGame(questions, race, seed + 1);
        play(g, () => g.phase === 'finished', answer);
        expect(g.phase).toBe('finished');
        expect(g.answered.length).toBe(RACE_QUESTIONS);
        return g.place;
      });
    const good = places((q) => q.answer);
    const bad = places(wrong);
    const mean = (n: number[]) => n.reduce((a, b) => a + b) / n.length;
    expect(mean(good)).toBeLessThan(1.6);
    expect(mean(bad)).toBeGreaterThan(3);
  });
  it('does not let rivals gain while a question is read', () => {
    const g = createGame(questions, race, 3);
    g.start();
    while (g.phase !== 'read') { steer(g, (q) => q.answer); g.step(0.02); }
    const gap = g.rivals.map((r) => r.dist - g.dist);
    const time = g.time;
    for (let i = 0; i < 200; i++) g.step(0.02);
    g.rivals.forEach((r, i) => expect(r.dist - g.dist).toBeCloseTo(gap[i], 6));
    expect(g.gate - g.dist).toBeCloseTo(GATE_AHEAD, 6);
    expect(g.time).toBe(time);
  });
  it('runs for the gate when time is up, waits for ever without a limit, and stops the clock when asked', () => {
    const toQuestion = (o: Options) => {
      const g = createGame(questions, o, 5);
      g.start();
      while (g.phase !== 'read') { steer(g, (q) => q.answer); g.step(0.02); }
      return g;
    };
    const timed = toQuestion(race);
    for (let i = 0; i < 50 * 50; i++) timed.step(0.02);
    expect(timed.answered.length).toBe(1);
    for (const g of [toQuestion({ ...race, untimed: true }), toQuestion(race)]) {
      g.hold();
      for (let i = 0; i < 50 * 120; i++) g.step(0.02);
      expect(g.phase).toBe('read');
    }
  });
  it('treats a closed lane as no answer and will not run at it early', () => {
    const g = createGame(questions, race, 5);
    g.start();
    while (g.phase !== 'read') { steer(g, (q) => q.answer); g.step(0.02); }
    g.choose(0); g.right_(); // the middle lane is closed in the first question
    expect(g.question!.options[g.lane]).toBeNull();
    g.go();
    expect(g.phase).toBe('read');
    for (let i = 0; i < 50 * 60 && !g.last; i++) g.step(0.02);
    expect(g.last).toMatchObject({ chose: null, right: false });
  });
  it('ends an endless run on the last heart, after the explanation', () => {
    const g = createGame(questions, endless, 2);
    g.start();
    for (let n = 1; n <= HEARTS; n++) {
      while (g.phase !== 'explain') { steer(g, wrong); g.step(0.02); }
      expect(g.hearts).toBe(HEARTS - n);
      g.resume();
    }
    expect(g.phase).toBe('over');
  });
  it('wins a heart back after three right answers in a row', () => {
    const g = createGame(questions, endless, 2);
    g.start();
    g.hearts = 1;
    play(g, () => g.answered.length === 3);
    expect(g.hearts).toBe(2);
    expect(g.streak).toBe(3);
  });
  it('gives more coins on a run, up to a limit', () => {
    expect([1, 2, 3, 6, 20].map(reward)).toEqual([10, 12, 14, 20, 20]);
    expect(zoneAt(0)).toBe(0);
    expect(zoneAt(430)).toBe(1);
  });
  it('allows a slow reader enough time', () => {
    expect(readingTime(questions[0])).toBeGreaterThanOrEqual(10);
    expect(readingTime({ ...questions[0], ask: 'word '.repeat(50) })).toBeGreaterThan(30);
  });
});

describe('Cache Dash questions', () => {
  const usable = allItems.filter(suits);
  const gates = usable.flatMap((i) => toGates(i, 's'));
  it('makes short questions with one right gate from the bank', () => {
    expect(gates.length).toBeGreaterThan(120);
    for (const q of gates) {
      const open = q.options.filter((o) => o !== null);
      expect(q.options).toHaveLength(3);
      expect(open.length).toBeGreaterThanOrEqual(2);
      expect(new Set(open).size).toBe(open.length);
      expect(q.options[q.answer]).toBeTruthy();
      expect(q.why).toBeTruthy();
      expect(q.ask).not.toMatch(/Tick|draw a line|undefined/i);
      if (q.item) expect(q.ask).not.toMatch(/\b(each|every)\b/i);
    }
  });
  it('keeps the bank’s own answer', () => {
    for (const i of usable) {
      if (i.kind !== 'choice') continue;
      for (const q of toGates(i, 'x')) expect(q.options[q.answer]).toBe(i.options[i.answer]);
    }
  });
  it('leaves out questions that need a scenario or a picture', () => {
    expect(gates.some((q) => allItems.find((i) => i.id === q.id.split('#')[0])!.context)).toBe(false);
  });
  it('rewrites paper instructions for one line at a time', () => {
    expect(clean('Which is a worm? Tick (✓) one box.')).toBe('Which is a worm?');
    expect(askAbout('Identify whether each is data or information.')).toBe('Identify whether this is data or information.');
    expect(askAbout('Classify each threat. One mark per group.')).toBe('Classify this threat.');
    expect(askMatch('Draw a line to link each attack to its main impact. One impact is not used.')).toBe('Which main impact fits this attack?');
    expect(askMatch('Draw a line from each action to the Act it breaks.')).toBe('Which Act fits this action?');
    expect(askMatch('Match each action to its interaction method. Use each option once.')).toBe('Which interaction method fits this action?');
  });
  it('spreads lines of one question and one family apart', () => {
    const item = (id: string, family?: string) => ({ id, family, kind: 'choice', topic: 't', style: 'knowledge', prompt: 'Which?', options: ['a', 'b', 'c'], answer: 0, why: 'w' }) as unknown as Item;
    const order = deal([item('1', 'f'), item('2', 'f'), item('3'), item('4')], 'z').map((q) => q.id);
    expect(order).toHaveLength(4);
    expect(Math.abs(order.indexOf('1') - order.indexOf('2'))).toBeGreaterThan(1);
  });
  it('gathers a spread of points without repeats', () => {
    const ids = gather(allItems, 'k', 24);
    expect(new Set(ids).size).toBe(24);
    expect(new Set(ids.map((id) => allItems.find((i) => i.id === id)!.topic)).size).toBe(6);
  });
});

describe('Cache Dash saves', () => {
  it('survives damaged and blocked storage', () => {
    let kept: string | null = null;
    const store = { getItem: () => kept, setItem: (_: string, v: string) => void (kept = v) };
    write(store, { ...fresh(), coins: 9, bestTime: 80, mode: 'endless' });
    expect(read(store)).toMatchObject({ coins: 9, bestTime: 80, mode: 'endless' });
    kept = '{"coins":-4,"pace":"warp"}';
    expect(read(store)).toEqual(fresh());
    kept = '{{';
    expect(read(store)).toEqual(fresh());
    expect(() => write({ ...store, setItem: () => { throw new Error('full'); } }, fresh())).not.toThrow();
  });
});
