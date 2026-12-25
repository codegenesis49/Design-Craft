// The question bank in the database and in the app.
//
// A database row keeps what a pupil may see before answering (`content`)
// apart from the key and explanations (`answer`), so the server can send one
// without the other. The app works with a single Item. These two functions
// convert between the shapes and are exact inverses for every bank item
// (src/tests/question-bank.test.ts).
import { marksItself } from '../marking';
import type { Extras, Item, MarkPoint, Paper } from '../types';

export type Asset =
  | { type: 'figure'; name: string }
  | { type: 'image'; src: string; alt: string };

export type QuestionRow = {
  id?: string;
  course?: string;
  unit: string;
  topic: string;
  subtopic: string;
  spec: string;
  kind: string;
  style: string;
  section?: string;
  format?: string;
  prompt: string;
  scenario?: string;
  difficulty: number;
  command?: string;
  marks: number;
  group?: string;
  part?: string;
  assets: Asset[];
  model?: string;
  points: MarkPoint[];
  accepted: string[][];
  misconceptions: string[];
  improve?: string;
  tags: string[];
  hints: string[];
  source: string;
  provenance?: Record<string, unknown>;
  status?: 'draft' | 'reviewed' | 'published';
  visibility?: 'practice' | 'protected';
  version?: number;
  position?: number;
  content: Record<string, unknown>;
  answer: Record<string, unknown>;
  others?: string[]; // word bank distractors
  extras?: Extras;
};
/** A question in the catalogue: enough to list and count it, nothing to copy. */
export type StubRow = Pick<
  QuestionRow,
  'id' | 'course' | 'unit' | 'topic' | 'subtopic' | 'spec' | 'kind' | 'style' | 'section' | 'format' | 'scenario'
  | 'difficulty' | 'command' | 'marks' | 'group' | 'part' | 'tags' | 'version'
> & { auto?: boolean; sample?: boolean; family?: string; replaces?: string[] };

export type ScenarioRow = {
  id: string;
  course: string;
  title: string;
  paragraphs: string[];
  facts: [string, string][];
  version?: number;
};

export type PaperEntry = { id: string; number?: string; part?: string };
export type PaperRow = Omit<
  Paper,
  | 'qualification'
  | 'sections'
  | 'numbering'
  | 'version'
  | 'visibility'
  | 'feedback'
  | 'released'
> & {
  course: string;
  unit: string;
  structure: Record<string, number>;
  status: 'draft' | 'reviewed' | 'published';
  visibility: 'practice' | 'protected';
  feedback: 'after_submission' | 'on_release';
  released: boolean;
  allow_help?: boolean;
  version: number;
  questions: number;
  sections: {
    title: string;
    letter?: string;
    intro?: string;
    context?: string;
    items: PaperEntry[];
  }[];
};

/** Fields every kind shares; everything else is kind-specific. */
const SHARED = new Set([
  'id',
  'qualification',
  'unit',
  'topic',
  'subtopic',
  'spec',
  'kind',
  'style',
  'section',
  'format',
  'prompt',
  'context',
  'difficulty',
  'command',
  'marks',
  'group',
  'part',
  'model',
  'misconceptions',
  'improve',
  'tags',
  'hint',
  'hints',
  'source',
  'status',
  'version',
  'images',
  'visibility',
  'extras',
  'family',
  'replaces',
]);

/** Kind-specific fields that give an answer away. */
const SECRET: Record<string, string[]> = {
  choice: ['answer', 'why', 'whys', 'traps'],
  multi: ['answers', 'why', 'whys', 'traps'],
  match: ['pairs', 'why', 'whys'],
  short: ['why', 'reject', 'strict', 'bank'],
  table: ['rows', 'traps'],
  label: ['labels', 'traps'],
  categorise: ['cards', 'policy', 'traps'],
  hierarchy: ['root', 'mains', 'misplaced'],
  written: ['levels', 'indicative'],
  practical: [],
};

/** What the pupil sees in place of an answer that is part of the layout. */
function blanked(item: Item): Record<string, unknown> {
  switch (item.kind) {
    case 'multi':
      return { answers: item.answers.map(() => null) };
    case 'table':
      return {
        rows: item.rows.map((row) =>
          row.map((c) =>
            'bank' in c ? { bank: [] } : 'text' in c ? { text: '' } : c,
          ),
        ),
      };
    case 'label':
      return {
        labels: item.labels.map((l) => ({ id: l.id, answer: [], why: '' })),
      };
    case 'categorise':
      return { cards: item.cards.map((c) => ({ text: c.text })) };
    default:
      return {};
  }
}

const J277_UNIT = (topic: string) =>
  topic.startsWith('1.') ? 'j277-p1' : 'j277-p2';
export const unitOf = (item: Item) =>
  item.unit ??
  (item.qualification === 'j277' ? J277_UNIT(item.topic) : item.qualification);

export function itemToRow(item: Item): QuestionRow {
  const secret = new Set(SECRET[item.kind]);
  const content: Record<string, unknown> = {};
  const answer: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(item)) {
    if (v === undefined || SHARED.has(k)) continue;
    if (k === 'figure' && item.kind !== 'label') continue; // kept as an asset
    if (k === 'accept' || k === 'points' || k === 'criteria') continue; // own columns
    (secret.has(k) ? answer : content)[k] = v;
  }
  Object.assign(content, blanked(item));
  const assets: Asset[] = [];
  if (item.figure && item.kind !== 'label')
    assets.push({ type: 'figure', name: item.figure });
  for (const i of item.images ?? []) assets.push({ type: 'image', ...i });
  return {
    id: item.id || undefined,
    unit: unitOf(item),
    topic: item.topic,
    subtopic: item.subtopic,
    spec: item.spec ?? '',
    kind: item.kind,
    style: item.style,
    section: item.section,
    format: item.format,
    prompt: item.prompt,
    scenario: item.context,
    difficulty: item.difficulty,
    command: item.command,
    marks: item.marks,
    group: item.group,
    part: item.part,
    assets,
    model: item.model || undefined,
    points:
      item.kind === 'written'
        ? (item.points ?? [])
        : item.kind === 'practical'
          ? item.criteria
          : [],
    accepted: item.kind === 'short' ? item.accept : [],
    misconceptions: item.misconceptions ?? [],
    improve: item.improve,
    tags: item.tags ?? [],
    hints: item.hints ?? (item.hint ? [item.hint] : []),
    source: item.source ?? '',
    visibility: item.visibility,
    ...(item.extras ? { extras: item.extras } : {}),
    content,
    answer,
  };
}

/** A row as an Item. Works on redacted rows too: missing answers are blank. */
export function rowToItem(row: QuestionRow): Item {
  const text = (v?: string) => (v ? v : undefined);
  const list = <T>(v?: T[]) => (v?.length ? v : undefined);
  const figure = row.assets?.find((a) => a.type === 'figure') as
    | { name: string }
    | undefined;
  const images = (row.assets ?? []).flatMap((a) =>
    a.type === 'image' ? [{ src: a.src, alt: a.alt }] : [],
  );
  const hints = row.hints ?? [];
  const out: Record<string, unknown> = {
    id: row.id ?? '',
    qualification:
      row.course ?? (row.unit.startsWith('j277') ? 'j277' : row.unit),
    unit: row.unit,
    topic: row.topic,
    subtopic: row.subtopic,
    spec: row.spec,
    kind: row.kind,
    style: row.style,
    section: text(row.section),
    format: text(row.format),
    prompt: row.prompt,
    context: text(row.scenario),
    difficulty: row.difficulty,
    command: text(row.command),
    marks: row.marks,
    group: text(row.group),
    part: text(row.part),
    figure: figure?.name,
    images: list(images),
    model: text(row.model),
    misconceptions: list(row.misconceptions),
    improve: text(row.improve),
    tags: list(row.tags),
    hint: hints[0],
    hints: hints.length > 1 ? hints : undefined,
    source: text(row.source),
    status: row.status ?? 'draft',
    visibility: row.visibility === 'protected' ? 'protected' : undefined,
    version: row.version ?? 1,
    extras: row.extras && Object.keys(row.extras).length ? row.extras : undefined,
    ...row.content,
    ...row.answer,
  };
  // Fields the app reads without checking.
  const points = list(row.points);
  if (row.kind === 'written') {
    out.points = points;
    out.model ??= '';
  }
  if (row.kind === 'practical') out.criteria = points ?? [];
  if (row.kind === 'short') {
    out.accept = row.accepted ?? [];
    if (row.others?.length) out.others = row.others;
    out.why ??= '';
  }
  if (row.kind === 'choice') {
    out.answer ??= -1;
    out.why ??= '';
  }
  if (row.kind === 'multi') out.why ??= '';
  if (row.kind === 'match') out.pairs ??= [];
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
  return out as unknown as Item;
}

export function rowToPaper(row: PaperRow): Paper {
  const numbering: Record<string, string> = {};
  const entries = (row.sections ?? []).flatMap((s) => s.items);
  for (const e of entries)
    if (e.number) numbering[e.id] = e.number + (e.part ?? '');
  return {
    id: row.id,
    qualification: row.course,
    series: row.series,
    number: row.number,
    support: row.support,
    difficulty: row.difficulty,
    title: row.title,
    subtitle: row.subtitle,
    minutes: row.minutes,
    marks: row.marks,
    source: row.source,
    version: row.version,
    ...(Object.keys(numbering).length ? { numbering } : {}),
    ...(row.allow_help ? { allowHelp: true } : {}),
    ...(row.visibility === 'protected'
      ? {
          visibility: 'protected' as const,
          feedback: row.feedback,
          count: row.questions,
        }
      : {}),
    sections: (row.sections ?? []).map((s) => ({
      title: s.title,
      ...(s.intro ? { intro: s.intro } : {}),
      ...(s.context ? { context: s.context } : {}),
      items: s.items.map((i) => i.id),
    })),
  };
}

const tidy = (o: Record<string, unknown>) => {
  for (const k of Object.keys(o)) if (o[k] === undefined || o[k] === null || o[k] === false) delete o[k];
  return o as unknown as Item;
};
export const stubToItem = (r: StubRow): Item =>
  tidy({
    id: r.id, qualification: r.course, unit: r.unit, topic: r.topic, subtopic: r.subtopic, spec: r.spec,
    kind: r.kind, style: r.style, section: r.section, format: r.format, context: r.scenario,
    difficulty: r.difficulty, command: r.command, marks: r.marks, group: r.group, part: r.part,
    tags: r.tags?.length ? r.tags : undefined, version: r.version, auto: r.auto, sample: r.sample, stub: true,
  });
/** The catalogue entry of a full question. */
export const toStub = (i: Item): Item =>
  tidy({
    id: i.id, qualification: i.qualification, topic: i.topic, subtopic: i.subtopic, spec: i.spec,
    kind: i.kind, style: i.style, section: i.section, format: i.format, context: i.context,
    difficulty: i.difficulty, command: i.command, marks: i.marks, group: i.group, part: i.part,
    tags: [...new Set([...(i.tags ?? []), ...Object.values(('traps' in i && i.traps) || {})])], auto: marksItself(i), stub: true,
  });

const KINDS = new Set(Object.keys(SECRET));
export const listed = (r: StubRow) =>
  !!r && typeof r.id === 'string' && KINDS.has(r.kind) && Number.isInteger(r.marks);
/** Enough of a check that a bad row cannot break a page. */
export function usable(row: QuestionRow): boolean {
  const c = row?.content;
  if (
    !row ||
    typeof row.id !== 'string' ||
    typeof row.prompt !== 'string' ||
    !KINDS.has(row.kind) ||
    !Number.isInteger(row.marks) ||
    !c ||
    typeof c !== 'object'
  )
    return false;
  const need: Record<string, string[]> = {
    choice: ['options'],
    multi: ['options'],
    match: ['left', 'right'],
    table: ['columns', 'rows'],
    label: ['labels', 'bank'],
    categorise: ['categories', 'cards'],
    practical: ['requirements'],
  };
  return (need[row.kind] ?? []).every((k) => Array.isArray(c[k]));
}
