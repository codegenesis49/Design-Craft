import { describe, expect, it } from 'vitest';
import {
  advance,
  classRuns,
  daysNow,
  isMilestone,
  missed,
  noRun,
  noSqlStreak,
  solved,
  tierOf,
  validSqlStreak,
  week,
} from '../celebrate/streak';
import { cubesFor } from '../celebrate/flame3d';
import { stepLength, tuneStep } from '../celebrate/sound';
import { critterFor } from '../live/Critter';

const day = (d: number) => new Date(2027, 0, d, 10); // 4 January 2027 is a Monday

describe('live game streak on the player device', () => {
  it('grows with correct answers and ends on a wrong one', () => {
    let r = advance(noRun, 0, 1, true);
    r = advance(r, 1, 2, true);
    expect(r).toMatchObject({ streak: 2, best: 2, ended: 0 });
    r = advance(r, 2, 2, false);
    expect(r).toMatchObject({ streak: 0, best: 2, ended: 2 });
  });
  it('counts each question once however often the server is polled', () => {
    const r = advance(noRun, 0, 1, true);
    expect(advance(r, 0, 1, true)).toBe(r);
  });
  it('survives a missed reveal without inventing a streak', () => {
    const r = advance(noRun, 0, 1, true);
    expect(advance(r, 2, 3, true).streak).toBe(3);
    expect(advance(r, 2, 2, true).streak).toBe(1);
    expect(advance(r, 2, 2, false).streak).toBe(0);
  });
  it('ignores a game that ended in the lobby', () => {
    expect(advance(noRun, -1, 0, false)).toBe(noRun);
  });
});

describe('streaks on the teacher screen', () => {
  const a = (position: number, correct: boolean) => ({ position, correct, points: correct ? 100 : 0 });
  it('counts back from the revealed question and keeps the earlier score', () => {
    const runs = classRuns(
      [
        { nickname: 'Up', answers: [a(0, false), a(1, true), a(2, true)] },
        { nickname: 'Missed', answers: [a(0, true), a(1, true)] },
        { nickname: 'Late', answers: [] },
      ],
      2,
    );
    expect(runs.get('Up')).toEqual({ streak: 2, before: 100 });
    expect(runs.get('Missed')).toEqual({ streak: 0, before: 200 });
    expect(runs.get('Late')).toEqual({ streak: 0, before: 0 });
  });
});

describe('SQLCraft streaks', () => {
  it('counts a day once and a run every time', () => {
    const one = solved(noSqlStreak, day(4));
    const two = solved(one.streak, day(4));
    expect([one.newDay, two.newDay]).toEqual([true, false]);
    expect(two.streak).toMatchObject({ run: 2, days: 1 });
  });
  it('is not broken by a weekend but is by a missed weekday', () => {
    const friday = solved(noSqlStreak, day(8)).streak;
    expect(solved(friday, day(11)).streak.days).toBe(2);
    expect(daysNow(friday, day(12))).toBe(0);
    expect(solved(friday, day(12)).streak.days).toBe(1);
  });
  it('keeps the best run and the day streak after a wrong answer', () => {
    const s = missed(solved(solved(noSqlStreak, day(4)).streak, day(4)).streak);
    expect(s).toMatchObject({ run: 0, best: 2, days: 1 });
  });
  it('shows this week from Monday', () => {
    const w = week(solved(noSqlStreak, day(6)).streak, day(6));
    expect(w.map((d) => d.done)).toEqual([false, false, true, false, false, false, false]);
    expect(w[2]).toMatchObject({ label: 'Wed', today: true });
  });
  it('rejects damaged saved data', () => {
    expect(validSqlStreak(noSqlStreak)).toBe(true);
    for (const bad of [null, [], { run: -1 }, { ...noSqlStreak, active: ['x'] }])
      expect(validSqlStreak(bad)).toBe(false);
  });
});

describe('celebration pieces', () => {
  it('celebrates 3, then every fifth', () => {
    expect([1, 2, 3, 4, 5, 6, 10, 12, 15].filter(isMilestone)).toEqual([3, 5, 10, 15]);
    expect([2, 5, 10].map(tierOf)).toEqual(['warm', 'blue', 'cosmic']);
  });
  it('builds numbers from cubes centred on zero', () => {
    for (const n of [1, 8, 42, 100]) {
      const xs = cubesFor(n).map((c) => c.x);
      expect(xs.every((x) => Math.abs(x) <= String(n).length * 2)).toBe(true);
    }
    expect(cubesFor(8)).toHaveLength(13);
  });
  it('gives a nickname the same character on every screen', () => {
    expect(critterFor('Blue  Falcon ')).toEqual(critterFor('blue falcon'));
    const looks = new Set(
      Array.from({ length: 200 }, (_, i) => JSON.stringify(critterFor('Player ' + i))),
    );
    expect(looks.size).toBeGreaterThan(185);
  });
  it('speeds the question tune up at the end', () => {
    expect(stepLength('question', true)).toBeLessThan(stepLength('question'));
    expect(typeof tuneStep).toBe('function');
  });
});
