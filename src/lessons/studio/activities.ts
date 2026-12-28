// The activities a slide can become, and the rules for moving questions
// between a slide, an activity and the workbook.
import { blank, newText, para, paraText, uid, type Canvas, type Obj } from '../canvas/doc';
import { fromCanvas, fromLines } from '../canvas/extract';
import { DEFAULT_STAGES, draftToQuestion, type Ask, type Block, type Content, type Draft, type Task } from '../model';
import { blockFrom, SLIDES } from '../canvas/templates';

export type Activity = {
  id: string; name: string; note: string; type: string; minutes: number;
  /** What pupils answer with. */
  use: 'questions' | 'board' | 'talk' | 'tasks' | 'cards' | 'show';
  /** Offered when a slide is turned into an activity. */
  convert?: boolean;
  /** The layout a new one starts from. */
  tpl?: string;
};
export const ACTIVITIES: Activity[] = [
  { id: 'do_now', name: 'Digital Do Now', note: 'Pupils answer on their own device as they settle.', type: 'do_now', minutes: 5, use: 'questions', convert: true },
  { id: 'whiteboard', name: 'Digital Whiteboard', note: 'Every pupil writes. You see every board at once.', type: 'whiteboard', minutes: 3, use: 'board', convert: true, tpl: 'whiteboard' },
  { id: 'diagnostic', name: 'Diagnostic questions', note: 'Find out who has the misconception.', type: 'diagnostic', minutes: 3, use: 'questions', convert: true },
  { id: 'think_pair_share', name: 'Think, Pair, Share', note: 'Three timed stages on the board.', type: 'think_pair_share', minutes: 2.5, use: 'talk', convert: true, tpl: 'tps' },
  { id: 'discussion', name: 'Group discussion', note: 'A question and time to talk.', type: 'discussion', minutes: 5, use: 'talk', convert: true, tpl: 'group' },
  { id: 'poll', name: 'Poll', note: 'Quick opinions. No right answer, no marks.', type: 'poll', minutes: 2, use: 'questions' },
  { id: 'quiz', name: 'Quiz', note: 'A longer set of marked questions.', type: 'quiz', minutes: 8, use: 'questions', convert: true },
  { id: 'workbook', name: 'Workbook activity', note: 'Tasks in each pupil’s own workbook, saved as they work.', type: 'workbook', minutes: 10, use: 'questions', convert: true },
  { id: 'independent', name: 'Timed independent task', note: 'On their own, with a clock.', type: 'independent', minutes: 10, use: 'questions', convert: true },
  { id: 'simulation', name: 'Practical or simulation', note: 'The exact challenge from any Craft or lab.', type: 'practical', minutes: 10, use: 'tasks' },
  { id: 'exam', name: 'Exam question', note: 'From the question bank, or your own.', type: 'exam_question', minutes: 6, use: 'questions', convert: true },
  { id: 'flashcards', name: 'Flashcards', note: 'Pupils turn cards over and test themselves.', type: 'flashcards', minutes: 4, use: 'cards' },
  { id: 'exit', name: 'Exit ticket', note: 'What did they learn today?', type: 'exit_ticket', minutes: 4, use: 'questions', convert: true },
  { id: 'plenary', name: 'Plenary', note: 'Check the objectives and bring the lesson together.', type: 'plenary', minutes: 5, use: 'questions', convert: true },
  { id: 'homework', name: 'Homework', note: 'Tell the class what to do next.', type: 'homework', minutes: 1, use: 'show', tpl: 'homework' },
];
const OTHER: Record<string, string> = { retrieval: 'do_now', hinge: 'diagnostic', guided: 'independent', practical: 'simulation', simulation: 'simulation', turn_talk: 'discussion', prediction: 'diagnostic', self_assessment: 'poll' };
export const activityOf = (type: string) => ACTIVITIES.find((a) => a.type === type) ?? ACTIVITIES.find((a) => a.id === OTHER[type]);
/** Shows something, with nothing for pupils to send. */
export const isPlain = (b: Pick<Block, 'type' | 'tasks'>) => !b.tasks.length && ['slide', 'title', 'objectives', 'criteria', 'modelling', 'keywords', 'starter_review', 'model_review'].includes(b.type);

/** What to ask on whiteboards from this slide: chosen by the teacher, or found on it. */
export function asksOn(b: Pick<Block, 'type' | 'content' | 'notes'>): Ask[] {
  if (b.notes.asks?.length) return b.notes.asks;
  if (b.type !== 'whiteboard') return [];
  if (b.content.question) return [{ q: b.content.question, a: b.notes.model ?? '' }];
  return b.content.canvas ? questionsIn(b as Block).map(toAsk) : [];
}
export const answerOf = (d: Draft): string =>
  d.type === 'choice' ? d.options[d.right[0]] ?? '' : d.type === 'truefalse' ? (d.right[0] === 1 ? 'False' : 'True') + (d.why ? `. ${d.why}` : '')
    : d.type === 'multi' ? d.right.map((i) => d.options[i]).filter(Boolean).join(', ') : d.type === 'short' ? d.accept.split('\n').map((l) => l.split('/')[0].trim()).filter(Boolean).join(', ')
    : d.type === 'table' ? d.rows.flatMap((r) => r.filter((c) => c.startsWith('=')).map((c) => c.slice(1))).join(', ') : d.type === 'written' ? d.model : '';
export const toAsk = (f: { draft: Draft; st?: number }): Ask => ({ q: f.draft.prompt, a: answerOf(f.draft), ...(f.st ? { st: f.st } : {}) });
export function questionsIn(b: Pick<Block, 'content' | 'notes'>) {
  const found = b.content.canvas ? fromCanvas(b.content.canvas) : [];
  return found.length || !b.notes.words ? found : fromLines(b.notes.words.split('\n'));
}
export const ownTask = (d: Draft): Task => ({ kind: 'own', q: draftToQuestion(d) });

/** The same slide with its activity taken off. */
export function plain(b: Block): Block {
  const { stages: _s, cards: _c, ...content } = b.content;
  const { hold: _h, autostart: _a, autolock: _l, answers: _n, ...settings } = b.settings;
  return { ...b, type: 'slide', tasks: [], content, settings, notes: { ...b.notes, asks: undefined } };
}
export function become(b: Block, a: Activity, more: { tasks?: Task[]; asks?: Ask[]; minutes?: number; hold?: boolean; autostart?: boolean; question?: string }): Block {
  const x = plain(b);
  const work = !!more.tasks?.length;
  return {
    ...x, type: a.type, tasks: more.tasks ?? [], minutes: more.minutes ?? b.minutes,
    notes: { ...x.notes, asks: more.asks?.length ? more.asks : undefined },
    content: a.type === 'think_pair_share' ? { ...x.content, stages: DEFAULT_STAGES.map((s) => ({ ...s })) } : x.content,
    settings: { ...x.settings, ...(work && more.hold ? { hold: true } : {}), ...(more.autostart ? { autostart: true } : {}), ...(a.type === 'workbook' ? { support: 'full' as const } : {}) },
  };
}
export function newActivity(a: Activity): Block {
  const t = SLIDES.find((s) => s.id === a.tpl);
  if (t) return { ...blockFrom(t), type: a.type, title: a.name, minutes: a.minutes };
  return become({ id: crypto.randomUUID(), type: 'slide', title: a.name.replace(/^Digital /, ''), instructions: '', minutes: a.minutes, content: { canvas: heading(a.name.replace(/^Digital /, '')), ...(a.use === 'cards' ? { cards: [{ front: '', back: '' }, { front: '', back: '' }] } : {}) }, tasks: [], notes: {}, settings: {} }, a, { autostart: a.type === 'do_now' });
}
const top = (words: string): Obj => ({ id: uid(), k: 'shape', x: 48, y: 44, w: 1184, h: 68, role: 'title', an: 'm', pad: [0, 0, 0, 0], p: [para(words, { s: 32, b: 1, c: '@text', f: '@head' })] });
const heading = (words: string): Canvas => blank([top(words), newText(48, 130, '', { s: 24 }, { w: 1184, h: 90, hint: 'What should pupils do?' })]);

/** Writes an activity's questions on its slide, with each answer on its own click. */
export function writeQuestions(b: Block, titles: string[]): Canvas {
  const n = Math.min(8, titles.length), o: Obj[] = [top(b.title)];
  // A question may open with a scenario. The board needs both: the scenario in
  // plain words, then what is being asked in bold. The size is the largest
  // that fits them all.
  const asks = titles.slice(0, n).map((q, i) => { const t = b.tasks[i]; return (t?.kind === 'own' ? t.q.prompt : q).split(/\n+/).map((x) => x.trim()).filter(Boolean); });
  const tall = (words: string[], w: number, s: number) => words.reduce((h, x) => h + Math.ceil((x.length + 4) / (w / (s * 0.6))) * s * 1.45, 26);
  const wide = (i: number) => (b.type !== 'poll' && b.tasks[i]?.kind === 'own' ? 700 : 1184);
  const s = [24, 22, 20, 18, 16, 14].find((x) => asks.reduce((h, q, i) => h + tall(q, wide(i), x), 0) <= 556) ?? 13;
  const heights = asks.map((q, i) => tall(q, wide(i), s)), spare = Math.max(0, Math.min(28, (556 - heights.reduce((x, y) => x + y, 0)) / Math.max(1, n)));
  let next = 136;
  asks.forEach((q, i) => {
    const t = b.tasks[i], y = next, step = heights[i] + spare;
    next += step;
    const a = b.type !== 'poll' && t?.kind === 'own' ? answerOf((t.q as { draft?: Draft }).draft ?? ({ type: 'match' } as Draft)) : '';
    o.push({ id: uid(), k: 'shape', x: 48, y, w: a ? 700 : 1184, h: step - 10, an: 'm', p: q.map((x, k) => para(`${k ? '' : `${i + 1}.  `}${x.slice(0, 600)}`, { s, c: '@text', ...(q.length > 1 && k === q.length - 1 ? { b: 1 as const } : {}) })) });
    if (a && a.length < 240) o.push({ id: uid(), k: 'shape', x: 764, y: y + 4, w: 468, h: step - 18, an: 'm', geom: 'roundRect', rad: 0.14, fill: '@good', st: i + 1, p: [para(a, { s: a.length > 60 ? 14 : 18, b: 1, c: '@bg' })] });
  });
  // Answers keep their order even where a question has none.
  const steps = [...new Set(o.flatMap((x) => (x.st ? [x.st] : [])))].sort((x, y) => x - y);
  return blank(o.map((x) => (x.st ? { ...x, st: steps.indexOf(x.st) + 1 } : x)));
}

/** An activity made of boxes and lists, laid out as a slide that can be edited. */
export function toSlide(b: Block): Canvas {
  const c = b.content;
  if (c.canvas) return c.canvas;
  if (c.slide) {
    const h = Math.round((1280 * c.slide.height) / c.slide.width);
    return { ...blank([], { c: '#ffffff', img: c.slide.path }), h, bare: 1 };
  }
  const o: Obj[] = [top(b.title)];
  let y = 132;
  const side = !!(c.image || c.art) && !(c.steps?.length || c.table);
  const w = side ? 640 : 1184;
  const box = (lines: string[], look: { s?: number; b?: 1; c?: string } = {}, more: Partial<Extract<Obj, { k: 'shape' }>> = {}, bu?: string) => {
    if (!lines.length) return;
    const s = look.s ?? 20;
    const h = lines.reduce((n, l) => n + Math.max(1, Math.ceil((l.length * s * 0.72) / (w - 60))) * s * 1.62 + (bu ? 8 : 0), 16);
    o.push({ id: uid(), k: 'shape', x: 48, y, w, h: Math.round(h), p: lines.map((l) => para(l, { s, c: '@text', ...look }, bu ? { bu, in: 32, hg: -32, sa: 6 } : { sa: 4 })), ...more });
    y += Math.round(h) + 14;
  };
  if (b.instructions) box([b.instructions], { s: 18, c: '@soft' });
  if (c.question) box([c.question], { s: 26, b: 1 }, { geom: 'roundRect', rad: 0.08, fill: '@panel', pad: [24, 16, 24, 16], an: 'm' });
  if (c.text) box(c.text.split(/\n+/).filter(Boolean));
  if (c.items?.length) box(c.items, { s: 22 }, {}, '•');
  (c.steps ?? []).forEach((s, i) => {
    box([`${i + 1}.  ${s.text}`], { s: 20 }, { st: i + 1 });
    if (s.code) { const h = s.code.split('\n').length * 26 + 32; o.push({ id: uid(), k: 'code', x: 88, y, w: w - 40, h, s: 14, code: s.code, st: i + 1 }); y += h + 14; }
  });
  if (c.code) { const h = Math.max(80, c.code.split('\n').length * 28 + 34); o.push({ id: uid(), k: 'code', x: 48, y, w, h, s: 15, code: c.code }); y += h + 14; }
  if (c.table) {
    const heads = c.table.head.some(Boolean) ? [c.table.head] : [];
    const rows = [...heads, ...c.table.rows], n = Math.max(1, ...rows.map((r) => r.length));
    o.push({ id: uid(), k: 'table', x: 48, y, w, h: rows.length * 44, cols: Array(n).fill(w / n), rows: rows.map(() => 44),
      cells: rows.map((r, i) => Array.from({ length: n }, (_, k) => ({ p: [para(r[k] ?? '', { s: 16, c: heads.length && !i ? '@on' : '@text', ...(heads.length && !i ? { b: 1 as const } : {}) })], fill: heads.length && !i ? '@accent' : '@bg', an: 'm' as const }))) });
    y += rows.length * 44 + 14;
  }
  if (c.criteria?.length) box(['Success criteria', ...c.criteria.map((x) => '✓ ' + x)], { s: 20 }, { geom: 'roundRect', rad: 0.05, fill: '@panel', pad: [24, 16, 24, 16] });
  const place = side ? { x: 712, y: 140, w: 520, h: 480 } : { x: 340, y, w: 600, h: Math.max(180, 690 - y) };
  if (c.image && !/^(https?:|\/|\.)/.test(c.image)) o.push({ id: uid(), k: 'image', src: c.image.replace(/^lesson:/, ''), alt: c.alt, ...place });
  else if (c.art) o.push({ id: uid(), k: 'art', art: c.art, ...place });
  // Too much for one slide: everything is drawn smaller rather than lost.
  const low = Math.max(...o.map((x) => x.y + x.h));
  if (low <= 700) return blank(o);
  const k = 570 / (low - 130);
  return blank(o.map((x): Obj => {
    if (x.k === 'shape' && x.role === 'title') return x;
    const y = 130 + (x.y - 130) * k, h = x.h * k;
    if (x.k === 'shape') return { ...x, y, h, p: x.p?.map((p) => ({ ...p, sa: 2, r: p.r.map((r) => ({ ...r, s: Math.max(10, Math.floor((r.s ?? 18) * Math.max(k, 0.55))) })) })) };
    if (x.k === 'code') return { ...x, y, h, s: Math.max(9, Math.floor(x.s * k)) };
    if (x.k === 'table') return { ...x, y, h, rows: x.rows.map((r) => r * k) };
    return { ...x, y, h };
  }));
}
/** Everything is on the slide now, so the old boxes are not kept as well. */
export const asSlide = (b: Block): Content => { const { stages, criteria, links, cards } = b.content; return JSON.parse(JSON.stringify({ stages, criteria: b.type === 'workbook' || b.type === 'peer_assessment' ? criteria : undefined, links, cards, canvas: toSlide(b) })) as Content; };
export const wordsOn = (c?: Canvas) => (c?.o ?? []).flatMap((o) => (o.k === 'shape' ? (o.p ?? []).map(paraText) : [])).filter((t) => t.trim());

// ----------------------------------------------------------------- workbook
export const isWork = (b: Pick<Block, 'type'>) => b.type === 'workbook';
/** Tasks on a slide: they reach pupils when the teacher releases them there. */
export const isLinked = (b: Block) => isWork(b) && !!b.content.canvas && !b.content.canvas.tpl?.startsWith('workbook');
/** Puts a workbook section on another slide, or back on its own when `to` is empty. */
export function linkWork(list: Block[], from: string, to: string): Block[] {
  const section = list.find((b) => b.id === from);
  const slide = list.find((b) => b.id === to);
  if (!section || section === slide) return list;
  const linked = isLinked(section);
  const i = list.findIndex((b) => b.id === from);
  const rest = linked ? list.map((b) => (b.id === from ? plain(b) : b)) : list.filter((b) => b.id !== from);
  if (slide) return rest.map((b) => (b.id === to ? { ...b, type: 'workbook', tasks: [...(isWork(b) ? b.tasks : []), ...section.tasks], minutes: Math.max(b.minutes, linked ? 0 : section.minutes), settings: { ...b.settings, hold: true, support: section.settings.support }, notes: { ...b.notes, model: b.notes.model ?? section.notes.model } } : b));
  if (!linked) return list;
  return [...rest.slice(0, i + 1), newWork(section.tasks), ...rest.slice(i + 1)];
}
export const newWork = (tasks: Task[] = [], title = 'Workbook'): Block => ({ id: crypto.randomUUID(), type: 'workbook', title, instructions: '', minutes: 10, content: { canvas: { ...heading(title), tpl: 'workbook' } }, tasks, notes: {}, settings: { support: 'full' } });
