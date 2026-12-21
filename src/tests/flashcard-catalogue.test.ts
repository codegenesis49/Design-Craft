import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { parseCatalogue, fetchFlashcardCatalogue } from '../examprep/catalogue';
import { bundledFlashcards, cardKey, flashcards, setFlashcardCatalogue } from '../examprep/bank/flashcards';

describe('database flashcard catalogue', () => {
  it('preserves the exact id and version and removes database nulls', () => {
    const first = bundledFlashcards[0];
    const [card] = parseCatalogue([{ ...first, answers: null, note: null, visual: null }]);
    expect(cardKey(card)).toBe(cardKey(first));
    expect(card.answers).toBeUndefined();
  });
  it('rejects invalid rows and duplicate IDs', () => {
    const first = bundledFlashcards[0];
    expect(() => parseCatalogue([first, first])).toThrow();
    expect(() => parseCatalogue([{ ...first, kind: 'unknown' }])).toThrow();
    expect(() => parseCatalogue([{ ...first, answers: [''] }])).toThrow();
  });
  it('fetches all pages, including the final partial page', async () => {
    let start = 0, end = 0;
    const ranges: number[][] = [];
    const chain = {
      select: () => chain, eq: () => chain, order: () => chain,
      range: (a: number, b: number) => { start = a; end = b; ranges.push([a,b]); return chain; },
      abortSignal: async () => ({ data: bundledFlashcards.slice(start, end + 1), error: null }),
    };
    const client = { from: () => chain } as unknown as SupabaseClient;
    const result = await fetchFlashcardCatalogue(client, new AbortController().signal);
    expect(result.map(cardKey)).toEqual(bundledFlashcards.map(cardKey));
    expect(ranges).toEqual([[0,99],[100,199],[200,299]]);
  });
  it('never partially replaces the catalogue on a failed page', async () => {
    const chain = {
      select: () => chain, eq: () => chain, order: () => chain, range: () => chain,
      abortSignal: async () => ({ data: null, error: { message: 'offline' } }),
    };
    const client = { from: () => chain } as unknown as SupabaseClient;
    await expect(fetchFlashcardCatalogue(client, new AbortController().signal)).rejects.toThrow();
  });
  it('uses a successful empty catalogue without restoring unpublished cards', () => {
    try {
      setFlashcardCatalogue(parseCatalogue([]));
      expect(flashcards).toEqual([]);
    } finally { setFlashcardCatalogue(bundledFlashcards); }
  });
});
