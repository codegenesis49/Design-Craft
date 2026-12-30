// What a lesson is made of, and the pure rules around it: timings, planning
// and turning a teacher's question into the question bank's shape.
import type { QuestionRow } from '../examprep/content/map';
import type { ArtifactData, MindMapType } from '../types';
import { copyCanvas, type Canvas } from './canvas/doc';
import type { DesignKey, DesignSetup, DesignTool, Scenario } from './design/doc';

export type LessonKind = 'lesson' | 'starter' | 'template' | 'slide' | 'assessment' | 'activity';
/** What an assessment is for. It decides how it is listed, not what it can hold. */
export type Assess = 'do_now' | 'knowledge_check' | 'classwork' | 'homework' | 'quiz' | 'test' | 'unit_test' | 'mock' | 'plenary' | 'revision' | 'custom';
export type Stage = { title: string; text: string; seconds: number };
export type Timer = {
  stages: Stage[];
  state: 'idle' | 'running' | 'paused';
  ends_at?: string;
  left?: number;
  hidden: boolean;
};
export type OwnQuestion = Omit<QuestionRow, 'id'>;
type Help = { example?: string; help?: string; stretch?: boolean; starter?: unknown };
export type Task = Help &
  (
    | { kind: 'bank'; question: string }
    | { kind: 'own'; q: OwnQuestion }
    /** From the teacher's own bank, at the version they chose. */
    | { kind: 'mine'; question: string; v: number }
    | { kind: 'sql'; id: number; title: string; prompt: string; level: string; marks: number }
    | { kind: 'activity'; id: string; title?: string; marks?: number }
    | { kind: 'craft'; craft: string; ref: string; title: string; route: string; prompt?: string; marks: number }
    | { kind: 'file'; title: string; prompt: string; marks: number }
    | { kind: 'design'; tool: DesignTool; map_type?: MindMapType; title: string; prompt: string; marks: number; scenario?: Scenario; starter?: ArtifactData | unknown; key?: DesignKey }
  );
/** Everything here is shown to pupils. */
export type Content = {
  text?: string;
  items?: string[];
  question?: string;
  stages?: Stage[];
  steps?: { text: string; code?: string }[];
  table?: { head: string[]; rows: string[][] };
  code?: string;
  art?: string;
  image?: string;
  alt?: string;
  criteria?: string[];
  links?: { title: string; url?: string; path?: string }[];
  slide?: { resource: string; index: number; path: string; width: number; height: number };
  /** An editable slide. */
  canvas?: Canvas;
  /** The file and slide it came from, so the original can be found again. */
  from?: { resource: string; index: number };
  cards?: { front: string; back: string }[];
  /** A saved game. `pin` and `live` are there once it has been opened for the class. */
  game?: { id: string; title: string; pin?: string; live?: string };
};
/** A question on a slide that the class answers on whiteboards. */
export type Ask = { q: string; a: string; st?: number };
export type Settings = {
  /** teacher: only when released. on_submit: straight away. at_end: when the activity closes. on_finish: once every question is handed in. */
  answers?: 'teacher' | 'on_submit' | 'at_end' | 'on_finish';
  can_edit?: boolean;
  order?: 'set' | 'shuffle';
  autolock?: boolean;
  autostart?: boolean;
  support?: 'none' | 'full';
  show?: 'all' | 'projector' | 'teacher';
  /** Left out when the lesson is taught. */
  hidden?: boolean;
  /** Pupils get the tasks when the teacher launches them, not on arrival. */
  hold?: boolean;
  /** Moves on by itself when the time is up. */
  advance?: boolean;
  /** Starts a named section of the lesson here. */
  section?: string;
  /** Left out of the lesson being taught now. The saved lesson keeps it. */
  skipped?: boolean;
};
/** What a lesson covers, besides its unit and specification points. */
export type LessonDetails = { topics?: string[]; subtopics?: string[]; objectives?: string[]; criteria?: string[]; key_questions?: string[]; /** Set by the teacher. Left out, it is worked out. */ ready?: boolean };
/** How work is set. Kept with an assessment as its usual settings, and frozen each time it is set. */
export type Delivery = {
  mode?: 'live' | 'set'; time_limit?: number; /** 0 is no limit. */ attempts?: number; shuffle_questions?: boolean; shuffle_answers?: boolean;
  feedback?: 'teacher' | 'on_submit' | 'at_end' | 'on_finish'; marking?: 'auto' | 'teacher'; late_days?: number; resubmit?: boolean;
  /** exam: no help, and answers cannot change. guided: word banks and sentence starters are given. */
  conditions?: 'exam' | 'guided' | 'normal';
  /** true also gives the hints of the question bank, false gives none. Left out, only what the teacher wrote. */
  hints?: boolean | null;
  /** The ExamPrep paper the questions came from. */
  paper?: string;
  /** Done on paper. The teacher typed the marks in, and nobody can open it online. */
  on_paper?: boolean; shared?: boolean;
};
export type Notes = {
  teacher?: string; model?: string; vocab?: string; ask?: string; expect?: string; misconceptions?: string; next?: string; marking?: string; adapt?: string; extend?: string;
  asks?: Ask[];
  /** The words on a slide kept as a picture. */
  words?: string;
  /** Prepared for modelling in DesignCraft. */
  design?: DesignSetup;
};
export type Block = {
  id: string;
  type: string;
  title: string;
  instructions: string;
  minutes: number;
  content: Content;
  tasks: Task[];
  /** Only the teacher sees these. */
  notes: Notes;
  settings: Settings;
};

export const LENGTHS = [30, 45, 50, 60, 90];
export const DEFAULT_STAGES: Stage[] = [
  { title: 'Think', text: 'On your own, in silence. Write one idea.', seconds: 30 },
  { title: 'Pair', text: 'Share your idea with your partner. Improve both answers.', seconds: 60 },
  { title: 'Share', text: 'Be ready to share your partner’s idea with the class.', seconds: 60 },
];
const TITLES: Record<string, string> = { starter_review: 'Review the Do Now', model_review: 'Review the model answer', do_now: 'Do Now', whiteboard: 'Whiteboard question', turn_talk: 'Turn and Talk', think_pair_share: 'Think, Pair, Share' };

export function newBlock(type: string, label: string, minutes: number): Block {
  const tps = type === 'think_pair_share';
  return {
    id: crypto.randomUUID(),
    type,
    title: TITLES[type] ?? label,
    instructions: '',
    minutes: tps ? 2.5 : minutes,
    content: tps ? { question: '', stages: DEFAULT_STAGES.map((s) => ({ ...s })) } : type === 'keywords' ? { table: { head: ['Word', 'Meaning'], rows: [['', '']] } } : {},
    tasks: [],
    notes: {},
    settings: type === 'do_now' ? { autostart: true } : type === 'workbook' ? { support: 'full' } : {},
  };
}
export const cloneBlock = (b: Block): Block => ({ ...structuredClone(b), id: crypto.randomUUID(), ...(b.content.canvas ? { content: { ...structuredClone(b.content), canvas: copyCanvas(b.content.canvas) } } : {}) });

export const totalMinutes = (list: (Pick<Block, 'minutes'> & { settings?: Settings })[]) => Math.round(list.reduce((s, b) => s + (b.settings?.hidden ? 0 : Number(b.minutes || 0)), 0) * 10) / 10;
export const mins = (n: number) => `${Math.round(n * 10) / 10} min`;

export function move<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || from >= list.length) return list;
  const next = [...list];
  const [x] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(to, next.length)), 0, x);
  return next;
}

// ------------------------------------------------------------------ timers
export const stageTotal = (t?: Timer | null) => (t?.stages ?? []).reduce((s, x) => s + Number(x.seconds), 0);
export function timerNow(t: Timer | null | undefined, now: number) {
  if (!t?.stages?.length) return null;
  const total = stageTotal(t);
  const left = t.state === 'running' ? (Date.parse(t.ends_at!) - now) / 1000 : t.state === 'paused' ? Number(t.left) : total;
  // The stage follows from the time left, so nobody has to tell it to change.
  let after = total;
  let index = t.stages.length - 1;
  for (let i = 0; i < t.stages.length; i++) {
    after -= Number(t.stages[i].seconds);
    if (left > after) {
      index = i;
      break;
    }
  }
  const rest = t.stages.slice(index + 1).reduce((s, x) => s + Number(x.seconds), 0);
  return { left, total, index, stage: t.stages[index], stageLeft: left - rest, over: t.state === 'running' && left <= 0 };
}
export function clock(seconds: number) {
  const a = Math.ceil(Math.abs(seconds));
  return `${seconds < 0 && a > 0 ? '-' : ''}${Math.floor(a / 60)}:${String(a % 60).padStart(2, '0')}`;
}
export function duration(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return [m && `${m} min`, s && `${s} s`].filter(Boolean).join(' ') || '0 s';
}

// --------------------------------------------------------------- questions
export const OWN_TYPES = {
  choice: 'Multiple choice',
  truefalse: 'True or false',
  multi: 'Multiple response',
  short: 'Short answer',
  gaps: 'Fill the gaps',
  table: 'Table completion',
  match: 'Matching',
  categorise: 'Categorisation',
  diagram: 'Label a diagram',
  written: 'Written explanation',
} as const;
export type OwnType = keyof typeof OWN_TYPES;

/** The plain form a teacher fills in. */
export type Draft = {
  type: OwnType;
  prompt: string;
  marks: number;
  why: string;
  options: string[];
  right: number[];
  accept: string; // one answer per line, alternatives split by /
  count: number;
  gaps: string; // text with [answer] or [answer/other]
  extra: string; // extra words for the word bank, one per line
  typed: boolean; // type answers instead of dragging words
  columns: string[];
  rows: string[][]; // table: *answer* cells start with =
  pairs: [string, string][];
  categories: string[];
  cards: { text: string; category: number }[];
  labels: string; // one label answer per line
  image?: { src: string; alt: string };
  model: string;
  points: string; // one mark point per line
  misconception: string;
};
export const emptyDraft = (type: OwnType = 'choice'): Draft => ({
  type, prompt: '', marks: 1, why: '', options: ['', '', '', ''], right: [0], accept: '', count: 1, gaps: '', extra: '', typed: false,
  columns: ['', ''], rows: [['', '='], ['', '=']], pairs: [['', ''], ['', ''], ['', '']], categories: ['', ''],
  cards: [{ text: '', category: 0 }, { text: '', category: 1 }], labels: '', model: '', points: '', misconception: '',
});
const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);
const alternatives = (s: string) => s.split('/').map((x) => x.trim()).filter(Boolean);
const unique = (list: string[]) => [...new Set(list)];
/** Alphabetical, so the order says nothing about which answer goes where. */
const sorted = (list: string[]) => unique(list).sort((a, b) => a.localeCompare(b));

export function draftProblem(d: Draft): string {
  if (!d.prompt.trim()) return 'Write the question.';
  if (!(d.marks >= 1 && d.marks <= 60)) return 'Give between 1 and 60 marks.';
  const filled = d.options.filter((o) => o.trim());
  switch (d.type) {
    case 'choice':
      return filled.length < 2 ? 'Add at least two answers.' : !d.options[d.right[0]]?.trim() ? 'Tick the correct answer.' : unique(filled).length < filled.length ? 'Two answers are the same.' : '';
    case 'multi':
      return filled.length < 3 ? 'Add at least three answers.' : !d.right.some((i) => d.options[i]?.trim()) ? 'Tick every correct answer.' : unique(filled).length < filled.length ? 'Two answers are the same.' : '';
    case 'short': return lines(d.accept).length ? '' : 'Add an accepted answer.';
    case 'gaps': return /\[[^\]]+\]/.test(d.gaps) ? '' : 'Put square brackets around each missing word.';
    case 'table': return d.columns.some((c) => !c.trim()) ? 'Name every column.' : d.rows.some((r) => r.some((c) => c.startsWith('=') && c.length > 1)) ? '' : 'Start at least one cell with = to make it a gap, for example =RAM.';
    case 'match': return d.pairs.filter(([a, b]) => a.trim() && b.trim()).length >= 2 ? '' : 'Add at least two pairs.';
    case 'categorise': return d.categories.filter((c) => c.trim()).length < 2 ? 'Name at least two groups.' : d.cards.filter((c) => c.text.trim()).length < 2 ? 'Add at least two cards.' : '';
    case 'diagram': return !d.image ? 'Add the diagram.' : lines(d.labels).length ? '' : 'Write the answer for each label.';
    default: return '';
  }
}

/** Cells: `bank` cells are dragged from a word bank, and mark themselves. */
function tableOf(d: Draft, columns: string[], cells: ({ given: string } | { answers: string[] })[][], extra: string[]) {
  const answers = cells.flat().flatMap((c) => ('answers' in c ? [c.answers[0]] : []));
  return {
    content: {
      columns,
      rows: cells.map((r) => r.map((c) => ('given' in c ? c : { bank: [] }))),
      ...(d.typed ? {} : { bank: sorted([...answers, ...extra]) }),
      reuse: unique(answers).length < answers.length,
    },
    answer: { rows: cells.map((r) => r.map((c) => ('given' in c ? c : { bank: c.answers }))) },
    marks: answers.length,
    // F06 is the "choose from the box" format, which keeps its word bank.
    format: d.typed ? undefined : 'F06',
  };
}

export function draftToQuestion(d: Draft, at: { course?: string; unit?: string; topic?: string; spec?: string } = {}): OwnQuestion {
  const base = {
    course: at.course, unit: at.unit ?? '', topic: at.topic ?? '', subtopic: '', spec: at.spec ?? '',
    style: 'knowledge', prompt: d.prompt.trim(), difficulty: 1, marks: Math.round(d.marks), assets: d.image ? [{ type: 'image' as const, ...d.image }] : [],
    points: [], accepted: [], misconceptions: d.misconception.trim() ? [d.misconception.trim()] : [], tags: [], hints: [], source: '',
    draft: d,
  };
  const why = d.why.trim() || 'Ask your teacher to explain this one.';
  switch (d.type) {
    case 'truefalse':
      return { ...base, kind: 'choice', content: { options: ['True', 'False'] }, answer: { answer: d.right[0] === 1 ? 1 : 0, why } };
    case 'choice': {
      const kept = d.options.map((o, i) => ({ o: o.trim(), i })).filter((x) => x.o);
      return { ...base, kind: 'choice', content: { options: kept.map((x) => x.o) }, answer: { answer: kept.findIndex((x) => x.i === d.right[0]), why } };
    }
    case 'multi': {
      const kept = d.options.map((o, i) => ({ o: o.trim(), i })).filter((x) => x.o);
      const answers = kept.flatMap((x, n) => (d.right.includes(x.i) ? [n] : []));
      return { ...base, marks: answers.length, kind: 'multi', content: { options: kept.map((x) => x.o), answers: answers.map(() => null) }, answer: { answers, why } };
    }
    case 'short': {
      const accepted = lines(d.accept).map(alternatives);
      const count = Math.max(1, Math.min(d.count, accepted.length));
      return { ...base, marks: Math.max(count, base.marks), kind: 'short', accepted, content: { answers: count, auto: true }, answer: { why } };
    }
    case 'gaps': {
      const cells: ({ given: string } | { answers: string[] })[][] = [];
      let n = 0;
      const text = d.gaps.replace(/\[([^\]]+)\]/g, (_, a: string) => {
        n += 1;
        cells.push([{ given: `Gap ${n}` }, { answers: alternatives(a) }]);
        return `(${n}) ______`;
      });
      const t = tableOf(d, ['Gap', 'Missing word'], cells, lines(d.extra));
      return { ...base, prompt: `${base.prompt}\n\n${text.trim()}`, kind: 'table', ...t };
    }
    case 'table': {
      const cells = d.rows.filter((r) => r.some((c) => c.replace('=', '').trim())).map((r) =>
        r.map((c) => (c.startsWith('=') && c.length > 1 ? { answers: alternatives(c.slice(1)) } : { given: c.replace(/^=/, '').trim() })));
      return { ...base, kind: 'table', ...tableOf(d, d.columns.map((c) => c.trim()), cells, lines(d.extra)) };
    }
    case 'diagram': {
      const cells = lines(d.labels).map((l, i) => [{ given: `Label ${i + 1}` }, { answers: alternatives(l) }]);
      return { ...base, kind: 'table', ...tableOf(d, ['Label', 'Name'], cells, lines(d.extra)) };
    }
    case 'match': {
      const pairs = d.pairs.filter(([a, b]) => a.trim() && b.trim());
      const right = sorted([...pairs.map(([, b]) => b.trim()), ...lines(d.extra)]);
      return { ...base, marks: pairs.length, kind: 'match', content: { left: pairs.map(([a]) => a.trim()), right, many: unique(pairs.map(([, b]) => b.trim())).length < pairs.length },
        answer: { pairs: pairs.map(([, b]) => right.indexOf(b.trim())), why: d.why.trim() } };
    }
    case 'categorise': {
      const kept = d.categories.map((c, i) => ({ c: c.trim(), i })).filter((x) => x.c);
      const cards = d.cards.filter((c) => c.text.trim() && kept.some((k) => k.i === c.category));
      return { ...base, kind: 'categorise', content: { categories: kept.map((x) => x.c), cards: cards.map((c) => ({ text: c.text.trim() })) },
        answer: { cards: cards.map((c) => ({ text: c.text.trim(), category: kept.findIndex((k) => k.i === c.category), why: d.why.trim() })) } };
    }
    default: {
      const points = lines(d.points).map((text, i) => ({ id: 'p' + (i + 1), text }));
      return { ...base, kind: 'written', model: d.model.trim(), points: points.length ? points : [{ id: 'p1', text: d.model.trim() }],
        content: { lines: Math.min(12, Math.max(3, base.marks * 2)) }, answer: {} };
    }
  }
}

type Cells = ({ given?: string; bank?: string[] } & Record<string, unknown>)[][];
/** A bank question as the plain form, or nothing when its type has no form. */
export function draftFrom(q: OwnQuestion): Draft | undefined {
  const kept = (q as { draft?: Draft }).draft;
  if (kept) return kept;
  const c = q.content as Record<string, any>, a = q.answer as Record<string, any>;
  const picture = q.assets?.find((x) => x.type === 'image') as { src: string; alt: string } | undefined;
  const base = { prompt: q.prompt, marks: q.marks, why: String(a.why ?? ''), misconception: q.misconceptions?.[0] ?? '', ...(picture ? { image: { src: picture.src, alt: picture.alt } } : {}) };
  switch (q.kind) {
    case 'choice':
      return String(c.options) === 'True,False' ? { ...emptyDraft('truefalse'), ...base, right: [a.answer] } : { ...emptyDraft('choice'), ...base, options: [...c.options], right: [a.answer] };
    case 'multi': return { ...emptyDraft('multi'), ...base, options: [...c.options], right: [...a.answers] };
    case 'short': return q.accepted.length ? { ...emptyDraft('short'), ...base, accept: q.accepted.map((x) => x.join(' / ')).join('\n'), count: c.answers ?? 1 } : undefined;
    case 'table': {
      const rows = a.rows as Cells;
      if (!rows?.every((r) => r.every((x) => typeof x.given === 'string' || (Array.isArray(x.bank) && Object.keys(x).length === 1)))) return undefined;
      const words = new Set(rows.flat().flatMap((x) => (x.bank ? [x.bank[0]] : [])));
      return { ...emptyDraft('table'), ...base, columns: [...c.columns], rows: rows.map((r) => r.map((x) => (x.bank ? '=' + x.bank.join('/') : x.given!))), typed: !c.bank, extra: ((c.bank ?? []) as string[]).filter((w) => !words.has(w)).join('\n') };
    }
    case 'match': return { ...emptyDraft('match'), ...base, pairs: (c.left as string[]).map((l, i) => [l, c.right[a.pairs[i]]]), extra: (c.right as string[]).filter((_, i) => !a.pairs.includes(i)).join('\n') };
    case 'categorise': return { ...emptyDraft('categorise'), ...base, why: String(a.cards?.[0]?.why ?? ''), categories: [...c.categories], cards: a.cards.map((x: { text: string; category: number }) => ({ text: x.text, category: x.category })) };
    case 'written': return { ...emptyDraft('written'), ...base, model: q.model ?? '', points: q.points.map((x) => x.text).join('\n') };
    default: return undefined;
  }
}
const gaps = (q: OwnQuestion) => JSON.stringify((q.answer as { rows?: Cells }).rows?.map((r) => r.map((x) => !!x.bank)));
/** The form's answers put back into the question it came from. Its topic, scenario, drawings and hints stay. */
export function mergeDraft(q: OwnQuestion, d: Draft): OwnQuestion {
  const n = draftToQuestion(d);
  const same = q.kind === n.kind;
  const { draft: _d, format: _f, ...old } = q as OwnQuestion & { draft?: Draft };
  return {
    ...old, draft: d, kind: n.kind, prompt: n.prompt, content: n.content, answer: n.answer, accepted: n.accepted, model: n.model,
    marks: same && n.kind === 'table' && gaps(q) === gaps(n) ? q.marks : n.marks,
    points: n.points.map((x) => q.points.find((y) => y.text === x.text) ?? x),
    assets: [...(q.assets ?? []).filter((x) => x.type !== 'image'), ...n.assets],
    misconceptions: n.misconceptions.length ? n.misconceptions : q.misconceptions,
    ...(n.format ?? (same ? q.format : undefined) ? { format: n.format ?? q.format } : {}),
  } as OwnQuestion;
}

// ---------------------------------------------------------------- planning
export type PlanKind = 'lesson' | 'assessment' | 'revision' | 'homework' | 'other';
export type PlanItem = {
  id: string;
  week: number;
  kind: PlanKind;
  lesson_id: string | null;
  title: string;
  unit: string | null;
  specs: string[];
  note: string;
  status: 'planned' | 'done';
  done_at?: string | null;
  session_id?: string | null;
  date?: string;
};
export type Plan = {
  id: string;
  class_id: string;
  class: string;
  title: string;
  start_date: string;
  weeks: number;
  days: number[];
  updated_at: string;
  items: PlanItem[];
};
/** These take up a lesson slot; homework and notes do not. */
export const takesSlot = (i: Pick<PlanItem, 'kind'>) => i.kind === 'lesson' || i.kind === 'assessment' || i.kind === 'revision';

/**
 * Moves everything not taught by the end of `week` into the weeks after it.
 * Later lessons shift along only when their week is full and never come
 * earlier. Assessments keep their week. Whatever no longer fits stays in the
 * last week, counted in `over`.
 */
export function carryForward(items: PlanItem[], week: number, weeks: number, perWeek: number) {
  if (week >= weeks) return { items, moved: 0, over: 0 };
  const late = new Set(items.filter((i) => i.week <= week && i.status === 'planned' && i.kind !== 'assessment' && i.kind !== 'other'));
  if (!late.size) return { items, moved: 0, over: 0 };
  const out = items.filter((i) => i.week <= week && !late.has(i));
  let carried = [...late].filter(takesSlot);
  let over = 0;
  for (let w = week + 1; w <= weeks; w++) {
    const here = items.filter((i) => i.week === w);
    const movable = (i: PlanItem) => i.status === 'planned' && takesSlot(i) && i.kind !== 'assessment';
    const fixed = here.filter((i) => !movable(i));
    const queue = [...carried, ...here.filter(movable)];
    const room = Math.max(0, perWeek - fixed.filter(takesSlot).length);
    const taken = w === weeks ? queue : queue.slice(0, room);
    carried = queue.slice(taken.length);
    if (w === weeks) over = Math.max(0, taken.length - room);
    out.push(...taken.map((i) => ({ ...i, week: w })), ...fixed);
    if (w === week + 1) out.push(...[...late].filter((i) => !takesSlot(i)).map((i) => ({ ...i, week: w })));
  }
  return { items: out, moved: late.size, over };
}

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export function mondayOf(d: Date) {
  const x = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7));
  return x.toISOString().slice(0, 10);
}
export function addDays(iso: string, n: number) {
  const x = new Date(iso + 'T00:00:00Z');
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
}
export const weekNow = (p: Pick<Plan, 'start_date' | 'weeks'>, today = mondayOf(new Date())) =>
  Math.round((Date.parse(today) - Date.parse(p.start_date)) / (7 * 86400_000)) + 1;
/** The day an item falls on: a week's lessons take its teaching days in order. */
export function planDate(p: Pick<Plan, 'start_date' | 'days'>, items: PlanItem[], item: PlanItem): string | undefined {
  if (!takesSlot(item)) return undefined;
  const slot = items.filter((i) => i.week === item.week && takesSlot(i)).findIndex((i) => i.id === item.id);
  return addDays(p.start_date, (item.week - 1) * 7 + p.days[Math.min(Math.max(slot, 0), p.days.length - 1)] - 1);
}
