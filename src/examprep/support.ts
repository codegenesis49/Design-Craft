// Support level is separate from difficulty. A hard question can be heavily
// scaffolded in Guided Practice and the same question can be asked with no
// help in an Independent paper. Support is applied as a pure transform of the
// bank item, so marking, storage and the bank itself stay unchanged.
//
//   full     Guided Practice: word banks, optional hints, sentence starters,
//            design scaffolds, and in topic practice a worked example row
//            in longer tables (not in full papers, which keep 70 marks).
//   reduced  Intermediate Practice: word banks that are part of the question
//            stay, hints stay, no starters or worked examples.
//   none     Independent, Mock and Mastery: only the support the real exam
//            gives. Word banks added for practice are removed, so recall is
//            tested unaided and answers are typed.
import { allItems, getItem } from './bank';
import type { CommandWord, Item, Paper, ShortItem, TableItem } from './types';

export type SupportLevel = 'full' | 'reduced' | 'none';

export const SUPPORT_LABEL: Record<SupportLevel, string> = {
  full: 'Full support',
  reduced: 'Some support',
  none: 'Exam conditions',
};
export const SUPPORT_DETAIL: Record<SupportLevel, string> = {
  full: 'Word banks, hints, sentence starters and worked examples.',
  reduced: 'Fewer word banks and no sentence starters.',
  none: 'Only what the real exam gives you. Answers are typed from memory.',
};

/** OCR formats where the list of options is part of the question itself. */
const INHERENT_BANK = new Set(['F06']);

const STARTERS: Partial<Record<CommandWord, string[]>> = {
  explain: ['One reason is …', 'This means that …', 'As a result, …'],
  describe: ['… is used to …', 'It works by …', 'For example, …'],
  justify: [
    '… is the best choice because …',
    'This is important for … because …',
  ],
  compare: ['Both … and … ', 'However, … whereas …'],
  discuss: [
    'One advantage for … is … because …',
    'On the other hand, …',
    'Overall, I think … because …',
  ],
  evaluate: [
    'A strength of … is …',
    'A weakness of … is …',
    'Overall, … because …',
  ],
};
const ADV_STARTERS = [
  'An advantage is … because …',
  'A disadvantage is … because …',
];

/** Sentence starters for a written question in Guided Practice. */
export function startersFor(item: Item): string[] {
  if (item.kind !== 'written') return [];
  if (item.format === 'F12') return ADV_STARTERS;
  return STARTERS[item.command ?? 'explain'] ?? STARTERS.explain!;
}

// Deterministic shuffle, so a bank never gives the answer away by its order
// and the same question always shows the same bank.
function seeded(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}
export function shuffle<T>(list: T[], seed: string): T[] {
  const r = seeded(seed);
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** A word bank for a short answer: one answer per mark plus distractors from the same sub-topic. */
export function shortBank(item: ShortItem): string[] {
  const right = item.accept.map((g) => g[0]);
  const taken = new Set(item.accept.flat().map((s) => s.toLowerCase()));
  const others = allItems
    .filter(
      (o): o is ShortItem =>
        o.kind === 'short' && !o.stub && o.id !== item.id && o.subtopic === item.subtopic,
    )
    .flatMap((o) => o.accept.map((g) => g[0]))
    .concat(item.others ?? [])
    .filter((s) => !taken.has(s.toLowerCase()));
  const distractors = shuffle([...new Set(others)], item.id).slice(
    0,
    Math.max(2, Math.min(4, right.length)),
  );
  return shuffle([...right, ...distractors], item.id + ':bank');
}

/** Table in Guided Practice: the first answer row is filled in as an example. */
function withExample(item: TableItem): TableItem {
  const answerRows = item.rows.filter((r) =>
    r.some((c) => 'bank' in c || 'text' in c),
  );
  if (
    answerRows.length < 3 ||
    item.rows.some((r) => r.some((c) => 'check' in c))
  )
    return item;
  const r0 = item.rows.indexOf(answerRows[0]);
  let given = 0;
  const rows = item.rows.map((row, r) =>
    r !== r0
      ? row
      : row.map((c) => {
          if ('bank' in c) {
            given++;
            return { given: c.bank[0] };
          }
          if ('text' in c) {
            given++;
            return { given: c.text };
          }
          return c;
        }),
  );
  // Tokens used by the example leave the bank.
  const used = item.rows[r0].flatMap((c) => ('bank' in c ? [c.bank[0]] : []));
  return {
    ...item,
    rows,
    marks: Math.max(1, item.marks - given),
    bank: item.reuse
      ? item.bank
      : item.bank?.filter(
          (t, i, all) => !used.includes(t) || all.indexOf(t) !== i,
        ),
    example: true,
  };
}

/** The item as it is asked at this support level. */
export function applySupport(
  item: Item,
  level: SupportLevel,
  opts: { examples?: boolean } = {},
): Item {
  if (item.stub) return item;
  if (level === 'full') {
    if (item.kind === 'short' && !item.bank && !item.auto)
      return { ...item, bank: shortBank(item) };
    if (item.kind === 'written' && !item.starters)
      return { ...item, starters: startersFor(item) };
    // Worked examples remove marks, so full papers (70 marks) leave them out.
    if (item.kind === 'table' && opts.examples !== false)
      return withExample(item);
    if (item.kind === 'practical')
      return {
        ...item,
        scaffold: {
          start: 'partial',
          words: item.scaffold?.words ?? practicalWords(item),
        },
      };
    return item;
  }
  if (level === 'reduced') {
    return { ...item, hint: item.hint };
  }
  // Exam conditions: practice-only word banks go; recall is typed.
  const { hint: _hint, hints: _hints, ...rest } = item;
  void [_hint, _hints];
  const bare = rest as Item;
  if (
    bare.kind === 'table' &&
    bare.bank &&
    !INHERENT_BANK.has(bare.format ?? '')
  )
    return { ...bare, bank: undefined, recall: true };
  if (bare.kind === 'label') return { ...bare, bank: [], recall: true };
  // Independent design tasks start from an empty canvas with no word bank.
  if (bare.kind === 'practical')
    return { ...bare, scaffold: { start: 'empty' } };
  return bare;
}

/** Total marks of a list of items at a support level. */
export const supportedMarks = (items: Item[], level: SupportLevel) =>
  items.reduce((n, it) => n + applySupport(it, level).marks, 0);

export const SERIES_LABEL: Record<Paper['series'], string> = {
  guided: 'Guided Practice',
  intermediate: 'Intermediate Practice',
  independent: 'Independent Practice Paper',
  mock: 'Mock Examination',
  mastery: 'Mastery Challenge',
  special: 'Specials',
};
export const SERIES_ORDER: Paper['series'][] = [
  'guided',
  'intermediate',
  'independent',
  'mock',
  'mastery',
  'special',
];
export const DIFFICULTY_LABEL: Record<Paper['difficulty'], string> = {
  foundation: 'Foundation',
  standard: 'Standard',
  challenging: 'Challenging',
};
/** "Guided Practice 01". The scenario name is shown second. */
export const paperName = (p: Paper) =>
  `${SERIES_LABEL[p.series]} ${String(p.number).padStart(2, '0')}`;
/** A paper's question as it is asked at the paper's support level. */
export const paperItem = (p: Paper, id: string) => {
  const it = getItem(id);
  return it && applySupport(it, p.support, { examples: false });
};

/** Guided design word bank: the labels named in the task's requirements. */
function practicalWords(item: Extract<Item, { kind: 'practical' }>) {
  // Screen and poster tasks often list the parts themselves: "Search bar".
  const parts = item.requirements.filter((r) => !/^annotation/i.test(r));
  if (
    (item.tool === 'wireframe' || item.tool === 'visualisation') &&
    parts.length > 2 &&
    parts.every((r) => r.length < 30 && !r.endsWith('.'))
  )
    return parts;
  const words = item.criteria
    .filter((c) => c.tag === 'point')
    .map((c) =>
      c.text
        .replace(/^Content:\s*/i, '')
        .split(/[(:]/)[0]
        .trim(),
    )
    .filter((w) => w.length > 2 && w.length < 40);
  return [...new Set(words)];
}
