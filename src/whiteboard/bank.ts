// Turns a question from the central question bank into a Whiteboard question.
// Boards take a written answer or one tile, so every kind is fitted to those
// two. Nothing here holds question content: it all comes from the server.
import { plainModel } from '../examprep/marking';
import type { Bank, Body } from '../lessons/api';
import type { QuestionType } from './api';

export type NewQuestion = {
  text: string;
  type: QuestionType;
  options: { text: string; correct: boolean; feedback: string }[];
  model_answer: string;
  explanation: string;
};

/** The kinds a board can answer. Tables, matching and labelling need their own screens. */
export const BOARD_KINDS = ['choice', 'multi', 'short', 'written'];

// The server's limits (whiteboard.clean_text cuts anything longer).
const LIMIT = { text: 2000, option: 300, model: 2000, explanation: 3000 };
const LETTERS = 'ABCDEFGHIJ';
const lines = (...parts: (string | undefined | false)[]) =>
  parts.filter(Boolean).join('\n');
const strings = (v: unknown) => (Array.isArray(v) ? v.map(String) : []);
const text = (v: unknown) => (typeof v === 'string' ? v : '');

/** The Whiteboard version of a bank question, or why it cannot be used. */
export function fromBank(q: Body): NewQuestion | string {
  if (!BOARD_KINDS.includes(q.kind))
    return 'This type of question cannot be answered on a whiteboard.';
  if (q.assets?.length)
    return 'This question uses a picture, which the whiteboard cannot show.';
  const c = q.context;
  const story = c
    ? lines(...c.paragraphs, ...(c.facts ?? []).map(([k, v]) => `${k}: ${v}`))
    : '';
  const options = strings(q.content.options);
  const why = text(q.answer.why);
  const out: NewQuestion = {
    text: q.prompt,
    type: 'free_text',
    options: [],
    model_answer: '',
    explanation: why,
  };
  const oneTile =
    q.kind === 'choice' &&
    options.length >= 2 &&
    options.length <= 6 &&
    options.every((o) => o.length <= LIMIT.option);
  if (oneTile) {
    out.type = 'multiple_choice';
    out.options = options.map((o, i) => ({
      text: o,
      correct: i === q.answer.answer,
      feedback: '',
    }));
  } else if (options.length) {
    // More than one correct answer: pupils write the letters.
    const right =
      q.kind === 'multi'
        ? (q.answer.answers as number[])
        : [q.answer.answer as number];
    out.text = lines(q.prompt, ...options.map((o, i) => `${LETTERS[i]}. ${o}`));
    out.model_answer = [...right]
      .sort((a, b) => a - b)
      .map((i) => `${LETTERS[i]}. ${options[i]}`)
      .join('\n');
  } else if (q.kind === 'short') {
    out.model_answer = (q.accepted ?? []).map((g) => g[0]).join('\n');
  } else {
    out.model_answer = plainModel(q.model ?? '');
    const points = (q.points ?? []).map((p) => '• ' + plainModel(p.text));
    out.explanation = lines(
      why,
      points.length > 0 && 'Marking points:',
      ...points,
    );
  }
  if (story) out.text = `${story}\n\n${out.text}`;
  if (out.text.length > LIMIT.text)
    return 'This question is too long for a whiteboard.';
  out.model_answer = out.model_answer.slice(0, LIMIT.model);
  out.explanation = out.explanation.slice(0, LIMIT.explanation);
  return out;
}

export type Filter = { unit: string; spec: string; kind: string; find: string };

/** Board-friendly questions that match. A search looks in every unit. */
export function search(bank: Bank, at: Filter) {
  const words = at.find.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return bank.questions.filter((q) => {
    if (!BOARD_KINDS.includes(q.kind)) return false;
    if (at.kind && q.kind !== at.kind) return false;
    if (words.length) {
      const all = `${q.prompt} ${q.spec} ${q.label}`.toLowerCase();
      return words.every((w) => all.includes(w));
    }
    return q.unit === at.unit && (!at.spec || q.spec === at.spec);
  });
}
