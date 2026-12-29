// One document, three uses. A paper, mark scheme or worksheet is described
// once as a list of blocks. The PDF writer (pdf.ts) and the Word writer
// (word.ts) both read this, and the preview and Print show that same PDF.

/** Words in one style. `gap` is a blank to write in, in millimetres. */
export type Run = { t: string; b?: boolean; i?: boolean; m?: boolean; gap?: number; c?: 'grey' };
export type Text = Run[];

export type ParaStyle = 'body' | 'small' | 'title' | 'subtitle' | 'heading' | 'tag' | 'note' | 'end';
export type Cell = {
  text?: Text; blocks?: Block[]; head?: boolean; shade?: boolean; span?: number;
  align?: 'left' | 'center' | 'right'; plain?: boolean; // plain: no border
};
export type Block =
  | { k: 'p'; text: Text; style?: ParaStyle; align?: 'left' | 'center' | 'right'; keep?: boolean; indent?: number; bullet?: string; after?: number }
  /** The black bar that starts a section. */
  | { k: 'bar'; left: string; title: string; right?: string }
  | { k: 'box'; tone: 'grey' | 'plain' | 'dashed'; blocks: Block[]; keep?: boolean }
  | { k: 'bank'; words: string[] }
  /** Widths are shares of the line. `min` is the least height of a row, in mm. */
  | { k: 'table'; widths: number[]; head?: Cell[][]; rows: Cell[][]; min?: number; split?: boolean; keep?: boolean; size?: number; /** Everything sits in the middle of its cell, as on a card. */ mid?: boolean }
  /** Lines to write on. The marks sit at the end of the last one. */
  | { k: 'lines'; n: number; /** Nobody chose the number, so a few may go to save a nearly empty page. */ auto?: boolean; label?: string; marks?: number; more?: boolean }
  | { k: 'space'; mm: number; frame: 'box' | 'grid' | 'none'; label?: string }
  | { k: 'figure'; key: string; captions?: string[]; auto?: string; scale?: number; keep?: boolean; svg?: string; src?: string; alt?: string; only?: number }
  | { k: 'row'; figures: { key: string; label: string; answer: boolean; words?: string }[] }
  | { k: 'options'; items: { letter: string; text: Text; on?: boolean }[]; }
  | { k: 'code'; text: string; numbers?: boolean }
  | { k: 'marks'; text: string }
  | { k: 'total'; text: string; left?: string }
  /** A question or a part of one, with its number in the margin. */
  | { k: 'item'; num?: string; part?: string; sub?: string; body: Block[]; whole?: boolean; id?: string; /** Stays with the item after it. */ tie?: boolean }
  | { k: 'gap'; mm: number }
  | { k: 'break' }
  | { k: 'logo' }
  /** The same small sheet several times on a page. */
  ;

export type Doc = {
  /** File name without its ending. */
  file: string;
  title: string;
  subject?: string;
  header?: { left: string; right: string };
  footer?: { left: string; numbers: boolean; turn?: boolean };
  /** The cover carries no header. */
  cover?: boolean;
  blocks: Block[];
  /** Width of the margin that holds question numbers. */
  parts: boolean;
};

export type Look = {
  font: 'arial' | 'calibri';
  size: number; // points
  line: number; // line spacing
  para: number; // paragraph spacing, 1 = normal
  answer: number; // answer space, 1 = normal
  figure: number; // diagram size, 1 = normal
  lines: 'dotted' | 'solid';
  paper: 'white' | 'cream';
  contrast: boolean; // black and white only, no grey shading
  mono: boolean;
  onePer: boolean; // one question on each page
  copies: 1 | 2 | 4;
  duplex: boolean; // two-sided printing: "Turn over" on front pages
};
export const LOOK: Look = {
  font: 'arial', size: 11, line: 1.15, para: 1, answer: 1, figure: 1, lines: 'dotted',
  paper: 'white', contrast: false, mono: false, onePer: false, copies: 1, duplex: true,
};
export const SIZES = [11, 12, 14, 16, 18, 20];
export const FONT_NAME = { arial: 'Arial', calibri: 'Calibri' } as const;

/** Column widths in points, widened where a long word would not fit. */
export function fitWidths(shares: number[], least: number[], total: number): number[] {
  const want = shares.map((s) => s * total), need = want.map((w, i) => Math.max(w, least[i] ?? 0));
  const room = Math.min(total, Math.max(want.reduce((a, b) => a + b, 0), least.reduce((a, b) => a + b, 0)));
  let extra = need.reduce((a, b) => a + b, 0) - room;
  for (let pass = 0; pass < 4 && extra > 0.1; pass++) {
    const slack = need.map((w, i) => Math.max(0, w - (least[i] ?? 0))), all = slack.reduce((a, b) => a + b, 0);
    if (all < 0.1) break;
    const take = Math.min(extra, all);
    slack.forEach((s, i) => { need[i] -= (s / all) * take; });
    extra -= take;
  }
  const sum = need.reduce((a, b) => a + b, 0);
  return sum > total ? need.map((w) => (w * total) / sum) : need;
}

export const run = (t: string, o: Omit<Run, 't'> = {}): Run => ({ t, ...o });
export const T = (t: string, o: Omit<Run, 't'> = {}): Text => [run(t, o)];
export const plain = (t: Text) => t.map((r) => (r.gap ? '____' : r.t)).join('');

/** Walks every block, including those inside boxes, tables and questions. */
export function* walk(blocks: Block[]): Generator<Block> {
  for (const b of blocks) {
    yield b;
    if (b.k === 'box') yield* walk(b.blocks);
    if (b.k === 'item') yield* walk(b.body);
    if (b.k === 'table') for (const r of [...(b.head ?? []), ...b.rows]) for (const c of r) if (c.blocks) yield* walk(c.blocks);
  }
}
/** Everything a reader can find in the document, for checks. */
export function wordsOf(doc: Doc): string {
  const out: string[] = [doc.title, doc.header?.left ?? '', doc.header?.right ?? '', doc.footer?.left ?? ''];
  for (const b of walk(doc.blocks)) {
    if (b.k === 'p') out.push(plain(b.text));
    if (b.k === 'bank') out.push(b.words.join(' | '));
    if (b.k === 'bar') out.push(b.left, b.title, b.right ?? '');
    if (b.k === 'options') for (const o of b.items) out.push(o.letter + ' ' + plain(o.text) + (o.on ? ' ✓' : ''));
    if (b.k === 'table') for (const r of [...(b.head ?? []), ...b.rows]) out.push(r.map((c) => (c.text ? plain(c.text) : '')).join(' | '));
    if (b.k === 'code') out.push(b.text);
    if (b.k === 'marks' || b.k === 'total') out.push(b.text);
    if (b.k === 'lines') out.push(b.label ?? '', b.marks ? `[${b.marks}]` : '');
    if (b.k === 'space') out.push(b.label ?? '');
    if (b.k === 'row') out.push(b.figures.map((f) => f.label + (f.words ? ' ' + f.words : '')).join(' | '));
    if (b.k === 'item') out.push([b.num, b.part, b.sub].filter(Boolean).join(' '));
  }
  return out.filter(Boolean).join('\n');
}
