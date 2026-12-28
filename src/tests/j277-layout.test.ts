import { afterEach, describe, expect, it } from 'vitest';
import { findItems, setBank, specPoints, topicsOf, unitOfPoint } from '../examprep/bank';
import { breakdown, topicEvidence } from '../examprep/insights';
import { attemptsFor, csLatest, csQuestions, csStats, setCsItems } from '../examprep/j277';
import { mark, marksItself } from '../examprep/marking';
import * as qm from '../examprep/quick/session';
import { emptyState, recordAttempt } from '../examprep/store';
import { source, sourceCsItems } from '../../scripts/content/source';
import { perfect } from './perfect';

const at = '2026-12-01T10:00:00.000Z';
const cs = () => findItems({ qualification: 'j277' });
afterEach(() => { setBank(source, sourceCsItems); setCsItems(sourceCsItems); });

describe('J277 uses the same pages as J836', () => {
  it('finds J277 questions by course, topic and point, and leaves them out elsewhere', () => {
    expect(cs()).toHaveLength(csQuestions.length);
    for (const t of topicsOf('j277')) {
      expect(t.summary, t.code).not.toBe('');
      const list = findItems({ topic: t.id });
      expect(list.length, t.code).toBeGreaterThanOrEqual(4);
      const points = specPoints('j277').filter((p) => p.topic === t.code);
      expect(points.flatMap((p) => findItems({ qualification: 'j277', spec: p.code })).length, t.code).toBe(list.length);
    }
    expect(findItems().some((i) => i.qualification === 'j277')).toBe(false);
    expect(findItems({ spec: '1.1' }).every((i) => i.qualification === 'j836-r050')).toBe(true);
    expect([unitOfPoint('j277', '2.1.3'), unitOfPoint('j836-r050', '2.1')]).toEqual(['j277-p2', 'j836-r050']);
  });
  it('keeps results saved before the change and adds new ones', () => {
    const [a, b] = cs();
    let s = { ...emptyState(), csHistory: { [a.id]: { score: 0, max: a.marks, at, attempts: 2 } } };
    expect(csStats(csLatest(s)).done).toBe(1);
    s = { ...s, ...recordAttempt(s, a.id, mark(a, perfect(a))) } as typeof s;
    s = { ...s, ...recordAttempt(s, b.id, { ...mark(b, perfect(b)), pending: true }) } as typeof s;
    expect(attemptsFor('j277', s)[a.id].map((x) => x.score)).toEqual([0, a.marks]);
    expect(csLatest(s)[a.id].score).toBe(a.marks);
    expect(csLatest(s)[b.id]).toBeUndefined(); // waiting to be marked
    expect(topicEvidence(topicsOf('j277')[0], { ...s, attempts: attemptsFor('j277', s) }).attempted).toBe(1);
    expect(breakdown(s).spec.size).toBe(0); // the J836 page does not count them
  });
  it('marks code by its symbols, not just its words', () => {
    const sql = cs().find((i) => i.kind === 'short' && i.accept[0][0].includes('Plays > 500'))!;
    const score = (a: string) => mark(sql, { answers: [a] }).score;
    expect(score('select title,artist from tracks where plays>500;')).toBe(1);
    for (const bad of ['>=', '<', '=', '']) expect(score(`SELECT Title, Artist FROM Tracks WHERE Plays ${bad} 500`), bad).toBe(0);
  });
  it('makes Quick Marks tests from J277 questions', () => {
    const pool = cs().filter(marksItself);
    const filters: qm.QuickFilters = { source: 'mixed', size: 10 };
    const ids = qm.choose({ pool, attempts: {}, filters, seed: 'a' });
    expect(new Set(ids).size).toBe(10);
    const s = qm.finish(qm.start(ids, { id: 't', course: 'j277', title: 'Mixed topics', filters }), new Map());
    for (const t of qm.results(s).specs) expect(t.label).toMatch(/^\d\.\d\.\d \S/);
    expect(qm.titleOf({ source: 'spec', spec: '1.1.1', size: 5 }, 'j277')).toBe('1.1.1 CPU architecture');
  });
});
