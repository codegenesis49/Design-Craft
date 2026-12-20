// The central ExamPrep question bank: one place to find items by
// qualification, topic, sub-topic, style, command word or question type.
// Classwork, homework, ITCraft Live and whiteboards use the adapters below
// instead of keeping their own copies.
import type { Item, ItemKind, TopicStyle, CommandWord } from '../types';
import { items as rawItems } from './r050-items';
import { LEGACY_META, R050_SPEC, OCR_FORMATS } from './structure';
import type { OcrFormatId, Section } from './structure';
import {
  qualifications,
  topics,
  contexts as baseContexts,
} from './r050-topics';
import { bookletItems, bookletContexts } from './r050-booklets';
import { originalItems } from './r050-originals';
import { round3Items, round3Contexts } from './r050-round3';
import { papers } from './papers';
import { plainModel } from '../marking';

const contexts = { ...baseContexts, ...bookletContexts, ...round3Contexts };
export { qualifications, topics, contexts, papers, R050_SPEC, OCR_FORMATS };

/** Every item carries its structure tags (spec code, OCR format, section). */
const items: Item[] = [
  ...rawItems,
  ...bookletItems,
  ...originalItems,
  ...round3Items,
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

const byId = new Map(items.map((i) => [i.id, i]));
export const allItems = items;
export const getItem = (id: string) => byId.get(id);
export const getTopic = (id: string) => topics.find((t) => t.id === id);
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
  return items.filter(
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
