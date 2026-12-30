import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { parseCatalogue, fetchFlashcardCatalogue } from '../examprep/catalogue';
import { cardKey, flashcards, setFlashcardCatalogue } from '../examprep/bank/flashcards';
import { bundledFlashcards } from '../../scripts/content/flashcards/r050';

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
    expect(ranges).toEqual(Array.from({length: Math.floor(bundledFlashcards.length/100)+1},(_,i)=>[i*100,i*100+99]));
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

it('covers the six R050 impacts and keeps exam technique out of subject decks', () => {
  expect(bundledFlashcards.some(c=>c.kind==='command')).toBe(false);
  const cyber=bundledFlashcards.filter(c=>c.topic==='r050-ta4');
  const impacts=cyber.filter(c=>c.spec==='4.2');
  for(const term of ['data destruction','data manipulation','data modification','data theft','denial of service','identity theft']){
    expect(impacts.some(c=>c.front.toLowerCase().includes(term) && c.back.length>60)).toBe(true);
  }
  expect(cyber[55].id).toBe('fc-destroy');
  for(const term of ['data erasure','data sanitation','magnetic wipe','physical destruction']){
    expect(cyber[55].back.toLowerCase()).toContain(term);
  }
});
