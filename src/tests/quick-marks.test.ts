import { afterEach, describe, expect, it } from 'vitest';
import { findItems, setBank, specPoints } from '../examprep/bank';
import { itemToRow, rowToItem, usable } from '../examprep/content/map';
import { formatLabel } from '../examprep/format';
import { mark, marksItself } from '../examprep/marking';
import * as qm from '../examprep/quick/session';
import { readList, readSession, writeSession } from '../examprep/quick/store';
import { shuffle } from '../examprep/support';
import type { Attempt } from '../examprep/store';
import type { Item, MatchItem } from '../examprep/types';
import { keepsOrder } from '../examprep/ui/order';
import { diagrams } from '../../scripts/content/quick-marks/diagrams';
import { pages } from '../../scripts/content/quick-marks/pages';
import { questions } from '../../scripts/content/quick-marks/questions';
import { terms } from '../../scripts/content/quick-marks/terms';
import { source, sourceCsItems } from '../../scripts/content/source';
import { perfect } from './perfect';

const pool = () => findItems({ qualification: 'j836-r050' }).filter(marksItself);
const attempt = (score: number, max: number) => [{ score, max } as Attempt];
const filters = (f: Partial<qm.QuickFilters> = {}): qm.QuickFilters => ({ source: 'mixed', size: 20, ...f });
const begin = (ids: string[]) => qm.start(ids, { id: 't1', course: 'j836-r050', title: 'Mixed topics', filters: filters() });

describe('choosing questions', () => {
  it('asks 20 different questions and reaches a different point with nearly every one', () => {
    const p = pool();
    for (const seed of ['a', 'b', 'c', 'd']) {
      const ids = qm.choose({ pool: p, attempts: {}, filters: filters(), seed });
      expect(ids).toHaveLength(20);
      expect(new Set(ids).size).toBe(20);
      const specs = new Set(ids.map((id) => p.find((i) => i.id === id)!.spec));
      expect(specs.size).toBe(Math.min(20, new Set(p.map((i) => i.spec)).size));
    }
  });
  it('covers every point that has questions once the test is long enough', () => {
    const p = pool();
    const have = new Set(p.map((i) => i.spec));
    const ids = qm.choose({ pool: p, attempts: {}, filters: filters({ size: 30 }), seed: 'x' });
    expect(new Set(ids.map((id) => p.find((i) => i.id === id)!.spec))).toEqual(have);
    expect(specPoints('j836-r050').map((s) => s.code).filter((c) => !have.has(c))).toEqual([]);
  });
  it('gives points that were left out of the last test their turn', () => {
    const p = pool();
    const first = qm.choose({ pool: p, attempts: {}, filters: filters(), seed: '1' });
    const attempts = Object.fromEntries(first.map((id) => [id, attempt(1, 1)]));
    const second = qm.choose({ pool: p, attempts, filters: filters(), seed: '2' });
    expect(second.filter((id) => first.includes(id))).toEqual([]);
    const spec = (ids: string[]) => ids.map((id) => p.find((i) => i.id === id)!.spec);
    expect(new Set([...spec(first), ...spec(second)]).size).toBe(new Set(p.map((i) => i.spec)).size);
  });
  it('keeps to one topic, one point, mistakes or new questions', () => {
    const p = pool();
    const topic = qm.choose({ pool: p, attempts: {}, filters: filters({ source: 'topic', topic: 'r050-ta2' }), seed: 's' });
    expect(topic.every((id) => p.find((i) => i.id === id)!.topic === 'r050-ta2')).toBe(true);
    const spec = qm.choose({ pool: p, attempts: {}, filters: filters({ source: 'spec', spec: '3.5.2', size: 'all' }), seed: 's' });
    expect(spec.every((id) => p.find((i) => i.id === id)!.spec === '3.5.2')).toBe(true);
    const attempts = { [p[0].id]: attempt(0, 1), [p[1].id]: attempt(1, 1), [p[2].id]: [...attempt(0, 1), ...attempt(1, 1)] };
    expect(qm.choose({ pool: p, attempts, filters: filters({ source: 'incorrect' }), seed: 's' })).toEqual([p[0].id]);
    const unseen = qm.covered(p, attempts, filters({ source: 'unseen' })).map((i) => i.id);
    for (const i of p.slice(0, 3)) expect(unseen).not.toContain(i.id);
  });
  it('leaves out a question that a newer one replaces, and never doubles up a family', () => {
    const p = pool().slice(0, 6).map((i, n) => ({ ...i, family: n < 3 ? 'same' : undefined, replaces: n === 5 ? [pool()[4].id] : undefined }));
    const ids = qm.choose({ pool: p, attempts: {}, filters: filters({ size: 3 }), seed: 's' });
    expect(ids).not.toContain(p[4].id);
    expect(ids.filter((id) => p.slice(0, 3).some((i) => i.id === id))).toHaveLength(1);
  });
});

describe('a test from start to finish', () => {
  const kind = (k: string, n: number) => pool().filter((i) => i.kind === k).slice(0, n);
  const four = () => [...kind('choice', 2), ...kind('match', 1), ...kind('multi', 1)];
  it('counts marks and questions separately, with help and blanks', () => {
    const [a, b, m, blank] = four() as [Item, Item, MatchItem, Item];
    let s = begin([a.id, b.id, m.id, blank.id]);
    s = qm.addHelp(s, a.id, 'hint');
    s = qm.answer(s, a.id, perfect(a), true, a.marks, a.marks);
    s = qm.answer(s, b.id, 99, true, 0, b.marks);
    s = qm.answer(s, m.id, { 0: m.pairs[0] }, false); // not checked: marked at the end
    s = qm.finish(s, new Map([[m.id, m]]));
    const r = qm.results(s);
    const max = a.marks + b.marks + m.marks + blank.marks;
    expect(r).toMatchObject({ score: a.marks + 1, max, percent: Math.round(((a.marks + 1) / max) * 100), total: 4, full: 1, part: 1, wrong: 1, blank: 1, assisted: 1, questionPercent: 25 });
    for (const t of ['topics', 'subtopics', 'specs'] as const) expect(r[t].reduce((n, x) => n + x.max, 0)).toBe(max);
    expect(s.questions.map(qm.stateOf)).toEqual(['full', 'wrong', 'part', 'blank']);
    expect(qm.revise(r).every((x) => x.score < x.max)).toBe(true);
  });
  it('keeps the first mark when a question is tried again', () => {
    const [a] = four();
    let s = begin([a.id]);
    s = qm.answer(s, a.id, 99, true, 0, 1);
    s = qm.answer(s, a.id, perfect(a), true, 1, 1);
    expect(s.questions[0]).toMatchObject({ score: 0, value: 99, again: { checked: true } });
    // Help after marking is not counted.
    expect(qm.addHelp(s, a.id, 'lesson').questions[0].help).toBeUndefined();
  });
  it('never changes a finished test', () => {
    const [a] = four();
    const s = qm.finish(begin([a.id]), new Map());
    expect(qm.answer(s, a.id, 1, true, 1, 1)).toBe(s);
    const kept = new Map<string, string>();
    const storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
    writeSession(storage as never, s);
    writeSession(storage as never, { ...s, title: 'Changed', status: 'open' });
    expect(readSession(storage as never, 't1')!.title).toBe('Mixed topics');
    expect(readList(storage as never)).toHaveLength(1);
  });
  it('starts a new test with nothing in it, and similar questions are other questions', () => {
    const [a, b] = four();
    const s = qm.finish(qm.answer(begin([a.id, b.id]), a.id, 99, true, 0, 1), new Map());
    const near = qm.similar(s, pool(), {}, 'n');
    expect(near.length).toBeGreaterThan(0);
    expect(near.some((id) => id === a.id || id === b.id)).toBe(false);
    expect(begin([a.id]).questions[0].value).toBeUndefined();
  });
});

describe('answer order', () => {
  it('moves answers in different ways but keeps orders that mean something', () => {
    const orders = new Set(['a', 'b', 'c', 'd', 'e', 'f'].map((s) => shuffle([0, 1, 2, 3], s + ':q').join()));
    expect(orders.size).toBeGreaterThan(2);
    expect(keepsOrder(['A', 'B', 'C'])).toBe(true);
    expect(keepsOrder(['Red', 'Blue', 'Both of these'])).toBe(true);
    expect(keepsOrder(['Library', 'Presentation'])).toBe(false);
  });
});

describe('new Quick Marks content', () => {
  afterEach(() => setBank(source, sourceCsItems));
  it('survives the database shape, and the right answer gets full marks with a reason', () => {
    for (const q of questions) {
      const row = JSON.parse(JSON.stringify(itemToRow(q)));
      expect(usable(row), q.id).toBe(true);
      const item = rowToItem(row);
      expect(item.extras, q.id).toEqual(q.extras);
      const o = mark(item, perfect(item));
      expect([o.score, o.max], q.id).toEqual([q.marks, q.marks]);
      expect(marksItself(item), q.id).toBe(true);
      expect(item.hint, q.id).toBeTruthy();
      expect(q.status).toBe('draft');
    }
  });
  it('has at least 12 questions for each design tool and 6 that compare them', () => {
    const by = (s: string) => questions.filter((q) => q.id.startsWith('qm-' + s)).length;
    for (const t of ['mm-', 'flow-', 'vis-', 'wire-']) expect(by(t), t).toBeGreaterThanOrEqual(12);
    expect(by('tools-')).toBeGreaterThanOrEqual(6);
    expect(new Set(questions.map((q) => q.prompt)).size).toBeGreaterThanOrEqual(questions.length - 3);
  });
  it('has the six-mark HCI question with a reason for every link', () => {
    const q = questions.find((x) => x.id === 'qm-hci-areas') as MatchItem;
    expect(q.prompt).toBe('Match each example of a Human Computer Interface (HCI) to its application area. Use each option once.');
    expect(q.marks).toBe(6);
    expect(q.right).toEqual(['Banking', 'Embedded systems', 'Entertainment', 'Fitness', 'Home appliances', 'Retail']);
    expect(new Set(q.pairs).size).toBe(6);
    const wrong = mark(q, { 0: q.pairs[1], 1: q.pairs[1] });
    expect(wrong.score).toBe(1);
    expect(q.whys).toHaveLength(6);
    // Each link that was made gets its own reason, right or wrong.
    for (const n of [0, 1]) expect(JSON.stringify(wrong.lines[n])).toContain(q.whys![n].replace(/\.$/, ''));
  });
  it('says what the learner does, not the paper name', () => {
    expect(formatLabel(questions.find((q) => q.id === 'qm-test-kinds')!)).toBe('Sort into groups');
    expect(formatLabel(questions.find((q) => q.id === 'qm-mm-types')!)).toBe('Name each diagram');
  });
  it('never prints a mind map type inside its own diagram, or says Spider diagram', () => {
    for (const d of diagrams.filter((d) => /^mm-(library|presentation|tunnel)$/.test(d.name)))
      expect(d.svg + d.alt).not.toMatch(/library|presentation|tunnel|spider/i);
    expect(JSON.stringify([questions, terms])).not.toMatch(/spider/i);
  });
  it('uses the agreed testing definitions', () => {
    const def = (id: string) => terms.find((t) => t.id === id)!.definition;
    expect(def('technical-testing')).toBe('Checks whether a product functions as intended and meets its technical requirements.');
    expect(def('user-testing')).toBe('Representative users test a product to determine whether it meets their needs and is suitable for its intended purpose.');
  });
  it('has reading for every specification point', () => {
    expect(pages.map((p) => p.spec).sort()).toEqual(specPoints('j836-r050').map((s) => s.code).sort());
  });
});
