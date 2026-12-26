import { describe, expect, it } from 'vitest';
import { classTotals, lastSeen, markedWeeks, plan, share, strengths, topicShare, weakest, weakPoints, type Learner, type PupilRow, type SpecRow } from '../examprep/results/api';
import { ordinal } from '../examprep/results/parts';
import { send, unsent, type Sent } from '../examprep/results/sync';
import type { Attempt } from '../examprep/store';

const none: Sent = { q: {}, cs: {}, papers: 0 };
const at = '2026-12-20T10:00:00Z';
const tried = (o: Partial<Attempt> = {}): Attempt => ({ at, score: 1, max: 2, auto: true, mode: 'practice', ...o });

describe('sending marks to the account', () => {
  it('holds back an answer until the pupil has marked it, then sends it once', () => {
    const waiting = { attempts: { a: [tried(), tried({ pending: true })] }, mockHistory: [] };
    const one = unsent(waiting, none);
    expect(one.answers).toHaveLength(1);
    const marked = { attempts: { a: [tried(), tried({ auto: false })] }, mockHistory: [] };
    const two = unsent(marked, one.next);
    expect(two.answers).toEqual([expect.objectContaining({ q: 'a', auto: false })]);
    expect(unsent(marked, two.next).answers).toHaveLength(0);
  });
  it('sends J277 marks again only after another attempt, and each paper once', () => {
    const paper = { paper: 'gep1', mode: 'exam', at, score: 40, max: 70, pending: 0 };
    const state = { attempts: {}, csHistory: { '1.1-0': { score: 1, max: 1, at, attempts: 1 } }, mockHistory: [paper] };
    const one = unsent(state, none);
    expect([one.answers.length, one.papers.length]).toEqual([1, 1]);
    expect(unsent(state, one.next)).toMatchObject({ answers: [], papers: [] });
    state.csHistory['1.1-0'].attempts = 2;
    expect(unsent(state, one.next).answers).toHaveLength(1);
  });
  it('tries again after a failure', async () => {
    const kept: Record<string, string> = { 'examprep.v1': JSON.stringify({ version: 1, attempts: { a: [tried()] }, mockHistory: [] }) };
    const storage = { getItem: (k: string) => kept[k] ?? null, setItem: (k: string, v: string) => void (kept[k] = v), removeItem: () => {} };
    let fails = true;
    const sent: unknown[] = [];
    const client = { rpc: async (_: string, body: unknown) => (fails ? { error: { message: 'down' } } : (sent.push(body), { data: {}, error: null })) } as never;
    await expect(send(client, storage)).rejects.toThrow();
    fails = false;
    await send(client, storage);
    await send(client, storage);
    expect(sent).toHaveLength(1);
  });
});

describe('what the numbers say', () => {
  const pupil = (o: Partial<PupilRow>): PupilRow => ({ id: 'x', name: 'X', questions: 0, score: 0, marks: 0, self_marked: 0, last_at: null, days: 0, topics: {}, ...o });
  it('gives no percentage without enough questions', () => {
    expect(share({ score: 0, marks: 0 })).toBeNull();
    expect(topicShare({ n: 2, score: 1, marks: 2 })).toBeNull();
    expect(topicShare({ n: 3, score: 1, marks: 4 })).toBe(25);
  });
  it('finds the weakest topic and adds up a class', () => {
    const topics = ['a', 'b'].map((id) => ({ id, code: id, title: id, questions: 9 }));
    const p = pupil({ questions: 8, score: 9, marks: 12, topics: { a: { n: 4, score: 6, marks: 6 }, b: { n: 4, score: 3, marks: 6 } } });
    expect(weakest(p, topics)).toMatchObject({ percent: 50, topic: { id: 'b' } });
    expect(classTotals([p, pupil({})])).toEqual({ active: 1, questions: 8, percent: 75 });
  });
  it('words dates and places', () => {
    const now = Date.parse('2026-12-20T12:00:00');
    expect(lastSeen('2026-12-20T08:00:00', now)).toBe('Today');
    expect(lastSeen('2026-12-19T23:00:00', now)).toBe('Yesterday');
    expect(lastSeen(null)).toBe('Not yet');
    expect([1, 2, 3, 4, 11, 12, 21, 112].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '21st', '112th']);
  });
});

describe('what to revise next', () => {
  const now = Date.parse('2026-12-20T12:00:00Z');
  const days = (n: number) => new Date(now - n * 86400000).toISOString();
  const spec = (code: string, o: Partial<SpecRow> = {}): SpecRow => ({ code, title: 'Point ' + code, topic: 't' + code[0], tried: 0, questions: 9, n: 0, score: 0, marks: 0, ...o });
  const done = (score: number, marks = 10, n = 5) => ({ tried: n, n, score, marks });
  const learner = (o: Partial<Learner>): Learner => ({ course: 'j836-r050', questions: 0, score: 0, marks: 0, self_marked: 0, last_at: null, days: 0, topics: {}, all_topics: [], specs: [], weeks: [], recent: [], papers: [], tests: [], ...o }) as Learner;

  it('starts a new pupil at the first point that has questions', () => {
    const steps = plan(learner({ specs: [spec('1.1', { questions: 0 }), spec('1.2'), spec('2.1')] }), now);
    expect(steps.map((s) => s.kind)).toEqual(['new', 'test', 'cards']);
    expect(steps[0]).toMatchObject({ title: '1.2 Point 1.2', to: '/examprep/practice?spec=1.2' });
  });
  it('puts the weakest point first, then an untouched topic', () => {
    const specs = [spec('1.1', done(9)), spec('1.2'), spec('1.3', done(4)), spec('1.4', done(2)), spec('2.1')];
    const steps = plan(learner({ questions: 20, topics: { t1: { n: 15, score: 15, marks: 30 } }, specs }), now);
    expect(steps.map((s) => s.title)).toEqual(['1.4 Point 1.4', '2.1 Point 2.1', 'Take a Quick Marks test']);
  });
  it('suggests a full paper after enough practice, but not one just sat', () => {
    const specs = [spec('1.1', done(9))];
    const ready = learner({ questions: 40, specs });
    expect(plan(ready, now).map((s) => s.kind)).toEqual(['paper', 'test', 'cards']);
    const sat = { ...ready, papers: [{ at: days(3) }], tests: [{ at: days(1) }] } as unknown as Learner;
    expect(plan(sat, now).map((s) => s.kind)).toEqual(['cards']);
    expect(plan({ ...ready, course: 'j277' }, now)[0].kind).toBe('test');
  });
  it('sends J277 practice to the topic', () => {
    expect(plan(learner({ course: 'j277', specs: [spec('1.1', done(1))] }), now)[0].to).toBe('/examprep/spec/j277?set=t1');
  });
  it('needs enough answers before calling something strong or weak', () => {
    const specs = [spec('1.1', done(2, 2, 2)), spec('1.2', done(0, 1, 1)), spec('1.3', done(7)), spec('1.4', done(6, 10, 2))];
    expect(strengths(specs).map((s) => s.code)).toEqual(['1.3']);
    expect(weakPoints(specs).map((s) => s.code)).toEqual(['1.4']);
    expect(markedWeeks([{ start: 'a', questions: 2, score: 1, marks: 4 }, { start: 'b', questions: 5, score: 5, marks: 10 }])).toMatchObject([{ start: 'b', percent: 50 }]);
  });
});
