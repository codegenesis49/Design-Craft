// The paper a teacher is building. It is saved as an ordinary assessment, one
// activity for each section, so it can be printed, assigned online, added to
// a lesson or launched live without being made twice.
import type { PaperRow, QuestionRow, ScenarioRow } from '../examprep/content/map';
import { toContext } from '../examprep/content/remote';
import type { Body, FullLesson } from '../lessons/api';
import { ASSESS } from '../lessons/assess';
import { newBlock, type Assess, type Block, type Delivery, type Task } from '../lessons/model';
import type { Briefs } from '../lessons/Tasks';
import { challenges } from '../sqlcraft/challenges';
import { databases } from '../sqlcraft/databases';
import { SETUP, type Setup } from './build';
import { entryOf } from './convert';
import type { Known, Rules } from './generate';
import type { Entry, PrintTask, Source } from './source';

/** One question on the paper. `v` is the version it was chosen at. */
export type Line = { key: string; task: Task; print?: PrintTask; lock?: boolean; v?: number };
/** What the teacher wants a section to hold. Either can be left open. */
export type Target = { marks?: number; questions?: number };
export type Part = { key: string; id?: string; title: string; letter?: string; intro: string; lines: Line[]; target?: Target };
export type Sheet = {
  id?: string; type: Assess; title: string; parts: Part[]; briefs: Briefs; paper: Partial<Setup>;
  delivery: Delivery; objectives: string; minutes?: number;
  /** What was asked for when the paper was built automatically, so another version can be made later. */
  auto?: { rules: Rules; places: string[]; unit?: string; seed: number };
};
let n = 0;
export const newKey = () => `${Date.now().toString(36)}${(n++).toString(36)}`;
export const line = (task: Task, more: Partial<Line> = {}): Line => ({ key: newKey(), task, ...more });
export const part = (more: Partial<Part> = {}): Part => ({ key: newKey(), title: '', intro: '', lines: [], ...more });

/** How each type starts out on paper. The teacher can change all of it. */
export const PAPER: Record<Assess, Partial<Setup>> = {
  do_now: { cover: 'top', instructions: [], scores: false, tag: 'DO NOW' }, knowledge_check: { cover: 'top', instructions: [], tag: 'KNOWLEDGE CHECK' },
  classwork: { cover: 'top', instructions: [], tag: 'CLASSWORK' }, homework: { cover: 'top', instructions: ['Answer **all** the questions.'], tag: 'HOMEWORK' }, quiz: { cover: 'top', instructions: [], tag: 'QUIZ' },
  test: { cover: 'top', tag: 'TOPIC TEST' }, unit_test: { cover: 'page', tag: 'END-OF-UNIT ASSESSMENT' }, mock: { cover: 'page', tag: 'MOCK EXAMINATION', candidate: true },
  plenary: { cover: 'top', instructions: [], tag: 'PLENARY' }, revision: { cover: 'page', tag: 'REVISION BOOKLET', scores: false }, custom: { cover: 'top', tag: '' },
};
/** Short work that can share a sheet of A4. */
export const SMALL: Assess[] = ['do_now', 'knowledge_check', 'plenary', 'quiz', 'custom', 'homework', 'classwork'];
export const emptySheet = (type: Assess): Sheet => ({ type, title: '', parts: [part()], briefs: {}, paper: {}, delivery: ASSESS[type].delivery, objectives: '' });
export const linesOf = (s: Sheet) => s.parts.flatMap((p) => p.lines);
export const refOf = (t: Task) => (t.kind === 'bank' || t.kind === 'mine' ? t.question : undefined);
export const partName = (p: Pick<Part, 'letter' | 'title'>) => [p.letter && `Section ${p.letter}`, p.title].filter(Boolean).join(': ');

// ------------------------------------------------------- section targets
/** The shape of the exam boards' own papers, from the published specifications. */
export const SHAPES: { name: string; unit: string; minutes: number; parts: { letter: string; marks: number }[] }[] = [
  { name: 'OCR R050', unit: 'j836-r050', minutes: 90, parts: [{ letter: 'A', marks: 15 }, { letter: 'B', marks: 55 }] },
  { name: 'OCR J277 Paper 2', unit: 'j277-p2', minutes: 90, parts: [{ letter: 'A', marks: 50 }, { letter: 'B', marks: 30 }] },
];
export const cleanTarget = (t?: Target): Target | undefined => (t?.marks || t?.questions ? { ...(t.marks ? { marks: t.marks } : {}), ...(t.questions ? { questions: t.questions } : {}) } : undefined);
export type Count = { marks: number; questions: number; /** How far from the target: above zero is too many. */ over: Target; met: boolean };
/** How a section compares with what was asked for. */
export function countOf(p: Part, marksOf: (t: Task) => number): Count {
  const marks = p.lines.reduce((n, l) => n + marksOf(l.task), 0), questions = p.lines.length, over: Target = {};
  if (p.target?.marks) over.marks = marks - p.target.marks;
  if (p.target?.questions) over.questions = questions - p.target.questions;
  return { marks, questions, over, met: !over.marks && !over.questions };
}
/** Takes every question off, and with `keep` leaves the empty sections and what they should hold. Nothing outside this paper changes. */
export function cleared(s: Sheet, keep: boolean): Sheet {
  return { ...emptySheet(s.type), id: s.id, delivery: s.delivery, parts: keep ? s.parts.map((p) => ({ ...p, title: p.letter ? '' : p.title, intro: '', lines: [] })) : [part({ id: s.parts[0]?.id })] };
}

/** The bodies of the questions on the paper, by `ID@version`. */
export type Bodies = Map<string, { row: QuestionRow; context?: ScenarioRow }>;
export const bodyKey = (l: Line) => (l.task.kind === 'mine' ? `${l.task.question}@${l.task.v}` : l.task.kind === 'bank' ? `${l.task.question}@${l.v ?? 0}` : '');

function sqlEntry(t: Extract<Task, { kind: 'sql' }>): Entry {
  const c = challenges.find((x) => x.id === t.id);
  if (!c) return { id: 'sql-' + t.id, marks: t.marks, other: { prompt: t.prompt || t.title, note: 'This SQL task could not be found.' } };
  const tables = databases[c.database].tables.filter((x) => c.tables.includes(x.name)).map((x) => {
    const cols = x.fields.split(',').map((f) => f.trim());
    return { name: x.name, fields: cols.map((f) => f.split(' ')[0]), key: cols.find((f) => /primary key/i.test(f))?.split(' ')[0], rows: x.rows.slice(0, 8) as (string | number | null)[][] };
  });
  const ask = (t.prompt || c.output).trim();
  return { id: 'sql-' + t.id, marks: t.marks, sql: { prompt: `Write an SQL query that does the following.\n\n${ask}`, tables, solution: c.solution, start: undefined } };
}
export function entryFor(l: Line, bodies: Bodies): Entry {
  const t = l.task, more = { key: l.key, print: l.print };
  switch (t.kind) {
    case 'bank': case 'mine': {
      const b = bodies.get(bodyKey(l));
      return b ? { ...entryOf(b.row, b.context && toContext(b.context)), ...more } : { id: t.question, marks: 0, ...more };
    }
    case 'own': { const q = t.q as Body; return { ...entryOf({ ...q, id: 'own-' + l.key } as QuestionRow, q.context && toContext(q.context)), ...more }; }
    case 'sql': return { ...sqlEntry(t), ...more };
    case 'design': return { id: 'design-' + l.key, marks: t.marks, ...more, item: {
      id: 'design-' + l.key, kind: 'practical', tool: t.tool, prompt: t.title && t.prompt && t.title !== t.prompt ? t.title : t.prompt || t.title, brief: t.title && t.title !== t.prompt ? t.prompt : '', requirements: [],
      criteria: t.key?.notes ? t.key.notes.split('\n').map((x) => x.trim()).filter(Boolean).map((text, i) => ({ id: 'd' + i, text })) : [], marks: t.marks, topic: '', subtopic: '', style: 'application', difficulty: 2, source: '', qualification: '', status: 'draft', version: 1,
    } as unknown as Entry['item'] };
    default: return { id: l.key, marks: t.marks ?? 0, ...more, other: { prompt: ('prompt' in t && t.prompt) || t.title || 'Practical task', note: t.kind === 'file' ? 'Hand this work in as your teacher asks.' : 'Complete this task on a computer.' } };
  }
}
/** One scenario behind a whole section is printed once, at the top of it. */
function entriesOf(p: Part, bodies: Bodies) {
  const entries = p.lines.map((l) => entryFor(l, bodies)), first = entries[0]?.context;
  return { entries, context: first && entries.length > 1 && entries.every((e) => e.context?.id === first.id) ? first : undefined };
}
export function sourceOf(s: Sheet, bodies: Bodies): Source {
  return { name: s.title || ASSESS[s.type].name, support: 'reduced', sections: s.parts.filter((p) => p.lines.length || s.parts.length === 1).map((p) => ({ title: p.title, letter: p.letter, intro: p.intro || undefined, ...entriesOf(p, bodies) })) };
}
export function setupOf(s: Sheet, usual: Partial<Setup>, about: { subject?: string; qualification?: string; title: string; minutes: number }): Setup {
  // The type decides the cover and the label; the teacher's usual look decides the rest.
  const { cover: _c, instructions: _i, tag: _t, scores: _s, candidate: _d, ...look } = usual;
  void [_c, _i, _t, _s, _d];
  return { ...SETUP, ...look, ...PAPER[s.type], subject: about.subject ?? '', qualification: about.qualification ?? '', minutes: about.minutes, ...s.paper, title: s.title || about.title };
}

// ----------------------------------------------------- saving and opening
type Kept = { print?: PrintTask; lock?: boolean; v?: number; q?: string } | null;
const kept = (l: Line): Kept => (l.print || l.lock || l.v ? { print: l.print, lock: l.lock, v: l.v, q: refOf(l.task) } : null);
/** Sections with nothing in them yet are not activities, so they are kept beside the first one. */
type Blank = { at: number; letter?: string; title: string; intro: string; target?: Target };
export function blocksOf(s: Sheet, minutes: number, before: Block[]): Block[] {
  const a = ASSESS[s.type], full = s.parts.filter((p) => p.lines.length), use = full.length ? full : s.parts.slice(0, 1), all = use.reduce((t, p) => t + p.lines.length, 0) || 1;
  const blanks = s.parts.flatMap((p, at): Blank[] => (use.includes(p) ? [] : [{ at, letter: p.letter, title: p.title, intro: p.intro, target: p.target }]));
  return use.map((p, i) => {
    const was = before.find((b) => b.id === p.id), share = Math.max(1, Math.round((minutes * p.lines.length) / all));
    return {
      ...(was ?? newBlock(a.block, a.name, share)), type: a.block, title: (partName(p) || (use.length > 1 ? `Part ${i + 1}` : was?.title || a.name)).slice(0, 160), instructions: p.intro, minutes: Math.min(300, share), tasks: p.lines.map((l) => l.task),
      settings: { ...(was?.settings ?? {}), answers: s.delivery.feedback ?? 'teacher', order: s.delivery.shuffle_questions ? 'shuffle' : 'set', can_edit: s.delivery.resubmit !== false, part: { letter: p.letter, title: p.title, target: p.target }, prints: p.lines.map(kept), ...(i === 0 ? { paper: s.paper, auto: s.auto, blanks: blanks.length ? blanks : undefined } : { paper: undefined, auto: undefined, blanks: undefined }) },
    } as unknown as Block;
  });
}
export function openSheet(l: FullLesson): Sheet {
  const type = l.assess ?? (l.kind === 'starter' ? 'do_now' : 'classwork');
  const parts = l.list.map((b) => {
    const s = b.settings as { part?: { letter?: string; title?: string; target?: Target }; prints?: Kept[] }, name = l.list.length > 1 ? b.title : '';
    return part({ id: b.id, title: s.part ? s.part.title ?? '' : name, letter: s.part?.letter, target: cleanTarget(s.part?.target), intro: b.instructions, lines: b.tasks.map((task, i) => { const k = s.prints?.length === b.tasks.length && s.prints[i]?.q === refOf(task) ? s.prints[i] : undefined; return line(task, { print: k?.print ?? undefined, lock: k?.lock, v: k?.v }); }) });
  });
  for (const { at, ...b } of (l.list[0]?.settings as { blanks?: Blank[] } | undefined)?.blanks ?? []) parts.splice(at, 0, part({ ...b, target: cleanTarget(b.target) }));
  return {
    id: l.id, type, title: l.title, briefs: { ...l.bank, ...l.mine }, delivery: l.delivery && Object.keys(l.delivery).length ? l.delivery : ASSESS[type].delivery, objectives: l.details?.objectives?.join('\n') ?? '',
    // The time saved with a cleared paper was only a guess for no questions.
    minutes: l.list.some((b) => b.tasks.length) ? l.minutes : undefined,
    paper: ((l.list[0]?.settings as { paper?: Partial<Setup> } | undefined)?.paper) ?? {},
    auto: (l.list[0]?.settings as { auto?: Sheet['auto'] } | undefined)?.auto,
    parts,
  };
}
/** A new section carries on the letters, when the others have them. */
export const nextLetter = (parts: Part[]) => (parts.some((p) => p.letter) ? String.fromCharCode(Math.min(90, Math.max(...parts.map((p) => p.letter?.charCodeAt(0) ?? 64)) + 1)) : undefined);
export const taskFor = (q: Known): Task => (q.mine ? { kind: 'mine', question: q.id, v: q.version ?? 1 } : { kind: 'bank', question: q.id });

/** An ExamPrep paper as a paper that can be changed. The published one is never touched. */
export function partsOfPaper(full: { paper: PaperRow; questions: QuestionRow[] }): Part[] {
  const by = new Map(full.questions.map((q) => [q.id, q]));
  return full.paper.sections.map((s) => {
    let last: string | undefined;
    return part({ title: s.title ?? '', letter: s.letter, intro: s.intro ?? '', lines: s.items.map((i) => {
      const join = i.number && i.number === last ? 1 : undefined;
      last = i.number;
      return line({ kind: 'bank', question: i.id }, { v: by.get(i.id)?.version, print: join ? { join } : undefined });
    }) });
  });
}
