// Flashcard progress and spaced repetition (a simple Leitner scheme that a
// teacher can read and check). Self-reported confidence (Again / Not sure /
// Got it) is kept apart from demonstrated knowledge (typed answers that
// matched an accepted answer). A card only counts as secure after it has
// been recalled correctly over spaced reviews, never from one answer.
import { flashcards, cardKey, type Flashcard } from './bank/flashcards';
import { allItems, getTopic } from './bank';
import type { ExamState } from './store';

export type Rating = 'again' | 'unsure' | 'got';
export const RATING_LABEL: Record<Rating, string> = {
  again: 'Again',
  unsure: 'Not sure',
  got: 'Got it',
};

export type CardState = {
  box: number; // 0..5
  due: string; // ISO
  seen: number;
  again: number;
  unsure: number;
  got: number;
  typed: number;
  typedRight: number;
  last?: Rating;
  lastAt?: string;
};

/** Days until the next review for each box. */
export const INTERVAL_DAYS = [0, 1, 3, 7, 14, 30];
const MIN = 60_000;
const DAY = 86_400_000;

export const fresh = (): CardState => ({
  box: 0,
  due: new Date(0).toISOString(),
  seen: 0,
  again: 0,
  unsure: 0,
  got: 0,
  typed: 0,
  typedRight: 0,
});

export function rate(
  prev: CardState | undefined,
  r: Rating,
  opts: { now?: Date; typed?: boolean | null } = {},
): CardState {
  const now = opts.now ?? new Date();
  const s = { ...(prev ?? fresh()) };
  s.seen++;
  s.last = r;
  s.lastAt = now.toISOString();
  if (opts.typed !== undefined && opts.typed !== null) {
    s.typed++;
    if (opts.typed) s.typedRight++;
  }
  if (r === 'again') {
    s.again++;
    s.box = 0;
    s.due = new Date(now.getTime() + 10 * MIN).toISOString();
  } else if (r === 'unsure') {
    s.unsure++;
    s.box = Math.min(s.box, 1);
    s.due = new Date(now.getTime() + DAY).toISOString();
  } else {
    s.got++;
    // A wrong typed answer can never move a card up, whatever the rating.
    if (opts.typed !== false) s.box = Math.min(5, s.box + 1);
    s.due = new Date(
      now.getTime() + INTERVAL_DAYS[Math.max(1, s.box)] * DAY,
    ).toISOString();
  }
  return s;
}

export type CardLevel = 'new' | 'learning' | 'secure';
/** Secure needs spaced success (box 3+) and, for typed cards, a correct typed answer. */
export function cardLevel(c: Flashcard, s?: CardState): CardLevel {
  if (!s || !s.seen) return 'new';
  const proven = !c.answers || s.typedRight > 0;
  return s.box >= 3 && proven ? 'secure' : 'learning';
}

export const isDue = (s: CardState | undefined, now = new Date()) =>
  !!s && s.seen > 0 && new Date(s.due).getTime() <= now.getTime();

export const stateOf = (st: ExamState, c: Flashcard) => st.cards?.[cardKey(c)];

export type Deck = {
  topic?: string;
  subtopic?: string;
  spec?: string;
  kinds?: Flashcard['kind'][];
};
export function deckCards(d: Deck): Flashcard[] {
  return flashcards.filter(
    (c) =>
      (!d.topic || c.topic === d.topic) &&
      (!d.subtopic || c.subtopic === d.subtopic) &&
      (!d.spec || c.spec === d.spec || c.spec.startsWith(d.spec + '.')) &&
      (!d.kinds?.length || d.kinds.includes(c.kind)),
  );
}

export function cardStats(st: ExamState, cards: Flashcard[] = flashcards) {
  let studied = 0,
    due = 0,
    secure = 0,
    again = 0,
    unsure = 0,
    got = 0,
    typed = 0,
    typedRight = 0;
  const mistakes: Flashcard[] = [];
  const now = new Date();
  for (const c of cards) {
    const s = stateOf(st, c);
    if (!s?.seen) continue;
    studied++;
    if (isDue(s, now)) due++;
    if (cardLevel(c, s) === 'secure') secure++;
    again += s.again;
    unsure += s.unsure;
    got += s.got;
    typed += s.typed;
    typedRight += s.typedRight;
    if (s.again >= 2 || s.typed - s.typedRight >= 2) mistakes.push(c);
  }
  const ratings = again + unsure + got;
  return {
    total: cards.length,
    studied,
    due,
    secure,
    /** Self-reported: share of ratings that were "Got it". */
    confidence: ratings ? got / ratings : null,
    /** Demonstrated: share of typed answers that matched. */
    accuracy: typed ? typedRight / typed : null,
    typed,
    mistakes,
  };
}

/** Cards most recently rated Again or typed wrongly. */
export const incorrectCards = (st: ExamState) =>
  flashcards.filter((c) => {
    const s = stateOf(st, c);
    return s && (s.last === 'again' || s.typed > s.typedRight);
  });

// ----------------------------------------- links to exam-question results
export type Weakness = {
  subtopic: string;
  spec: string;
  title: string;
  topicCode: string;
  score: number;
  max: number;
  items: number;
};
/**
 * Spec points where first attempts at questions scored under 60% across at
 * least two questions. Used to recommend flashcards and more practice.
 */
export function weakSpecs(st: ExamState): Weakness[] {
  const by = new Map<string, Weakness>();
  for (const item of allItems) {
    const a = st.attempts[item.id]?.find((x) => !x.pending);
    if (!a || !item.spec) continue;
    const t = getTopic(item.topic);
    const sub = t?.subtopics.find((x) => x.id === item.subtopic);
    const key = item.spec;
    const w = by.get(key) ?? {
      subtopic: item.subtopic,
      spec: item.spec,
      title: sub?.title ?? item.spec,
      topicCode: t?.code ?? '',
      score: 0,
      max: 0,
      items: 0,
    };
    w.score += a.score;
    w.max += a.max;
    w.items++;
    by.set(key, w);
  }
  return [...by.values()]
    .filter((w) => w.items >= 2 && w.max > 0 && w.score / w.max < 0.6)
    .filter((w) => deckCards({ spec: w.spec }).length > 0)
    .sort((a, b) => a.score / a.max - b.score / b.max);
}

/** Build a study queue: due cards first, then new cards, in order or shuffled. */
export function queue(
  st: ExamState,
  cards: Flashcard[],
  opts: { set: 'all' | 'due' | 'bookmarks' | 'incorrect'; shuffle: boolean },
): Flashcard[] {
  const now = new Date();
  let list = cards;
  if (opts.set === 'due')
    list = cards.filter((c) => {
      const s = stateOf(st, c);
      return !s?.seen || isDue(s, now);
    });
  if (opts.set === 'bookmarks')
    list = cards.filter((c) => st.cardMarks?.includes(c.id));
  if (opts.set === 'incorrect') {
    const wrong = new Set(incorrectCards(st).map((c) => c.id));
    list = cards.filter((c) => wrong.has(c.id));
  }
  if (!opts.shuffle) return list;
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
