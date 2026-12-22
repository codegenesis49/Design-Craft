// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it } from 'vitest';
import { countView, firstVisits, setUsageOptOut, takeSummary, toolFor, usageEnabled, usageOptedOut } from '../shared/usage';
import { byPeriod, periodStart } from '../content-admin/Usage';

beforeEach(() => localStorage.clear());
afterEach(() => void takeSummary());

it('is off unless the site is built with it', () => expect(usageEnabled).toBe(false));

it('names tools from routes without keeping codes or ids', () => {
  const t = (p: string) => toolFor(p);
  expect(['/whiteboard/join', '/host/whiteboard/host/1', '/teacher/whiteboard'].map(t)).toEqual(Array(3).fill('whiteboard'));
  expect(t('/systemscraft/logic/challenge/3')).toBe('logiccraft');
  expect(t('/systemscraft/cpu')).toBe('systemscraft');
  expect(t('/examprep/spec/j277/flashcards')).toBe('flashcards');
  expect(t('/examprep/mocks/1')).toBe('examprep');
  expect(t('/h/ABCD-1234')).toBe('homework');
  expect(t('/privacy')).toBeUndefined();
  expect(t('/labs')).toBeUndefined();
  expect(t('/lab/mindmap')).toBe('designcraft');
  countView('/h/ABCD-1234');
  countView('/h/ABCD-1234/2');
  countView('/privacy');
  const s = takeSummary();
  expect(s).toMatchObject({ views: 3, open: { homework: 1 } });
  expect(JSON.stringify(s)).not.toContain('ABCD');
  expect(takeSummary()).toBeNull();
});

it('works out first visits from one stored date', () => {
  expect(firstVisits(null, '2026-12-22')).toEqual({ day: true, week: true, month: true });
  expect(firstVisits('2026-12-22', '2026-12-22')).toEqual({ day: false, week: false, month: false });
  expect(firstVisits('2026-12-21', '2026-12-22')).toEqual({ day: true, week: false, month: false });
  expect(firstVisits('2026-12-20', '2026-12-22')).toEqual({ day: true, week: true, month: false });
  expect(firstVisits('2026-12-31', '2027-01-01')).toEqual({ day: true, week: false, month: true });
});

it('respects the choice not to be counted', () => {
  setUsageOptOut(true);
  expect(usageOptedOut()).toBe(true);
  setUsageOptOut(false);
  expect(usageOptedOut()).toBe(false);
});

it('groups days into weeks and months', () => {
  expect(periodStart('2026-12-27', 'week')).toBe('2026-12-21');
  const days = { '2026-12-20': { sessions: 1 }, '2026-12-21': { sessions: 2 }, '2026-12-22': { sessions: 4, page_views: 5 } };
  expect(byPeriod(days, 'week')).toEqual([
    { start: '2026-12-21', counts: { sessions: 6, page_views: 5 } },
    { start: '2026-12-14', counts: { sessions: 1 } },
  ]);
  expect(byPeriod(days, 'month')[0].counts.sessions).toBe(7);
});
