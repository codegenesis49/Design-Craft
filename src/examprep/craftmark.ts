// CraftMark AI: the seam where an AI marker can suggest marks for written
// and design answers. No provider is enabled, so nothing leaves the browser
// and nothing costs money. A future provider would run server-side (an edge
// function holding its own key) and its suggestions are always labelled
// 'ai' until a teacher confirms them, which relabels them 'teacher'.
import type { Item, MarkingSource } from './types';

export type CraftMarkRequest = {
  itemId: string;
  kind: Item['kind'];
  marks: number;
  answer: string; // the learner's text, or a JSON summary of a design
};

export type CraftMarkSuggestion = {
  score: number;
  points: string[]; // mark-point ids the marker thinks are present
  comment: string;
  source: Extract<MarkingSource, 'ai'>;
};

export interface CraftMarkProvider {
  readonly name: string;
  readonly enabled: boolean;
  suggest(req: CraftMarkRequest): Promise<CraftMarkSuggestion | null>;
}

/** The default: no provider. The UI offers self-assessment and teacher review. */
export const disabledProvider: CraftMarkProvider = {
  name: 'none',
  enabled: false,
  suggest: async () => null,
};

let provider: CraftMarkProvider = disabledProvider;
export const craftMark = () => provider;
/** For tests or a future server-backed provider. */
export function setCraftMarkProvider(p: CraftMarkProvider) {
  provider = p;
}

/** Items CraftMark could help with: open-ended written and design answers. */
export const craftMarkable = (item: Item) =>
  item.kind === 'written' || item.kind === 'practical';
