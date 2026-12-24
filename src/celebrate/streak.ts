// Streak rules shared by ITCraft Live and SQLCraft. Pure functions, so they
// are tested without a browser.

/** Correct-in-a-row counts that get the bigger celebration. */
export const isMilestone = (n: number) => n === 3 || (n >= 5 && n % 5 === 0);

export type Tier = 'warm' | 'blue' | 'cosmic';
export const tierOf = (n: number): Tier =>
  n >= 10 ? 'cosmic' : n >= 5 ? 'blue' : 'warm';

const PRAISE: [number, string][] = [
  [20, 'Legendary!'],
  [15, 'Unstoppable!'],
  [10, 'Out of this world!'],
  [5, 'Blue flame!'],
  [4, 'Keep it burning!'],
  [3, "You're on fire!"],
  [2, 'Warming up!'],
];
export const praise = (n: number) =>
  PRAISE.find(([from]) => n >= from)?.[1] ?? 'Great start!';

// ---------------------------------------------------------------- live game

/** What a player's own device remembers between questions. */
export type Run = {
  /** Last question counted, from 0. */
  index: number;
  streak: number;
  best: number;
  /** Correct answers up to and including `index`. */
  correct: number;
  /** The streak that the last question ended, or 0. */
  ended: number;
};
export const noRun: Run = { index: -1, streak: 0, best: 0, correct: 0, ended: 0 };

/**
 * Counts a revealed question. A device can miss a reveal (asleep, offline), so
 * the server's running total of correct answers fills any gap.
 */
export function advance(
  run: Run,
  index: number,
  correct: number,
  thisOne: boolean,
): Run {
  const gap = index - run.index;
  if (gap <= 0) return run;
  const gained = correct - run.correct;
  const streak = gained >= gap ? run.streak + gap : thisOne ? 1 : 0;
  return {
    index,
    correct,
    streak,
    best: Math.max(run.best, streak),
    ended: thisOne ? 0 : run.streak,
  };
}

export type PlayerAnswers = {
  nickname: string;
  answers: { position: number; correct: boolean; points: number }[];
}[];

/** Each player's streak and earlier points once question `index` is revealed. */
export function classRuns(players: PlayerAnswers, index: number) {
  return new Map(
    players.map((p) => {
      const right = new Set(
        p.answers.filter((a) => a.correct).map((a) => a.position),
      );
      let streak = 0;
      while (streak <= index && right.has(index - streak)) streak++;
      const before = p.answers
        .filter((a) => a.position < index)
        .reduce((sum, a) => sum + a.points, 0);
      return [p.nickname, { streak, before }] as const;
    }),
  );
}

// ----------------------------------------------------------------- SQLCraft

export type SqlStreak = {
  /** Challenges solved in a row without a wrong submission. */
  run: number;
  best: number;
  /** School days in a row with at least one challenge solved. */
  days: number;
  /** The last few days with a solved challenge, as YYYY-MM-DD, oldest first. */
  active: string[];
};
export const noSqlStreak: SqlStreak = { run: 0, best: 0, days: 0, active: [] };

const count = (v: unknown) => Number.isInteger(v) && (v as number) >= 0;
export const validSqlStreak = (v: unknown): v is SqlStreak => {
  const s = v as SqlStreak | null;
  return (
    !!s &&
    typeof s === 'object' &&
    count(s.run) &&
    count(s.best) &&
    count(s.days) &&
    Array.isArray(s.active) &&
    s.active.every((d) => /^\d{4}-\d\d-\d\d$/.test(d))
  );
};

export const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fromKey = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const addDays = (d: Date, n: number) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** True if no weekday was missed between two days. Weekends never count. */
function unbroken(from: string, today: Date) {
  const end = dayKey(today);
  for (let d = addDays(fromKey(from), 1); dayKey(d) < end; d = addDays(d, 1))
    if (d.getDay() !== 0 && d.getDay() !== 6) return false;
  return true;
}

/** Day streak as it stands today: 0 once a school day has been missed. */
export function daysNow(s: SqlStreak, today: Date) {
  const last = s.active[s.active.length - 1];
  return last && unbroken(last, today) ? s.days : 0;
}

export function solved(s: SqlStreak, today: Date) {
  const key = dayKey(today);
  const newDay = s.active[s.active.length - 1] !== key;
  const run = s.run + 1;
  return {
    newDay,
    streak: {
      run,
      best: Math.max(s.best, run),
      days: newDay ? daysNow(s, today) + 1 : s.days,
      active: newDay ? [...s.active, key].slice(-14) : s.active,
    },
  };
}
export const missed = (s: SqlStreak): SqlStreak => ({ ...s, run: 0 });

/** Monday to Sunday of this week, for the row of days on the celebration. */
export function week(s: SqlStreak, today: Date) {
  const monday = addDays(today, -((today.getDay() + 6) % 7));
  return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((label, i) => {
    const key = dayKey(addDays(monday, i));
    return { label, done: s.active.includes(key), today: key === dayKey(today) };
  });
}
