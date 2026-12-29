// Finding questions, building a set automatically and reading an uploaded
// list. Pure rules: nothing here talks to a server or to an AI.
import type { Bank, Brief } from './api';
import { draftProblem, draftToQuestion, emptyDraft, type Draft, type OwnQuestion, type OwnType } from './model';

/** Where a question sits: `u|unit`, `t|topic`, `s|unit|code` or `b|subtopic`. */
export type Filters = {
  places: string[]; kinds: string[]; difficulty: string[]; command: string; marks: string; minutes: string; objective: string; find: string;
  /** Only the paper builder has these: it knows more about each question. */
  more?: { section?: '' | 'A' | 'B'; scene?: '' | 'yes' | 'no'; figure?: '' | 'yes' | 'no'; use?: '' | 'new' | 'used' | 'class' };
};
export const NO_FILTERS: Filters = { places: [], kinds: [], difficulty: [], command: '', marks: '', minutes: '', objective: '', find: '' };
export const placeKey = { unit: (id: string) => 'u|' + id, topic: (id: string) => 't|' + id, spec: (unit: string, code: string) => `s|${unit}|${code}`, subtopic: (id: string) => 'b|' + id };
export type Where = { unit?: string | null; topics?: string[]; specs?: string[]; subtopics?: string[] };
/** The narrowest places that were asked for. With the bank to hand, points
 *  chosen beside a subtopic of another point are kept as well. */
export const placesFrom = (w: Where, bank?: Bank): string[] => {
  if (!w.subtopics?.length || !bank || !w.unit) return narrowest(w);
  const subs = w.subtopics.map(placeKey.subtopic), inside = aboutPlaces(subs, bank).specs;
  return [...subs, ...(w.specs ?? []).filter((c) => !inside.includes(c)).map((c) => placeKey.spec(w.unit!, c))];
};
const narrowest = (w: Where): string[] => w.subtopics?.length ? w.subtopics.map(placeKey.subtopic) : w.specs?.length && w.unit ? w.specs.map((c) => placeKey.spec(w.unit!, c)) : w.topics?.length ? w.topics.map(placeKey.topic) : w.unit ? [placeKey.unit(w.unit)] : [];
export function isIn(q: Pick<Brief, 'unit' | 'topic' | 'spec' | 'subtopic'>, place: string): boolean {
  const [k, a, code] = place.split('|');
  return k === 'u' ? q.unit === a : k === 't' ? q.topic === a : k === 's' ? q.unit === a && q.spec === code : q.subtopic === a;
}
/** The unit the chosen places share, or the first one's. */
export function unitOf(places: string[], bank?: Bank): string {
  const [k, a] = (places[0] ?? '').split('|');
  const topic = k === 't' ? a : k === 'b' ? bank?.subtopics.find((x) => x.id === a)?.topic : undefined;
  return k === 'u' || k === 's' ? a : bank?.topics.find((t) => t.id === topic)?.unit ?? '';
}
export const placeName = (place: string, bank: Bank): string => {
  const [k, a, code] = place.split('|');
  if (k === 'u') { const u = bank.units.find((x) => x.id === a); return u ? `${u.code} ${u.title}` : ''; }
  if (k === 't') return bank.topics.find((x) => x.id === a)?.title ?? '';
  if (k === 's') return `${code} ${bank.specs.find((x) => x.unit === a && x.code === code)?.title ?? ''}`.trim();
  return bank.subtopics.find((x) => x.id === a)?.title ?? '';
};
/** What a set of questions covers, in the form a lesson or assessment keeps. */
export function covers(list: Pick<Brief, 'unit' | 'topic' | 'spec' | 'subtopic'>[]) {
  const unit = list.find((q) => q.unit)?.unit, uniq = (l: string[]) => [...new Set(l.filter(Boolean))].slice(0, 20);
  return { unit, specs: uniq(list.filter((q) => q.unit === unit).map((q) => q.spec)), topics: uniq(list.map((q) => q.topic)), subtopics: uniq(list.map((q) => q.subtopic)) };
}
export const LEVELS = ['Foundation', 'Standard', 'Challenge'];

/** About how long a question takes. Exam papers allow a little over a minute a
 *  mark; choosing is quicker than writing. */
export function minutesFor(q: Pick<Brief, 'kind' | 'marks'> & { scenario?: boolean }): number {
  const rate = q.kind === 'choice' ? 0.75 : q.kind === 'written' || q.kind === 'extended' ? 1.3 : ['match', 'multi', 'categorise', 'label', 'table'].includes(q.kind) ? 0.5 : 0.9;
  return Math.max(0.5, Math.round((q.marks * rate + (q.scenario ? 0.5 : 0)) * 2) / 2);
}
export const minutesOf = (list: Parameters<typeof minutesFor>[0][]) => Math.round(list.reduce((n, q) => n + minutesFor(q), 0) * 2) / 2;

/** Section, scenario, diagram and past use, for questions that carry those facts. */
function fits(q: Brief & { fact?: { section?: string; figure?: boolean; scene?: string }; used?: string; given?: boolean }, m: Filters['more']): boolean {
  if (!m) return true;
  const is = (want: string | undefined, has: boolean) => !want || (want === 'yes') === has;
  return (!m.section || q.fact?.section === m.section) && is(m.scene, !!q.fact?.scene || q.scenario) && is(m.figure, !!q.fact?.figure)
    && (!m.use || (m.use === 'new' ? !q.used : m.use === 'used' ? !!q.used : !q.given));
}
export function matches(q: Brief, f: Filters): boolean {
  const words = f.find.trim().toLowerCase();
  const m = minutesFor(q);
  return (!f.places.length || f.places.some((p) => isIn(q, p))) && (!f.kinds.length || f.kinds.includes(q.kind))
    && (!f.difficulty.length || f.difficulty.includes(String(q.difficulty))) && (!f.command || q.command === f.command)
    && (!f.marks || (f.marks === '6' ? q.marks >= 6 : f.marks === '3' ? q.marks >= 3 && q.marks <= 5 : q.marks === Number(f.marks)))
    && (!f.minutes || (f.minutes === '1' ? m <= 1 : f.minutes === '3' ? m > 1 && m <= 3 : m > 3))
    && (!f.objective || q.family === f.objective) && fits(q, f.more)
    && (!words || `${q.prompt} ${q.spec} ${q.label} ${q.command ?? ''}`.toLowerCase().includes(words));
}

export type Recipe = { by: 'questions' | 'marks' | 'minutes'; amount: number; mix: 'even' | 'easier' | 'harder' };
const MIX: Record<Recipe['mix'], number[]> = { even: [0.4, 0.4, 0.2], easier: [0.6, 0.35, 0.05], harder: [0.15, 0.45, 0.4] };
/** Chooses questions already in the bank: every topic covered in turn, the mix
 *  of difficulty asked for, never two versions of one question, and those the
 *  class has not seen first. The same seed gives the same set. */
export function assemble(pool: Brief[], r: Recipe, seed = 1): Brief[] {
  const size = (q: Brief) => (r.by === 'questions' ? 1 : r.by === 'marks' ? q.marks : minutesFor(q));
  const dice = (id: string) => { let h = seed * 2654435761; for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return ((h ^ (h >>> 15)) >>> 0) / 2 ** 32; };
  const left = [...new Map(pool.map((q) => [q.id, q])).values()].sort((a, b) => Number(!!a.asked_at) - Number(!!b.asked_at) || dice(a.id) - dice(b.id));
  const out: Brief[] = [];
  const share = MIX[r.mix], levels = [0, 0, 0], topics = new Map<string, number>(), kinds = new Map<string, number>();
  const families = new Set<string>();
  let total = 0;
  while (total < r.amount && left.length && out.length < 60) {
    let best = -1, score = -Infinity;
    left.forEach((q, i) => {
      if (total + size(q) > r.amount + (r.by === 'minutes' ? 0.5 : 0)) return;
      if (q.family && families.has(q.family)) return;
      const d = Math.min(2, Math.max(0, q.difficulty - 1));
      const want = share[d] * (out.length + 1) - levels[d];
      const s = want * 2 - (topics.get(q.spec || q.topic) ?? 0) * 1.5 - (kinds.get(q.kind) ?? 0) * 0.35 - (q.asked_at ? 3 : 0) - i / 10_000;
      if (s > score) { score = s; best = i; }
    });
    if (best < 0) break;
    const [q] = left.splice(best, 1);
    out.push(q);
    total += size(q);
    levels[Math.min(2, Math.max(0, q.difficulty - 1))]++;
    topics.set(q.spec || q.topic, (topics.get(q.spec || q.topic) ?? 0) + 1);
    kinds.set(q.kind, (kinds.get(q.kind) ?? 0) + 1);
    if (q.family) families.add(q.family);
  }
  return out.sort((a, b) => a.difficulty - b.difficulty);
}

// ----------------------------------------------------------------- uploading
/** Rows of a CSV file, or of cells pasted from a spreadsheet. */
export function readRows(text: string): string[][] {
  const tab = text.split('\n')[0].includes('\t');
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  const t = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) { if (c === '"' && t[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c; }
    else if (c === '"' && !cell) quoted = true;
    else if (c === (tab ? '\t' : ',')) { row.push(cell.trim()); cell = ''; }
    else if (c === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  row.push(cell.trim());
  rows.push(row);
  return rows.filter((r) => r.some(Boolean));
}
export const UPLOAD_HEAD = ['Type', 'Question', 'Marks', 'Correct answer', 'Wrong answer 1', 'Wrong answer 2', 'Wrong answer 3', 'Explanation'];
export const UPLOAD_SAMPLE = [UPLOAD_HEAD,
  ['choice', 'Which node is joined directly to the central idea?', '1', 'Main node', 'Sub-node', 'Branch', 'Image', 'Main nodes join to the central idea.'],
  ['true', 'A mind map shows the order of steps.', '1', 'False', '', '', '', 'A flowchart shows steps in order.'],
  ['short', 'Name one component of a mind map.', '1', 'Central idea / Main node / Sub-node / Branch', '', '', '', ''],
  ['written', 'Explain one advantage of using a mind map.', '2', 'Ideas can be added at any time, so nobody has to start again.', '', '', '', ''],
].map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\n');
const TYPE: [RegExp, OwnType][] = [[/^(multiple.?choice|choice|mcq?)$/i, 'choice'], [/^(true|true.?(or|\/)?.?false|tf)$/i, 'truefalse'], [/^short/i, 'short'], [/^(written|long|explain|extended)/i, 'written']];
/** Each row becomes a question, or says what is wrong with it. */
export function readQuestions(text: string, at: { course?: string; unit?: string; topic?: string; spec?: string } = {}): { row: number; q?: OwnQuestion; problem?: string; prompt: string }[] {
  const rows = readRows(text);
  const first = rows[0]?.map((c) => c.toLowerCase()) ?? [];
  const headed = first.includes('question') || first.includes('type');
  return rows.slice(headed ? 1 : 0).slice(0, 200).map((r, i) => {
    const row = i + (headed ? 2 : 1);
    const [kind = '', prompt = '', marks = '', right = '', ...rest] = r;
    const type = TYPE.find(([re]) => re.test(kind.trim()))?.[1];
    if (!type) return { row, prompt, problem: `“${kind || 'Empty'}” is not a type. Use choice, true, short or written.` };
    const wrong = rest.slice(0, 3).filter(Boolean), why = rest[3] ?? '';
    const d: Draft = { ...emptyDraft(type), prompt, marks: Number(marks) || 1, why };
    if (type === 'choice') {
      const options = [right, ...wrong].filter(Boolean).sort((a, b) => a.localeCompare(b));
      Object.assign(d, { options, right: [options.indexOf(right)] });
      if (!right) return { row, prompt, problem: 'Add the correct answer.' };
    }
    if (type === 'truefalse') { if (!/^(true|false)$/i.test(right)) return { row, prompt, problem: 'The correct answer must be True or False.' }; d.right = [/^false$/i.test(right) ? 1 : 0]; }
    if (type === 'short') d.accept = right.split(/;|\n/).join('\n');
    if (type === 'written') { d.model = right; d.points = right; if (!right) return { row, prompt, problem: 'Add a model answer.' }; }
    const problem = draftProblem(d);
    return problem ? { row, prompt, problem } : { row, prompt, q: draftToQuestion(d, at) };
  });
}

// ------------------------------------------------- what a lesson is about
export type AboutPlaces = { unit: string | null; course: string | null; specs: string[]; topics: string[]; subtopics: string[] };
/** The unit, specification points, topics and subtopics behind some chosen places. */
export function aboutPlaces(places: string[], bank: Bank): AboutPlaces {
  const unit = unitOf(places, bank) || null, specs: string[] = [], topics: string[] = [], subtopics: string[] = [];
  for (const p of places) {
    const [k, a, code] = p.split('|');
    if (k === 's') { specs.push(code); topics.push(bank.specs.find((s) => s.unit === a && s.code === code)?.topic ?? ''); }
    if (k === 't') { topics.push(a); specs.push(...bank.specs.filter((s) => s.topic === a).map((s) => s.code)); }
    if (k === 'b') {
      const sub = bank.subtopics.find((s) => s.id === a);
      if (!sub) continue;
      subtopics.push(a);
      topics.push(sub.topic);
      // Its specification point: the one its questions carry, or the topic's only one.
      const inTopic = bank.specs.filter((s) => s.topic === sub.topic), used = bank.questions.filter((q) => q.subtopic === a && q.spec).map((q) => q.spec);
      specs.push(...(used.length ? used : inTopic.length === 1 ? [inTopic[0].code] : inTopic.filter((s) => s.code === sub.code || s.code.startsWith(sub.code + '.')).map((s) => s.code)));
    }
  }
  const uniq = (l: string[]) => [...new Set(l.filter(Boolean))].slice(0, 40);
  return { unit, course: bank.units.find((u) => u.id === unit)?.course ?? null, specs: uniq(specs), topics: uniq(topics), subtopics: uniq(subtopics) };
}
