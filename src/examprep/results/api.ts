// ExamPrep results kept on the account: what a pupil sees of their own work,
// what their teacher sees, and the class leaderboard. Every request goes
// through one server function, which checks who is asking
// (supabase/migrations/20261229120000_examprep_results.sql).
import type { SupabaseClient } from '@supabase/supabase-js';

export type Period = 'week' | 'month' | 'all';
export const PERIODS: Record<Period, string> = { week: 'This week', month: 'This month', all: 'All time' };
export const COURSES = { 'j836-r050': 'Cambridge National IT · R050', j277: 'GCSE Computer Science · J277' } as const;
export type Course = keyof typeof COURSES;

export type Tally = { n: number; score: number; marks: number };
export type TopicRow = { id: string; code: string; title: string; questions: number };
export type Summary = {
  questions: number;
  score: number;
  marks: number;
  self_marked: number;
  last_at: string | null;
  days: number;
  topics: Record<string, Tally>;
};
export type Learner = Summary & {
  course: Course;
  all_topics: TopicRow[];
  specs: (Tally & { code: string; title: string; topic: string })[];
  weeks: { start: string; questions: number }[];
  recent: { id: string; prompt: string; topic: string; score: number; max: number; auto: boolean; support: string; at: string }[];
  papers: { title: string; series: string; number: number; mode: string; score: number; max: number; pending: number; at: string }[];
  tests: { title: string; score: number; max: number; questions: number; at: string }[];
};
export type PupilDetail = Learner & { id: string; name: string; class: string };
export type BoardLine = { place: number; name: string; score: number; questions: number; id?: string; hidden?: boolean; me?: boolean };
export type Board = {
  id: string;
  name: string;
  course: Course;
  period: Period;
  pupils: number;
  shown: boolean;
  rows: BoardLine[];
  hide_name?: boolean;
  me?: { place: number; score: number; questions: number; next: number | null } | null;
};
export type PupilRow = Summary & { id: string; name: string };
export type ClassResults = { id: string; name: string; course: Course; topics: TopicRow[]; pupils: PupilRow[]; board: Board };

export const NOT_READY = 'ExamPrep results are not available yet.';

export async function results<T = unknown>(client: SupabaseClient | null, action: string, payload: object = {}): Promise<T> {
  if (!client) throw new Error(NOT_READY);
  const { data, error } = await client.rpc('examprep_results', { action, payload });
  if (error) {
    if (error.code === 'PGRST202' || /(not find|does not exist)/.test(error.message)) throw new Error(NOT_READY);
    throw new Error(error.code === 'P0001' ? error.message : 'Could not reach the server. Check your connection and try again.');
  }
  return data as T;
}

// ------------------------------------------------------------- what it means

/** Share of marks won, or null when there is too little to say. */
export const share = (t?: { score: number; marks: number }) => (t && t.marks > 0 ? Math.round((100 * t.score) / t.marks) : null);
/** A percentage from one or two questions says little about a pupil. */
export const ENOUGH = 3;
export const topicShare = (t?: Tally) => (t && t.n >= ENOUGH ? share(t) : null);

/** The topic with the lowest share, once there is enough to go on. */
export function weakest(p: Summary, topics: TopicRow[]) {
  return topics
    .map((t) => ({ topic: t, percent: topicShare(p.topics[t.id]) }))
    .filter((x): x is { topic: TopicRow; percent: number } => x.percent !== null && x.percent < 70)
    .sort((a, b) => a.percent - b.percent)[0];
}

export function classTotals(pupils: PupilRow[]) {
  const active = pupils.filter((p) => p.questions > 0);
  const sum = active.reduce((t, p) => ({ score: t.score + p.score, marks: t.marks + p.marks }), { score: 0, marks: 0 });
  return { active: active.length, questions: active.reduce((n, p) => n + p.questions, 0), percent: share(sum) };
}

/** Topics for the whole class added together. */
export function classTopics(pupils: PupilRow[]): Record<string, Tally> {
  const out: Record<string, Tally> = {};
  for (const p of pupils)
    for (const [id, t] of Object.entries(p.topics)) {
      const o = (out[id] ??= { n: 0, score: 0, marks: 0 });
      o.n += t.n;
      o.score += t.score;
      o.marks += t.marks;
    }
  return out;
}

export function lastSeen(iso: string | null, now = Date.now()) {
  if (!iso) return 'Not yet';
  const midnight = (t: number) => new Date(t).setHours(0, 0, 0, 0);
  const days = Math.round((midnight(now) - midnight(Date.parse(iso))) / 86400000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return days + ' days ago';
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
