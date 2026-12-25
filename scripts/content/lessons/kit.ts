// Short forms for writing questions, families and lessons. Everything is
// written for ITCraft Lab; scenarios and people are made up.
import { draftToQuestion, emptyDraft, type Block, type Draft, type OwnQuestion, type Task } from '../../../src/lessons/model';
import { challenges } from '../../../src/sqlcraft/challenges';

export type Variant = 'original' | 'wording' | 'scenario' | 'easier' | 'harder' | 'misconception' | 'application';
export type Where = { course: string; unit: string; topic: string; spec: string };
type Extra = { why?: string; level?: 1 | 2 | 3; misconception?: string; marks?: number };
/** Moves the right answer to a place that depends only on the wording. */
const place = (text: string, n: number) => [...text].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7) % n;

export const mc = (prompt: string, right: string, wrong: string[], why: string, x: Extra = {}): Draft => {
  const options = [...wrong];
  options.splice(place(prompt, wrong.length + 1), 0, right);
  return { ...emptyDraft('choice'), prompt, options, right: [options.indexOf(right)], why, marks: 1, ...pick(x) };
};
export const tf = (prompt: string, right: boolean, why: string, x: Extra = {}): Draft => ({ ...emptyDraft('truefalse'), prompt, right: [right ? 0 : 1], why, ...pick(x) });
export const multi = (prompt: string, right: string[], wrong: string[], why: string, x: Extra = {}): Draft => {
  const options = [...right, ...wrong].sort((a, b) => a.localeCompare(b));
  return { ...emptyDraft('multi'), prompt, options, right: right.map((r) => options.indexOf(r)), why, marks: right.length, ...pick(x) };
};
export const short = (prompt: string, accept: string[], why: string, x: Extra & { count?: number } = {}): Draft => ({ ...emptyDraft('short'), prompt, accept: accept.join('\n'), count: x.count ?? 1, why, marks: x.marks ?? x.count ?? 1, ...pick(x) });
export const gaps = (prompt: string, text: string, extra: string[], why: string, x: Extra = {}): Draft => ({ ...emptyDraft('gaps'), prompt, gaps: text, extra: extra.join('\n'), why, ...pick(x) });
export const table = (prompt: string, columns: string[], rows: string[][], extra: string[], why: string, x: Extra = {}): Draft => ({ ...emptyDraft('table'), prompt, columns, rows, extra: extra.join('\n'), why, ...pick(x) });
export const match = (prompt: string, pairs: [string, string][], extra: string[], why: string, x: Extra = {}): Draft => ({ ...emptyDraft('match'), prompt, pairs, extra: extra.join('\n'), why, ...pick(x) });
export const group = (prompt: string, categories: Record<string, string[]>, why: string, x: Extra = {}): Draft => {
  const names = Object.keys(categories);
  const cards = names.flatMap((n, category) => categories[n].map((text) => ({ text, category }))).sort((a, b) => a.text.localeCompare(b.text));
  return { ...emptyDraft('categorise'), prompt, categories: names, cards, marks: cards.length, why, ...pick(x) };
};
export const written = (prompt: string, marks: number, model: string, points: string[], x: Extra = {}): Draft => ({ ...emptyDraft('written'), prompt, marks, model, points: points.join('\n'), ...pick(x) });
const pick = (x: Extra) => ({ ...(x.misconception ? { misconception: x.misconception } : {}), ...(x.level ? { level: x.level } : {}) }) as object;

export type Family = {
  id: string;
  where: Where;
  title: string;
  objective: string;
  misconception: string;
  followups: { text: string; model: string }[];
  /** Questions already in the bank that belong here. */
  existing?: [id: string, variant: Variant][];
  questions: [variant: Variant, draft: Draft][];
};
export type BankRow = OwnQuestion & { id: string; family: string; variant: Variant };
export const rowsOf = (f: Family): BankRow[] =>
  f.questions.map(([variant, d], n) => {
    const { draft: _draft, ...q } = question(d, f.where) as OwnQuestion & { draft?: Draft };
    return { ...q, id: `${f.id}.${n + 1}`, family: f.id, variant, source: 'ITCraft Lab original', style: variant === 'application' ? 'independent' : 'knowledge' };
  });
export const question = (d: Draft, w: Where): OwnQuestion => ({ ...draftToQuestion(d, w), difficulty: (d as { level?: number }).level ?? 1 });

// ------------------------------------------------------------------ lessons
type Help = { example?: string; help?: string; stretch?: boolean };
export const own = (d: Draft, w: Where, help: Help = {}): Task => ({ kind: 'own', q: question(d, w), ...help });
export const bank = (id: string): Task => ({ kind: 'bank', question: id });
export const sql = (title: string, help: Help & { starter?: unknown } = {}): Task => {
  const c = challenges.find((x) => x.title === title);
  if (!c) throw new Error('No SQLCraft challenge called ' + title);
  return { kind: 'sql', id: c.id, title: c.title, prompt: c.output, level: c.level, marks: 1, ...help };
};
export type LessonBlock = Omit<Block, 'id'>;
export const block = (type: string, title: string, minutes: number, p: Partial<LessonBlock> = {}): LessonBlock => ({
  type, title, minutes, instructions: '', content: {}, tasks: [], notes: {},
  settings: type === 'do_now' ? { autostart: true } : type === 'workbook' ? { support: 'full' } : {}, ...p,
});
export type LibraryLesson = {
  slug: string; title: string; summary: string; year_group: string; course: string; unit: string; specs: string[]; minutes: number; list: LessonBlock[];
};
export type TopicPage = {
  unit: string; spec: string; title: string;
  body: { intro: string; sections: { heading: string; text: string; table?: { head: string[]; rows: string[][] }; art?: string; code?: string }[]; vocab: [string, string][]; links: { title: string; url: string }[] };
  guidance: { misconceptions: string[]; teaching: string[] };
};
