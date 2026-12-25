import type { Item } from '../examprep/types';

/** The right answer to a question that marks itself. */
export function perfect(i: Item): unknown {
  switch (i.kind) {
    case 'choice': return i.answer;
    case 'multi': return i.answers;
    case 'match': return Object.fromEntries(i.pairs.map((p, n) => [n, p]));
    case 'short': return { answers: i.accept.slice(0, i.answers).map((g) => g[0]) };
    case 'categorise': return Object.fromEntries(i.cards.flatMap((c, n) => (c.category < 0 ? [] : [[n, c.category]])));
    case 'label': return Object.fromEntries(i.labels.map((l) => [l.id, l.answer[0]]));
    case 'table': {
      const cells: Record<string, string> = {};
      let spare = 0;
      i.rows.forEach((row, r) => row.forEach((c, n) => {
        if ('bank' in c) cells[`${r}-${n}`] = c.bank[0];
        if ('check' in c) cells[`${r}-${n}`] = String(c.check === 'invalid' ? c.max + 1 + spare++ : c.check === 'boundary' ? c.max : c.min + 1);
      }));
      return { cells };
    }
    default: return undefined;
  }
}
