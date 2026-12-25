// Short forms for writing lessons and their questions. A lesson is written in
// the order of docs/lesson-standard.md. Written for ITCraft Lab; people,
// places and organisations are made up.
import type { CommandWord, Extras, Item, MarkPoint } from '../../../src/examprep/types';
import type { Block, Section } from '../../../src/lessons/TopicBody';

// ------------------------------------------------------------------- blocks
export const h = (text: string): Block => ({ type: 'heading', text });
export const p = (text: string): Block => ({ type: 'paragraph', text });
export const define = (term: string): Block => ({ type: 'definition', term });
export const story = (text: string): Block => ({ type: 'scenario', text });
export const picture = (src: string, alt: string, caption?: string): Block => ({ type: 'illustration', src: 'asset:curriculum/' + src, alt, ...(caption ? { caption } : {}) });
export const diagram = (name: string, notes?: [string, string][]): Block => ({ type: 'annotated_diagram', name, ...(notes ? { notes } : {}) });
export const grid = (head: string[], ...rows: string[][]): Block => ({ type: 'table', head, rows });
export const compare = (head: string[], ...rows: string[][]): Block => ({ type: 'comparison_table', head, rows });
export const worked = (title: string, text: string): Block => ({ type: 'worked_example', title, text });
export const myth = (wrong: string, text: string): Block => ({ type: 'misconception', wrong, text });
export const check = (id: string, title: string): Block => ({ type: 'diagnostic_question', id, title });
export const activity = (id: string, title: string): Block => ({ type: 'interactive_activity', id, title });
export const exam = (id: string, title: string): Block => ({ type: 'exam_question', id, title });
export const make = (url: string, title: string, text?: string): Block => ({ type: 'practical_challenge', url, title, ...(text ? { text } : {}) });
export const points = (...items: [term: string, why: string][]): Block => ({ type: 'key_points', items: items.map(([term, why]) => ({ term, why })) });
export const remember = (...list: string[]): Block => ({ type: 'summary', points: list });
export const section = (id: string, heading: string, blocks: Block[], more: Partial<Section> = {}): Section => ({ id, heading, text: '', blocks, ...more });

// ---------------------------------------------------------------- questions
export type Where = { topic: string; sub: string; spec: string; section: string; element?: string };
type More = {
  hint: string;
  level?: 1 | 2 | 3;
  command?: CommandWord;
  mistake?: string;
  define?: string[];
  figure?: string;
  extras?: Extras;
};
/** Depends only on the wording, so rebuilding never moves an answer. */
const place = (text: string, n: number) => [...text].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7) % n;
const byName = (a: string, b: string) => a.localeCompare(b);

export const maker = (source: string) => {
  const base = (id: string, w: Where, marks: number, prompt: string, m: More) => ({
    id,
    qualification: 'j836-r050',
    topic: w.topic,
    subtopic: w.sub,
    spec: w.spec,
    ...(w.element ? { element: w.element } : {}),
    section: marks > 1 && m.command && m.command !== 'identify' ? ('B' as const) : ('A' as const),
    style: (m.level ?? 1) === 1 ? ('knowledge' as const) : ('independent' as const),
    command: m.command ?? ('identify' as const),
    marks,
    difficulty: m.level ?? 1,
    prompt,
    hint: m.hint,
    tags: ['read-and-learn'],
    source,
    status: 'draft' as const,
    extras: { lesson: { spec: w.spec, section: w.section }, ...(m.define ? { define: m.define } : {}), ...m.extras },
    ...(m.figure ? { figure: m.figure } : {}),
    ...(m.mistake ? { misconceptions: [m.mistake] } : {}),
  });
  return {
    /** Wrong options come with what choosing them shows. */
    one: (id: string, w: Where, prompt: string, right: string, wrong: [string, string][], why: string, m: More): Item => {
      const at = place(prompt + right, wrong.length + 1);
      const list: [string, string][] = [...wrong];
      list.splice(at, 0, [right, '']);
      return { ...base(id, w, 1, prompt, m), format: 'F01', kind: 'choice', options: list.map((x) => x[0]), answer: at, why, whys: list.map((x) => x[1]) };
    },
    ticks: (id: string, w: Where, prompt: string, right: string[], wrong: [string, string][], why: string, m: More): Item => {
      const list = [...right.map((r): [string, string] => [r, '']), ...wrong].sort((a, b) => byName(a[0], b[0]));
      return { ...base(id, w, right.length, prompt, m), format: 'F02', kind: 'multi', options: list.map((x) => x[0]), answers: right.map((r) => list.findIndex((x) => x[0] === r)).sort((a, b) => a - b), why, whys: list.map((x) => x[1]) };
    },
    link: (id: string, w: Where, prompt: string, pairs: [string, string, string][], m: More, extra: string[] = []): Item => {
      const right = [...new Set([...pairs.map((x) => x[1]), ...extra])].sort(byName);
      return { ...base(id, w, pairs.length, prompt, m), format: 'F03', kind: 'match', left: pairs.map((x) => x[0]), right, pairs: pairs.map((x) => right.indexOf(x[1])), whys: pairs.map((x) => x[2]) };
    },
    /** `grid`: a tick table in place of cards to move. */
    sort: (id: string, w: Where, prompt: string, categories: string[], cards: [string, number, string][], m: More & { grid?: boolean }): Item => ({
      ...base(id, w, cards.length, prompt, m), format: 'F07', kind: 'categorise', policy: 'per-card', categories, ...(m.grid ? { grid: true } : {}),
      cards: cards.map(([text, category, why]) => ({ text, category, why })),
    }),
    /** Rows of [given, answer, why] with a word bank. */
    fill: (id: string, w: Where, prompt: string, columns: [string, string], rows: [string, string, string][], extra: string[], m: More & { reuse?: boolean }): Item => ({
      ...base(id, w, rows.length, prompt, m), format: 'F05', kind: 'table', columns,
      rows: rows.map(([given, answer, why]) => [{ given }, { bank: [answer], why }]),
      bank: [...new Set([...rows.map((r) => r[1]), ...extra])].sort(byName), ...(m.reuse ? { reuse: true } : {}),
    }),
    label: (id: string, w: Where, prompt: string, figure: string, labels: [string, string, string][], extra: string[], m: Omit<More, 'figure'>): Item => ({
      ...base(id, w, labels.length, prompt, m), format: 'F09', kind: 'label', figure,
      labels: labels.map(([at, answer, why]) => ({ id: at, answer: [answer], why })),
      bank: [...new Set([...labels.map((l) => l[1]), ...extra])].sort(byName),
    }),
    /** One name for each diagram. */
    gallery: (id: string, w: Where, prompt: string, list: [string, string, string][], m: Omit<More, 'figure'>): Item => ({
      ...base(id, w, list.length, prompt, m), format: 'F09', kind: 'label', figure: list[0][0], gallery: list.map((l) => l[0]),
      labels: list.map(([, answer, why], i) => ({ id: 'ABCDEF'[i], answer: [answer], why })),
      bank: list.map((l) => l[1]).sort(byName),
    }),
    short: (id: string, w: Where, prompt: string, count: number, accept: string[][], why: string, m: More): Item => ({
      ...base(id, w, count, prompt, m), format: 'F04', kind: 'short', answers: count, accept, auto: true, why,
    }),
    /** Points are 'P' (a point), 'D' (its development) or 'J' (a judgement). The model marks them [[like this|Point]]. */
    write: (id: string, w: Where, prompt: string, marks: number, model: string, list: ['P' | 'D' | 'J', string][], m: More & { parts?: string[]; improve?: string }): Item => ({
      ...base(id, w, marks, prompt, { command: 'explain', level: 2, ...m }), format: m.parts ? 'F12' : 'F11', kind: 'written', lines: marks * 2, ...(m.parts ? { parts: m.parts } : {}), model,
      ...(m.improve ? { improve: m.improve } : {}),
      points: list.map(([t, text], i): MarkPoint => ({ id: 'p' + (i + 1), text, tag: t === 'P' ? 'point' : t === 'D' ? 'development' : 'judgement' })),
    }),
    essay: (id: string, w: Where, prompt: string, model: string, levels: [string, string, string], indicative: string[], m: More & { improve?: string }): Item => ({
      ...base(id, w, 9, prompt, { command: 'discuss', level: 3, ...m }), format: 'F19', kind: 'written', lines: 18, model, ...(m.improve ? { improve: m.improve } : {}), indicative,
      levels: [[7, 9, 'Level 3', levels[0]], [4, 6, 'Level 2', levels[1]], [1, 3, 'Level 1', levels[2]]].map(([a, b, label, text]) => ({ marks: [a, b] as [number, number], label: label as string, text: text as string })),
    }),
  };
};

export type Term = { id: string; term: string; aliases?: string[]; definition: string; example?: string; specs: string[] };
export type Card = {
  id: string; topic: string; subtopic: string; spec: string; kind: string; front: string; back: string; answers?: string[];
  /** The term that holds the wording, and the side it is on. */
  term?: string; side?: 'front' | 'back';
};
/** A correction to a question that is already in the bank. */
export type Fix = {
  id: string;
  /** Why it changed, for the version history and the audit. */
  note: string;
  prompt?: string; model?: string; points?: ['P' | 'D' | 'J', string][]; accepted?: string[][];
  /** Merged into what is there. */
  content?: Record<string, unknown>; answer?: Record<string, unknown>;
  misconceptions?: string[]; hints?: string[]; improve?: string;
};
export type Page = { spec: string; title: string; body: import('../../../src/lessons/TopicBody').TopicBody; guidance: { misconceptions: string[]; teaching: string[] } };
export type Unit = {
  name: string;
  pages: Page[]; terms: Term[]; questions: Item[]; cards: Card[]; fixes: Fix[]; diagrams: { name: string; title: string; alt: string; svg: string }[];
  /** Reading for questions already in the bank: question ID -> [spec, section ID]. */
  reading: Record<string, [spec: string, section: string]>;
  specs: { code: string; title: string; elements: string[] }[];
  /** DesignCraft challenges and templates. */
  practicals?: import('../../../src/data/designActivities').DesignActivity[];
};
