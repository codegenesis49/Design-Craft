// Turns what the site already stores (an ExamPrep paper, bank questions, the
// teacher's own questions, SQL tasks) into a paper that can be printed.
import { rowToItem, rowToPaper, type PaperRow, type QuestionRow, type ScenarioRow } from '../examprep/content/map';
import { toContext } from '../examprep/content/remote';
import { applySupport, paperName } from '../examprep/support';
import type { Context } from '../examprep/types';
import { SETUP, type Setup } from './build';
import type { Entry, Source } from './source';

export const entryOf = (row: QuestionRow, context?: Context): Entry => ({ id: row.id ?? '', item: rowToItem(row), marks: row.marks, context, group: row.group, part: row.part, spec: row.spec });

export function fromPaper(row: PaperRow, questions: QuestionRow[], scenarios: ScenarioRow[]): Source {
  const byId = new Map(questions.map((q) => [q.id, q])), ctx = new Map(scenarios.map((s) => [s.id, toContext(s)]));
  const all = row.sections.flatMap((s) => s.items), set = all.every((i) => i.number);
  return {
    name: paperName(rowToPaper(row)), support: row.support, source: row.source,
    sections: row.sections.map((s) => ({
      title: s.title, letter: s.letter, intro: s.intro, context: s.context ? ctx.get(s.context) : undefined,
      entries: s.items.map((i): Entry => {
        const q = byId.get(i.id);
        if (!q) return { id: i.id, marks: 0, number: set ? i.number : undefined, part: i.part };
        const e = entryOf(q, q.scenario ? ctx.get(q.scenario) : undefined);
        // What the paper is worth online, so the two always agree.
        return { ...e, marks: applySupport(e.item!, row.support, { examples: false }).marks, ...(set ? { number: i.number, part: i.part } : {}) };
      }),
    })),
  };
}
export function paperSetup(row: PaperRow, unit: { title: string; code: string; course: string } | undefined, kept: Partial<Setup> = {}): Setup {
  return {
    ...SETUP, minutes: row.minutes, subject: unit?.title ?? '', qualification: unit?.course ?? '', tag: 'UNOFFICIAL PRACTICE MATERIAL',
    ...kept, title: `${unit?.code ? unit.code + ' ' : ''}${paperName(rowToPaper(row))}`, subtitle: row.title,
  };
}
