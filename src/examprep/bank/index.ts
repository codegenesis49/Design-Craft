// The central ExamPrep question bank: one place to find items by
// qualification, topic, sub-topic, style, command word or question type.
// Classwork, homework, ITCraft Live and whiteboards use the adapters below
// instead of keeping their own copies.
import type { Item, ItemKind, TopicStyle, CommandWord } from '../types';
import { R050_SPEC, OCR_FORMATS } from './structure';
import type { OcrFormatId, Section } from './structure';
import { qualifications as baseQualifications, topics as baseTopics } from './r050-topics';
import { papers as basePapers } from './papers';
import { plainModel } from '../marking';
import { csPoints, csTopics } from './j277-topics';
import index from './question-index.json';
import type { SpecCode } from './structure';
import type { Context, Paper, Qualification, TopicArea } from '../types';

/** A full set of ExamPrep content for the app. */
export type BankData = {
  items: Item[]; // courses with topic practice (everything except J277)
  papers: Paper[];
  contexts: Record<string, Context>;
  qualifications: Qualification[];
  topics: TopicArea[];
  specs: (SpecCode & { course: string })[];
};

/**
 * What ships with the app: a list of the questions by topic and type, for
 * menus and progress. It holds no wording and no answers. Those come from the
 * database, for the questions a learner opens (content/load.ts).
 */
export const bundled: BankData = {
  items: index.items as unknown as Item[],
  papers: basePapers,
  contexts: Object.fromEntries(index.scenarios.map((s) => [s.id, { ...s, paragraphs: [] }])),
  qualifications: baseQualifications,
  topics: baseTopics,
  specs: R050_SPEC.map((s) => ({ ...s, course: 'j836-r050' })),
};
export const bundledCsItems = index.cs as unknown as Item[];

// The active bank. Pages read these when they render; content/remote.ts
// swaps in the published catalogue before any page is shown.
export let allItems = bundled.items;
export let papers = bundled.papers;
export let contexts = bundled.contexts;
export let qualifications = bundled.qualifications;
export let topics = bundled.topics;
export let specs = bundled.specs;
let byId = new Map([...bundledCsItems, ...allItems].map((i) => [i.id, i]));
let csIds = bundledCsItems.map((i) => i.id);

/** `extra` holds items reachable by id only, such as J277 paper questions. */
/** Everything in ExamPrep opens without an account (a switch in the database). */
export let openAccess = false;
export const setOpen = (open: boolean) => { openAccess = open; };
export function setBank(data: BankData, extra: Item[] = []) {
  // A question already opened is kept unless a newer version was published.
  const kept = (i: Item) => {
    const have = byId.get(i.id);
    return i.stub && have && !have.stub && (have.version ?? 1) === (i.version ?? 1) ? have : i;
  };
  const before = contexts;
  allItems = data.items.map(kept);
  papers = data.papers;
  contexts = Object.fromEntries(
    Object.entries(data.contexts).map(([id, c]) => [id, !c.paragraphs.length && before[id]?.paragraphs.length ? before[id] : c]),
  );
  qualifications = data.qualifications;
  topics = data.topics;
  specs = data.specs;
  byId = new Map([...extra.map(kept), ...allItems].map((i) => [i.id, i]));
  csIds = extra.map((i) => i.id);
}
/** Fills in questions and scenarios that have been fetched. */
export function addLoaded(items: Item[], scenarios: Context[]) {
  const got = new Map(items.map((i) => [i.id, i]));
  allItems = allItems.map((i) => got.get(i.id) ?? i);
  for (const i of items) byId.set(i.id, i);
  contexts = { ...contexts, ...Object.fromEntries(scenarios.map((c) => [c.id, c])) };
}
export const resetBank = () => setBank(bundled, bundledCsItems);
export function specPoints(course: string): BankData['specs'] {
  const list = specs.filter((s) => s.course === course);
  // The list that ships with the app has J277 points without their details.
  return list.length || course !== 'j277'
    ? list
    : csPoints.map((p) => ({ ...p, topic: p.code.slice(0, 3), elements: [], course }));
}
export const topicsOf = (course: string) =>
  course === 'j277' ? csTopics : topics.filter((t) => t.qualification === course);
/** The curriculum unit a point is taught in. J277 has one for each paper. */
export const unitOfPoint = (course: string, spec: string) =>
  course === 'j277' ? `j277-p${spec.slice(0, 1)}` : course;
export { R050_SPEC, OCR_FORMATS };

export const getItem = (id: string) => byId.get(id);
export const getTopic = (id: string) =>
  topics.find((t) => t.id === id) ?? csTopics.find((t) => t.id === id);
export const getPaper = (id: string) => papers.find((p) => p.id === id);
export const subtopicOf = (item: Item) =>
  getTopic(item.topic)?.subtopics.find((s) => s.id === item.subtopic);

export type Filter = {
  qualification?: string;
  topic?: string;
  subtopic?: string;
  style?: TopicStyle | TopicStyle[];
  kind?: ItemKind | ItemKind[];
  command?: CommandWord;
  tag?: string;
  spec?: string; // matches the code and anything under it (3.2 -> 3.2.3)
  format?: OcrFormatId | OcrFormatId[];
  section?: Section;
};
const has = <T>(want: T | T[] | undefined, v: T) =>
  want === undefined || (Array.isArray(want) ? want.includes(v) : want === v);

/** Searches every course but J277, unless J277 or one of its topics is asked for. */
export function findItems(f: Filter = {}): Item[] {
  const cs = f.qualification === 'j277' || (!f.qualification && csTopics.some((t) => t.id === f.topic));
  const from = cs ? csIds.flatMap((id) => byId.get(id) ?? []) : allItems;
  return from.filter(
    (i) =>
      has(f.qualification, i.qualification) &&
      has(f.topic, i.topic) &&
      has(f.subtopic, i.subtopic) &&
      has(f.style, i.style) &&
      has(f.kind, i.kind) &&
      has(f.command, i.command) &&
      (!f.spec ||
        i.spec === f.spec ||
        (i.spec ?? '').startsWith(f.spec + '.')) &&
      (f.format === undefined || (i.format && has(f.format, i.format))) &&
      has(f.section, i.section) &&
      (!f.tag ||
        i.tags?.includes(f.tag) ||
        Object.values(('traps' in i && i.traps) || {}).includes(f.tag)),
  );
}

export const STYLE_LABEL: Record<TopicStyle, string> = {
  knowledge: 'Knowledge check',
  guided: 'Guided practice',
  independent: 'Independent challenge',
  exam: 'Exam-style',
  practical: 'Practical',
};

export const KIND_LABEL: Record<ItemKind, string> = {
  choice: 'Multiple choice',
  multi: 'Tick boxes',
  match: 'Draw a line to link',
  short: 'Short answer',
  table: 'Table completion',
  label: 'Diagram labelling',
  categorise: 'Sorting',
  hierarchy: 'Mind-map hierarchy',
  written: 'Written response',
  practical: 'Design task',
};

// ------------------------------------------------------------- adapters

/** An ITCraft Live / quiz multiple-choice question, or null if the item is not MCQ. */
export function toLiveQuestion(item: Item) {
  if (item.kind !== 'choice' || item.options.length > 4) return null;
  return {
    qualification_id: item.qualification,
    topic_id: item.topic,
    subtopic: subtopicOf(item)?.title ?? '',
    kind: 'multiple_choice' as const,
    difficulty: (['foundation', 'intermediate', 'higher'] as const)[
      item.difficulty - 1
    ],
    text: item.prompt,
    options: item.options,
    correct: item.answer,
    explanation: item.why,
    marks: Math.min(item.marks, 5),
  };
}

/** A Digital Whiteboard draft question (free text or multiple choice). */
export function toWhiteboardQuestion(item: Item) {
  const scenario = item.context
    ? contexts[item.context]?.paragraphs.join(' ') + '\n\n'
    : '';
  if (item.kind === 'choice')
    return {
      text: scenario + item.prompt,
      type: 'multiple_choice' as const,
      options: item.options,
      option_keys: item.options.map((_, i) => ({
        correct: i === item.answer,
        feedback: i === item.answer ? item.why : '',
      })),
      model_answer: item.options[item.answer],
      explanation: item.why,
    };
  return {
    text: scenario + item.prompt + ` [${item.marks}]`,
    type: 'free_text' as const,
    options: [],
    option_keys: [],
    model_answer: item.model ? plainModel(item.model) : '',
    explanation: 'why' in item ? item.why : '',
  };
}

/** A reference a teacher assignment stores: never the item body or key. */
export const assignmentRef = (item: Item) => ({
  bank: 'examprep',
  item: item.id,
  marks: item.marks,
});
