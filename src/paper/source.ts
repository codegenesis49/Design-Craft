// What goes on a paper, before it is laid out: sections, questions, their
// parts and their numbers. ExamPrep papers, saved assessments, Do Nows and
// Quick Marks sets are all turned into this.
import { applySupport, type SupportLevel } from '../examprep/support';
import type { Context, Item } from '../examprep/types';

export type SpaceKind = 'auto' | 'lines' | 'box' | 'working' | 'code' | 'grid' | 'drawing' | 'none';
/** A teacher's changes to how one question is printed. */
export type PrintTask = {
  space?: SpaceKind;
  lines?: number;
  /** Height of a box, in millimetres. */
  mm?: number;
  /** Teacher instructions shown before the question. */
  note?: string;
  /** Start this question on a new page. */
  page?: boolean;
  /** Part of the question before it: (a), or (i) inside a part. */
  join?: 0 | 1 | 2;
  /** Extra lines after the usual answer space. */
  extra?: number;
};
export type SqlSheet = { prompt: string; tables: { name: string; fields: string[]; rows: (string | number | null)[][]; key?: string }[]; solution?: string; start?: string };
export type Entry = {
  id: string;
  /** Which line of the builder this is: one question can be used twice. */
  key?: string;
  item?: Item;
  sql?: SqlSheet;
  /** A task that has no paper version, such as a lab activity. */
  other?: { prompt: string; note: string };
  marks: number;
  context?: Context;
  print?: PrintTask;
  number?: string;
  part?: string;
  /** Older questions carry the number they had in the paper they came from. */
  group?: string;
  /** Specification reference, for the mark scheme. */
  spec?: string;
};
export type PaperSection = { title: string; letter?: string; intro?: string; context?: Context; entries: Entry[] };
export type Source = {
  name: string;
  sections: PaperSection[];
  /** How much help the questions carry (word banks, sentence starters). */
  support: SupportLevel;
  source?: string;
};

export type Part = { entry: Entry; part?: string; sub?: string; label: string };
export type Question = { num: string; parts: Part[]; marks: number };
export type Numbered = Omit<PaperSection, 'entries'> & { questions: Question[]; marks: number };

const letter = (n: number) => String.fromCharCode(97 + n);
const ROMAN = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii'];
/** gep1-12a and gep1-12b belong together; fm-16a and os-16b only share a number. */
const stem = (id: string) => id.replace(/[a-z]+$/, '');
const bare = (p: string) => p.replace(/[()\s]/g, '');

/** Numbers every question 1, (a), (i). Numbers a paper already has are kept. */
export function numbered(sections: PaperSection[]): Numbered[] {
  const all = sections.flatMap((s) => s.entries);
  const set = all.length > 0 && all.every((e) => e.number);
  let n = 0;
  return sections.map((s) => {
    const questions: Question[] = [];
    let last: Entry | undefined;
    for (const e of s.entries) {
      const open = questions[questions.length - 1];
      const joined = !!open && !!last && (
        e.print?.join !== undefined ? e.print.join > 0
          : set ? e.number === last.number
            : !!e.group && e.group === last.group && stem(e.id) === stem(last.id) && !!e.part && !!last.part && e.part !== last.part);
      if (joined) open.parts.push({ entry: e, label: '' });
      else { n++; questions.push({ num: set ? e.number! : String(n), parts: [{ entry: e, label: '' }], marks: 0 }); }
      last = e;
    }
    for (const q of questions) {
      q.marks = q.parts.reduce((t, p) => t + p.entry.marks, 0);
      let a = -1, r = 0, at = '`';
      const own = q.parts.length > 1 && q.parts.every((p) => p.entry.part && p.entry.print?.join === undefined)
        // Letters are kept only when none is missing: a paper never goes from (b) to (d).
        && (set || q.parts.every((p) => { const x = bare(p.entry.part!)[0]?.toLowerCase() ?? ''; const ok = x === at || x.charCodeAt(0) === at.charCodeAt(0) + 1; at = x; return ok; }));
      for (const [i, p] of q.parts.entries()) {
        if (q.parts.length === 1) { if (set && p.entry.part) p.part = `(${bare(p.entry.part)})`; }
        else if (own) { const [, x, y] = /^\(?([a-z]+)\)?\s*\(?([ivx]+)?\)?$/i.exec(p.entry.part!.trim()) ?? [, bare(p.entry.part!)]; p.part = `(${x})`; if (y) p.sub = `(${y})`; }
        else {
          const deep = p.entry.print?.join === 2, next = q.parts[i + 1]?.entry.print?.join === 2;
          if (!deep) { a++; r = 0; p.part = `(${letter(a)})`; if (next) p.sub = '(i)'; } else { r++; p.part = `(${letter(Math.max(a, 0))})`; p.sub = `(${ROMAN[r] ?? r + 1})`; }
        }
        p.label = q.num + (p.part ?? '') + (p.sub ?? '');
      }
    }
    return { title: s.title, letter: s.letter, intro: s.intro, context: s.context, questions, marks: questions.reduce((t, q) => t + q.marks, 0) };
  });
}
export const marksOf = (s: Source) => s.sections.reduce((t, x) => t + x.entries.reduce((a, e) => a + e.marks, 0), 0);

/** Wording that only makes sense when the list of answers is printed. */
const NEEDS_LIST = /\b(?:not used|used once|from the list|from the box|use each|more than once)\b|\b(?:best|correct) (?:word|step|annotation)\b/i;
/** The question at the paper's level of help. A list the wording mentions is always kept. */
export function supported(item: Item, level: SupportLevel, banks: 'paper' | 'always' | 'never' = 'paper'): Item {
  const out = applySupport(item, banks === 'always' ? 'full' : level, { examples: false });
  if ((item.kind === 'table' || item.kind === 'label') && item.bank?.length) {
    const wants = NEEDS_LIST.test(item.prompt);
    const keep = wants || (banks === 'always') || (banks === 'paper' && !!(out as { bank?: string[] }).bank?.length);
    return { ...out, bank: keep ? item.bank : item.kind === 'label' ? [] : undefined, recall: !keep } as Item;
  }
  // A word bank made up for the screen can hold nothing but right answers. Paper keeps only a list the question itself has.
  if (out.kind === 'short') return { ...out, bank: banks === 'never' ? undefined : (item as typeof out).bank };
  // The same for a drawing task: that bank is written from its mark points.
  if (out.kind === 'practical') return { ...out, scaffold: (item as typeof out).scaffold };
  return out;
}

export type Problem = { label: string; text: string; bad?: boolean };
/** Things a teacher should know before printing. */
export function problems(src: Source): Problem[] {
  const out: Problem[] = [];
  for (const s of numbered(src.sections)) for (const q of s.questions) for (const p of q.parts) {
    const say = (text: string, bad = false) => out.push({ label: p.label, text, bad });
    const e = p.entry;
    if (e.other) { say('This task only works on screen, so only its instructions are printed.'); continue; }
    if (e.sql) { if (!e.sql.solution) say('There is no model answer for this question.', true); continue; }
    if (!e.item) { say('This question could not be loaded.', true); continue; }
    const gap = missing(e.item);
    if (gap) say(gap, true);
    if (e.item.marks !== e.marks) say(`The paper gives ${e.marks} marks, but the mark scheme gives ${e.item.marks}.`, true);
    const pts = e.item.kind === 'written' ? e.item.points?.length ?? 0 : e.item.kind === 'practical' ? e.item.criteria.length : 0;
    if (pts && pts < e.item.marks) say(`The mark scheme lists ${pts} points for ${e.item.marks} marks.`, true);
  }
  return out;
}
/** Says what a stored mark scheme lacks, or nothing when it is complete. */
export function missing(i: Item): string {
  const none = 'No mark scheme is stored for this question.';
  switch (i.kind) {
    case 'choice': return i.answer >= 0 && i.options[i.answer] !== undefined ? '' : none;
    case 'multi': return i.answers.every((n) => i.options[n] !== undefined) ? '' : none;
    case 'match': return i.pairs.length === i.left.length && i.pairs.every((n) => i.right[n] !== undefined) ? '' : none;
    case 'short': return i.accept.length ? '' : none;
    case 'table': return i.rows.some((r) => r.some((c) => ('bank' in c && !c.bank.length) || ('text' in c && !c.text))) ? 'Part of the completed table is missing.' : '';
    case 'label': return i.labels.every((l) => l.answer.length) ? '' : none;
    case 'categorise': return i.cards.every((c) => Number.isInteger(c.category)) ? '' : none;
    case 'hierarchy': return i.root && i.mains?.length ? '' : none;
    case 'written': return i.points?.length || i.levels?.length ? '' : i.model ? 'Only a model answer is stored, without mark points.' : none;
    case 'practical': return i.criteria.length ? '' : none;
  }
}
