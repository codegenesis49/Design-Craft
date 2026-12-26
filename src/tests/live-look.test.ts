import { describe, expect, it } from 'vitest';
import {
  CHARACTERS,
  CLOTH,
  COLOURS,
  EXTRAS,
  HAIR,
  MOVES,
  SKINS,
  STYLES,
  asPerson,
  cleanLook,
  defaultLook,
  fontOf,
  isPerson,
  personOf,
  withFont,
  pinFrom,
  randomLook,
} from '../live/look';
import { giftFor, giftOfClass } from '../live/gifts';

describe('game PIN box', () => {
  it.each([
    ['437363', '437363'],
    ['437 363', '437363'],
    ['437-363\n', '437363'],
    ['PIN: 437 363', '437363'],
    ['https://itcraftlab.uk/#/join-game?pin=437363', '437363'],
    ['http://localhost:4260/#/join-game?pin=437363', '437363'],
    ['43', '43'],
    ['abc', ''],
  ])('reads %j', (text, pin) => expect(pinFrom(text)).toBe(pin));
});

describe('character looks', () => {
  const valid = (l: ReturnType<typeof randomLook>) =>
    [
      [l.h, COLOURS],
      [l.a, EXTRAS],
      [l.m, MOVES],
    ].every(([n, list]) => (list as readonly unknown[])[n as number] !== undefined) &&
    [l.c, l.f].every((n) => Number.isInteger(n) && n >= 0 && n < 64) &&
    CHARACTERS.length === 16;

  it('gives the same nickname the same character every time', () => {
    expect(defaultLook('BlueFalcon')).toEqual(defaultLook('BlueFalcon'));
    expect(valid(defaultLook(''))).toBe(true);
  });
  it('spreads nicknames over many characters', () => {
    const seen = Array.from({ length: 200 }, (_, i) => defaultLook('Player ' + i).c);
    expect(new Set(seen).size).toBeGreaterThan(12);
  });
  it('never trusts a stored look', () => {
    const good = { c: 4, h: 4, a: 5, f: 1, m: 4 };
    expect(cleanLook(good, 'x')).toEqual(good);
    for (const bad of [null, undefined, 'x', [], { c: 99 }, { ...good, h: -1 }, { ...good, f: '<b>' }, { ...good, m: 1.5 }])
      expect(valid(cleanLook(bad, 'x'))).toBe(true);
  });
  it('makes valid surprises', () => {
    for (let i = 0; i < 200; i++) expect(valid(randomLook())).toBe(true);
  });
});

describe('people', () => {
  const start = { c: 4, h: 3, a: 2, f: 5, m: 1 };
  it('fits every person into the numbers the server accepts', () => {
    const seen = new Set<string>();
    SKINS.forEach((_, skin) =>
      STYLES.forEach((_, style) =>
        HAIR.forEach((_, hair) => {
          const look = asPerson(start, { skin, style, hair });
          expect(isPerson(look)).toBe(true);
          expect(personOf(look)).toEqual({ skin, style, hair });
          expect(fontOf(look)).toBe(5);
          for (const n of Object.values(look)) expect(n).toBeLessThanOrEqual(63);
          expect(cleanLook(look, 'x')).toEqual(look);
          seen.add(JSON.stringify(look));
        }),
      ),
    );
    expect(seen.size).toBe(6 * 8 * 8);
    expect(CLOTH).toHaveLength(HAIR.length);
  });
  it('keeps hair colour when the lettering changes', () => {
    const look = withFont(asPerson(start, { hair: 6 }), 2);
    expect([personOf(look).hair, fontOf(look)]).toEqual([6, 2]);
  });
});

describe('full-screen celebrations', () => {
  it('play at 3, 5, 10 and every five after', () => {
    expect([1, 2, 3, 4, 5, 6, 10, 11, 15].map(giftFor)).toEqual([
      null, null, 'rocket', null, 'dragon', null, 'galaxy', null, 'galaxy',
    ]);
  });
  it('show the class one player, and count those level with them', () => {
    const runs = new Map([['Ann', { streak: 3 }], ['Bo', { streak: 5 }], ['Cy', { streak: 5 }], ['Di', { streak: 7 }]]);
    expect(giftOfClass(runs)).toEqual({ nickname: 'Bo', streak: 5, others: 1 });
    expect(giftOfClass(new Map([['Di', { streak: 7 }]]))).toBeNull();
  });
});
