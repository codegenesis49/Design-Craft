// Flashcards on paper: cards to cut out, printed on both sides or folded in
// half, a list of terms and meanings, or the same list with the meanings
// left for students to write.
import type { Flashcard } from '../examprep/bank/flashcards';
import { T, type Block, type Cell, type Doc } from './doc';
import { rich } from './words';

export type Layout = 'fold' | 'cards' | 'list' | 'write';
export const LAYOUTS: [Layout, string, string][] = [
  ['fold', 'Cut and fold', 'One side of the paper. Fold each strip in half.'],
  ['cards', 'Two-sided cards', 'Answers print on the back. Flip on the long edge.'],
  ['list', 'Questions and answers', 'A list to revise from.'],
  ['write', 'Questions to answer', 'The same list with room to write.'],
];
const figure = (c: Flashcard, scale: number): Block[] => (c.visual ? [{ k: 'figure', key: 'card:' + c.visual, scale }] : []);
const words = (c: Flashcard, side: 'front' | 'back', scale: number): Block[] => side === 'front'
  ? [...figure(c, scale), { k: 'p', text: rich(c.front).map((r) => ({ ...r, b: true })), align: 'center', after: 0.4 }]
  : [{ k: 'p', text: rich(c.back), align: 'center', after: 0.4 }, ...(c.note ? [{ k: 'p', text: rich(c.note), style: 'small', align: 'center', after: 0 } as Block] : [])];

export function cardsDoc(list: Flashcard[], o: { title: string; layout: Layout; rows: number }): Doc {
  const blocks: Block[] = [], tall = Math.floor(252 / o.rows), scale = o.rows > 4 ? 0.28 : 0.36;
  const cell = (c: Flashcard | undefined, side: 'front' | 'back'): Cell => (c ? { blocks: words(c, side, scale) } : { text: [], plain: true });
  if (o.layout === 'list' || o.layout === 'write') {
    blocks.push({ k: 'p', text: T(o.title, { b: true }), style: 'title' });
    if (o.layout === 'write') blocks.push({ k: 'table', widths: [0.12, 0.42, 0.12, 0.34], rows: [[{ text: T('Name', { b: true }), shade: true }, { text: [] }, { text: T('Class', { b: true }), shade: true }, { text: [] }]], min: 9 }, { k: 'gap', mm: 2 });
    blocks.push({ k: 'table', widths: [0.06, 0.42, 0.52], split: true, min: o.layout === 'write' ? 20 : undefined,
      head: [['', 'Question', 'Answer'].map((t) => ({ text: T(t, { b: true }), head: true }))],
      rows: list.map((c, i) => [{ text: T(String(i + 1), { b: true }) }, { blocks: [...figure(c, 0.28), { k: 'p', text: rich(c.front), after: 0 }] }, o.layout === 'write' ? { text: [] } : { blocks: [{ k: 'p', text: rich(c.back), after: c.note ? 0.3 : 0 }, ...(c.note ? [{ k: 'p', text: rich(c.note), style: 'small', after: 0 } as Block] : [])] }]) });
  } else {
    const per = o.layout === 'fold' ? o.rows : o.rows * 2;
    const page = (rows: Cell[][]) => { if (blocks.length) blocks.push({ k: 'break' }); blocks.push({ k: 'table', widths: [0.5, 0.5], rows, min: tall, mid: true, size: o.rows > 4 ? 0.95 : 1.1, split: false }); };
    for (let i = 0; i < list.length; i += per) {
      const set = list.slice(i, i + per);
      if (o.layout === 'fold') { page(set.map((c) => [cell(c, 'front'), cell(c, 'back')])); continue; }
      const pairs = Array.from({ length: Math.ceil(set.length / 2) }, (_, n) => [set[n * 2], set[n * 2 + 1]] as const);
      page(pairs.map(([a, b]) => [cell(a, 'front'), cell(b, 'front')]));
      // The back is turned over, so its columns change places.
      page(pairs.map(([a, b]) => [cell(b, 'back'), cell(a, 'back')]));
    }
  }
  const file = o.title.replace(/[^\p{L}\p{N} ()&,.-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
  return { file, title: o.title, parts: false, blocks, header: undefined, footer: o.layout === 'list' || o.layout === 'write' ? { left: o.title, numbers: true } : undefined };
}
