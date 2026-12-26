import { describe, expect, it } from 'vitest';
import { classTotals, lastSeen, share, topicShare, weakest, type PupilRow } from '../examprep/results/api';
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
