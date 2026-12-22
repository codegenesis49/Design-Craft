import { describe, expect, it } from 'vitest';
import { allItems, findItems, setBank } from '../examprep/bank';
import { source as bundled, sourceCsItems as bundledCsItems } from '../../scripts/content/source';
import { closeGroup } from '../examprep/answers';
import { itemToRow, rowToItem, rowToPaper, usable } from '../examprep/content/map';
import { csQuestions, setCsItems } from '../examprep/j277';
import { mark, marksItself } from '../examprep/marking';
import { applySupport } from '../examprep/support';
import type { Item, ShortItem, TableItem } from '../examprep/types';
import { independent02 } from '../../scripts/content/new-papers/independent-02';
import { mock02 } from '../../scripts/content/new-papers/mock-02';
import { specials01 } from '../../scripts/content/new-papers/specials-01';
import { quickRecall } from '../../scripts/content/quick-recall';

const fresh = [specials01, independent02, mock02];
const all: Item[] = [
  ...bundled.items,
  ...bundledCsItems,
  ...fresh.flatMap((p) => p.items),
  ...quickRecall,
];
const plain = (i: Item) => {
  const clean = JSON.parse(JSON.stringify(i)) as Record<string, unknown>;
  // Set by the database, or the same thing said another way.
  for (const k of ['status', 'version', 'unit']) delete clean[k];
  for (const k of ['misconceptions', 'tags']) if (!(clean[k] as [])?.length) delete clean[k];
  return clean;
};

/** The right answer to a question that marks itself. */
function perfect(i: Item): unknown {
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

describe('question bank mapping', () => {
  it('keeps every question exactly through the database shape', () => {
    for (const i of all) {
      const row = JSON.parse(JSON.stringify(itemToRow(i)));
      expect(usable(row), i.id).toBe(true);
      expect(plain(rowToItem(row)), i.id).toEqual(plain(i));
    }
  });
  it('has unique permanent ids', () => {
    expect(new Set(all.map((i) => i.id)).size).toBe(all.length);
  });
  it('puts no answer in the part pupils see before answering', () => {
    for (const i of all) {
      if (i.kind === 'hierarchy') continue; // practice only
      const seen = JSON.stringify(itemToRow(i).content);
      if ('why' in i && i.why) expect(seen, i.id).not.toContain(JSON.stringify(i.why));
      if (i.kind === 'short') expect(seen, i.id).not.toContain('accept');
      if (i.kind === 'table') expect(seen, i.id).not.toMatch(/"why"|"text":"[^"]/);
    }
  });
  it('keeps J277 questions and their progress ids', () => {
    expect(bundledCsItems).toHaveLength(64);
    setCsItems(bundledCsItems.map((i) => rowToItem(itemToRow(i))));
    expect(csQuestions.map((q) => q.id)).toEqual(bundledCsItems.map((i) => i.id));
    expect(csQuestions.every((q) => q.check || q.recall || q.explain)).toBe(true);
    setCsItems();
  });
});

describe('HCI', () => {
  it('has 20 practice questions in each subsection and 80 in total', () => {
    const n = (spec: string) => findItems({ qualification: 'j836-r050', spec }).length;
    expect(['2.1', '2.2', '2.3', '2.4'].map(n)).toEqual([20, 20, 20, 20]);
    expect(findItems({ topic: 'r050-ta2' })).toHaveLength(80);
  });
});

describe('new papers', () => {
  it.each(fresh.map((p) => [p.paper.id, p] as const))('%s follows the OCR structure', (_, p) => {
    const pool = new Map([...bundled.items, ...p.items].map((i) => [i.id, i]));
    const [a, b] = p.sections.map((s) => s.items.map((id) => pool.get(id)!));
    const total = (l: Item[]) => l.reduce((t, i) => t + i.marks, 0);
    expect([total(a), total(b), p.paper.marks, p.paper.minutes]).toEqual([15, 55, 70, 90]);
    expect(b.filter((i) => i.kind === 'practical').map((i) => i.marks)).toEqual([8]);
    expect(b.filter((i) => i.kind === 'written' && i.levels).map((i) => i.marks)).toEqual([9]);
    // No question from another paper.
    const used = new Set(bundled.papers.flatMap((x) => x.sections.flatMap((s) => s.items)));
    expect([...a, ...b].filter((i) => used.has(i.id))).toEqual([]);
  });
  it('protected questions have no hints and are marked protected', () => {
    for (const i of mock02.items) {
      expect(i.visibility).toBe('protected');
      expect(i.hint ?? i.hints).toBeUndefined();
    }
  });
});

describe('Quick Marks', () => {
  const get = (id: string) => quickRecall.find((i) => i.id === id)!;
  it('every question marks itself, and the right answer earns full marks', () => {
    for (const i of quickRecall) {
      expect(marksItself(i), i.id).toBe(true);
      const o = mark(i, perfect(i));
      expect([o.score, o.auto, !!o.pending], i.id).toEqual([i.marks, true, false]);
      expect(o.lines.every((l) => l.ok !== null)).toBe(true);
    }
  });
  it('all self-marking questions in new papers give full marks for the right answer', () => {
    for (const i of fresh.flatMap((p) => p.items).filter((x) => marksItself(x) || x.kind === 'short'))
      expect(mark(i, perfect(i)).score, i.id).toBe(i.marks);
  });
  it('gives no credit twice, in any order, and accepts other wording', () => {
    const t = get('qr-threats');
    expect(mark(t, { answers: ['DoS', 'hackers', 'Malware'] }).score).toBe(3);
    expect(mark(t, { answers: ['virus', 'worm', 'phishing'] }).score).toBe(2);
    expect(mark(t, { answers: ['malware', 'malware', ''] }).score).toBe(1);
  });
  it('never leaves an answer for review', () => {
    const o = mark(get('qr-threats'), { answers: ['aliens', 'rain', ''] });
    expect([o.score, o.auto]).toEqual([0, true]);
    expect(o.lines[0].ok).toBe(false);
  });
  it('accepts a small spelling mistake but not a different word', () => {
    const m = get('qr-malware') as ShortItem;
    expect(mark(m, { answers: ['ransomeware', 'spywear', 'trojen', 'worm'] }).score).toBeGreaterThanOrEqual(3);
    expect(closeGroup('worn', m.accept)).toBe(-1);
    // Scareware is one step from nothing on this list and is social engineering.
    expect(mark(m, { answers: ['scareware', 'phishing', '', ''] }).score).toBe(0);
    const v = get('qr-validation-word') as ShortItem;
    expect(mark(v, { answers: ['verification'] }).score).toBe(0);
  });
  it('a rejected answer is never rescued by spelling tolerance', () => {
    for (const i of quickRecall)
      if (i.kind === 'short')
        for (const r of i.reject ?? []) expect(mark(i, { answers: [r] }).score, `${i.id}: ${r}`).toBe(0);
  });
  it('a justification only counts with the right data type', () => {
    const t = get('qr-data-type-table') as TableItem;
    const cells = (perfect(t) as { cells: Record<string, string> }).cells;
    expect(mark(t, { cells: { ...cells, '0-2': 'Integer' } }).score).toBe(t.marks - 2);
    expect(mark(t, { cells: { ...cells, '0-3': 'It is always a whole number.' } }).score).toBe(t.marks - 1);
  });
  it('gives no word bank for typed answers, even with full support', () => {
    expect((applySupport(get('qr-threats'), 'full') as ShortItem).bank).toBeUndefined();
  });
});

describe('active bank', () => {
  it('can be swapped and restored', () => {
    setBank({ ...bundled, items: [quickRecall[0]] });
    expect(findItems()).toHaveLength(1);
    setBank(bundled, bundledCsItems);
    expect(findItems()).toHaveLength(386);
  });
  it('reads paper numbering', () => {
    const p = rowToPaper({
      id: 'x', course: 'j836-r050', unit: 'j836-r050', series: 'special', number: 1, support: 'none', difficulty: 'standard',
      title: 'T', subtitle: '', minutes: 90, marks: 2, source: '', structure: {}, status: 'published', visibility: 'practice',
      feedback: 'on_release', released: false, version: 3, questions: 1,
      sections: [{ title: 'A', items: [{ id: 'q', number: '4', part: '(b)' }] }],
    });
    expect([p.numbering, p.version, p.sections[0].items]).toEqual([{ q: '4(b)' }, 3, ['q']]);
  });
});
