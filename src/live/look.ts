// What a pupil can choose for their game character. Only small numbers are
// sent to the server, so nothing a pupil types can appear on the big screen
// except the checked nickname.

export type Look = {
  /** Character: a creature below 16, then heroes (see `asHero`). */
  c: number;
  /** Colour, or the main colour of a hero's suit. */
  h: number;
  /** Hat of a creature, or power of a hero. */
  a: number;
  /** Lettering for the nickname. */
  f: number;
  /** Move. */
  m: number;
};

export const CHARACTERS = [
  'Robot', 'Cat', 'Fox', 'Frog', 'Penguin', 'Octopus', 'Dino', 'Ghost',
  'Alien', 'Panda', 'Unicorn', 'Shark', 'Cactus', 'Toast', 'Burger', 'Bee',
];
export const COLOURS = [
  { name: 'Red', hex: '#f0424f' },
  { name: 'Orange', hex: '#ff8a2a' },
  { name: 'Yellow', hex: '#ffc928' },
  { name: 'Green', hex: '#45c45a' },
  { name: 'Teal', hex: '#1fc2b0' },
  { name: 'Blue', hex: '#3b8cff' },
  { name: 'Purple', hex: '#8a5cff' },
  { name: 'Pink', hex: '#ff6fb5' },
  { name: 'White', hex: '#eef1fa' },
  { name: 'Black', hex: '#454763' },
];
export const EXTRAS = [
  'Nothing', 'Cap', 'Crown', 'Party hat', 'Headphones', 'Wizard hat', 'Sunglasses', 'Bow', 'Top hat', 'Halo', 'Glasses',
];
export const FONTS = [
  { name: 'Classic', css: 'Lexend, Inter, sans-serif', size: 1 },
  { name: 'Bubbly', css: "Fredoka, Lexend, sans-serif", size: 1.12 },
  { name: 'Pixel', css: "'Press Start 2P', monospace", size: 0.68 },
  { name: 'Comic', css: "Bangers, Lexend, sans-serif", size: 1.22 },
  { name: 'Swirly', css: "Pacifico, Lexend, cursive", size: 1.02 },
  { name: 'Spooky', css: "Creepster, Lexend, fantasy", size: 1.22 },
  { name: 'Space', css: "Orbitron, Lexend, sans-serif", size: 0.95 },
  { name: 'Marker', css: "'Permanent Marker', Lexend, cursive", size: 1.05 },
];
export const MOVES = ['Bounce', 'Spin', 'Wave', 'Jelly', 'Backflip', 'Disco', 'Robot', 'Rocket'];

// ---- Heroes. The server stores five numbers from 0 to 63 and knows nothing
// about their meaning, so heroes take the character numbers after the
// creatures, and a power takes the number of a hat. Games store the numbers, so
// only ever add heroes and powers to the end. The models are in public/heroes.
export const HEROES: { id: string; name: string; title: string }[] = [
  { id: 'h01', name: 'Voltrix', title: 'Lightning runner' },
  { id: 'h02', name: 'Kragma', title: 'Heart of the volcano' },
  { id: 'h03', name: 'Frostelle', title: 'Queen of the frost' },
  { id: 'h04', name: 'Shinoku', title: 'Shadow ninja' },
  { id: 'h05', name: 'Akagon', title: 'Crimson samurai' },
  { id: 'h06', name: 'Luminelle', title: 'Guardian of light' },
  { id: 'h07', name: 'Titanox', title: 'Armoured titan' },
  { id: 'h08', name: 'Astrella', title: 'Star traveller' },
  { id: 'h09', name: 'Torako', title: 'Champion of the ring' },
  { id: 'h10', name: 'Skyvala', title: 'Winged warrior' },
  { id: 'h11', name: 'Solarok', title: 'Sun king' },
  { id: 'h12', name: 'Cybrix', title: 'Code breaker' },
  { id: 'h13', name: 'Zahira', title: 'Desert falcon' },
  { id: 'h14', name: 'Jadewing', title: 'Dragon master' },
];
/** The eight moves again, under the names of what heroes do. */
export const HERO_MOVES = ['Combo', 'Spin kick', 'Backflip', 'Hero landing', 'Power up', 'High kicks', 'Tai chi', 'Victory pose'];
/** What heroes have in place of a hat. The colours run from the middle out. */
export const POWERS = [
  { name: 'No power', core: '#ffffff', mid: '#9aa3c7', out: '#4a5075' },
  { name: 'Fire', core: '#fff3b8', mid: '#ff9420', out: '#ff3206' },
  { name: 'Lightning', core: '#ffffff', mid: '#58c8ff', out: '#2a5cff' },
  { name: 'Ice', core: '#ffffff', mid: '#9fe6ff', out: '#4aa8ff' },
  { name: 'Cosmic', core: '#ffe6ff', mid: '#c64dff', out: '#4a2bff' },
  { name: 'Shadow', core: '#e2c8ff', mid: '#7b2cff', out: '#2c0a6b' },
  { name: 'Light', core: '#ffffff', mid: '#fff0a8', out: '#ffc94a' },
  { name: 'Jade', core: '#eafff2', mid: '#2fe08a', out: '#0a8f5a' },
  { name: 'Digital', core: '#eaffff', mid: '#25f0e0', out: '#0a7dff' },
  { name: 'Storm', core: '#ffffff', mid: '#9db8ff', out: '#5a6cff' },
  { name: 'Gold', core: '#fffbe0', mid: '#ffc72e', out: '#ff8a00' },
];
/** The power each hero starts with. */
const SIGNATURE = [2, 1, 3, 5, 1, 6, 8, 4, 1, 9, 10, 8, 10, 7];
/** The colour number for a suit as it comes. */
export const OWN_COLOURS = COLOURS.length;
const FIRST = CHARACTERS.length;
export const isHero = (look: Look) => look.c >= FIRST;
export const heroOf = (look: Look) => Math.max(0, look.c - FIRST) % HEROES.length;
export const asHero = (look: Look, hero: number): Look => ({
  ...look,
  c: FIRST + hero,
  h: isHero(look) ? look.h : OWN_COLOURS,
  a: SIGNATURE[hero % SIGNATURE.length],
});
export const fontOf = (look: Look) => look.f;
export const withFont = (look: Look, f: number): Look => ({ ...look, f });

const SIZES = { c: FIRST + HEROES.length, h: COLOURS.length + 1, a: EXTRAS.length, f: FONTS.length, m: MOVES.length };
const KEYS = Object.keys(SIZES) as (keyof Look)[];

/** The colour each character looks best in, used until the pupil picks one. */
const BEST = [5, 1, 1, 3, 5, 6, 3, 8, 4, 8, 7, 5, 3, 1, 1, 2];

/** A starting character worked out from the nickname, the same on every screen. */
export function defaultLook(nickname: string): Look {
  let h = 2166136261;
  for (const ch of nickname.trim().replace(/\s+/g, ' ').toLowerCase())
    h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  h ^= h >>> 15;
  h = Math.imul(h, 2246822519) >>> 0;
  const take = (n: number) => {
    const v = h % n;
    h = Math.floor(h / n);
    return v;
  };
  const hero = take(HEROES.length);
  return { c: FIRST + hero, h: OWN_COLOURS, a: SIGNATURE[hero], f: 0, m: take(SIZES.m) };
}

/** Anything missing or out of range falls back to the nickname's own look. */
export function cleanLook(value: unknown, nickname: string): Look {
  const base = defaultLook(nickname);
  if (!value || typeof value !== 'object') return base;
  const v = value as Record<string, unknown>;
  const out = { ...base };
  for (const k of KEYS)
    if (Number.isInteger(v[k]) && (v[k] as number) >= 0 && (v[k] as number) < SIZES[k])
      out[k] = v[k] as number;
  // Games from before the heroes have higher numbers.
  if (Number.isInteger(v.c) && (v.c as number) >= SIZES.c && (v.c as number) < 64) out.c = FIRST + (((v.c as number) - FIRST) % HEROES.length);
  // Only heroes have colours of their own.
  if (!isHero(out) && out.h === OWN_COLOURS) out.h = BEST[out.c];
  return out;
}

export function randomLook(random: () => number = Math.random): Look {
  const out = {} as Look;
  for (const k of KEYS) out[k] = Math.floor(random() * SIZES[k]);
  // Mostly heroes, usually in their own colours.
  if (random() < 0.7) {
    out.c = FIRST + Math.floor(random() * HEROES.length);
    if (random() < 0.6) out.h = OWN_COLOURS;
  } else out.c = Math.floor(random() * FIRST);
  if (!isHero(out) && out.h === OWN_COLOURS) out.h = BEST[out.c];
  return out;
}
/** Turns into a creature. A hero's power does not become a hat. */
export const withCharacter = (look: Look, c: number): Look => ({ ...look, c, h: BEST[c], a: isHero(look) ? 0 : look.a });

/**
 * The PIN in whatever was typed or pasted: "437 363", "PIN: 437-363" or a
 * whole join link.
 */
export function pinFrom(text: string) {
  const link = /[?&]pin=(\d{6})/.exec(text);
  return link ? link[1] : text.replace(/\D/g, '').slice(0, 6);
}
