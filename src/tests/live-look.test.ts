import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  CHARACTERS,
  COLOURS,
  EXTRAS,
  FONTS,
  MOVES,
  HEROES,
  HERO_MOVES,
  OWN_COLOURS,
  POWERS,
  asHero,
  cleanLook,
  defaultLook,
  fontOf,
  heroOf,
  isHero,
  withFont,
  pinFrom,
  randomLook,
  withCharacter,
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
      [l.a, EXTRAS],
      [l.m, MOVES],
    ].every(([n, list]) => (list as readonly unknown[])[n as number] !== undefined) &&
    [l.c, l.f].every((n) => Number.isInteger(n) && n >= 0 && n < 64) &&
    (l.h < COLOURS.length || (isHero(l) && l.h === OWN_COLOURS)) &&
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

describe('heroes', () => {
  const start = { c: 4, h: 3, a: 2, f: 5, m: 1 };
  it('fits every hero into the numbers the server accepts', () => {
    HEROES.forEach((_, n) => {
      const look = asHero(start, n);
      expect(isHero(look)).toBe(true);
      expect(heroOf(look)).toBe(n);
      for (const v of Object.values(look)) expect(v).toBeLessThanOrEqual(63);
      expect(cleanLook(look, 'x')).toEqual(look);
    });
    expect(HERO_MOVES).toHaveLength(MOVES.length);
    expect(POWERS).toHaveLength(EXTRAS.length);
  });
  it('gives a hero their own colours and power, and keeps a colour once picked', () => {
    const look = asHero(start, 3);
    expect(look.h).toBe(OWN_COLOURS);
    expect(look.a).toBeGreaterThan(0);
    expect(asHero({ ...look, h: 5 }, 7).h).toBe(5);
    // A creature has no suit to go back to, and a power is not a hat.
    expect(cleanLook({ ...start, h: OWN_COLOURS }, 'x').h).toBeLessThan(COLOURS.length);
    expect(withCharacter(look, 2).a).toBe(0);
  });
  it('turns the people of older games into heroes', () => {
    for (let c = 16; c < 40; c++) expect(heroOf(cleanLook({ ...start, c }, 'x'))).toBeLessThan(HEROES.length);
  });
  it('starts a new pupil as a hero', () => {
    for (const name of ['BlueFalcon', 'RedPanda', 'x']) expect(isHero(defaultLook(name))).toBe(true);
  });
  it('keeps the hero when the lettering changes', () => {
    const look = withFont(asHero(start, 6), FONTS.length - 1);
    expect([heroOf(look), fontOf(look)]).toEqual([6, FONTS.length - 1]);
  });
  it('has every file each hero needs', () => {
    for (const { id } of HEROES)
      for (const f of [`${id}.bin`, `${id}.webp`]) expect(existsSync('public/heroes/' + f), f).toBe(true);
    expect(existsSync('public/heroes/moves.bin')).toBe(true);
    expect(existsSync('public/heroes/LICENSE.txt')).toBe(true);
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
