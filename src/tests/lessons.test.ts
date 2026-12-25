// @vitest-environment jsdom
// The rules behind lessons: clocks, planning, a teacher's own questions,
// marking, and what repeats and variants say about understanding.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Answer, LiveItem, Person } from '../lessons/api';
import { growth, index, itemStats, progressOf, ruleMark, unmarked } from '../lessons/marking';
import {
  addDays, carryForward, clock, draftProblem, draftToQuestion, emptyDraft, mondayOf, move, planDate, timerNow, totalMinutes, weekNow,
  type Draft, type OwnType, type PlanItem, type Timer,
} from '../lessons/model';
import { readPptx } from '../lessons/slides/pptx';

const plan = (id: string, week: number, over: Partial<PlanItem> = {}): PlanItem => ({
  id, week, kind: 'lesson', lesson_id: null, title: id, unit: null, specs: [], note: '', status: 'planned', ...over,
});
const weeks = (items: PlanItem[]) => Object.fromEntries(items.map((i) => [i.id, i.week]));

describe('lesson clocks', () => {
  const t: Timer = { stages: [{ title: 'Think', text: '', seconds: 30 }, { title: 'Pair', text: '', seconds: 60 }, { title: 'Share', text: '', seconds: 60 }], state: 'idle', hidden: false };
  const at = (left: number): Timer => ({ ...t, state: 'running', ends_at: new Date(left * 1000).toISOString() });
  it('moves through Think, Pair and Share from the time left alone', () => {
    expect(timerNow(t, 0)).toMatchObject({ left: 150, index: 0, stageLeft: 30 });
    expect(timerNow(at(121), 0)).toMatchObject({ index: 0, stageLeft: 1 });
    expect(timerNow(at(120), 0)).toMatchObject({ index: 1, stageLeft: 60 });
    expect(timerNow(at(10), 0)).toMatchObject({ index: 2, stageLeft: 10, over: false });
    expect(timerNow(at(0), 0)).toMatchObject({ index: 2, over: true });
  });
  it('keeps a paused clock still', () => {
    const p: Timer = { ...t, state: 'paused', left: 42 };
    expect(timerNow(p, 0)!.left).toBe(42);
    expect(timerNow(p, 9e9)!.left).toBe(42);
  });
  it('writes clocks and totals', () => {
    expect([clock(300), clock(9.2), clock(-5)]).toEqual(['5:00', '0:10', '-0:05']);
    expect(totalMinutes([{ minutes: 2.5 }, { minutes: 5 }])).toBe(7.5);
    expect(move(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
  });
});

describe('planning a half-term', () => {
  it('fills free places first and only moves later lessons when a week is full', () => {
    const r = carryForward([plan('a', 1), plan('b', 2), plan('c', 2), plan('d', 3)], 1, 6, 2);
    expect(weeks(r.items)).toEqual({ a: 2, b: 2, c: 3, d: 3 });
    expect(r).toMatchObject({ moved: 1, over: 0 });
    expect(weeks(carryForward([plan('a', 1), plan('b', 3)], 1, 6, 2).items)).toEqual({ a: 2, b: 3 });
  });
  it('leaves taught lessons and assessment weeks alone, and moves homework along', () => {
    const r = carryForward([plan('done', 1, { status: 'done' }), plan('late', 1), plan('hw', 1, { kind: 'homework' }), plan('test', 2, { kind: 'assessment' }), plan('b', 2)], 1, 6, 2);
    expect(weeks(r.items)).toEqual({ done: 1, late: 2, hw: 2, test: 2, b: 3 });
  });
  it('never loses a lesson when the half-term is full', () => {
    const r = carryForward([plan('a', 1), plan('b', 2)], 1, 2, 1);
    expect(r.items).toHaveLength(2);
    expect(r.over).toBe(1);
    const last = [plan('a', 2)];
    expect(carryForward(last, 2, 2, 1).items).toBe(last);
  });
  it('gives each lesson its teaching day', () => {
    const p = { start_date: '2027-01-04', days: [1, 4], weeks: 6 };
    const items = [plan('hw', 2, { kind: 'homework' }), plan('a', 2), plan('b', 2)];
    expect(items.map((i) => planDate(p, items, i))).toEqual([undefined, '2027-01-11', '2027-01-14']);
    expect(mondayOf(new Date(2027, 0, 10))).toBe('2027-01-04');
    expect(addDays('2027-02-26', 7)).toBe('2027-03-05');
    expect(weekNow(p, '2027-01-18')).toBe(3);
  });
});

const live = (body: any, over: Partial<LiveItem> = {}): LiveItem => ({
  id: 'q', block: 'b', position: 1, kind: 'question', body: { id: 'q', ...body }, extra: {}, marks: body.marks ?? 1, source: null, family: null, unit: null, spec: null,
  role: 'main', variant: null, parent: null, round: 1, open: null, revealed: false, explained: false, reteach: false, retrieval: false, taught_at: null, ...over,
});
const draft = (type: OwnType, over: Partial<Draft>): Draft => ({ ...emptyDraft(type), prompt: 'Question?', ...over });

describe('a teacher’s own questions', () => {
  const cases: [string, Draft, unknown, unknown][] = [
    ['multiple choice', draft('choice', { options: ['ROM', '', 'RAM', 'SSD'], right: [2] }), 1, 0],
    ['true or false', draft('truefalse', { right: [1] }), 1, 0],
    ['multiple response', draft('multi', { options: ['a', 'b', 'c', ''], right: [0, 2] }), [0, 2], [1]],
    ['short answer', draft('short', { accept: 'RAM/main memory' }), { answers: ['Main memory'] }, { answers: ['ROM'] }],
    ['gaps', draft('gaps', { gaps: 'Data in [RAM] is [lost/erased].', extra: 'kept' }), { cells: { '0-1': 'RAM', '1-1': 'lost' } }, { cells: { '0-1': 'kept', '1-1': 'RAM' } }],
    ['table', draft('table', { columns: ['A', 'B'], rows: [['1', '=0'], ['=1', '1']], typed: true }), { cells: { '0-1': '0', '1-0': '1' } }, { cells: { '0-1': '1', '1-0': '0' } }],
    ['categorise', draft('categorise', { categories: ['In', 'Out'], cards: [{ text: 'Mouse', category: 0 }, { text: 'Screen', category: 1 }] }), { 0: 0, 1: 1 }, { 0: 1, 1: 0 }],
  ];
  it.each(cases)('%s marks itself', (_, d, right, wrong) => {
    expect(draftProblem(d)).toBe('');
    const q = draftToQuestion(d);
    const i = live(q);
    expect(ruleMark(i, { response: { value: right } }, 'none')).toBe(q.marks);
    expect(ruleMark(i, { response: { value: wrong } }, 'none')).toBe(0);
  });
  it('matching marks itself, and its order gives nothing away', () => {
    const q = draftToQuestion(draft('match', { pairs: [['CPU', 'runs instructions'], ['RAM', 'holds programs in use'], ['', '']], extra: 'prints' }));
    const right = (q.content as any).right as string[];
    expect(right).toEqual([...right].sort());
    const value = { 0: right.indexOf('runs instructions'), 1: right.indexOf('holds programs in use') };
    expect(ruleMark(live(q), { response: { value } }, 'none')).toBe(2);
  });
  it('leaves a written answer for the teacher', () => {
    const q = draftToQuestion(draft('written', { model: 'Because RAM is volatile.', marks: 2 }));
    expect(ruleMark(live(q), { response: { value: { text: 'It is volatile.' } } }, 'none')).toBeNull();
  });
  it('says what is missing in plain words', () => {
    expect(draftProblem(emptyDraft())).toBe('Write the question.');
    expect(draftProblem(draft('choice', { options: ['a', 'a', '', ''] }))).toBe('Two answers are the same.');
    expect(draftProblem(draft('gaps', { gaps: 'no gap' }))).toMatch(/square brackets/);
  });
});

describe('what the answers say', () => {
  const people: Person[] = ['ann', 'ben', 'cat', 'dan'].map((id) => ({ id, name: id, guest: false, online: true }));
  const body = draftToQuestion(draft('choice', { options: ['RAM', 'ROM', '', ''], right: [0] }));
  const main = live(body, { id: 'm', round: 2 });
  const variant = live(body, { id: 'v', role: 'variant', parent: 'm' });
  const a = (item: string, user: string, attempt: number, auto: number | null, over: Partial<Answer> = {}) =>
    ({ item, user, attempt, auto, teacher: null, status: 'submitted', response: { value: auto ? 0 : 1 }, ...over }) as Answer;
  it('counts each kind of answer and the most common mistake', () => {
    const s = itemStats(main, people, index([a('m', 'ann', 1, 1), a('m', 'ben', 1, 0), a('m', 'cat', 1, 0), a('m', 'dan', 1, null, { status: 'draft' })]), 1);
    expect(s).toMatchObject({ right: 1, wrong: 2, unanswered: 1, submitted: 3, common: [{ text: 'ROM', count: 2 }] });
    expect(s.accuracy).toBeCloseTo(1 / 3);
  });
  it('keeps first tries, repeats and new questions apart', () => {
    const g = growth(main, [variant], people, index([
      a('m', 'ann', 1, 0), a('m', 'ann', 2, 1), a('v', 'ann', 1, 0), // only the repeat was right
      a('m', 'ben', 1, 0), a('m', 'ben', 2, 1), a('v', 'ben', 1, 1), // understood
      a('m', 'cat', 1, 1), a('m', 'cat', 2, 1), a('v', 'cat', 1, 1),
      a('m', 'dan', 1, 0), a('m', 'dan', 2, 0),
    ]));
    expect([g.first, g.second]).toEqual([0.25, 0.75]);
    expect(g.variant).toBeCloseTo(2 / 3);
    expect(g.repeatOnly.map((p) => p.id)).toEqual(['ann']);
    expect(g.understood.map((p) => p.id)).toEqual(['ben']);
    expect(g.support.map((p) => p.id)).toEqual(['ann', 'dan']);
  });
  it('a teacher’s mark wins and is never marked over', () => {
    const answer = a('m', 'ann', 1, 0, { teacher: 1 });
    expect(unmarked([main], [answer, a('m', 'ben', 1, null)], () => 'none')).toEqual([{ item: 'm', user: 'ben', attempt: 1, marks: 0, auto: true }]);
    expect(progressOf('ann', [main, variant], index([answer]))).toEqual({ done: 1, state: 'working', marks: 1, marked: 1 });
  });
});

describe('PowerPoint import', () => {
  it('reads every slide and names what it cannot draw', () => {
    const file = readFileSync('scripts/review/fixtures/deck.pptx');
    const deck = readPptx(new Uint8Array(file));
    expect(deck.slides.length).toBeGreaterThan(1);
    expect(deck.slides[0].title).not.toBe('');
    expect(deck.width / deck.height).toBeCloseTo(16 / 9, 1);
  });
  it('says so when the file is not a PowerPoint', () => {
    expect(() => readPptx(new TextEncoder().encode('not a deck'))).toThrow(/PowerPoint/);
  });
});
