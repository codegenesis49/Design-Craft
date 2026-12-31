// Builds a paper from questions already in the bank. It never writes a
// question or changes a mark: when the bank cannot give what was asked for,
// it says what is missing.
import type { Brief } from '../lessons/api';
import { LEVELS, minutesFor } from '../lessons/questions';
import type { Item } from '../examprep/types';
import { count } from './words';

/** What the bank also knows about a question (see `facts` in paper_export). */
export type Fact = { v: number; section?: 'A' | 'B'; figure?: boolean; scene?: string; set?: string; part?: string };
export type Known = Brief & { fact?: Fact; used?: string; given?: boolean; /** A drawing task: it prints, but cannot be set online. */ paper?: boolean };

export const GROUPS = {
  tick: ['Tick boxes', ['choice', 'multi']], fill: ['Tables, matching and labels', ['match', 'categorise', 'table', 'label', 'hierarchy']],
  short: ['Short answers', ['short']], written: ['Written answers', ['written']], draw: ['Design and drawing', ['practical']],
} as const;
export type Group = keyof typeof GROUPS;
export const groupOf = (kind: string): Group => (Object.keys(GROUPS) as Group[]).find((g) => (GROUPS[g][1] as readonly string[]).includes(kind)) ?? 'short';

export type Rules = {
  marks?: number; questions?: number; minutes?: number;
  /** Shares of Foundation, Standard and Challenge questions. */
  mix: [number, number, number];
  /** How much of each type: 0 none, 1 some, 2 usual, 4 a lot. */
  types: Record<Group, number>;
  /** Marks for each chosen place, when the teacher sets them. */
  per?: Record<string, number>;
  /** Answers worth six marks or more. */
  extended?: number;
  sections: 'one' | 'ab';
  /** Leave out what this class has had, or what the teacher has used. */
  fresh: 'any' | 'class' | 'me';
};
export const RULES: Rules = { marks: 20, mix: [40, 40, 20], types: { tick: 2, fill: 2, short: 2, written: 2, draw: 0 }, sections: 'one', fresh: 'any' };
export type Plan = { sections: { title: string; letter?: string; list: Known[] }[]; notes: string[]; marks: number };

type Unit = { qs: Known[]; marks: number; minutes: number };
const BIG = 6;
const words = (t: string) => new Set(t.toLowerCase().match(/[a-z]{4,}/g) ?? []);
const seen = new Map<string, Set<string>>();
const wordsOf = (q: Brief) => { const k = q.id + q.prompt.length; let w = seen.get(k); if (!w) seen.set(k, w = words(q.prompt)); return w; };
/** Two versions of one question, by their family or by nearly the same words. */
export function alike(a: Brief, b: Brief): boolean {
  if (a.id === b.id || (a.copied_from && a.copied_from === b.id) || (b.copied_from && b.copied_from === a.id)) return true;
  if (a.family && a.family === b.family) return true;
  const x = wordsOf(a), y = wordsOf(b);
  if (x.size < 4 || y.size < 4) return a.prompt === b.prompt;
  let same = 0; for (const w of x) if (y.has(w)) same++;
  return same / (x.size + y.size - same) > 0.72;
}
const random = (seed: number) => { let a = (seed * 2654435761) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const level = (q: Brief) => Math.min(2, Math.max(0, q.difficulty - 1));

/** Parts of one question that share a scenario stay together. */
function unitsOf(pool: Known[]): Unit[] {
  const sets = new Map<string, Known[]>();
  for (const q of pool) { const k = q.fact?.set ?? q.id; sets.set(k, [...(sets.get(k) ?? []), q]); }
  return [...sets.values()].map((l) => {
    const qs = l.length > 1 ? [...l].sort((a, b) => (a.fact?.part ?? '').localeCompare(b.fact?.part ?? '')) : l;
    return { qs, marks: qs.reduce((n, q) => n + q.marks, 0), minutes: qs.reduce((n, q) => n + minutesFor(q), 0) };
  });
}

/** `inside` says whether a question belongs to a place, for marks set by topic. */
export function generate(pool: Known[], rules: Rules, o: { locked?: Known[]; seed?: number; avoid?: Set<string>; inside?: (q: Brief, place: string) => boolean; name?: (place: string) => string } = {}): Plan {
  const locked = o.locked ?? [], notes: string[] = [];
  const able = pool.filter((q) => rules.types[groupOf(q.kind)] > 0 && !locked.some((x) => alike(x, q)) && !o.avoid?.has(q.id));
  const open = able.filter((q) => rules.fresh === 'any' || (rules.fresh === 'class' ? !q.given : !q.used));
  if (open.length < able.length) notes.push(`${count(able.length - open.length, 'question')} left out because ${rules.fresh === 'class' ? 'this class has had them' : 'you have used them before'}.`);
  const per = Object.entries(rules.per ?? {}).filter(([, n]) => n > 0);
  const jobs: { place?: string; marks?: number; questions?: number; minutes?: number; extended?: number }[] = per.length && o.inside
    ? per.map(([place, marks]) => ({ place, marks: Math.max(0, marks - locked.filter((q) => o.inside!(q, place)).reduce((n, q) => n + q.marks, 0)) }))
    : [{ marks: rules.marks && Math.max(0, rules.marks - locked.reduce((n, q) => n + q.marks, 0)), questions: rules.questions && Math.max(0, rules.questions - locked.length), minutes: rules.minutes && Math.max(0, rules.minutes - locked.reduce((n, q) => n + minutesFor(q), 0)) }];
  const wantBig = rules.extended === undefined ? undefined : Math.max(0, rules.extended - locked.filter((q) => q.marks >= BIG).length);

  let best: { list: Known[]; cost: number; short: string[] } | undefined;
  const tries = open.length > 250 ? 40 : 70;
  for (let t = 0; t < tries; t++) {
    const r = random((o.seed ?? 1) * 1009 + t), list: Known[] = [], short: string[] = [];
    let miss = 0, big = wantBig;
    for (const job of jobs) {
      const mine = open.filter((q) => !job.place || o.inside!(q, job.place));
      const left = { marks: job.marks ?? Infinity, questions: job.questions ?? Infinity, minutes: job.minutes ?? Infinity };
      if (left.marks === Infinity && left.questions === Infinity && left.minutes === Infinity) left.questions = 10;
      const got = fill(mine, left, [...locked, ...list], rules, r, big, job.questions !== undefined && job.marks !== undefined);
      list.push(...got.list); big = big === undefined ? undefined : Math.max(0, big - got.list.filter((q) => q.marks >= BIG).length);
      const where = job.place ? ` for ${o.name?.(job.place) ?? 'this topic'}` : '';
      if (job.marks !== undefined && got.marks > 0) { miss += got.marks; short.push(`${count(got.marks, 'mark')} short${where}. The bank has no more suitable questions${job.place ? '' : ' that fit these choices'} without repeating one.`); }
      else if (job.marks === undefined && job.questions !== undefined && got.questions > 0) { miss += got.questions; short.push(`${count(got.questions, 'question')} short${where}. The bank has no more suitable questions without repeating one.`); }
      else if (job.marks !== undefined && job.questions !== undefined && got.questions > 0) { miss += got.questions * 0.5; short.push(`${count(got.questions, 'question')} fewer than you asked for, to keep the marks exact.`); }
    }
    if (big) { miss += big * 3; short.push(`${count(big, 'extended response')} missing. There are not enough answers worth ${BIG} marks or more in these topics.`); }
    const all = [...locked, ...list], cost = miss * 20 + spread(all, rules) + list.filter((q) => q.used).length * 0.2;
    if (!best || cost < best.cost) best = { list: all, cost, short };
    if (best.cost < 1.2 && t > 12) break;
  }
  const list = best?.list ?? locked;
  notes.push(...(best?.short ?? []));
  const total = list.reduce((n, q) => n + q.marks, 0), share = [0, 0, 0];
  list.forEach((q) => share[level(q)]++);
  const sum = rules.mix.reduce((a, b) => a + b, 0) || 1;
  if (list.length >= 5) LEVELS.forEach((l, i) => { const want = Math.round((rules.mix[i] / sum) * list.length); if (want - share[i] >= Math.max(2, list.length * 0.2)) notes.push(`Only ${share[i]} of about ${want} ${l} questions. There are not enough of them for these topics.`); });
  if (list.length && list.length === locked.length && !best?.short.length) notes.push('The locked questions already fill this paper.');
  return { sections: arrange(list, rules.sections), notes, marks: total };
}

export type Ask = { key: string; name: string; marks?: number; questions?: number; locked: Known[] };
/** A short question that stands alone, as in the first section of an exam. */
const quick = (q: Known) => q.marks <= 4 && !(q.fact?.scene ?? q.scenario) && !q.fact?.set && q.fact?.section !== 'B';
/** Fills each section to its own target: short questions first, then those set in a situation. `beside` is already on the paper elsewhere. */
export function generateSections(pool: Known[], rules: Rules, asks: Ask[], o: { beside?: Known[]; seed?: number; avoid?: Set<string> } = {}): { lists: Map<string, Known[]>; notes: string[]; marks: number } {
  const lists = new Map<string, Known[]>(), notes: string[] = [];
  let taken = [...(o.beside ?? []), ...asks.flatMap((a) => a.locked)], marks = 0;
  asks.forEach((a, i) => {
    const others = taken.filter((q) => !a.locked.includes(q)), free = pool.filter((q) => !others.some((x) => alike(x, q)));
    const last = i === asks.length - 1, mine: Rules = { ...rules, marks: a.marks, questions: a.questions, minutes: undefined, per: undefined, extended: last ? rules.extended : undefined, sections: 'one' };
    const fitting = asks.length > 1 ? free.filter((q) => (i === 0 ? quick(q) : !quick(q))) : free;
    const size = (p: Plan) => (a.marks ? p.marks : p.sections.reduce((n, s) => n + s.list.length, 0)), make = (from: Known[]) => generate(from, mine, { locked: a.locked, seed: (o.seed ?? 1) + i, avoid: o.avoid });
    let plan = make(fitting);
    if (fitting.length < free.length && (size(plan) < (a.marks ?? a.questions ?? 0) || plan.notes.length)) { const wider = make(free); if (size(wider) > size(plan) || (size(wider) === size(plan) && wider.notes.length < plan.notes.length)) plan = wider; }
    const list = plan.sections.flatMap((s) => s.list);
    lists.set(a.key, list); marks += plan.marks; taken = [...taken, ...list.filter((q) => !a.locked.includes(q))];
    notes.push(...plan.notes.map((n) => `${a.name}: ${n}`));
  });
  return { lists, notes, marks };
}

function fill(pool: Known[], want: { marks: number; questions: number; minutes: number }, before: Known[], rules: Rules, r: () => number, big: number | undefined, both: boolean) {
  const left = { ...want }, list: Known[] = [];
  let units = unitsOf(pool).map((u) => ({ u, luck: r() }));
  const levels = [0, 0, 0], kinds: Record<string, number> = {}, points = new Map<string, number>();
  for (const q of before) { levels[level(q)]++; kinds[groupOf(q.kind)] = (kinds[groupOf(q.kind)] ?? 0) + 1; points.set(q.spec || q.topic, (points.get(q.spec || q.topic) ?? 0) + 1); }
  const mix = rules.mix.reduce((a, b) => a + b, 0) || 1, types = Object.values(rules.types).reduce((a, b) => a + b, 0) || 1;
  const fits = (u: Unit, need?: boolean) => u.marks <= left.marks && u.qs.length <= left.questions && u.minutes <= left.minutes + 0.5
    && (!both || left.marks - u.marks >= left.questions - u.qs.length)
    && (big === undefined || (need ? u.qs.some((q) => q.marks >= BIG) && u.qs.filter((q) => q.marks >= BIG).length <= big : u.qs.every((q) => q.marks < BIG)));
  while (left.marks > 0 && left.questions > 0 && left.minutes > 0.25 && list.length < 60) {
    const need = !!big && units.some(({ u }) => fits(u, true));
    const n = before.length + list.length + 1, ideal = both ? left.marks / left.questions : 0;
    let at = -1, top = -Infinity;
    units.forEach(({ u, luck }, i) => {
      if (!fits(u, need)) return;
      const q = u.qs[0], g = groupOf(q.kind);
      let s = luck * 1.6 + ((rules.mix[level(q)] / mix) * n - levels[level(q)]) * 1.1 + ((rules.types[g] / types) * n - (kinds[g] ?? 0)) * 0.8 - (points.get(q.spec || q.topic) ?? 0) * 0.9 - (q.used ? 1.2 : 0);
      if (both) s -= Math.abs(u.marks / u.qs.length - ideal) * 0.8;
      if (s > top) { top = s; at = i; }
    });
    if (at < 0) break;
    const { u } = units[at];
    units = units.filter(({ u: x }) => x !== u && !x.qs.some((q) => u.qs.some((p) => alike(p, q))));
    for (const q of u.qs) { list.push(q); levels[level(q)]++; const g = groupOf(q.kind); kinds[g] = (kinds[g] ?? 0) + 1; points.set(q.spec || q.topic, (points.get(q.spec || q.topic) ?? 0) + 1); if (big !== undefined && q.marks >= BIG) big--; }
    left.marks -= u.marks; left.questions -= u.qs.length; left.minutes -= u.minutes;
  }
  // One swap can often close a gap of a few marks.
  if (left.marks > 0 && left.marks < Infinity) {
    outer: for (const q of list) for (const { u } of units) {
      const x = u.qs[0];
      if (u.qs.length === 1 && x.marks - q.marks === left.marks && (big === undefined || x.marks < BIG === q.marks < BIG) && !q.fact?.set && !list.some((y) => y !== q && alike(y, x))) { list[list.indexOf(q)] = x; left.marks = 0; break outer; }
    }
  }
  const fin = (n: number) => (n === Infinity ? 0 : Math.max(0, n));
  return { list, marks: fin(left.marks), questions: fin(left.questions) };
}
/** How far a set is from the mix that was asked for. */
function spread(list: Known[], rules: Rules): number {
  if (!list.length) return 50;
  const levels = [0, 0, 0], kinds: Record<string, number> = {}, points = new Map<string, number>();
  for (const q of list) { levels[level(q)]++; const g = groupOf(q.kind); kinds[g] = (kinds[g] ?? 0) + 1; points.set(q.spec, (points.get(q.spec) ?? 0) + 1); }
  const mix = rules.mix.reduce((a, b) => a + b, 0) || 1, types = Object.values(rules.types).reduce((a, b) => a + b, 0) || 1;
  return levels.reduce((n, l, i) => n + Math.abs(l / list.length - rules.mix[i] / mix), 0) * 3
    + (Object.keys(GROUPS) as Group[]).reduce((n, g) => n + Math.abs((kinds[g] ?? 0) / list.length - rules.types[g] / types), 0) * 1.5
    + Math.max(...points.values()) / list.length;
}

/** Recall first, then questions set in a situation, then extended answers. Parts and scenarios stay together. */
export function arrange(list: Known[], how: Rules['sections']): Plan['sections'] {
  const rank = (qs: Known[]) => (qs.some((q) => q.marks >= BIG) && qs.length === 1 ? 3 : qs.some((q) => q.fact?.scene ?? q.scenario) || qs.length > 1 ? 2 : 1);
  const groups = unitsOf(list).map((u) => ({ qs: u.qs, rank: rank(u.qs), scene: u.qs[0].fact?.scene, hard: Math.max(...u.qs.map((q) => q.difficulty)), marks: u.marks }));
  // Questions on one scenario sit side by side, at the place of the easiest.
  const scenes = new Map<string, number>();
  for (const g of groups) if (g.scene) scenes.set(g.scene, Math.min(scenes.get(g.scene) ?? 9, g.hard));
  const by = (a: (typeof groups)[number], b: (typeof groups)[number]) => {
    const sa = a.scene ? 2 : a.rank, sb = b.scene ? 2 : b.rank;
    return sa - sb || (a.scene !== b.scene && a.scene && b.scene ? (scenes.get(a.scene)! - scenes.get(b.scene)!) || a.scene.localeCompare(b.scene) : 0) || a.rank - b.rank || a.hard - b.hard || a.marks - b.marks;
  };
  groups.sort(by);
  const flat = (l: typeof groups) => l.flatMap((g) => g.qs);
  if (how === 'ab') {
    const a = groups.filter((g) => g.rank === 1 && g.marks <= 4), b = groups.filter((g) => !a.includes(g));
    if (a.length && b.length) return [{ title: '', letter: 'A', list: flat(a) }, { title: '', letter: 'B', list: flat(b) }];
  }
  return [{ title: '', list: flat(groups) }];
}

const plainText = (t: string) => ' ' + t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
/** Places where one question's wording gives the answer to another. */
export function clues(list: { id: string; item?: Item }[]): { teller: string; answer: string; word: string }[] {
  const out: { teller: string; answer: string; word: string }[] = [];
  const said = list.map(({ item: i }) => (i ? plainText([i.prompt, ...(i.kind === 'table' ? i.rows.flat().flatMap((c) => ('given' in c ? [c.given] : [])) : []), ...(i.kind === 'match' ? [] : [])].join(' ')) : ' '));
  list.forEach(({ id, item: i }, n) => {
    if (!i) return;
    const answers = i.kind === 'short' && i.accept.length <= (i.answers ?? 1) ? i.accept.flatMap((a) => a.slice(0, 1)) : i.kind === 'choice' && i.options[i.answer] ? [i.options[i.answer]] : [];
    for (const word of answers) {
      const w = plainText(word);
      if (w.trim().length < 5 || w.trim().split(' ').length > 5 || said[n].includes(w)) continue;
      list.forEach((x, m) => { if (m !== n && said[m].includes(w) && !out.some((y) => y.teller === x.id && y.answer === id)) out.push({ teller: x.id, answer: id, word }); });
    }
  });
  return out;
}
/** The closest other questions on the same point, best first. */
export function similar(q: Known, pool: Known[], used: Known[]): Known[] {
  const far = (x: Known) => (x.spec === q.spec ? 0 : 8) + (x.subtopic === q.subtopic ? 0 : 3) + (x.kind === q.kind ? 0 : 2) + Math.abs(x.marks - q.marks) * 3 + Math.abs(x.difficulty - q.difficulty) + (x.given ? 4 : 0) + (x.fact?.set ? 2 : 0);
  return pool.filter((x) => x.id !== q.id && x.unit === q.unit && x.topic === q.topic && !used.some((y) => y.id === x.id || (y.id !== q.id && alike(y, x)))).map((x) => [far(x), x] as const).sort((a, b) => a[0] - b[0] || a[1].id.localeCompare(b[1].id)).map(([, x]) => x);
}
