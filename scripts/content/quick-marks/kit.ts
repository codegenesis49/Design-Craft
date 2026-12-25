// Short forms for Quick Marks questions. Every question marks itself and
// carries a hint, a reason for each answer and the lesson section it is about.
// Written for ITCraft Lab; people and places are made up.
import type { CommandWord, Extras, Item } from '../../../src/examprep/types';

export type Where = [sub: string, spec: string, element: string, section: string];
type More = {
  hint: string;
  level?: 1 | 2 | 3;
  figure?: string;
  command?: CommandWord;
  mistake?: string; // a common mistake, shown afterwards
  extras?: Extras;
};
const base = (id: string, [sub, spec, element, section]: Where, marks: number, prompt: string, m: More) => ({
  id: 'qm-' + id,
  qualification: 'j836-r050',
  topic: 'r050-' + sub.split('-')[0],
  subtopic: sub,
  spec,
  element,
  section: 'A' as const,
  style: (m.level ?? 1) === 1 ? ('knowledge' as const) : ('independent' as const),
  command: m.command ?? ('identify' as const),
  marks,
  difficulty: m.level ?? 1,
  prompt,
  hint: m.hint,
  tags: ['quick-marks'],
  source: 'ITCraft Lab original, Quick Marks 2',
  status: 'draft' as const,
  extras: { lesson: { section }, ...m.extras },
  ...(m.figure ? { figure: m.figure } : {}),
  ...(m.mistake ? { misconceptions: [m.mistake] } : {}),
});
/** Depends only on the wording, so rebuilding never moves an answer. */
const place = (text: string, n: number) => [...text].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7) % n;

export const one = (id: string, w: Where, prompt: string, right: string, wrong: string[], why: string, m: More): Item => {
  const letters = [right, ...wrong].every((o) => o.length === 1);
  const options = letters ? [right, ...wrong].sort() : [...wrong];
  if (!letters) options.splice(place(prompt + right, wrong.length + 1), 0, right);
  return { ...base(id, w, 1, prompt, m), format: 'F01', kind: 'choice', options, answer: options.indexOf(right), why };
};
export const ticks = (id: string, w: Where, prompt: string, right: string[], wrong: string[], why: string, m: More): Item => {
  const options = [...right, ...wrong].sort((a, b) => a.localeCompare(b));
  return { ...base(id, w, right.length, prompt, m), format: 'F02', kind: 'multi', options, answers: right.map((r) => options.indexOf(r)).sort(), why };
};
/** [left, right, why the two belong together]. `extra` options are not used. */
export const link = (id: string, w: Where, prompt: string, pairs: [string, string, string][], m: More, extra: string[] = []): Item => {
  const right = [...new Set([...pairs.map((p) => p[1]), ...extra])].sort((a, b) => a.localeCompare(b));
  return {
    ...base(id, w, pairs.length, prompt, m), format: 'F03', kind: 'match',
    left: pairs.map((p) => p[0]), right, pairs: pairs.map((p) => right.indexOf(p[1])), whys: pairs.map((p) => p[2]),
  };
};
export const sort = (id: string, w: Where, prompt: string, categories: string[], cards: [string, number, string][], m: More): Item => ({
  ...base(id, w, cards.length, prompt, m), format: 'F07', kind: 'categorise', policy: 'per-card', categories,
  cards: cards.map(([text, category, why]) => ({ text, category, why })),
});
export const label = (id: string, w: Where, prompt: string, figure: string, labels: [string, string, string][], extra: string[], m: Omit<More, 'figure'>): Item => ({
  ...base(id, w, labels.length, prompt, m), format: 'F09', kind: 'label', figure,
  labels: labels.map(([at, answer, why]) => ({ id: at, answer: [answer], why })),
  bank: [...new Set([...labels.map((l) => l[1]), ...extra])].sort((a, b) => a.localeCompare(b)),
});
/** One name for each diagram, dropped on the diagram itself. */
export const gallery = (id: string, w: Where, prompt: string, list: [string, string, string][], m: Omit<More, 'figure'>): Item => ({
  ...base(id, w, list.length, prompt, m), format: 'F09', kind: 'label', figure: list[0][0], gallery: list.map((l) => l[0]),
  labels: list.map(([, answer, why], i) => ({ id: 'ABCDEF'[i], answer: [answer], why })),
  bank: list.map((l) => l[1]).sort((a, b) => a.localeCompare(b)),
});
/** Rows of [given, answer, why]. */
export const table = (id: string, w: Where, prompt: string, columns: [string, string], rows: [string, string, string][], extra: string[], m: More & { reuse?: boolean }): Item => ({
  ...base(id, w, rows.length, prompt, m), format: 'F05', kind: 'table', columns,
  rows: rows.map(([given, answer, why]) => [{ given }, { bank: [answer], why }]),
  bank: [...new Set([...rows.map((r) => r[1]), ...extra])].sort((a, b) => a.localeCompare(b)),
  ...(m.reuse ? { reuse: true } : {}),
});
