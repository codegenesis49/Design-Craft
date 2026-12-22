// The central ExamPrep question bank: one place to find items by
// qualification, topic, sub-topic, style, command word or question type.
// Classwork, homework, ITCraft Live and whiteboards use the adapters below
// instead of keeping their own copies.
import type { Item, ItemKind, TopicStyle, CommandWord } from '../types';
import { items as rawItems } from './r050-items';
import { LEGACY_META, R050_SPEC, OCR_FORMATS } from './structure';
import type { OcrFormatId, Section } from './structure';
import {
  qualifications as baseQualifications,
  topics as baseTopics,
  contexts as baseContexts,
} from './r050-topics';
import { bookletItems, bookletContexts } from './r050-booklets';
import { originalItems } from './r050-originals';
import { round3Items, round3Contexts } from './r050-round3';
import { hciPractice } from './r050-hci-practice';
import { papers as basePapers } from './papers';
import { plainModel } from '../marking';
import { csTopics } from './j277-topics';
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

/** Every item carries its structure tags (spec code, OCR format, section). */
const items: Item[] = [
  ...rawItems,
  ...bookletItems,
  ...originalItems,
  ...round3Items,
  ...hciPractice,
].map((i) => {
  const meta = LEGACY_META[i.id];
  return {
    ...i,
    spec: i.spec ?? meta?.spec,
    format: i.format ?? meta?.format,
    section: i.section ?? meta?.section,
    status: i.status ?? 'draft',
  } as Item;
});

/**
 * The content that ships with the app: version 1 of every question and
 * paper. It is the fallback when the database cannot be reached, and it is
 * how attempts saved before the database existed are read back.
 */
export const bundled: BankData = {
  items,
  papers: basePapers,
  contexts: { ...baseContexts, ...bookletContexts, ...round3Contexts },
  qualifications: baseQualifications,
  topics: baseTopics,
  specs: R050_SPEC.map((s) => ({ ...s, course: 'j836-r050' })),
};

// The active bank. Pages read these when they render; content/remote.ts
// swaps in the published database content before any page is shown.
export let allItems = bundled.items;
export let papers = bundled.papers;
export let contexts = bundled.contexts;
export let qualifications = bundled.qualifications;
export let topics = bundled.topics;
export let specs = bundled.specs;
let byId = new Map(allItems.map((i) => [i.id, i]));

/** `extra` holds items reachable by id only, such as J277 paper questions. */
export function setBank(data: BankData, extra: Item[] = []) {
  allItems = data.items;
  papers = data.papers;
  contexts = data.contexts;
  qualifications = data.qualifications;
  topics = data.topics;
  specs = data.specs;
  byId = new Map([...extra, ...allItems].map((i) => [i.id, i]));
}
export const resetBank = () => setBank(bundled);
export const specPoints = (course: string) =>
  specs.filter((s) => s.course === course);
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

export function findItems(f: Filter = {}): Item[] {
  return allItems.filter(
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
