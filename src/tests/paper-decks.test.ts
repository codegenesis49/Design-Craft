import { expect, it } from 'vitest';
import { parseCatalogue } from '../examprep/catalogue';
import { bundledFlashcards } from '../../scripts/content/flashcards/r050';
import { paperOneCards } from '../../scripts/content/flashcards/paper-one';
import { paperTwoCards } from '../../scripts/content/flashcards/paper-two';
import { units } from '../examprep/j277';

it('keeps J277 and R050 distinct even when specification numbers overlap', () => {
  const cs = parseCatalogue([...paperOneCards, ...paperTwoCards], 'j277');
  for (const u of units) expect(cs.some(c=>c.topic===u.code)).toBe(true);
  expect(() => parseCatalogue(cs)).toThrow();
  expect(() => parseCatalogue([...bundledFlashcards], 'j277')).toThrow();
  const all = [...cs,...bundledFlashcards];
  expect(new Set(all.map(c=>c.id)).size).toBe(all.length);
});
it('keeps HCI practice balanced and design tasks contextual', () => {
  for(const spec of ['2.1','2.2','2.3','2.4']) {
    expect(bundledFlashcards.filter(c=>c.topic==='r050-ta2' && c.spec===spec).length).toBeGreaterThanOrEqual(15);
  }
  const design=bundledFlashcards.filter(c=>c.topic==='r050-ta1');
  expect(design.some(c=>c.kind==='command')).toBe(false);
  expect(design.some(c=>c.front.includes('Relay'))).toBe(true);
});
