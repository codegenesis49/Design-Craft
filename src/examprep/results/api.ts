// ExamPrep results kept on the account: what a pupil sees of their own work,
// what their teacher sees, and the class leaderboard. Every request goes
// through one server function, which checks who is asking
// (supabase/migrations/20261229120000_examprep_results.sql).
import type { SupabaseClient } from '@supabase/supabase-js';

export type Period = 'today' | 'week' | 'month' | 'all';
export const PERIODS: Record<Period, string> = { today: 'Today', week: 'This week', month: 'This month', all: 'All time' };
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
/** Marks from the latest answer to each question, when the site marked it without full support. tried counts every answer. */
export type SpecRow = Tally & { code: string; title: string; topic: string; tried: number; questions: number };
export type Week = { start: string; questions: number; score: number; marks: number };
export type Learner = Summary & {
  course: Course;
  all_topics: TopicRow[];
  specs: SpecRow[];
  weeks: Week[];
  recent: { id: string; prompt: string; topic: string; score: number; max: number; auto: boolean; support: string; at: string }[];
  papers: { title: string; series: string; number: number; mode: string; score: number; max: number; pending: number; at: string }[];
  tests: { title: string; score: number; max: number; questions: number; at: string }[];
};
/** A student's own practice in one period. An answer is correct when it won every mark. */
export type Practice = { answers: number; correct: number; supported: number; finished: number; open: number; seconds: number; helped: number };
/** One piece of work the teacher set, with its questions. */
export type SetResult = { id: string; source: 'assessment' | 'homework'; title: string; kind: string | null; paper: boolean; conditions: string | null; due: string | null; attempt: number; begun: boolean; at: string | null;
  tasks: number; sent: number; score: number; marks: number; waiting: number; hints: number; done: boolean;
  items: { prompt: string; topic: string | null; spec: string | null; max: number; score: number | null; status: 'new' | 'draft' | 'submitted'; hints: number }[] | null };
export type PupilDetail = Learner & { practice?: Practice; set?: SetResult[]; other?: Course[] } & { id: string; name: string; class: string };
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
export type PupilRow = Summary & { practice?: Practice; set?: { set: number; done: number; score: number; marks: number } } & { id: string; name: string };
export type ClassResults = { id: string; name: string; course: Course; topics: TopicRow[]; pupils: PupilRow[]; board: Board; /** Other courses with work in this period. */ other?: Course[] };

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

/** 95 → "1 min 35 sec". */
export const minutes = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)} hr ${Math.round((s % 3600) / 60)} min` : s >= 60 ? `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} sec` : ''}` : `${s} sec`);

export function lastSeen(iso: string | null, now = Date.now()) {
  if (!iso) return 'Not yet';
  const midnight = (t: number) => new Date(t).setHours(0, 0, 0, 0);
  const days = Math.round((midnight(now) - midnight(Date.parse(iso))) / 86400000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return days + ' days ago';
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

// -------------------------------------------------------- what to revise next

const STRONG = 70;
export const strengths = (specs: SpecRow[]) =>
  specs.filter((s) => s.n >= ENOUGH && share(s)! >= STRONG).sort((a, b) => share(b)! - share(a)! || b.n - a.n);
/** The best three so far, for someone with nothing at 70% yet. */
export const bestSoFar = (specs: SpecRow[]) =>
  specs.filter((s) => s.n >= ENOUGH && share(s)! > 0).sort((a, b) => share(b)! - share(a)! || b.n - a.n).slice(0, 3);
export const weakPoints = (specs: SpecRow[]) =>
  specs.filter((s) => s.n >= 2 && share(s) !== null && share(s)! < STRONG).sort((a, b) => share(a)! - share(b)! || b.n - a.n);
export const untried = (specs: SpecRow[]) => specs.filter((s) => s.questions > 0 && !s.tried);

/** Weeks with enough marks to say something. */
export const markedWeeks = (weeks: Week[]) => weeks.filter((w) => w.marks >= 10).map((w) => ({ ...w, percent: share(w)! }));

const CS = '/examprep/spec/j277';
/** J277 practises by topic; R050 by specification point. */
export const practiseLink = (course: Course, s: Pick<SpecRow, 'code' | 'topic'>) =>
  course === 'j277' ? `${CS}?set=${s.topic}` : `/examprep/practice?spec=${encodeURIComponent(s.code)}`;
export const cardsLink = (course: Course, s: Pick<SpecRow, 'code' | 'topic'>) =>
  course === 'j277' ? `${CS}/flashcards?topic=${s.topic}` : `/examprep/flashcards/study?spec=${encodeURIComponent(s.code)}&set=all`;

export type Step = { kind: 'weak' | 'new' | 'test' | 'paper' | 'cards'; title: string; why: string; to: string; action: string; more?: { to: string; label: string } };

/** Up to three things to do next. Each comes from a rule, and says why. */
export function plan(d: Learner, now = Date.now()): Step[] {
  const steps: Step[] = [];
  const recent = (at: string | undefined, days: number) => !!at && now - Date.parse(at) < days * 86400000;
  const weak = weakPoints(d.specs);
  const addWeak = (s: SpecRow, reason: string) => steps.push({
    kind: 'weak', title: `${s.code} ${s.title}`, why: `${s.score} of ${s.marks} marks on your latest answers. ${reason}`,
    to: practiseLink(d.course, s), action: 'Practise this', more: { to: cardsLink(d.course, s), label: 'Flashcards first' },
  });
  if (weak[0]) addWeak(weak[0], 'This is the point to build up first.');
  // A topic with nothing done comes before a gap in a topic already started.
  const gaps = untried(d.specs);
  const gap = gaps.find((s) => !d.topics[s.topic]) ?? gaps[0];
  if (gap) steps.push({
    kind: 'new', title: `${gap.code} ${gap.title}`, why: d.questions ? 'You have not tried any questions on this yet.' : 'A good place to begin.',
    to: practiseLink(d.course, gap), action: 'Start this', more: { to: cardsLink(d.course, gap), label: 'Flashcards first' },
  });
  if (d.course === 'j836-r050' && d.questions >= 40 && !recent(d.papers[0]?.at, 14))
    steps.push({ kind: 'paper', title: 'Sit a full paper', why: d.papers.length ? 'Your last paper was more than two weeks ago.' : 'You have practised plenty of questions. See how they fit together.', to: '/examprep/mocks', action: 'Choose a paper' });
  const addTest = () => steps.push({ kind: 'test', title: 'Take a Quick Marks test', why: d.tests.length ? 'Your last test was more than a week ago.' : 'A short mixed test shows what you remember.', to: `/examprep/quick?course=${d.course}`, action: 'Start a test' });
  const paper = steps.some((s) => s.kind === 'paper');
  const testDue = !recent(d.tests[0]?.at, 7);
  if (!paper && testDue) addTest();
  if (steps.length < 3 && weak[1]) addWeak(weak[1], 'Come back to this one next.');
  if (steps.length < 3 && paper && testDue) addTest();
  if (steps.length < 3) steps.push({ kind: 'cards', title: 'Go over key terms', why: 'A few minutes of flashcards keeps terms fresh.', to: d.course === 'j277' ? `${CS}/flashcards` : '/examprep/flashcards', action: 'Open flashcards' });
  return steps.slice(0, 3);
}
