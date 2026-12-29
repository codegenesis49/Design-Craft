import { describe, expect, it } from 'vitest';
import { allItems as all } from '../examprep/bank';
import { itemToRow, rowToItem } from '../examprep/content/map';
import type { Item } from '../examprep/types';
import { buildDoc, SETUP, type Which } from '../paper/build';
import { wordsOf } from '../paper/doc';
import { numbered, type Entry } from '../paper/source';

const set = { ...SETUP, title: 'Test', cover: 'none' as const, headerTitle: false, numbers: false };
const words = (item: Item, which: Which = 'student', support: 'full' | 'none' = 'full') =>
  wordsOf(buildDoc({ name: 'Test', support, sections: [{ title: '', entries: [{ id: item.id, item, marks: item.marks }] }] }, set, which));

/** The same question with every stored answer changed. A student paper must not notice. */
function changed(item: Item): Item {
  const r = structuredClone(itemToRow(item)), a = (r.answer ?? {}) as Record<string, unknown>;
  r.model = r.model && 'ZZZ'; r.improve = 'ZZZ'; r.hints = ['ZZZ']; r.misconceptions = ['ZZZ'];
  r.points = r.points?.map((p) => ({ ...p, text: 'ZZZ' })); r.accepted = [];
  if (a.why) a.why = 'ZZZ';
  if (r.kind === 'choice') a.answer = 0;
  return rowToItem(r);
}

describe('paper export', () => {
  it('has the real question bank to test with', () => expect(all.length).toBeGreaterThan(300));
  it('prints every question with its own marks and no screen instructions', () => {
    for (const item of all) for (const support of ['full', 'none'] as const) {
      const w = words(item, 'student', support), marks = [...w.matchAll(/^\[(\d+)\]$/gm)].reduce((t, m) => t + +m[1], 0);
      expect(marks, item.id).toBe(item.marks);
      expect(w, item.id).not.toMatch(/\bdrag (?:the|each|this)|click here|tap (?:a|the) card|press reveal|type your answer/i);
      expect(w, item.id).not.toMatch(/undefined|NaN|\[object|\[\[|\*\*/);
    }
  });
  it('never lets a stored answer change a student paper', () => {
    for (const item of all) { const x = changed(item); expect(words(x), item.id).toBe(words(item)); expect(words(x)).not.toContain('ZZZ'); }
  });
  it('gives every question a mark scheme', () => {
    for (const item of all) expect(words(item, 'scheme'), item.id).toContain(String(item.marks));
  });
  it('keeps the indentation of printed code', () => {
    const item = { ...all.find((x) => x.kind === 'choice')!, prompt: 'What is printed?\nfor n in range(1, 4):\n    print(n)' } as Item;
    expect(words(item)).toContain('\n    print(n)');
  });
  it('never skips a letter when only some parts of a question are chosen', () => {
    const e = (part: string): Entry => ({ id: `rev-4${part}`, group: 'rev-4', part, marks: 1 });
    const labels = (...x: string[]) => numbered([{ title: '', entries: x.map(e) }])[0].questions[0].parts.map((y) => y.label);
    expect(labels('a', 'b', 'd')).toEqual(['1(a)', '1(b)', '1(c)']);
    expect(labels('a', 'b', 'c')).toEqual(['1(a)', '1(b)', '1(c)']);
  });
  it('numbers questions, parts and parts of parts', () => {
    const e = (id: string, join?: 0 | 1 | 2): Entry => ({ id, marks: 1, ...(join === undefined ? {} : { print: { join } }) });
    const [a, b] = numbered([{ title: 'A', entries: [e('1'), e('2', 0), e('3', 1), e('4', 2)] }, { title: 'B', entries: [e('5')] }]);
    expect(a.questions.flatMap((q) => q.parts.map((p) => p.label))).toEqual(['1', '2(a)', '2(b)(i)', '2(b)(ii)']);
    expect(b.questions[0].num).toBe('3');
    expect([a.marks, b.marks]).toEqual([4, 1]);
  });
});
