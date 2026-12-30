// ExamPrep flashcards for R050. Original wording, linked to the same
// hierarchy as the question bank (qualification > topic area > sub-topic >
// spec point), so no curriculum table is duplicated. Each card has a version
// number: when a card's wording changes, bump `v` and saved progress for the
// old version is treated as a new card.
//
// Flashcards never contain marking keys for exam questions. Typed answers
// are checked only on short recall cards (terms, names, symbols) with the
// same accepted-answer rules as short questions; explanation cards are
// flip-and-rate only.
import type { FigureName } from '../types';

export type CardKind =
  | 'definition'
  | 'reverse'
  | 'scenario'
  | 'compare'
  | 'visual'
  | 'advdis'
  | 'vocab'
  | 'misconception'
  | 'command';

export const CARD_KIND_LABEL: Record<CardKind, string> = {
  definition: 'Definition',
  reverse: 'Name the term',
  scenario: 'Scenario',
  compare: 'Compare',
  visual: 'Recognise it',
  advdis: 'Advantages and disadvantages',
  vocab: 'Technical vocabulary',
  misconception: 'Misconception',
  command: 'Command words',
};

export type CardVisual =
  | 'flow-terminator'
  | 'flow-process'
  | 'flow-decision'
  | 'flow-io'
  | 'flow-arrow'
  | 'wire-image'
  | 'wire-button'
  | 'wire-nav'
  | 'wire-text'
  | 'mind-central'
  | 'mind-sub'
  | FigureName;

export type Flashcard = {
  id: string;
  v: number;
  qualification: 'j836-r050' | 'j277';
  topic: string; // TopicArea id
  subtopic: string;
  spec: string;
  kind: CardKind;
  front: string;
  back: string;
  /** Accepted typed answers (short recall cards only). */
  answers?: string[];
  visual?: CardVisual;
  /** Shown after the answer: why, or a memory hook. */
  note?: string;
};

/**
 * The deck in use. It starts empty: the cards come from the database, for people
 * with an account (catalogue.ts). None of their wording ships with the site.
 */
export const flashcards: Flashcard[] = [];
/** Replace the active catalogue before mounting the ExamPrep screens. */
export function setFlashcardCatalogue(cards: readonly Flashcard[]) {
  flashcards.splice(0, flashcards.length, ...cards);
}

export const getCard = (id: string) => flashcards.find((c) => c.id === id);
/** Progress key: a changed card (new version) starts fresh. */
export const cardKey = (c: Flashcard) => `${c.id}@${c.v}`;

