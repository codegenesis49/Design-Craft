// ExamPrep content model. One central bank of items serves topic practice,
// mock papers, classwork, homework, ITCraft Live and whiteboards.
//
// Answer keys live beside each item in this offline bank. That is fine for
// independent practice, but it is not a security model: teacher-assigned
// exams are marked by the examprep RPC, which keeps keys server-side
// (supabase/migrations/20261220090000_examprep.sql).

import type { OcrFormatId, Section, ItemStatus } from './bank/structure';

export type TopicStyle =
  | 'knowledge'
  | 'guided'
  | 'independent'
  | 'exam'
  | 'practical';

export type Qualification = {
  id: string;
  code: string; // e.g. J836
  title: string;
  unit: string; // e.g. R050
  unitTitle: string;
  available: boolean;
  examMinutes?: number;
  examMarks?: number;
  note?: string;
};

export type Subtopic = {
  id: string;
  code: string;
  title: string;
  notes: string[];
};

export type TopicArea = {
  id: string; // e.g. r050-ta1
  qualification: string;
  code: string; // TA1
  title: string; // official wording
  colour: string;
  icon: IllustrationName;
  summary: string;
  subtopics: Subtopic[];
};

export type IllustrationName =
  | 'design'
  | 'hci'
  | 'data'
  | 'security'
  | 'comms'
  | 'ioe';

export type Context = {
  id: string;
  title: string;
  paragraphs: string[];
  facts?: [string, string][]; // label, detail (people, technology, purpose)
};

/** A model answer written with [[text|label]] spans that earn marks. */
export type ModelAnswer = string;

export type MarkPoint = {
  id: string;
  text: string;
  tag?: 'point' | 'development' | 'judgement';
};

export type Level = { marks: [number, number]; label: string; text: string };

type ItemBase = {
  id: string;
  qualification: string;
  topic: string; // TopicArea id
  subtopic: string; // Subtopic id
  style: TopicStyle;
  command?: CommandWord;
  marks: number;
  difficulty: 1 | 2 | 3;
  context?: string;
  group?: string; // shared label, e.g. "10"
  part?: string; // e.g. "(a)"
  prompt: string;
  figure?: FigureName;
  hint?: string;
  model?: ModelAnswer;
  misconceptions?: string[]; // shown in feedback
  improve?: string;
  tags?: string[]; // misconception tags this item gives evidence about
  source?: string;
  // Structure tags (bank/structure.ts). Filled from LEGACY_META for older items.
  spec?: string; // official spec code, e.g. 3.2.3
  element?: string; // named item in the sub-topic, e.g. Range check
  format?: OcrFormatId;
  section?: Section;
  status?: ItemStatus;
  // Set on questions that come from the database (content/map.ts).
  unit?: string; // unit or paper, e.g. j277-p1
  version?: number; // absent: version 1, as bundled with the app
  hints?: string[]; // several guided hints, shown one at a time
  images?: { src: string; alt: string }[];
  visibility?: 'protected'; // exam use only; never in topic practice
  /** Only the catalogue entry: no wording or answers yet (content/load.ts). */
  stub?: boolean;
  /** Catalogue: Cache Dash may use it without an account. */
  sample?: boolean;
  /** Catalogue: the question marks itself. */
  auto?: boolean;
  /** Links to help and lessons. Changing them never makes a new version. */
  extras?: Extras;
  /** Catalogue: questions on the same objective share a family. */
  family?: string;
  /** Catalogue: older questions that Quick Marks leaves out in favour of this one. */
  replaces?: string[];
};

export type Extras = {
  /** Read and Learn section, when the best match is not the right one. */
  lesson?: { spec?: string; section?: string };
  terms?: string[]; // terminology ids shown beside the question
  simpler?: string; // id of an easier question on the same idea
  cards?: string[]; // flashcard ids
  define?: string[]; // terminology ids whose definitions are shown with the feedback
  replaces?: string[];
};

export type CommandWord =
  | 'identify'
  | 'state'
  | 'describe'
  | 'explain'
  | 'compare'
  | 'justify'
  | 'discuss'
  | 'evaluate'
  | 'complete';

/** A built-in drawing, or the name of a diagram kept in the database. */
export type FigureName = BuiltInFigure | (string & {});
export type BuiltInFigure =
  | 'riverside-wireframe'
  | 'riverside-poster'
  | 'riverside-mindmap'
  | 'riverside-flowchart'
  | 'flowchart-symbols'
  | 'community-centre'
  | 'wireframe-symbols'
  | 'library-poster'
  | 'kiosk-flowchart'
  | 'starlight-tools'
  | 'starlight-flowchart';

export type ChoiceItem = ItemBase & {
  kind: 'choice';
  options: string[];
  answer: number;
  why: string;
  /** What each option shows about the learner's thinking; '' for none. */
  whys?: string[];
  /** Wrong option index -> misconception tag. */
  traps?: Record<number, string>;
};

/** OCR "Tick (✓) two boxes": several correct options, one mark each. */
export type MultiItem = ItemBase & {
  kind: 'multi';
  options: string[];
  answers: number[];
  why: string;
  whys?: string[];
  traps?: Record<number, string>;
};

/** OCR "Draw a line to link": each left item links to one right item. */
export type MatchItem = ItemBase & {
  kind: 'match';
  left: string[];
  right: string[]; // may include options that are not used
  pairs: number[]; // pairs[i] = index in right for left[i]
  /** Several left items may link to the same right item. */
  many?: boolean;
  why?: string;
  /** Why each left item belongs with its match. */
  whys?: string[];
};

/** Short recall answers. Marked automatically only when an accepted answer matches. */
export type ShortItem = ItemBase & {
  kind: 'short';
  answers: number; // how many answers the student gives
  accept: string[][]; // groups of synonyms; each group can earn one mark
  reject?: string[];
  /** Only exact (normalised) answers; no filler words around them. */
  strict?: boolean;
  /** Every correct answer is listed, so anything else is wrong: no self-review. */
  auto?: boolean;
  /** Guided support: a word bank of answers and distractors. */
  bank?: string[];
  /** Wrong answers for that word bank, chosen by the database. */
  others?: string[];
  why: string;
};

export type Cell =
  | { given: string }
  | { bank: string[]; why?: string } // accepted tokens from the word bank
  | { text: string; accept?: string[] } // free text; marked by self-review
  | { check: 'valid' | 'invalid' | 'boundary'; min: number; max: number } // test data, auto-marked
  | { none: true };

export type TableItem = ItemBase & {
  kind: 'table';
  columns: string[];
  rows: Cell[][];
  bank?: string[]; // word bank (may include distractors)
  reuse?: boolean; // tokens can be used more than once
  /**
   * Columns answered from a drop-down list, by column number. Used for
   * justifications that mark themselves: the choice earns its mark only when
   * the word-bank answers before it in the row are right.
   */
  choices?: Record<number, string[]>;
  traps?: Record<string, string>; // token -> misconception tag
  example?: boolean; // guided support: first row completed as an example
  recall?: boolean; // exam conditions: no word bank, answers are typed
};

export type LabelItem = ItemBase & {
  kind: 'label';
  figure: FigureName;
  labels: { id: string; answer: string[]; why: string }[];
  /** One diagram for each label: the answer goes under its own diagram. */
  gallery?: string[];
  bank: string[];
  traps?: Record<string, string>;
  recall?: boolean; // exam conditions: labels are typed
};

export type CategoriseItem = ItemBase & {
  kind: 'categorise';
  categories: string[];
  /** Shown as a tick table: one row for each card, one tick in each row. */
  grid?: boolean;
  /** category -1: a distractor that belongs in none of the categories. */
  cards: { text: string; category: number; why: string }[];
  traps?: Record<string, string>;
  /** Headings that group categories, e.g. Physical: Internal, External. */
  groups?: { label: string; categories: number[] }[];
  /**
   * scaled (default): marks in proportion to cards placed correctly.
   * per-card: one mark per card; each distractor placed cancels a mark.
   * per-category: one mark for each category whose cards are all, and only, there.
   */
  policy?: 'scaled' | 'per-card' | 'per-category';
};

export type HierarchyItem = ItemBase & {
  kind: 'hierarchy';
  mode: 'build' | 'attach' | 'repair';
  root: string;
  mains: { label: string; subs: string[]; ask: string }[];
  /** repair: token -> wrong parent ('root' | main index) it starts under; locked otherwise */
  misplaced?: Record<string, number>;
};

export type WrittenItem = ItemBase & {
  kind: 'written';
  lines: number;
  /** Labelled answer areas, e.g. ['Advantage', 'Disadvantage']. */
  parts?: string[];
  points?: MarkPoint[]; // point-based marking
  levels?: Level[]; // levels-of-response marking
  indicative?: string[];
  model: ModelAnswer;
  /** Guided support: sentence starters the learner can insert. */
  starters?: string[];
};

export type PracticalItem = ItemBase & {
  kind: 'practical';
  tool: 'mindmap' | 'flowchart' | 'wireframe' | 'visualisation';
  brief: string;
  requirements: string[];
  criteria: MarkPoint[];
  /**
   * Guided tasks start from a partial canvas with a word bank; independent
   * tasks start empty. Support level can add or remove the scaffold.
   */
  scaffold?: { start: 'empty' | 'partial'; words?: string[] };
};

export type Item =
  | ChoiceItem
  | MultiItem
  | MatchItem
  | ShortItem
  | TableItem
  | LabelItem
  | CategoriseItem
  | HierarchyItem
  | WrittenItem
  | PracticalItem;

export type ItemKind = Item['kind'];

export type PaperSeries =
  | 'guided'
  | 'intermediate'
  | 'independent'
  | 'mock'
  | 'mastery'
  | 'special';

export type Paper = {
  id: string;
  qualification: string;
  /** The paper's name comes from its series and number, e.g. Guided Practice 01. */
  series: PaperSeries;
  number: number;
  /** How much scaffolding is given (support.ts). Separate from difficulty. */
  support: 'full' | 'reduced' | 'none';
  /** Teacher-curated, not statistical: no attempt data supports a measured difficulty yet. */
  difficulty: 'foundation' | 'standard' | 'challenging';
  title: string; // the scenario, shown second
  subtitle: string;
  minutes: number;
  marks: number;
  sections: {
    title: string;
    intro?: string;
    context?: string;
    items: string[];
  }[];
  source: string;
  version?: number;
  /** Question numbers set in the paper builder, e.g. { id: '4(a)' }. */
  numbering?: Record<string, string>;
  /** Protected papers are sat on the server; sections stay empty here. */
  visibility?: 'protected';
  feedback?: 'after_submission' | 'on_release';
  count?: number;
  /** Hints, lessons and terminology stay open in exam mode. A teacher's choice. */
  allowHelp?: boolean;
};

// ---------------------------------------------------------------- responses

export type Response = {
  value: unknown; // kind-specific
  updated: string;
};

export type MarkingSource = 'auto' | 'self' | 'ai' | 'teacher';

export type Outcome = {
  score: number;
  max: number;
  auto: boolean; // false: self-assessed or awaiting review
  /** Who marked it: automatic rules, the learner, CraftMark AI or a teacher. */
  source?: MarkingSource;
  pending?: boolean; // written answer not yet self-assessed
  lines: { ok: boolean | null; label: string; detail: string }[];
  tags: string[]; // misconception tags triggered
  /** Per-item accuracy where the marks are awarded per group. */
  accuracy?: { right: number; of: number };
};
