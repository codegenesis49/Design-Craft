import { startDesignTools } from '../designToolsStart';
// A Quick Marks test: which questions it asks, what was answered and how it
// went. Every test keeps its own answers, so a new one always starts blank and
// an old one never changes. Pure functions; saving is in ./store.ts.
import { getTopic, specs, subtopicOf, getItem } from '../bank';
import { mark } from '../marking';
import { shuffle } from '../support';
import type { Item } from '../types';
import type { Attempt } from '../store';

export type HelpKind = 'hint' | 'lesson' | 'terms' | 'cards' | 'simpler';
export const HELP_LABEL: Record<HelpKind, string> = {
  hint: 'hint',
  lesson: 'lesson',
  terms: 'terminology',
  cards: 'flashcards',
  simpler: 'simpler example',
};

export type QuickAnswer = {
  id: string;
  v: number; // question version asked
  max: number;
  topic: string;
  subtopic: string;
  spec: string;
  value?: unknown;
  /** Set once the answer has been marked. It never changes after that. */
  score?: number;
  at?: string;
  /** Help opened before the answer was checked. */
  help?: HelpKind[];
  flag?: boolean;
  /** A later go at the same question, just for practice. No marks. */
  again?: { value: unknown; checked?: boolean };
};
export const SOURCES = ['mixed', 'topic', 'spec', 'incorrect', 'unseen', 'chosen'] as const;
export type Source = (typeof SOURCES)[number];
export type QuickFilters = { source: Source; topic?: string; spec?: string; size: number | 'all' };
export type QuickSession = {
  id: string;
  course: string;
  title: string;
  filters: QuickFilters;
  /** The test this one was made from (retry, similar questions). */
  from?: string;
  startedAt: string;
  updatedAt: string;
  finishedAt?: string;
  status: 'open' | 'finished';
  seconds: number; // time with the test on screen
  index: number; // question on screen
  questions: QuickAnswer[];
};
/** What lists and trends need, without opening every test. */
export type QuickSummary = Pick<QuickSession, 'id' | 'course' | 'title' | 'startedAt' | 'updatedAt' | 'finishedAt' | 'status' | 'seconds'> & {
  score: number;
  max: number;
  done: number;
  total: number;
  topics: Record<string, [score: number, max: number]>;
};

export const SIZES = [5, 10, 20, 30, 'all'] as const;
export const DEFAULT_SIZE = 20;

// ------------------------------------------------------------- choosing

type Choice = {
  pool: Item[]; // self-marking questions the learner may open
  attempts: Record<string, Attempt[]>;
  filters: QuickFilters;
  seed: string;
  avoid?: string[]; // left out when there are enough others
};
const lastOf = (attempts: Record<string, Attempt[]>, id: string) => attempts[id]?.[attempts[id].length - 1];

/** Questions a filter covers, before a size is chosen. */
export function covered(pool: Item[], attempts: Record<string, Attempt[]>, f: QuickFilters): Item[] {
  const replaced = new Set(pool.flatMap((i) => i.replaces ?? []));
  return pool.filter((i) => {
    if (replaced.has(i.id) || (f.topic && i.topic !== f.topic) || (f.spec && i.spec !== f.spec)) return false;
    const last = lastOf(attempts, i.id);
    if (f.source === 'incorrect') return !!last && !last.pending && last.score < last.max;
    if (f.source === 'unseen') return !last;
    return true;
  });
}

/**
 * Picks the questions. Specification points take turns, starting with the ones
 * practised least, so no part of the course is left out. Within a point new
 * questions come first, then ones with marks still to win. Two questions from
 * one family are never asked together unless nothing else is left.
 */
export function choose({ pool, attempts, filters, seed, avoid = [] }: Choice): string[] {
  const list = shuffle(covered(pool, attempts, filters), seed);
  const want = filters.size === 'all' ? list.length : filters.size;
  const rank = (i: Item) => {
    const last = lastOf(attempts, i.id);
    return (avoid.includes(i.id) ? 10 : 0) + (!last ? 0 : last.score < last.max ? 1 : 2);
  };
  const groups = new Map<string, Item[]>();
  for (const i of list) {
    const key = i.spec ?? i.topic;
    groups.set(key, [...(groups.get(key) ?? []), i]);
  }
  const practised = (g: Item[]) => g.filter((i) => attempts[i.id]?.length).length;
  const queues = [...groups.values()]
    .map((g) => ({ n: practised(g), g: [...g].sort((a, b) => rank(a) - rank(b)) }))
    .sort((a, b) => a.n - b.n)
    .map((x) => x.g);
  const picked: string[] = [];
  const later: Item[] = [];
  const families = new Set<string>();
  while (picked.length < want && queues.some((q) => q.length))
    for (const q of queues) {
      let next = q.shift();
      while (next?.family && families.has(next.family)) {
        later.push(next);
        next = q.shift();
      }
      if (!next || picked.length >= want) continue;
      if (next.family) families.add(next.family);
      picked.push(next.id);
    }
  for (const i of later) if (picked.length < want) picked.push(i.id);
  // Asked in a mixed order, but opening with an easier one.
  const mixed = shuffle(picked, seed + ':order');
  const easy = mixed.findIndex((id) => pool.find((i) => i.id === id)?.difficulty === 1);
  if (easy > 0) mixed.unshift(...mixed.splice(easy, 1));
  if (!avoid.length && (filters.source === 'topic' || filters.source === 'spec') &&
      (filters.topic === 'r050-ta1' || filters.spec === '1.1') &&
      list.every(i => i.topic === 'r050-ta1' && !attempts[i.id]?.length)) {
    return startDesignTools(mixed, list.map(i => i.id));
  }
  return mixed;
}

/** Questions like the ones in a finished test: same specification points, not the same questions. */
export function similar(s: QuickSession, pool: Item[], attempts: Record<string, Attempt[]>, seed: string): string[] {
  const weak = s.questions.filter((q) => (q.score ?? 0) < q.max);
  const points = new Set((weak.length ? weak : s.questions).map((q) => q.spec));
  const used = s.questions.map((q) => q.id);
  const near = pool.filter((i) => points.has(i.spec ?? '') && !used.includes(i.id));
  return choose({ pool: near, attempts, filters: { source: 'mixed', size: Math.min(20, s.questions.length) }, seed });
}

export function titleOf(f: QuickFilters, course = 'j836-r050'): string {
  const topic = f.topic ? getTopic(f.topic) : undefined;
  if (f.spec) return `${f.spec} ${specs.find((s) => s.course === course && s.code === f.spec)?.title ?? ''}`.trim();
  const area = topic ? `${topic.code} ${topic.title}` : '';
  if (f.source === 'incorrect') return area ? `Mistakes in ${area}` : 'Questions I got wrong';
  if (f.source === 'unseen') return area ? `New questions in ${area}` : 'New questions';
  return area || 'Mixed topics';
}

export function start(ids: string[], o: { id: string; course: string; title: string; filters: QuickFilters; from?: string }): QuickSession {
  const now = new Date().toISOString();
  return {
    ...o,
    startedAt: now,
    updatedAt: now,
    status: 'open',
    seconds: 0,
    index: 0,
    questions: ids.flatMap((id) => {
      const i = getItem(id);
      return i ? [{ id, v: i.version ?? 1, max: i.marks, topic: i.topic, subtopic: i.subtopic, spec: i.spec ?? '' }] : [];
    }),
  };
}

// ------------------------------------------------------------- results

const withQuestion = (s: QuickSession, id: string, fn: (q: QuickAnswer) => QuickAnswer): QuickSession => ({
  ...s,
  updatedAt: new Date().toISOString(),
  questions: s.questions.map((q) => (q.id === id ? fn(q) : q)),
});
export const isMarked = (q: QuickAnswer) => q.score !== undefined;

/** Saves an answer. After marking, changes go to a practice copy without marks. */
export function answer(s: QuickSession, id: string, value: unknown, checked: boolean, score?: number, max?: number): QuickSession {
  if (s.status === 'finished') return s;
  return withQuestion(s, id, (q) =>
    isMarked(q)
      ? { ...q, again: { value, checked } }
      : checked && score !== undefined
        ? { ...q, value, score, max: max ?? q.max, at: new Date().toISOString() }
        : { ...q, value },
  );
}
export const addHelp = (s: QuickSession, id: string, kind: HelpKind): QuickSession => {
  const q = s.questions.find((x) => x.id === id);
  if (!q || s.status === 'finished' || isMarked(q) || q.help?.includes(kind)) return s;
  return withQuestion(s, id, (x) => ({ ...x, help: [...(x.help ?? []), kind] }));
};
export const flag = (s: QuickSession, id: string) => withQuestion(s, id, (q) => ({ ...q, flag: !q.flag }));

const has = (v: unknown) => v !== undefined && v !== null && !(typeof v === 'object' && !Object.keys(v as object).length);
export const isAnswered = (q: QuickAnswer) => isMarked(q) || has(q.value);
/** Answered but never checked. These are marked when the test is finished. */
export const unmarked = (s: QuickSession) => s.questions.filter((q) => !isMarked(q) && has(q.value));

/** Ends the test. `items` holds the questions that still need marking. */
export function finish(s: QuickSession, items: Map<string, Item>): QuickSession {
  if (s.status === 'finished') return s;
  const now = new Date().toISOString();
  return {
    ...s,
    status: 'finished',
    finishedAt: now,
    updatedAt: now,
    questions: s.questions.map((q) => {
      const item = items.get(q.id);
      if (isMarked(q) || !has(q.value) || !item || item.stub) return q;
      const o = mark(item, q.value);
      return { ...q, score: o.score, max: o.max, at: now };
    }),
  };
}

export type Tally = { key: string; label: string; score: number; max: number; questions: number };
export type Results = {
  score: number;
  max: number;
  percent: number; // marks won out of marks available
  total: number;
  full: number;
  part: number;
  wrong: number;
  blank: number;
  assisted: number;
  /** Questions with full marks, out of all questions. Not the same as percent. */
  questionPercent: number;
  topics: Tally[];
  subtopics: Tally[];
  specs: Tally[];
};
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
export const percent = pct;

export function results(s: QuickSession): Results {
  const q = s.questions;
  const got = (x: QuickAnswer) => x.score ?? 0;
  const tally = (key: (x: QuickAnswer) => string, label: (x: QuickAnswer) => string): Tally[] => {
    const out = new Map<string, Tally>();
    for (const x of q) {
      const t = out.get(key(x)) ?? { key: key(x), label: label(x), score: 0, max: 0, questions: 0 };
      t.score += got(x);
      t.max += x.max;
      t.questions++;
      out.set(t.key, t);
    }
    return [...out.values()].sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
  };
  const score = q.reduce((n, x) => n + got(x), 0);
  const max = q.reduce((n, x) => n + x.max, 0);
  const full = q.filter((x) => isMarked(x) && got(x) === x.max).length;
  const part = q.filter((x) => got(x) > 0 && got(x) < x.max).length;
  const blank = q.filter((x) => !isAnswered(x)).length;
  return {
    score, max, percent: pct(score, max), total: q.length, full, part, blank,
    wrong: q.length - full - part - blank,
    assisted: q.filter((x) => isAnswered(x) && x.help?.length).length,
    questionPercent: pct(full, q.length),
    topics: tally((x) => x.topic, (x) => { const t = getTopic(x.topic); return t ? `${t.code} ${t.title}` : x.topic; }),
    subtopics: tally((x) => x.subtopic, (x) => subtopicName(x)),
    specs: tally((x) => x.spec, (x) => `${x.spec} ${specs.find((p) => p.code === x.spec && p.course === s.course)?.title ?? ''}`.trim()),
  };
}
export const subtopicName = (q: Pick<QuickAnswer, 'topic' | 'subtopic' | 'spec'>) => {
  const item = { topic: q.topic, subtopic: q.subtopic } as Item;
  const sub = subtopicOf(item);
  return sub ? `${sub.code} ${sub.title}` : q.spec;
};
export type State = 'full' | 'part' | 'wrong' | 'blank';
export const stateOf = (q: QuickAnswer): State =>
  !isAnswered(q) ? 'blank' : q.score === q.max ? 'full' : (q.score ?? 0) > 0 ? 'part' : 'wrong';
export const STATE_LABEL: Record<State, string> = { full: 'Correct', part: 'Partly correct', wrong: 'Incorrect', blank: 'Not answered' };

/** The points to revise first: lowest share of marks, then most marks lost. */
export const revise = (r: Results, n = 3) =>
  r.specs
    .filter((t) => t.score < t.max)
    .sort((a, b) => a.score / a.max - b.score / b.max || b.max - b.score - (a.max - a.score))
    .slice(0, n);

export function summarise(s: QuickSession): QuickSummary {
  const topics: QuickSummary['topics'] = {};
  let score = 0, max = 0, done = 0;
  for (const q of s.questions) {
    const t = (topics[q.topic] ??= [0, 0]);
    t[0] += q.score ?? 0;
    t[1] += q.max;
    score += q.score ?? 0;
    max += q.max;
    if (isAnswered(q)) done++;
  }
  const { id, course, title, startedAt, updatedAt, finishedAt, status, seconds } = s;
  return { id, course, title, startedAt, updatedAt, finishedAt, status, seconds, score, max, done, total: s.questions.length, topics };
}

/** Marks by topic over several tests: strongest and weakest first. */
export function topicTrend(list: QuickSummary[]) {
  const sum = new Map<string, [number, number]>();
  for (const s of list)
    for (const [t, [a, b]] of Object.entries(s.topics)) {
      const x = sum.get(t) ?? [0, 0];
      sum.set(t, [x[0] + a, x[1] + b]);
    }
  return [...sum]
    .filter(([, [, max]]) => max >= 5) // fewer marks than this says little
    .map(([topic, [score, max]]) => ({ topic, score, max, percent: pct(score, max) }))
    .sort((a, b) => b.percent - a.percent);
}

export const clock = (seconds: number) => {
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : m ? `${m} min ${s} s` : `${s} s`;
};
