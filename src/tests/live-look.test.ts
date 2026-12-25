import { describe, expect, it } from 'vitest';
import {
  CHARACTERS,
  COLOURS,
  EXTRAS,
  FONTS,
  MOVES,
  cleanLook,
  defaultLook,
  pinFrom,
  randomLook,
} from '../live/look';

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
      [l.c, CHARACTERS],
      [l.h, COLOURS],
      [l.a, EXTRAS],
      [l.f, FONTS],
      [l.m, MOVES],
    ].every(([n, list]) => (list as readonly unknown[])[n as number] !== undefined);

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
