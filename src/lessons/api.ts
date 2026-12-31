// Lessons, Do Now starters, live sessions and plans. Everything goes through
// three server functions (supabase/migrations/20261225*), which check who is
// asking. A pupil's browser never receives notes, answer keys that have not
// been released, or another pupil's work.
import { useCallback, useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { QuestionRow, ScenarioRow } from '../examprep/content/map';
import type { Canvas, Design } from './canvas/doc';
import type { Demo } from './design/doc';
import type { Assess, Block, Delivery, LessonDetails, LessonKind, Task, Timer } from './model';

export type Body = QuestionRow & { context?: ScenarioRow };

export type LessonRow = {
  id: string;
  kind: LessonKind;
  title: string;
  summary: string;
  year_group: string;
  course: string | null;
  unit: string | null;
  specs: string[];
  minutes: number;
  status: string;
  version: number;
  library: boolean;
  updated_at: string;
  blocks: number;
  planned: number;
  taught?: string | null;
  design: Design;
  folder: string;
  /** Shared by a colleague: it can be used and copied, not changed. */
  shared: boolean;
  starred?: boolean;
  opened?: string | null;
  classes?: string[];
  /** How many colleagues it is shared with. */
  shares?: number;
  /** The type of assessment, when it is one. */
  assess?: Assess | null;
  /** The lesson it was copied from. */
  from?: string | null;
  slug?: string | null;
  details?: LessonDetails;
  /** How an assessment is usually set. */
  delivery?: Delivery;
  /** How many tasks its activities hold. */
  questions?: number;
  /** The kinds of activity in it. */
  types?: string[];
  /** Has what it needs to be taught, or the teacher says it is ready. */
  ready?: boolean;
};
export type Covers = Record<string, { design: Design; block: Pick<Block, 'type' | 'title' | 'content'> }>;
export type Brief = {
  id: string;
  unit: string;
  topic: string;
  subtopic: string;
  spec: string;
  kind: string;
  label: string;
  marks: number;
  difficulty: number;
  prompt: string;
  scenario: boolean;
  family: string | null;
  variant: string | null;
  asked_at?: string | null;
  command?: string | null;
  /** From the teacher's own bank. `version` is the latest one. */
  mine?: boolean;
  version?: number;
  copied_from?: string | null;
  archived?: boolean;
  updated_at?: string;
};
/** `bank` also holds the teacher's own bank questions, by their ID. */
export type FullLesson = LessonRow & { list: Block[]; bank: Record<string, Brief>; mine?: Record<string, Brief> };
export type BlockType = {
  type: string;
  label: string;
  grp: string;
  response: 'none' | 'board' | 'tasks' | 'work';
  minutes: number;
  hint: string;
};
export type ActivityRow = { id: string; version: number; lab: string; title: string; summary: string; minutes: number; marks: number };
export type Bank = {
  courses: { id: string; title: string }[];
  units: { id: string; course: string; code: string; title: string }[];
  topics: { id: string; unit: string; code: string; title: string }[];
  subtopics: { id: string; topic: string; code: string; title: string }[];
  specs: { unit: string; topic: string; code: string; title: string }[];
  types: { kind: string; label: string }[];
  questions: Brief[];
  families: { id: string; title: string; objective: string; misconception: string }[];
  activities: ActivityRow[];
};
export type Slide = { path: string; width: number; height: number; title?: string; notes?: string; hidden?: boolean; missing?: string[] };
export type Resource = { id: string; name: string; kind: 'pptx' | 'pdf' | 'image' | 'file'; path: string; bytes: number; slides: Slide[]; created_at: string };
export type QueueRow = {
  id: string;
  kind: 'retrieval' | 'reteach';
  class_id: string | null;
  class: string | null;
  title: string;
  unit: string | null;
  spec: string | null;
  task: Task;
  question: string | null;
  created_at: string;
};

/** What pupils may look back at afterwards. */
export type Revisit = 'off' | 'seen' | 'all';
export type SessionInfo = {
  id: string;
  kind: 'do_now' | 'lesson' | 'assessment';
  assess?: Assess | null;
  title: string;
  code: string;
  status: 'active' | 'ended';
  class_id: string | null;
  class: string | null;
  lesson_id: string | null;
  minutes: number;
  started_at: string;
  ended_at: string | null;
  work_until: string | null;
  /** set: pupils work through it on their own by a date. */
  mode?: 'live' | 'set';
  revisit?: Revisit;
  here_since?: string;
  guests: boolean;
  join_locked: boolean;
  /** The deadline pupils see. Late work may be taken until `work_until`. */
  due_at?: string | null;
  opens_at?: string | null;
  delivery?: Delivery;
  archived?: boolean;
};
export type SessionRow = SessionInfo & { people: number; answers: number; to_mark: number };
export type LiveBlock = Block & {
  timer: Timer;
  locked: boolean;
  answers_out: boolean;
  model_out: boolean;
  steps: number;
  opened_at: string | null;
  done_at: string | null;
  /** Pupils are waiting for the teacher to launch the tasks. */
  held: boolean;
  /** Seconds taught so far, before the current visit. */
  spent: number;
  /** It has an editable slide, fetched separately. */
  slide: boolean;
  /** Pupils can see their work and not change it. */
  paused?: boolean;
  /** What the teacher is modelling, kept while the lesson lasts. */
  demo?: Demo | null;
};
export type ItemKind = 'question' | 'sql' | 'activity' | 'craft' | 'file' | 'design';
export type Extra = { example?: string; help?: string; hints?: string[]; stretch?: boolean; starter?: unknown };
export type LiveItem = {
  id: string;
  block: string;
  position: number;
  kind: ItemKind;
  body: any;
  extra: Extra;
  marks: number;
  source: string | null;
  family: string | null;
  unit: string | null;
  spec: string | null;
  role: 'main' | 'variant';
  variant: string | null;
  parent: string | null;
  round: number;
  open: boolean | null;
  revealed: boolean;
  explained: boolean;
  reteach: boolean;
  retrieval: boolean;
  taught_at: string | null;
};
export type Answer = {
  item: string;
  user: string;
  attempt: number;
  response: any;
  status: 'draft' | 'submitted';
  auto_in: boolean;
  auto: number | null;
  teacher: number | null;
  comment: string;
  returned: boolean;
  at: string | null;
};
export type Person = { id: string; name: string; guest: boolean; online: boolean };
export type View = {
  item?: string;
  counts?: boolean;
  blank?: boolean;
  terms?: string[];
  responses?: { item: string; user: string; attempt: number }[];
};
export type LiveState = {
  rev: number;
  server_time: string;
  people: Person[];
  answers: Answer[];
  session: SessionInfo & { current: string | null; view: View; board: string | null; board_open: boolean; topic: string };
  absent: string[];
  blocks: LiveBlock[];
  items: LiveItem[];
  /** Objectives and success criteria from the lesson plan. */
  details?: LessonDetails | null;
};

export type PupilAnswer = {
  attempt: number;
  response: any;
  status: 'draft' | 'submitted';
  comment: string;
  returned: boolean;
  submitted_at: string | null;
  marks?: number | null;
};
export type PupilItem = {
  id: string;
  kind: ItemKind;
  marks: number;
  role: 'main' | 'variant';
  parent: string | null;
  round: number;
  extra: Extra;
  closed: boolean;
  shown: boolean;
  explained: boolean;
  body: any;
  answers: PupilAnswer[];
};
export type PublicBlock = {
  id: string;
  type: string;
  title: string;
  instructions: string;
  content: Block['content'] & { step_count?: number };
  timer: Timer;
  locked?: boolean;
  held?: boolean;
  show: 'all' | 'projector' | 'teacher';
  model?: string | null;
  paused?: boolean;
  demo?: Demo | null;
};
export type PupilBlock = PublicBlock & { answers?: string; can_edit?: boolean; support?: 'none' | 'full'; items?: PupilItem[] };
export type PupilState = {
  stamp: string;
  server_time: string;
  teacher: boolean;
  topic: string;
  id: string;
  title: string;
  kind: 'do_now' | 'lesson' | 'assessment';
  status: 'active' | 'ended';
  class: string | null;
  name: string;
  work_until: string | null;
  step: number;
  steps: number;
  focus: string | null;
  board: boolean;
  block: PupilBlock | null;
  workbooks: PupilBlock[];
  design: Design;
  mode: 'live' | 'set';
  revisit: Revisit;
  shuffle_answers?: boolean;
  /** Work set with a date: this pupil's attempt. */
  try?: Try;
  /** How many tasks there are, before a timed attempt starts. */
  tasks?: number;
};
export type Try = { n: number; of: number; started: boolean; limit: number | null; ends: string | null; over: boolean; open: boolean; opens: string | null; due: string; closes: string; resubmit: boolean; conditions?: 'exam' | 'guided' | null };
/** A published ExamPrep paper a teacher can assign. */
export type ExamPaper = { id: string; course: string; series: string; number: number; title: string; minutes: number; total: number; marks: number; questions: string[]; /** Questions that cannot be answered in an assessment, such as practical work. */ left_out: number };
export type Mine = {
  today: { title: string; kind: string; class: string; status: string }[];
  live: { id: string; title: string; kind: string; class: string; started_at: string }[];
  /** Lessons set to work through by a date. */
  set?: (Try & { id: string; title: string; class: string | null; assess?: Assess | null; tasks: number; done: number })[];
  previous: {
    id: string; title: string; kind: string; at: string; class: string | null; status: string;
    /** Done on paper. */ on_paper?: boolean; workbook: boolean; workbook_open: boolean; work_until: string | null; returned: number; comments: number;
  }[];
  feedback: { session: string; title: string; task: string; comment: string; returned: boolean; at: string }[];
};

export type ClassReport = {
  specs: { unit: string; spec: string; title: string; rate: number; answers: number; last: string }[];
  pupils: { id: string; name: string; rate: number | null; answers: number; support: boolean; weakest: string | null }[];
  coverage: { unit: string; spec: string; title: string; state: 'taught' | 'planned' | 'none' }[];
};
export type Home = {
  live: SessionInfo[];
  today: { id: string; title: string; kind: string; class_id: string; class: string; lesson_id: string | null; status: string; plan: string }[];
  next: { title: string; date: string; class: string } | null;
  to_mark: number;
  queue: number;
  classes: {
    id: string; name: string; rate: number | null; taught: number; points: number;
    support: { id: string; name: string; rate: number; weakest: string | null }[];
    weakest: { title: string; rate: number } | null;
  }[];
};

type Progress = { expected: number; started: number; finished: number; tasks?: number; to_mark?: number; rate?: number | null };
/** The dashboard: everything is counted from this teacher's own records. */
export type Desk = Home & {
  upcoming: { id: string; title: string; kind: string; date: string; class: string; class_id: string; lesson_id: string | null }[];
  sets: (Progress & { id: string; title: string; class: string | null; due: string; source: 'lesson' | 'homework'; assess?: Assess | null })[];
  recent: { session: string; source: 'lesson' | 'homework'; title: string; name: string; at: string; tasks: number }[];
  opened: { id: string; title: string; kind: LessonKind; assess: Assess | null; library: boolean; opened: string }[];
  /** This week and next. */
  schedule?: Slot[];
  missing?: { id: string; title: string; class: string | null; assess: Assess | null; due: string; missing: number; expected: number }[];
  reteach?: { unit: string; spec: string; title: string; class_id: string; class: string; rate: number; answers: number }[];
  recents?: { path: string; kind: 'lesson' | 'assessment' | 'game' | 'resource' | 'class'; title: string; at: string }[];
};
/** A lesson on a date with a class. */
export type Slot = {
  id: string; source: 'timetable' | 'plan'; date: string; period: string; class_id: string; class: string; lesson_id: string | null; title: string; note: string;
  status: string; ready: boolean; minutes: number | null; unit: string | null; specs: string[] | null; session: string | null; live: boolean;
};
/** One piece of work given to one class. */
/** Where a teacher opens one piece of work. Paper work opens its marks. */
export const workPage = (w: { id: string; source?: string; delivery?: Delivery; on_paper?: boolean }) => (w.source === 'homework' ? '/teacher/assignments/' : w.on_paper || w.delivery?.on_paper ? '/teacher/assessments/paper/' : '/teacher/lessons/live/') + w.id;
export type Assigned = Omit<SessionInfo, 'code' | 'lesson_id'> & Required<Progress> & { source: 'lesson' | 'homework'; lesson_id?: string | null; late: number; topics: string[]; units: string[]; exists: boolean };
export type Marksheet = SessionInfo & Required<Progress> & {
  late: number;
  tasks: { id: string; activity: string; /** Its number on the printed paper. */ label?: string | null; task: string; marks: number; unit: string | null; spec: string | null; topic: string | null }[];
  people: { id: string; name: string; tries: number; at: string | null; late: boolean; done: number; marks: Record<string, number | null> }[];
};
type About = { unit: string | null; specs: string[]; topics: string[]; subtopics: string[] };
export type Sources = {
  taught: (About & { id: string; title: string; at: string })[];
  lessons: (About & { id: string; title: string; at: string })[];
  assessments: (About & { id: string; title: string; at: string; rate: number; weak: { unit: string; spec: string; title: string; rate: number }[] })[];
};
export type GameSettings = { time_limit?: number | null; randomise_questions?: boolean; randomise_answers?: boolean; show_explanations?: boolean; leaderboard?: boolean; scoring?: 'accuracy' | 'speed' };
export type SavedGame = { id: string; title: string; questions: ({ kind: 'bank'; question: string } | { kind: 'mine'; question: string; v: number })[]; settings: GameSettings; hosted_at: string | null; updated_at: string };
export type ClassHome = { id: string; name: string; qualification: string | null; lessons: (SessionInfo & { mode: 'live' | 'set'; people: number; about: About })[]; schedule: Slot[] };
export type Report = {
  topics: { unit: string; topic: string; topic_title: string; spec: string; title: string; rate: number; answers: number; pupils: number; recent: number | null }[];
  subtopics?: { unit: string; topic: string; subtopic: string; title: string; spec: string; rate: number; answers: number; pupils: number }[];
  weeks: { week: string; rate: number; answers: number; pupils: number }[];
  questions: { source: string; unit: string | null; spec: string | null; rate: number; answers: number; full_marks: number; prompt: string | null; kind: string; mine: boolean }[];
  misconceptions: { id: string; title: string; text: string; unit: string; spec: string; rate: number; answers: number; pupils: number }[];
  work: (SessionInfo & Required<Progress> & { late?: number })[];
  marking: { session: string; title: string; class: string | null; item: string; task: string; waiting: number; at: string }[];
  pupils: { id: string; name: string; class_id: string; class: string; rate: number | null; answers: number; support: boolean; weakest: { unit: string; spec: string; title: string } | null; set: number; handed_in: number }[];
};
export type PupilReport = {
  name: string;
  topics: { unit: string; spec: string; title: string; rate: number; answers: number; last: string }[];
  weeks: { week: string; rate: number; answers: number }[];
  work: { id: string; title: string; on_paper?: boolean; at: string; due: string | null; mode: 'live' | 'set'; tasks: number; done: number }[];
};

export const NOT_READY = 'Lessons have not been set up on the server yet.';
const OFFLINE = 'Could not reach the server. Check your connection and try again.';

async function call<T>(client: SupabaseClient | null, fn: string, args: object): Promise<T> {
  if (!client) throw new Error('Lessons are unavailable on this deployment.');
  const { data, error } = await client.rpc(fn, args);
  if (error) {
    if (error.code === 'PGRST202' || (/(not find|does not exist)/.test(error.message) && error.message.includes(fn))) throw new Error(NOT_READY);
    throw new Error(error.code === 'P0001' ? error.message : OFFLINE);
  }
  if (data && typeof data === 'object' && 'join_error' in data) throw new Error(String(data.join_error));
  return data as T;
}
export const lessons = async <T = unknown>(client: SupabaseClient | null, action: string, payload: object = {}): Promise<T> => {
  const r = await call<T>(client, 'lessons', { action, payload });
  if (action !== 'get') return r;
  // Both banks answer to a question's ID, so a lesson needs one list.
  const l = r as FullLesson;
  return { ...l, bank: { ...l.bank, ...asMine(l.mine) } } as T;
};
export const asMine = (list: Record<string, Brief> = {}): Record<string, Brief> => Object.fromEntries(Object.entries(list).map(([k, b]) => [k, { ...b, mine: true }]));
export const lessonLive = <T = unknown>(client: SupabaseClient | null, action: string, payload: object = {}) =>
  call<T>(client, 'lesson_live', { action, payload });
export const curriculum = <T = unknown>(client: SupabaseClient | null, unit?: string, spec?: string) =>
  call<T>(client, 'curriculum', { unit: unit ?? null, spec: spec ?? null });

let kept: { client: SupabaseClient; bank: Promise<Bank>; at: number } | undefined;
/** The question bank's list, fetched once and shared by every picker. */
export function bankList(client: SupabaseClient | null): Promise<Bank> {
  if (!client) return lessons<Bank>(client, 'bank');
  if (!kept || kept.client !== client || Date.now() - kept.at > 10 * 60_000) {
    const mine = { client, bank: lessons<Bank>(client, 'bank'), at: Date.now() };
    mine.bank.catch(() => { if (kept === mine) kept = undefined; });
    kept = mine;
  }
  return kept.bank;
}

/** The teacher's own bank. Asked for each time, because it changes as they work. */
export const myBank = (client: SupabaseClient | null, archived = false) => lessons<Brief[]>(client, 'my_questions', { archived }).then((l) => l.map((b) => ({ ...b, mine: true })));
export type Overview = { topic: string; unit: string; code: string; topic_title: string; title: string; body: import('./TopicBody').TopicBody; status: string; version: number; terms: import('./TopicBody').LessonTerm[]; checks: Record<string, { marks: number; status: string }> };
export const topicOverview = (client: SupabaseClient | null, topic: string) => call<Overview | null>(client, 'topic_overview', { topic });
/** Every introduction this reader may open, without its text. */
export const topicOverviews = (client: SupabaseClient | null) => call<{ topic: string; title: string; status: string }[]>(client, 'topic_overview', { topic: null });

/** Changes a saved lesson or assessment without opening its editor. */
export async function changeLesson(client: SupabaseClient | null, id: string, change: (l: FullLesson) => { list?: Block[]; minutes?: number; details?: LessonDetails; delivery?: Delivery; title?: string; specs?: string[] }): Promise<LessonRow> {
  const l = await lessons<FullLesson>(client, 'get', { id });
  const next = change(l);
  const list = next.list ?? l.list;
  const r = await lessons<LessonRow & { conflict?: boolean }>(client, 'save', {
    id, seen: l.updated_at, title: l.title, summary: l.summary, year_group: l.year_group, course: l.course, unit: l.unit, specs: l.specs, minutes: l.minutes, kind: l.kind, folder: l.folder, design: l.design, ...next,
    list: list.map((b) => (l.list.includes(b) ? { same: b.id } : b)),
  });
  if (r.conflict) throw new Error('It was just changed somewhere else. Try again.');
  return r;
}

export const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Try again.');
export const isOffline = (e: unknown) => message(e) === OFFLINE;

/** Loads once and again on request. */
export function useLoad<T>(run: () => Promise<T>, key: string) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const go = useCallback(run, [key]);
  const load = useCallback(async () => {
    try {
      setData(await go());
      setError('');
    } catch (e) {
      setError(message(e));
    }
  }, [go]);
  useEffect(() => {
    setData(undefined);
    void load();
  }, [load]);
  return { data, error, load, setData };
}
export const useLessons = <T>(client: SupabaseClient | null, action: string, payload: object = {}) =>
  useLoad<T>(() => lessons<T>(client, action, payload), action + JSON.stringify(payload));

// ------------------------------------------------------------------- files
export const BUCKET = 'lesson-files';
const links = new Map<string, { url: string; until: number }>();
/** A link to a private file that works for an hour. */
export async function fileUrl(client: SupabaseClient | null, path: string) {
  const kept = links.get(path);
  if (kept && kept.until > Date.now()) return kept.url;
  const { data, error } = (await client?.storage.from(BUCKET).createSignedUrl(path, 3600)) ?? { data: null, error: new Error() };
  if (error || !data) throw new Error('This file could not be opened.');
  links.set(path, { url: data.signedUrl, until: Date.now() + 50 * 60_000 });
  return data.signedUrl;
}
export async function upload(client: SupabaseClient | null, path: string, file: Blob, type = file.type) {
  const { error } = (await client?.storage.from(BUCKET).upload(path, file, { contentType: type })) ?? { error: new Error() };
  if (error) throw new Error('The file could not be uploaded. Check your connection and that it is under 40 MB.');
}

/** One mark the teacher drew over a slide, in slide pixels. */
export type Stroke = { t: 'pen' | 'mark' | 'line' | 'arrow' | 'box' | 'ring'; c: string; w: number; p: number[] };
export type SlideSet = { design: Design; canvas: Record<string, Canvas> };
/** The classroom screen: only what the teacher has chosen to show. */
export type Projection = {
  rev: number;
  server_time: string;
  topic: string;
  title: string;
  status: 'active' | 'ended';
  class: string | null;
  code: string | null;
  guests: boolean;
  people: number;
  blank: boolean;
  terms: string[];
  board: string | null;
  block: PublicBlock;
  design: Design;
  step: number;
  ink: Stroke[] | null;
  items: number;
  finished: number;
  item: (Pick<PupilItem, 'id' | 'kind' | 'marks' | 'role' | 'round' | 'shown' | 'explained' | 'body'> & { submitted: number; number: number; choices: Record<string, number> | null }) | null;
  responses: { label: string; response: any; item: { id: string; kind: ItemKind; marks: number; body: any } }[];
};
export type Variant = { id: string; prompt: string; difficulty: number; variant: string | null; family: boolean; seen: boolean; used: boolean; kind?: string; marks?: number };
export const VARIANTS: Record<string, string> = {
  original: 'Original question', wording: 'Alternative wording', scenario: 'Different scenario', easier: 'Easier version',
  harder: 'Harder version', misconception: 'Misconception version', application: 'Application question',
};

/** The published ExamPrep papers. Drafts are never listed. */
export const examPapers = (client: SupabaseClient | null) => call<ExamPaper[]>(client, 'exam_papers', {});
