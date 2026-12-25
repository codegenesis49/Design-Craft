// Marks and patterns from live answers. Questions use ExamPrep's marking
// rules, so a question is worth the same in class, homework and revision.
import { rowToItem } from '../examprep/content/map';
import { toContext } from '../examprep/content/remote';
import { answered } from '../examprep/marking';
import { applySupport } from '../examprep/support';
import type { Context, Item } from '../examprep/types';
import { autoMark, strip } from '../homework/marks';
import type { Answer, Body, LiveItem, Person } from './api';

export type Support = 'none' | 'full';
/** The question as pupils see it. Guided work keeps its word bank. */
export function toItem(body: Body, support: Support = 'none'): Item {
  const item = rowToItem(body);
  if (support === 'none') return applySupport(item, 'none');
  return item.kind === 'written' || item.kind === 'practical' ? applySupport(item, 'full') : item;
}
export const contextOf = (body: Body): Context | undefined => (body.context ? toContext(body.context) : undefined);

type Task = { kind: LiveItem['kind']; body: any };
export function isAnswered(i: Task, response: any, support: Support = 'none'): boolean {
  if (!response) return false;
  if (i.kind === 'question') return answered(toItem(i.body, support), response.value);
  if (i.kind === 'sql') return !!String(response.sql ?? '').trim();
  if (i.kind === 'activity') return !!response.result;
  if (i.kind === 'craft') return !!response.done;
  if (i.kind === 'file') return !!response.path;
  return !!response.artefact?.nodes?.length;
}

/** What the rules can decide alone. null: a person has to mark it. */
export function ruleMark(i: LiveItem, a: Pick<Answer, 'response'>, support: Support): number | null {
  if (i.kind === 'question') return autoMark(toItem(i.body, support), a.response?.value).marks;
  if (!isAnswered(i, a.response, support)) return 0;
  return null;
}
export const given = (a?: Pick<Answer, 'auto' | 'teacher'> | null) => a?.teacher ?? a?.auto ?? null;

/** An answer in words, for lists, the projector and "most frequent answers". */
export function answerText(i: Task, response: any, support: Support = 'none'): string {
  if (!isAnswered(i, response, support)) return '';
  if (i.kind === 'sql') return String(response.sql).trim();
  if (i.kind === 'activity') return `${response.result.score} out of ${response.result.max}`;
  if (i.kind === 'craft') return response.detail || 'Finished';
  if (i.kind === 'file') return response.name;
  if (i.kind === 'design') return `${response.artefact.nodes.length} shapes`;
  const item = toItem(i.body, support);
  const v = strip(response.value) as any;
  switch (item.kind) {
    case 'choice': return item.options[v] ?? '';
    case 'multi': return [...v].sort((a: number, b: number) => a - b).map((n: number) => item.options[n]).join(', ');
    case 'match': return Object.entries(v as Record<string, number>).map(([l, r]) => `${item.left[Number(l)]}: ${item.right[r]}`).join('; ');
    case 'short': return (v.answers ?? []).filter((x: string) => x?.trim()).join(', ');
    case 'table': return Object.entries((v.cells ?? {}) as Record<string, string>).filter(([, t]) => t).sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true })).map(([, t]) => t).join(', ');
    case 'label': return Object.entries(v as Record<string, string>).sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true })).map(([k, t]) => `${k}: ${t}`).join(', ');
    case 'categorise': return Object.entries(v as Record<string, number>).filter(([, c]) => c >= 0).map(([k, c]) => `${item.cards[Number(k)]?.text}: ${item.categories[c]}`).join('; ');
    case 'written': return v.text ?? '';
    default: return '';
  }
}
/** The right answer in words. */
export function keyText(i: LiveItem): string {
  if (i.kind !== 'question') return '';
  const item = toItem(i.body, 'full');
  switch (item.kind) {
    case 'choice': return item.options[item.answer] ?? '';
    case 'multi': return item.answers.map((n) => item.options[n]).join(', ');
    case 'match': return item.pairs.map((r, l) => `${item.left[l]}: ${item.right[r]}`).join('; ');
    case 'short': return item.accept.map((g) => g[0]).slice(0, 6).join('; ');
    case 'table': return item.rows.flatMap((r) => r.flatMap((c) => ('bank' in c ? [c.bank[0]] : 'text' in c && c.text ? [c.text] : []))).join(', ');
    case 'label': return item.labels.map((l) => `${l.id}: ${l.answer[0]}`).join(', ');
    case 'categorise': return item.categories.map((c, n) => `${c}: ${item.cards.filter((x) => x.category === n).map((x) => x.text).join(', ')}`).join('; ');
    default: return '';
  }
}

export type Mark = 'right' | 'part' | 'wrong' | 'waiting' | 'working' | 'none';
export function markOf(i: LiveItem, a?: Answer | null): Mark {
  if (!a) return 'none';
  if (a.status === 'draft') return 'working';
  const m = given(a);
  if (m === null) return i.marks === 0 ? 'right' : 'waiting';
  return m >= i.marks ? 'right' : m > 0 ? 'part' : 'wrong';
}

export type Index = Map<string, Answer>;
export const keyOf = (item: string, user: string, attempt: number) => `${item}|${user}|${attempt}`;
export const index = (answers: Answer[]): Index => new Map(answers.map((a) => [keyOf(a.item, a.user, a.attempt), a]));

export type ItemStats = {
  right: number;
  part: number;
  wrong: number;
  waiting: number;
  unanswered: number;
  submitted: number;
  accuracy: number | null; // share of the marks on marked answers
  common: { text: string; count: number }[]; // most frequent wrong answers
};
export function itemStats(i: LiveItem, people: Pick<Person, 'id'>[], answers: Index, attempt = i.round, support: Support = 'none'): ItemStats {
  const s: ItemStats = { right: 0, part: 0, wrong: 0, waiting: 0, unanswered: 0, submitted: 0, accuracy: null, common: [] };
  const wrong = new Map<string, number>();
  let got = 0;
  let marked = 0;
  for (const p of people) {
    const a = answers.get(keyOf(i.id, p.id, attempt));
    const m = markOf(i, a);
    if (m === 'none' || m === 'working') {
      s.unanswered++;
      continue;
    }
    s.submitted++;
    s[m]++;
    if (m !== 'waiting') {
      marked++;
      got += i.marks ? (given(a) ?? 0) / i.marks : 1;
    }
    if ((m === 'wrong' || m === 'part') && a) {
      const t = answerText(i, a.response, support);
      if (t) wrong.set(t, (wrong.get(t) ?? 0) + 1);
    }
  }
  if (marked) s.accuracy = got / marked;
  s.common = [...wrong].map(([text, count]) => ({ text, count })).sort((a, b) => b.count - a.count).slice(0, 3);
  return s;
}

export type Progress = { done: number; state: 'finished' | 'working' | 'waiting'; marks: number; marked: number };
export function progressOf(user: string, items: LiveItem[], answers: Index): Progress {
  let done = 0;
  let any = false;
  let marks = 0;
  let marked = 0;
  for (const i of items) {
    const a = answers.get(keyOf(i.id, user, 1));
    if (a) any = true;
    if (a?.status === 'submitted') done++;
    const g = given(a);
    if (g !== null && a?.status === 'submitted') {
      marks += g;
      marked += i.marks;
    }
  }
  return { done, state: items.length > 0 && done === items.length ? 'finished' : any ? 'working' : 'waiting', marks, marked };
}

export type Growth = {
  first: number | null;
  second: number | null;
  retaught: number | null;
  variant: number | null;
  /** Right on the repeat but wrong on a different question: may be recall. */
  repeatOnly: Person[];
  /** Wrong first, right on a different question: evidence of understanding. */
  understood: Person[];
  support: Person[];
};
/** First tries kept apart from repeats, and repeats from new questions. */
export function growth(i: LiveItem, variants: LiveItem[], people: Person[], answers: Index): Growth {
  const rate = (list: (Answer | undefined)[], of: (a: Answer) => number) => {
    const marked = list.filter((a): a is Answer => !!a && a.status === 'submitted' && given(a) !== null);
    return marked.length ? marked.reduce((s, a) => s + (of(a) ? given(a)! / of(a) : 1), 0) / marked.length : null;
  };
  const at = (item: LiveItem, p: Person, n: number) => answers.get(keyOf(item.id, p.id, n));
  const own = () => i.marks;
  const taught = i.taught_at ? Date.parse(i.taught_at) : Infinity;
  const after = people.map((p) => {
    for (let n = i.round; n >= 1; n--) {
      const a = at(i, p, n);
      if (a?.at && Date.parse(a.at) > taught) return a;
    }
    return undefined;
  });
  const full = (item: LiveItem, a?: Answer) => {
    const g = a?.status === 'submitted' ? given(a) : null;
    return g === null ? null : g >= item.marks;
  };
  const out: Growth = {
    first: rate(people.map((p) => at(i, p, 1)), own),
    second: i.round > 1 ? rate(people.map((p) => at(i, p, 2)), own) : null,
    retaught: i.taught_at ? rate(after, own) : null,
    variant: variants.length ? rate(variants.flatMap((v) => people.map((p) => at(v, p, 1))), (a) => variants.find((v) => v.id === a.item)!.marks) : null,
    repeatOnly: [], understood: [], support: [],
  };
  for (const p of people) {
    const first = full(i, at(i, p, 1));
    let repeat: boolean | null = null;
    for (let n = 2; n <= i.round; n++) repeat = full(i, at(i, p, n)) ?? repeat;
    let fresh: boolean | null = null;
    for (const v of variants) fresh = full(v, at(v, p, 1)) ?? fresh;
    if (repeat && fresh === false) out.repeatOnly.push(p);
    if (first === false && fresh) out.understood.push(p);
    // The best evidence is a different question, then the latest repeat.
    if ((fresh ?? repeat ?? first) === false) out.support.push(p);
  }
  return out;
}

export type Unmarked = { item: string; user: string; attempt: number; marks: number; auto: true };
/** Handed-in answers the rules can mark that have no mark recorded yet. */
export function unmarked(items: LiveItem[], answers: Answer[], support: (block: string) => Support): Unmarked[] {
  const by = new Map(items.map((i) => [i.id, i]));
  return answers.flatMap((a) => {
    const i = by.get(a.item);
    if (!i || a.status !== 'submitted' || given(a) !== null) return [];
    const marks = ruleMark(i, a, support(i.block));
    return marks === null ? [] : [{ item: a.item, user: a.user, attempt: a.attempt, marks, auto: true as const }];
  });
}
export const percent = (n: number | null) => (n === null ? '–' : Math.round(n * 100) + '%');
