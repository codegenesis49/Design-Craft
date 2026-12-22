// Homework questions as ExamPrep items, marked by the same rules. The marks
// that count are worked out in the teacher's browser from the full answer
// key; a pupil's browser never decides its own mark.
import { rowToItem, rowToPaper } from '../examprep/content/map';
import { toContext } from '../examprep/content/remote';
import { applySupport } from '../examprep/support';
import { answered, mark } from '../examprep/marking';
import type { Context, Item, Outcome } from '../examprep/types';
import { labels } from '../examprep/ui/Mocks';
import type { HomeworkItem, Results, Saved, Work } from './api';

export type Question = Extract<HomeworkItem, { kind: 'question' }>;
export const toItem = (q: Question): Item => applySupport(rowToItem(q.body), 'none');
export const questionsOf = (items: HomeworkItem[]) => items.filter((i): i is Question => i.kind === 'question');
export const contextsOf = (w: Pick<Work, 'scenarios'>): Record<string, Context> =>
  Object.fromEntries(w.scenarios.map((s) => [s.id, toContext(s)]));

/** Question numbers: the paper's own, or 1, 2, 3. */
export function numbers(w: Pick<Work, 'items'> & Partial<Pick<Work, 'paper'>>): Record<string, string> {
  const list = questionsOf(w.items);
  const plain = Object.fromEntries(list.map((q, i) => [q.body.id!, String(i + 1)]));
  if (!w.paper) return plain;
  const have = new Set(Object.keys(plain));
  const paper = rowToPaper(w.paper);
  for (const s of paper.sections) s.items = s.items.filter((id) => have.has(id));
  return { ...plain, ...labels(paper, list.map(toItem)) };
}

/**
 * What the marking rules can say on their own. marks is null when a person
 * has to decide: written answers, typed table cells, and short answers that
 * match nothing on the mark scheme.
 */
export function autoMark(item: Item, value: unknown): { marks: number | null; outcome: Outcome } {
  // Pupils' self-marking fields are ignored: only their answers count.
  const v = strip(value);
  const outcome = mark(item, v);
  if (!answered(item, v)) return { marks: 0, outcome };
  const unsure = outcome.pending || outcome.lines.some((l) => l.ok === null);
  return { marks: unsure ? null : outcome.score, outcome };
}
export function strip(value: unknown): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  const { self: _s, confirmed: _c, ticks: _t, level: _l, assessed: _a, ...rest } = value as Record<string, unknown>;
  return rest;
}

export const awarded = (s?: Saved) => s?.teacher_marks ?? s?.auto_marks ?? null;

export type Unrecorded = { attempt: string; position: number; marks: number; auto: true };
/** Marks to store for handed-in answers that have none yet. */
export function unrecorded(r: Results): Unrecorded[] {
  const qs = questionsOf(r.items).map((q) => ({ q, item: toItem(q) }));
  return r.pupils.flatMap((p) =>
    p.attempt && p.submitted_at
      ? qs.flatMap(({ q, item }) => {
          const saved = p.responses[q.position];
          if (!saved?.response || awarded(saved) !== null) return [];
          const { marks } = autoMark(item, saved.response.value);
          return marks === null ? [] : [{ attempt: p.attempt!, position: q.position, marks, auto: true as const }];
        })
      : [],
  );
}

export function total(items: HomeworkItem[], responses: Record<string, Saved>) {
  let score = 0;
  let waiting = 0;
  for (const i of items) {
    const s = responses[i.position];
    if (!s) continue;
    const m = awarded(s);
    if (m === null) waiting++;
    else score += m;
  }
  return { score, waiting };
}
