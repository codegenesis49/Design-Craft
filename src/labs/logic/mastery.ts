// Mastery progression: XP, streaks, stars, badges, personal bests and topic
// mastery. Mastery depends on repeated correct performance across different
// questions and contexts, not on a single success. Pure functions plus a
// hook that stores the record in workspace storage (guests keep it in this
// browser; signed-in users get it scoped to their account).
import { useCallback, useRef, useState } from 'react';
import { useWorkspace } from '../../data/workspace';

export type Topic =
  | 'binary-inputs'
  | 'gate-and'
  | 'gate-or'
  | 'gate-not'
  | 'truth-tables'
  | 'multi-gate'
  | 'compound'
  | 'expressions'
  | 'real-world'
  | 'debugging'
  | 'independent';

export const TOPIC_LABEL: Record<Topic, string> = {
  'binary-inputs': 'Binary inputs and outputs',
  'gate-and': 'AND gates',
  'gate-or': 'OR gates',
  'gate-not': 'NOT gates',
  'truth-tables': 'Truth tables',
  'multi-gate': 'Connecting several gates',
  compound: 'Compound expressions',
  expressions: 'Boolean expressions',
  'real-world': 'Real-world systems',
  debugging: 'Debugging circuits',
  independent: 'Independent design',
};

export const CORE_TOPICS: Topic[] = ['binary-inputs', 'gate-and', 'gate-or', 'gate-not', 'truth-tables', 'multi-gate', 'compound', 'expressions', 'real-world', 'debugging'];

export type Attempt = {
  activity: string;
  /** Where it happened: "streetlight", "arcade:gate-rush", "exam". Mastery needs more than one. */
  context: string;
  topics: Topic[];
  correct: boolean;
  hints: number;
  at: string;
};

export type MasteryRecord = {
  attempts: Attempt[];
  xp: number;
  stars: Record<string, number>;
  best: Record<string, number>;
  days: string[];
  alias?: string;
  leaderboard?: boolean;
};

export const EMPTY: MasteryRecord = { attempts: [], xp: 0, stars: {}, best: {}, days: [] };

/** Topics a Boolean expression exercises. */
export function topicsFor(expected: string, kind: string, env: string, tier: string): Topic[] {
  const t = new Set<Topic>();
  const ops = (expected.match(/\b(AND|OR|NOT)\b/g) ?? []).length;
  if (ops === 0) t.add('binary-inputs');
  if (/\bAND\b/.test(expected)) t.add('gate-and');
  if (/\bOR\b/.test(expected)) t.add('gate-or');
  if (/\bNOT\b/.test(expected)) t.add('gate-not');
  if (ops >= 2) t.add('multi-gate');
  if (ops >= 3 || expected.includes('(')) t.add('compound');
  if (kind === 'table') t.add('truth-tables');
  if (kind === 'expression' || kind === 'equivalence') t.add('expressions');
  if (env !== 'bench') t.add('real-world');
  if (kind === 'debug' || kind === 'optimise') t.add('debugging');
  if (tier === 'mastery' && kind === 'build') t.add('independent');
  return [...t];
}

export const starsFor = (correct: boolean, hints: number, attemptsBefore: number) =>
  !correct ? 0 : hints === 0 && attemptsBefore === 0 ? 3 : hints <= 1 ? 2 : 1;

export const xpFor = (correct: boolean, hints: number, tier: string) => {
  if (!correct) return 2;
  const base = { beginner: 20, intermediate: 35, advanced: 50, mastery: 70 }[tier] ?? 20;
  return Math.max(5, base - hints * 5);
};

export type TopicState = { attempts: number; correct: number; contexts: number; recent: number; mastered: boolean };

/**
 * A topic is mastered after at least 3 correct answers in at least 2
 * different contexts, with at least 80 % of the last 5 attempts correct.
 */
export function topicState(r: MasteryRecord, topic: Topic): TopicState {
  const list = r.attempts.filter((a) => a.topics.includes(topic));
  const right = list.filter((a) => a.correct);
  const contexts = new Set(right.map((a) => a.context)).size;
  const last = list.slice(-5);
  const recent = last.length ? last.filter((a) => a.correct).length / last.length : 0;
  return { attempts: list.length, correct: right.length, contexts, recent, mastered: right.length >= 3 && contexts >= 2 && recent >= 0.8 };
}

export const STATUSES = [
  { id: 'apprentice', title: 'Logic Apprentice', means: 'Understands binary inputs', test: (m: (t: Topic) => TopicState) => m('binary-inputs').correct >= 1 },
  { id: 'gate-builder', title: 'Gate Builder', means: 'Masters individual gates', test: (m: (t: Topic) => TopicState) => m('gate-and').mastered && m('gate-or').mastered && m('gate-not').mastered },
  { id: 'circuit-designer', title: 'Circuit Designer', means: 'Connects multiple gates', test: (m: (t: Topic) => TopicState) => m('multi-gate').mastered },
  { id: 'logic-engineer', title: 'Logic Engineer', means: 'Solves compound expressions', test: (m: (t: Topic) => TopicState) => m('compound').mastered && m('expressions').mastered },
  { id: 'automation-engineer', title: 'Automation Engineer', means: 'Completes real-world systems', test: (m: (t: Topic) => TopicState) => m('real-world').mastered },
  { id: 'logic-master', title: 'Logic Master', means: 'Solves independent challenges', test: (m: (t: Topic) => TopicState) => m('independent').mastered && m('debugging').mastered },
  {
    id: 'grandmaster',
    title: 'Grandmaster',
    means: 'Sustained mastery across all core topics',
    test: (m: (t: Topic) => TopicState) => CORE_TOPICS.every((t) => m(t).mastered && m(t).correct >= 5),
  },
] as const;

export function statusOf(r: MasteryRecord) {
  const m = (t: Topic) => topicState(r, t);
  let current: (typeof STATUSES)[number] | null = null;
  const earned: string[] = [];
  for (const s of STATUSES) {
    if (s.test(m)) {
      earned.push(s.id);
      current = s;
    } else break;
  }
  return { current, earned, next: STATUSES.find((s) => !earned.includes(s.id)) ?? null };
}

/** Consecutive days (ending today or yesterday) with practice. */
export function streak(days: string[], today = new Date().toISOString().slice(0, 10)) {
  const set = new Set(days);
  const d = new Date(today + 'T00:00:00Z');
  if (!set.has(today)) d.setUTCDate(d.getUTCDate() - 1);
  let n = 0;
  while (set.has(d.toISOString().slice(0, 10))) {
    n++;
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return n;
}

export function addAttempt(r: MasteryRecord, a: Omit<Attempt, 'at'> & { tier?: string }, now = new Date()): { record: MasteryRecord; xp: number; stars: number; newStatus: string | null } {
  const before = statusOf(r);
  const previous = r.attempts.filter((x) => x.activity === a.activity).length;
  const stars = starsFor(a.correct, a.hints, previous);
  const xp = xpFor(a.correct, a.hints, a.tier ?? 'beginner');
  const day = now.toISOString().slice(0, 10);
  const record: MasteryRecord = {
    ...r,
    attempts: [...r.attempts, { activity: a.activity, context: a.context, topics: a.topics, correct: a.correct, hints: a.hints, at: now.toISOString() }].slice(-500),
    xp: r.xp + xp,
    stars: { ...r.stars, [a.activity]: Math.max(r.stars[a.activity] ?? 0, stars) },
    days: r.days.includes(day) ? r.days : [...r.days, day].slice(-400),
  };
  const after = statusOf(record);
  const newStatus = after.earned.length > before.earned.length ? after.current!.title : null;
  return { record, xp, stars, newStatus };
}

export function recordBest(r: MasteryRecord, game: string, score: number) {
  const prev = r.best[game] ?? 0;
  return { record: score > prev ? { ...r, best: { ...r.best, [game]: score } } : r, personalBest: score > prev };
}

const KEY = 'itcraft.logiccraft.mastery.v1';

export function useMastery() {
  const { storage } = useWorkspace();
  const [record, setRecord] = useState<MasteryRecord>(() => {
    try {
      const raw = storage.getItem(KEY);
      return raw ? { ...EMPTY, ...(JSON.parse(raw) as MasteryRecord) } : EMPTY;
    } catch {
      return EMPTY;
    }
  });
  const ref = useRef(record);
  ref.current = record;
  const save = useCallback(
    (r: MasteryRecord) => {
      ref.current = r;
      setRecord(r);
      try {
        storage.setItem(KEY, JSON.stringify(r));
      } catch {
        /* keep in memory */
      }
    },
    [storage],
  );
  const attempt = useCallback(
    (a: Omit<Attempt, 'at'> & { tier?: string }) => {
      const out = addAttempt(ref.current, a);
      save(out.record);
      return out;
    },
    [save],
  );
  const best = useCallback(
    (game: string, score: number) => {
      const out = recordBest(ref.current, game, score);
      save(out.record);
      return out.personalBest;
    },
    [save],
  );
  return { record, attempt, best, save };
}
