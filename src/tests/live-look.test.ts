import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  CHARACTERS,
  COLOURS,
  EXTRAS,
  FONTS,
  MOVES,
  AVATARS,
  AVATAR_MOVES,
  OWN_COLOURS,
  POWERS,
  asAvatar,
  cleanLook,
  defaultLook,
  fontOf,
  avatarOf,
  isAvatar,
  withFont,
  pinFrom,
  CAST,
  SPECIAL,
  SPECIAL_MOVES,
  movesOf,
  fromCast,
  randomLook,
} from '../live/look';
import { CLIPS } from '../live/models/clips';
import { MODELS } from '../live/models/rig';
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
    (l.h < COLOURS.length || (isAvatar(l) && l.h === OWN_COLOURS)) &&
    CHARACTERS.length === 16;

  it('gives the same nickname the same character every time', () => {
    expect(defaultLook('BlueFalcon')).toEqual(defaultLook('BlueFalcon'));
    expect(valid(defaultLook(''))).toBe(true);
  });
  it('spreads nicknames over many characters', () => {
    const seen = Array.from({ length: 200 }, (_, i) => defaultLook('Player ' + i).c);
    expect(new Set(seen).size).toBe(CAST.length);
  });
  it('never trusts a stored look', () => {
    const good = { c: 4, h: 4, a: 5, f: 1, m: 4 };
    expect(cleanLook(good, 'x')).toEqual(good);
    for (const bad of [null, undefined, 'x', [], { c: 99 }, { ...good, h: -1 }, { ...good, f: '<b>' }, { ...good, m: 1.5 }])
      expect(valid(cleanLook(bad, 'x'))).toBe(true);
  });
  it('makes valid surprises', () => {
    for (let i = 0; i < 200; i++) expect(valid(randomLook())).toBe(true);
    for (let i = 0; i < 200; i++) expect(CAST).toContain(avatarOf(randomLook()));
    for (let i = 0; i < 200; i++) expect(CAST).toContain(avatarOf(defaultLook('Player ' + i)));
  });
});

describe('avatars', () => {
  const start = { c: 4, h: 3, a: 2, f: 5, m: 1 };
  it('fits every avatar into the numbers the server accepts', () => {
    expect(AVATARS).toHaveLength(38);
    expect(new Set(AVATARS.map((a) => a.name)).size).toBe(38);
    AVATARS.forEach((_, n) => {
      const look = asAvatar(start, n);
      expect(isAvatar(look)).toBe(true);
      expect(avatarOf(look)).toBe(n);
      for (const v of Object.values(look)) expect(v).toBeLessThanOrEqual(63);
      expect(cleanLook(look, 'x')).toEqual(look);
    });
    expect(AVATAR_MOVES).toHaveLength(MOVES.length);
    expect(POWERS).toHaveLength(EXTRAS.length);
  });
  it('keeps their own colours, and never turns a hat into a power', () => {
    const look = asAvatar(start, 3);
    expect([look.h, look.a]).toEqual([OWN_COLOURS, 0]);
    expect(asAvatar({ ...look, a: 5 }, 7).a).toBe(5);
    expect(cleanLook({ ...start, h: OWN_COLOURS }, 'x').h).toBeLessThan(COLOURS.length);
  });
  it('turns every number from older games into somebody', () => {
    for (let c = 16; c < 64; c++) expect(AVATARS[avatarOf(cleanLook({ ...start, c }, 'x'))]).toBeDefined();
  });
  it('starts a new pupil as an avatar', () => {
    for (const name of ['BlueFalcon', 'RedPanda', 'x']) expect(isAvatar(defaultLook(name))).toBe(true);
  });
  it('keeps the avatar when the lettering changes', () => {
    const look = withFont(asAvatar(start, 6), FONTS.length - 1);
    expect([avatarOf(look), fontOf(look)]).toEqual([6, FONTS.length - 1]);
  });
  it('has both sizes of every character made as a 3D model', () => {
    for (const [id] of Object.entries(MODELS)) {
      expect(AVATARS.some((a) => a.id === id)).toBe(true);
      for (const [size, most] of [['m', 1_600_000], ['s', 600_000]] as const) {
        const file = readFileSync(`public/avatars/${id}${size}.glb`);
        expect(file.toString('utf8', 0, 4)).toBe('glTF');
        expect(file.length, id + size).toBeLessThan(most);
      }
    }
  });
  it('offers only the cast, and keeps hidden characters in games already played', () => {
    expect(CAST.map((n) => AVATARS[n].name)).toEqual(['Scout', 'Ares', 'Smiley', 'Purple ninja', 'Capy chill']);
    // Every one of them is modelled all the way round.
    for (const n of CAST) expect({ ...CLIPS, ...MODELS }).toHaveProperty(AVATARS[n].id);
    for (let c = 0; c < 54; c++) {
      const look = cleanLook({ c, h: 10, a: 2, f: 1, m: 3 }, 'x');
      expect(look.c).toBe(c);
      const next = fromCast(look);
      expect(CAST).toContain(avatarOf(next));
      expect(fromCast(next)).toBe(next);
      expect(next.m).toBe(3);
    }
  });
  it('gives the special move only to those who have one', () => {
    const scout = AVATARS.findIndex((a) => a.name === 'Scout');
    const ares = AVATARS.findIndex((a) => a.name === 'Ares');
    expect(movesOf(scout)).toEqual([...AVATAR_MOVES, 'Leaf storm']);
    expect(movesOf(ares)).toEqual(AVATAR_MOVES);
    const look = { ...asAvatar(start, scout), m: SPECIAL };
    expect(cleanLook(look, 'x')).toEqual(look);
    expect(asAvatar(look, ares).m).toBe(0);
    expect(cleanLook({ ...asAvatar(start, ares), m: SPECIAL }, 'x').m).toBeLessThan(SPECIAL);
    for (const id of Object.keys(SPECIAL_MOVES)) expect(CLIPS[id].storm).toBe(true);
  });
  it('has every file and every move of the characters made in Blender', () => {
    const wanted = ['Idle', 'Run', 'Sprint', 'Jump', 'Land', 'Slide', 'Left', 'Right', 'Stumble', 'Victory', 'Defeat', 'Select', 'Sit', ...AVATAR_MOVES.map((_, i) => `Dance${i}`)];
    for (const id of Object.keys(CLIPS)) {
      expect(AVATARS.some((a) => a.id === id)).toBe(true);
      expect(existsSync(`public/avatars/${id}p.webp`)).toBe(true);
      for (const [file, most] of [['m.glb', 1_700_000], ['s.glb', 750_000], ['a.bin', 900_000]] as const) expect(readFileSync(`public/avatars/${id}${file}`).length, id + file).toBeLessThan(most);
      const raw = readFileSync(`public/avatars/${id}a.bin`);
      const clips = JSON.parse(raw.toString('utf8', 4, 4 + raw.readUInt32LE(0))) as { name: string }[];
      expect(clips.map((c) => c.name).sort()).toEqual([...wanted].sort());
    }
  });
  it('has every file each avatar needs', () => {
    const drawn = AVATARS.filter((a) => !(a.id in CLIPS));
    expect(drawn).toHaveLength(35);
    for (const { id } of drawn)
      for (const f of [`${id}.bin`, `${id}.webp`, `${id}b.webp`, `${id}p.webp`]) {
        expect(existsSync('public/avatars/' + f), f).toBe(true);
      }
    for (const { id } of drawn) {
      const raw = readFileSync(`public/avatars/${id}.bin`);
      const { fx } = JSON.parse(raw.toString('utf8', 4, 4 + raw.readUInt32LE(0))) as { fx: string };
      if (fx) expect(existsSync(`public/avatars/${id}f.webp`), id + ' light').toBe(true);
    }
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
