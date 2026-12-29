import { describe, expect, it } from 'vitest';
import type { Brief, FullLesson } from '../lessons/api';
import { alike, arrange, clues, generate, RULES, similar, type Known, type Rules } from '../paper/generate';
import { blocksOf, emptySheet, line, linesOf, openSheet, part, partsOfPaper, type Sheet } from '../paper/sheet';
import { place, repeat, shift, without } from '../paper/ui/Arrange';

const TOPICS = ['design', 'hci', 'cyber'], KINDS = ['choice', 'short', 'table', 'written'];
const WORDS = 'apple river stone cloud tiger piano maple orbit candle bridge falcon garden harbour island jungle kettle ladder magnet needle ocean pepper quartz ribbon silver timber umbrella velvet window yellow zebra'.split(' ');
const q = (n: number, more: Partial<Known> = {}): Known => ({
  id: 'q' + n, unit: 'u', topic: TOPICS[n % 3], subtopic: '', spec: `${n % 3}.${n % 5}`, kind: KINDS[n % 4], label: '', marks: KINDS[n % 4] === 'written' ? (n % 8 === 3 ? 6 : 4) : 1 + (n % 3), difficulty: 1 + (n % 3),
  prompt: `${WORDS[n % 30]} ${WORDS[(n * 7 + 3) % 30]} ${WORDS[(n * 11 + 5) % 30]} ${WORDS[(n * 13 + 1) % 30]} number${n}`, scenario: false, ...more,
} as unknown as Known);
const POOL = Array.from({ length: 90 }, (_, i) => q(i + 1));
const all = (p: ReturnType<typeof generate>) => p.sections.flatMap((s) => s.list);
const rules = (r: Partial<Rules>): Rules => ({ ...RULES, ...r });

describe('building a paper automatically', () => {
  it('meets the total marks exactly, never repeats, and never changes a question', () => {
    for (const marks of [5, 12, 20, 33, 50, 70]) for (const seed of [1, 2, 3]) {
      const p = generate(POOL, rules({ marks }), { seed }), list = all(p);
      expect(p.marks).toBe(marks);
      expect(new Set(list.map((x) => x.id)).size).toBe(list.length);
      for (const x of list) expect(POOL).toContain(x);
      for (const x of list) for (const y of list) if (x !== y) expect(alike(x, y)).toBe(false);
    }
  });
  it('meets a number of questions, with or without a mark total', () => {
    expect(all(generate(POOL, rules({ marks: undefined, questions: 10 })))).toHaveLength(10);
    const p = generate(POOL, rules({ marks: 30, questions: 12 }));
    expect([p.marks, all(p).length]).toEqual([30, 12]);
  });
  it('gives each topic the marks it was asked for', () => {
    const p = generate(POOL, rules({ per: { design: 6, cyber: 14 } }), { inside: (x, t) => x.topic === t });
    const of = (t: string) => all(p).filter((x) => x.topic === t).reduce((n, x) => n + x.marks, 0);
    expect([of('design'), of('hci'), of('cyber')]).toEqual([6, 0, 14]);
  });
  it('explains a shortage instead of inventing or repeating a question', () => {
    const p = generate(POOL.slice(0, 4), rules({ marks: 60 }));
    expect(p.marks).toBeLessThan(60);
    expect(p.notes.join(' ')).toMatch(/\d+ marks short/);
  });
  it('gives the number of extended answers asked for, or says why not', () => {
    const p = generate(POOL, rules({ marks: 40, extended: 2 }));
    expect(all(p).filter((x) => x.marks >= 6)).toHaveLength(2);
    expect(generate(POOL.filter((x) => x.marks < 6), rules({ marks: 20, extended: 1 })).notes.join(' ')).toMatch(/extended response/);
  });
  it('leaves out a type set to none, and questions the class has had', () => {
    expect(all(generate(POOL, rules({ types: { ...RULES.types, written: 0 } }))).some((x) => x.kind === 'written')).toBe(false);
    const given = POOL.map((x, i) => ({ ...x, given: i % 2 === 0 })), p = generate(given, rules({ fresh: 'class' }));
    expect(all(p).some((x) => x.given)).toBe(false);
    expect(p.notes.join(' ')).toMatch(/left out/);
  });
  it('keeps locked questions and swaps the rest for a different paper', () => {
    const first = all(generate(POOL, rules({ marks: 25 }), { seed: 4 })), locked = first.slice(0, 2);
    const p = generate(POOL, rules({ marks: 25 }), { seed: 5, locked, avoid: new Set(first.slice(2).map((x) => x.id)) }), list = all(p);
    for (const x of locked) expect(list).toContain(x);
    for (const x of first.slice(2)) expect(list).not.toContain(x);
    expect(p.marks).toBe(25);
  });
  it('keeps parts of one question together, in order', () => {
    const set = (id: string, partName: string) => q(200 + id.charCodeAt(0), { id, prompt: id.repeat(9), marks: 2, fact: { v: 1, set: 'x|1', part: partName } });
    const p = generate([set('b', '(b)'), set('a', '(a)'), ...POOL.slice(0, 12)], rules({ marks: 20 }), { locked: [set('b', '(b)'), set('a', '(a)')] }), ids = all(p).map((x) => x.id);
    expect(ids.indexOf('b')).toBe(ids.indexOf('a') + 1);
  });
  it('goes from recall to extended answers, and splits Section A from Section B', () => {
    const list = [q(3, { marks: 9, kind: 'written' }), q(1, { marks: 1, difficulty: 1 }), q(2, { marks: 2, scenario: true })];
    expect(arrange(list, 'one')[0].list.map((x) => x.marks)).toEqual([1, 2, 9]);
    const ab = arrange(list, 'ab');
    expect(ab.map((s) => s.letter)).toEqual(['A', 'B']);
    expect(ab[0].list.map((x) => x.id)).toEqual(['q1']);
  });
  it('finds a question that gives away another answer', () => {
    const item = (id: string, prompt: string, answer?: string) => ({ id, item: answer ? { kind: 'short', id, prompt, accept: [[answer]], answers: 1 } : { kind: 'written', id, prompt } }) as never;
    expect(clues([item('a', 'Name the attack that locks files.', 'ransomware'), item('b', 'Explain how ransomware spreads.')])).toEqual([{ teller: 'b', answer: 'a', word: 'ransomware' }]);
  });
  it('offers similar questions from the same topic only', () => {
    const near = similar(POOL[0], POOL, [POOL[0], POOL[3]]);
    expect(near.length).toBeGreaterThan(0);
    for (const x of near) { expect(x.topic).toBe(POOL[0].topic); expect([POOL[0].id, POOL[3].id]).not.toContain(x.id); }
  });
});

describe('the paper being built', () => {
  const l = (id: string) => line({ kind: 'bank', question: id });
  const sheet = (): Sheet => ({ ...emptySheet('test'), title: 'T', parts: [part({ key: 'A', letter: 'A', lines: [l('1'), l('2'), l('3')] }), part({ key: 'B', letter: 'B', lines: [l('4')] })] });
  const order = (s: Sheet) => s.parts.map((p) => p.lines.map((x) => (x.task as { question: string }).question).join('')).join('|');
  it('moves questions within and between sections', () => {
    const s = sheet(), [a, , c] = s.parts[0].lines;
    expect(order(place(s, a.key, 'A', 2))).toBe('213|4');
    expect(order(place(s, c.key, 'A', 0))).toBe('312|4');
    expect(order(place(s, a.key, 'B', 0))).toBe('23|14');
    expect(order(shift(s, c.key, 1))).toBe('12|34');
    expect(order(shift(s, a.key, -1))).toBe('123|4');
    expect(order(shift(s, a.key, 1))).toBe('213|4');
    expect(order(shift(s, s.parts[1].lines[0].key, -1))).toBe('1234|');
    expect(order(repeat(s, a.key))).toBe('1123|4');
    expect(new Set(linesOf(repeat(s, a.key)).map((x) => x.key)).size).toBe(5);
    expect(order(without(s, a.key))).toBe('23|4');
  });
  it('comes back the same after it is saved and opened', () => {
    const s = sheet();
    s.parts[0].lines[1] = { ...s.parts[0].lines[1], print: { space: 'grid', mm: 60, note: 'Use a pencil' }, lock: true, v: 3 };
    s.parts[1].intro = 'Read the scenario.'; s.paper = { size: 18, paper: 'cream' };
    const list = blocksOf(s, 40, []);
    expect(list.every((b) => b.tasks.every((t) => !('print' in t) && !('lock' in t)))).toBe(true); // what pupils' tasks are made from
    const back = openSheet({ id: 'x', title: 'T', assess: 'test', minutes: 40, list, bank: {} as Record<string, Brief>, delivery: {}, details: {} } as unknown as FullLesson);
    expect(order(back)).toBe('123|4');
    expect(back.parts[0].lines[1]).toMatchObject({ print: { space: 'grid', mm: 60, note: 'Use a pencil' }, lock: true, v: 3 });
    expect([back.parts[0].letter, back.parts[1].letter, back.parts[1].intro, back.paper]).toEqual(['A', 'B', 'Read the scenario.', { size: 18, paper: 'cream' }]);
  });
  it('drops print choices when the question under them was changed elsewhere', () => {
    const s = sheet(); s.parts = [s.parts[0]]; s.parts[0].lines[0].print = { lines: 9 };
    const list = blocksOf(s, 10, []); list[0].tasks[0] = { kind: 'bank', question: 'other' };
    expect(linesOf(openSheet({ id: 'x', title: '', assess: 'test', list, bank: {}, delivery: {} } as unknown as FullLesson))[0].print).toBeUndefined();
  });
  it('copies a published paper with its order and versions', () => {
    const parts = partsOfPaper({ paper: { sections: [{ title: '', letter: 'A', items: [{ id: 'a' }, { id: 'b' }] }] }, questions: [{ id: 'a', version: 2 }, { id: 'b', version: 5 }] } as never);
    expect(parts[0].lines.map((x) => [(x.task as { question: string }).question, x.v])).toEqual([['a', 2], ['b', 5]]);
  });
});
