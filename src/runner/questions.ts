// Turns question bank items into gate questions: one short thing to read and
// two or three answers, one for each lane. Multiple-choice questions are used
// as they are. Linking and sorting questions give one gate question per line.
import { shuffle } from '../examprep/support';
import type { Item } from '../examprep/types';

export type GateQuestion = {
  id: string; // bank question, with the line number where there are several
  topic: string;
  ask: string;
  /** The thing being asked about, when the bank keeps it apart. */
  item?: string;
  /** By lane, left to right. null is a closed lane. */
  options: (string | null)[];
  answer: number;
  why: string;
};

export const GATE_KINDS = ['choice', 'match', 'categorise'];
const LONGEST_ASK = 300;
const LONGEST_OPTION = 75;
const CATCH_ALL = /^(all|none|both|neither|any)\b|\bof (these|the above)\b/i;

/** Can this catalogue entry become a gate question? Pictures and scenarios need more room. */
export const suits = (i: Item) =>
  GATE_KINDS.includes(i.kind) && !i.context && !i.figure && !i.images?.length && i.visibility !== 'protected' && i.style !== 'practical';

const sentences = (text: string) => text.replace(/\s+/g, ' ').trim().match(/[^.?!]+(?:[.?!]+(?=\s|$)|[.?!]+\S[^.?!]*)*[.?!]*/g)?.map((s) => s.trim()) ?? [];

/** Leaves out paper instructions, such as "Tick (✓) one box." */
export function clean(prompt: string) {
  return prompt
    .replace(/Tick \(✓\) (one|two|the correct) box(es)?\.?/gi, '')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

/** "Identify whether each is data or information." asked about one thing. */
export function askAbout(prompt: string) {
  return sentences(clean(prompt))
    .filter((s) => !/\b(marks?|cards?|bank|not used|more than (once|one)|divided into)\b/i.test(s))
    .join(' ')
    .replace(/^Tick \(✓\)/i, 'Choose')
    .replace(/\bEach\b/g, 'This')
    .replace(/\b(each|every)\b/g, 'this');
}

/** "Draw a line to link each attack to its main impact." → "Which main impact fits this attack?" */
export function askMatch(prompt: string) {
  const m = /\b(?:link|from|match) each (.+?) to (.+?)[.:]?$/i.exec(sentences(prompt)[0] ?? '');
  if (!m) return 'Which one matches this?';
  const what = m[2]
    .replace(/^(its|the|a|an|one)\s+/i, '')
    .replace(/^(most )?(suitable|relevant|appropriate|correct)\s+/i, '')
    .replace(/\s+(that|whose|used|it|which|where|for)\b.*$/i, '');
  return /^what\b/.test(what) ? `Which one matches this ${m[1]}?` : `Which ${what} fits this ${m[1]}?`;
}

type Draft = Omit<GateQuestion, 'options' | 'answer'> & { right: string; wrong: string[] };

function lay({ right, wrong, ...q }: Draft, seed: string): GateQuestion | null {
  const others = shuffle([...new Set(wrong)].filter((w) => w !== right), seed)
    .sort((a, b) => Number(CATCH_ALL.test(a)) - Number(CATCH_ALL.test(b)))
    .slice(0, 2);
  const all = [right, ...others];
  if (!others.length || CATCH_ALL.test(right) || all.some((o) => !o || o.length > LONGEST_OPTION)) return null;
  if (!q.ask || q.ask.length + (q.item?.length ?? 0) > LONGEST_ASK) return null;
  const mixed: (string | null)[] = shuffle(all, seed + ':lanes');
  // Two answers use the outside lanes, so nobody answers by standing still.
  if (mixed.length === 2) mixed.splice(1, 0, null);
  return { ...q, options: mixed, answer: mixed.indexOf(right) };
}

export function toGates(i: Item, seed: string): GateQuestion[] {
  if (i.stub || !suits(i)) return [];
  const base = { topic: i.topic };
  const out: (GateQuestion | null)[] = [];
  if (i.kind === 'choice')
    out.push(lay({ ...base, id: i.id, ask: (/^(true|false)$/i.test(i.options[0]) ? 'True or false? ' : '') + clean(i.prompt), why: i.why, right: i.options[i.answer], wrong: i.options.filter((_, n) => n !== i.answer) }, seed + i.id));
  if (i.kind === 'match')
    i.left.forEach((item, n) => {
      const right = i.right[i.pairs[n]];
      if (right === undefined) return;
      out.push(lay({ ...base, id: `${i.id}#${n}`, ask: askMatch(i.prompt), item, why: i.whys?.[n] || `“${item}” goes with “${right}”.`, right, wrong: i.right.filter((_, k) => k !== i.pairs[n]) }, seed + i.id + n));
    });
  if (i.kind === 'categorise')
    i.cards.forEach((c, n) => {
      if (c.category < 0) return;
      const right = i.categories[c.category];
      out.push(lay({ ...base, id: `${i.id}#${n}`, ask: askAbout(i.prompt), item: c.text, why: c.why, right, wrong: i.categories.filter((_, k) => k !== c.category) }, seed + i.id + n));
    });
  return out.filter((q): q is GateQuestion => !!q);
}

/**
 * The order of a run. Bank questions take turns, so two lines of one sorting
 * question are far apart, and close copies (one family) never follow closely.
 */
export function deal(items: Item[], seed: string): GateQuestion[] {
  const families = new Map<string, GateQuestion[]>();
  for (const i of shuffle(items, seed)) {
    const key = i.family ?? i.id;
    families.set(key, [...(families.get(key) ?? []), ...shuffle(toGates(i, seed), seed + i.id)]);
  }
  const queues = [...families.values()].filter((q) => q.length);
  const out: GateQuestion[] = [];
  while (queues.some((q) => q.length)) for (const q of queues) if (q.length) out.push(q.shift()!);
  return out;
}

/** Which bank questions to fetch for a run: a spread of specification points. */
export function gather(pool: Item[], seed: string, most = 24): string[] {
  const points = new Map<string, Item[]>();
  for (const i of shuffle(pool.filter(suits), seed)) {
    const key = i.topic + (i.spec ?? '');
    points.set(key, [...(points.get(key) ?? []), i]);
  }
  const queues = shuffle([...points.values()], seed + ':points');
  const out: string[] = [];
  while (out.length < most && queues.some((q) => q.length))
    for (const q of queues) {
      const next = q.shift();
      if (next && out.length < most) out.push(next.id);
    }
  return out;
}
