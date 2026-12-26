// What a pupil can choose for their game character. Only small numbers are
// sent to the server, so nothing a pupil types can appear on the big screen
// except the checked nickname.

export type Look = {
  /** Character: a creature below 16, then people (see `asPerson`). */
  c: number;
  /** Colour, or a person's clothes. */
  h: number;
  /** Hat or accessory. */
  a: number;
  /** Lettering for the nickname (the low three bits), and hair colour. */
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

// ---- People. The server stores five numbers from 0 to 63 and knows nothing
// about their meaning, so six skin tones by eight styles take the character
// numbers after the creatures, and hair colour shares a number with lettering.
export const SKINS = ['#ffe0c7', '#f2c19c', '#d79a6b', '#b27448', '#87502f', '#5b3625'];
export const STYLES = ['Short hair', 'Quiff', 'Afro', 'Long hair', 'Bun', 'Braids', 'Hijab', 'Turban'];
export const HAIR = [
  { name: 'Black', hex: '#2c2233' },
  { name: 'Brown', hex: '#5a3524' },
  { name: 'Chestnut', hex: '#93532e' },
  { name: 'Ginger', hex: '#dd6b2c' },
  { name: 'Blonde', hex: '#f0c65c' },
  { name: 'Pink', hex: '#ff6fb5' },
  { name: 'Blue', hex: '#3b8cff' },
  { name: 'Silver', hex: '#d5d9ea' },
];
/** Cloth for a hijab or turban, in the same eight places as hair colours. */
export const CLOTH = [
  { name: 'Navy', hex: '#3f55a8' },
  { name: 'Brown', hex: '#a8714c' },
  { name: 'Plum', hex: '#b8457a' },
  { name: 'Orange', hex: '#f0843a' },
  { name: 'Yellow', hex: '#f6d36b' },
  { name: 'Pink', hex: '#ff94c9' },
  { name: 'Blue', hex: '#4d9bff' },
  { name: 'White', hex: '#eef0fa' },
];
export const isCovered = (style: number) => style >= 6;
const PEOPLE = CHARACTERS.length;
export const isPerson = (look: Look) => look.c >= PEOPLE;
export const fontOf = (look: Look) => look.f % 8;
export const withFont = (look: Look, font: number): Look => ({ ...look, f: look.f - (look.f % 8) + font });
export type Person = { skin: number; style: number; hair: number };
export const personOf = (look: Look): Person => {
  const n = Math.max(0, look.c - PEOPLE);
  return { skin: n % 6, style: Math.floor(n / 6), hair: look.f >> 3 };
};
export const asPerson = (look: Look, change: Partial<Person>): Look => {
  const p = { ...personOf(look), ...change };
  return { ...look, c: PEOPLE + p.style * 6 + p.skin, f: p.hair * 8 + (look.f % 8) };
};

const SIZES = { c: 64, h: COLOURS.length, a: EXTRAS.length, f: 64, m: MOVES.length };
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
  const c = take(PEOPLE);
  return { c, h: BEST[c], a: take(10), f: 0, m: take(SIZES.m) };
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
  return out;
}

export function randomLook(random: () => number = Math.random): Look {
  const out = {} as Look;
  for (const k of KEYS) out[k] = Math.floor(random() * SIZES[k]);
  // As many creatures as people.
  if (random() < 0.5) out.c = Math.floor(random() * PEOPLE);
  return out;
}
export const withCharacter = (look: Look, c: number): Look => ({ ...look, c, h: BEST[c] });

/**
 * The PIN in whatever was typed or pasted: "437 363", "PIN: 437-363" or a
 * whole join link.
 */
export function pinFrom(text: string) {
  const link = /[?&]pin=(\d{6})/.exec(text);
  return link ? link[1] : text.replace(/\D/g, '').slice(0, 6);
}
