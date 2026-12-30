// An assessment as one paper: its questions in order, their numbers, and where
// each answer has got to. No page code here, so the rules can be tested alone.
import { mark } from '../examprep/marking';
import { undecided } from '../examprep/ui/MarkCard';
import type { Context, Item } from '../examprep/types';
import { strip } from '../homework/marks';
import { numbered, type Entry } from '../paper/source';
import type { PupilBlock, PupilItem } from './api';
import { contextOf, isAnswered, toItem } from './marking';
import { heading } from './TaskView';

/** `response` also carries where the pupil was and what they flagged, so both follow them to another device. */
export type Kept = { value?: unknown; hints?: number; flag?: boolean; at?: number } & Record<string, unknown>;
export type Question = { id: string; task: PupilItem; block: PupilBlock; item: Item; label: string; section: number };
export type Paper = { questions: Question[]; sections: { title: string; ids: string[]; intro?: string }[]; contexts: Record<string, Context>; labels: Record<string, string> };

/** "Section A: Section A" says the same thing twice. */
export const tidy = (title: string) => { const [, a, b] = /^(.+?):\s*(.+)$/.exec(title.trim()) ?? []; return a && a.toLowerCase() === b.toLowerCase() ? a : title; };

export function paperOf(blocks: PupilBlock[]): Paper {
  const withItems = blocks.filter((b) => b.items?.length);
  const seen = new Map<string, number>();
  for (const b of withItems) for (const i of b.items!) seen.set(i.body.id, (seen.get(i.body.id) ?? 0) + 1);
  const contexts: Record<string, Context> = {};
  // Numbered as the printed paper is, so a class can use both.
  const entries = withItems.map((b) => b.items!.map((i): Entry => ({ id: i.body.id ?? i.id, key: i.id, marks: i.marks, group: i.body.group, part: i.body.part })));
  const labels = new Map(numbered(withItems.map((b, n) => ({ title: b.title, entries: entries[n] }))).flatMap((s) => s.questions.flatMap((q) => q.parts.map((p) => [p.entry.key!, p.label] as const))));
  const questions = withItems.flatMap((block, section) => block.items!.map((task): Question => {
    const id = task.body.id && seen.get(task.body.id) === 1 ? task.body.id : task.id;
    const ctx = task.kind === 'question' ? contextOf(task.body) : undefined;
    if (ctx) contexts[ctx.id] = ctx;
    const item: Item = task.kind === 'question'
      ? { ...toItem(task.body, block.support ?? 'none'), context: ctx?.id }
      // Other tasks keep their own editor. Only the heading and marks are laid out here.
      : { kind: 'written', prompt: heading(task), marks: task.marks, lines: 0, model: '', qualification: '', topic: '', style: 'independent', difficulty: 1 } as unknown as Item;
    return { id, task, block, section, item: { ...item, id, marks: task.marks }, label: labels.get(task.id) ?? '' };
  }));
  return {
    questions, contexts,
    labels: Object.fromEntries(questions.map((q) => [q.id, q.label])),
    sections: withItems.map((b, n) => ({ title: tidy(b.title) || `Section ${n + 1}`, intro: b.instructions || undefined, ids: questions.filter((q) => q.section === n).map((q) => q.id) })),
  };
}

export const has = (q: Question, response: unknown) => isAnswered(q.task, response, q.block.support ?? 'none');
export const recorded = (q: Question) => q.task.answers.find((a) => a.attempt === q.task.round);
/** The marks this pupil may see now: a number, null while a person has to decide, undefined while they are hidden. */
export function marksFor(q: Question, response: any): number | null | undefined {
  const given = recorded(q)?.marks;
  if (given != null) return given;
  if (!q.task.shown) return undefined;
  if (!has(q, response)) return 0;
  if (q.task.kind !== 'question') return null;
  const o = mark(q.item, strip(response?.value));
  return undecided(o) ? null : o.score;
}
/** The question last worked on, on whichever device that was. */
export function lastPlace(questions: Question[], response: (q: Question) => Kept | null | undefined): number {
  let best = 0, at = 0;
  questions.forEach((q, n) => { const t = Number(response(q)?.at) || 0; if (t > at) { at = t; best = n; } });
  return best;
}

/** One like-for-like question for each one missed. With none in the bank, the question itself comes back. */
export function similar(missed: Pick<Item, 'id' | 'kind' | 'spec' | 'subtopic' | 'topic' | 'family'>[], bank: Item[], used: Iterable<string>): { id: string; repeat: boolean }[] {
  const taken = new Set(used);
  return missed.map((m) => {
    const near = bank.filter((b) => b.kind === m.kind && !taken.has(b.id) && b.topic === m.topic);
    const pick = (m.family && near.find((b) => b.family === m.family)) || (m.spec && near.find((b) => b.spec === m.spec)) || (m.subtopic && near.find((b) => b.subtopic === m.subtopic));
    if (!pick) return { id: m.id, repeat: true };
    taken.add(pick.id);
    return { id: pick.id, repeat: false };
  });
}
