// What a pupil can choose for their game character. Only small numbers are
// sent to the server, so nothing a pupil types can appear on the big screen
// except the checked nickname.

export type Look = {
  /** Character: a creature below 16, then people (see `asPerson`). */
  c: number;
  /** Colour, or the colour of a person's top. */
  h: number;
  /** Hat or accessory. */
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

// ---- People. The server stores five numbers from 0 to 63 and knows nothing
// about their meaning, so people take the character numbers after the
// creatures. The models are in public/people.
export type PersonInfo = {
  id: string;
  /** Said by screen readers. */
  name: string;
  /** How bright the clothes are, so a new colour keeps their folds. */
  light: number;
  /** Has loose strands of hair, in a picture of their own. */
  hair?: boolean;
  /** Head coverings take the place of a hat. */
  covered?: boolean;
};
export const PEOPLE: PersonInfo[] = [
  { id: 'p01', name: 'Pink T-shirt', light: 0.177 },
  { id: 'p02', name: 'Orange football top', light: 0.135 },
  { id: 'p03', name: 'Curly hair', light: 0.030, hair: true },
  { id: 'p04', name: 'Blue jumper', light: 0.071 },
  { id: 'p05', name: 'Red hijab', light: 0.080, covered: true },
  { id: 'p06', name: 'Afro and hoodie', light: 0.023, hair: true },
  { id: 'p07', name: 'Black hoodie', light: 0.013, hair: true },
  { id: 'p08', name: 'Denim jacket', light: 0.052 },
  { id: 'p09', name: 'Smart blazer', light: 0.022, hair: true },
  { id: 'p10', name: 'Blue sports jacket', light: 0.071 },
  { id: 'p11', name: 'Green T-shirt', light: 0.232, hair: true },
  { id: 'p12', name: 'Red track top', light: 0.045, hair: true },
  { id: 'p13', name: 'White hijab', light: 0.115, hair: true, covered: true },
  { id: 'p14', name: 'Grey hood', light: 0.153, covered: true },
  { id: 'p15', name: 'Grey T-shirt', light: 0.201, hair: true },
  { id: 'p16', name: 'Red top', light: 0.074, hair: true },
  { id: 'p17', name: 'Pink cardigan', light: 0.399, hair: true },
  { id: 'p18', name: 'White kurta', light: 0.592, covered: true },
  { id: 'p19', name: 'Pink shirt', light: 0.206, hair: true },
  { id: 'p20', name: 'Blue T-shirt', light: 0.086 },
  { id: 'p21', name: 'Brown jacket', light: 0.016, hair: true },
  { id: 'p22', name: 'Brown hoodie', light: 0.022 },
  { id: 'p23', name: 'Waistcoat', light: 0.055, hair: true },
  { id: 'p24', name: 'Striped polo', light: 0.362, hair: true },
];
/** The eight moves again, under the names of what people really do. */
export const PEOPLE_MOVES = ['Groove', 'Shuffle', 'Wave', 'Silly dance', 'Street dance', 'Disco', 'Clap', 'Party'];
/** The colour number for clothes as they come. */
export const OWN_CLOTHES = COLOURS.length;
const FIRST = CHARACTERS.length;
export const isPerson = (look: Look) => look.c >= FIRST;
export const personOf = (look: Look) => Math.max(0, look.c - FIRST);
export const asPerson = (look: Look, person: number): Look => ({
  ...look,
  c: FIRST + person,
  h: isPerson(look) ? look.h : OWN_CLOTHES,
});
export const fontOf = (look: Look) => look.f;
export const withFont = (look: Look, f: number): Look => ({ ...look, f });

const SIZES = { c: FIRST + PEOPLE.length, h: COLOURS.length + 1, a: EXTRAS.length, f: FONTS.length, m: MOVES.length };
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
  const c = take(FIRST);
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
  // Only people have clothes of their own.
  if (!isPerson(out) && out.h === OWN_CLOTHES) out.h = BEST[out.c];
  return out;
}

export function randomLook(random: () => number = Math.random): Look {
  const out = {} as Look;
  for (const k of KEYS) out[k] = Math.floor(random() * SIZES[k]);
  // Mostly people, usually in their own clothes and without a hat.
  if (random() < 0.7) {
    out.c = FIRST + Math.floor(random() * PEOPLE.length);
    if (random() < 0.6) out.h = OWN_CLOTHES;
    if (random() < 0.6) out.a = 0;
  } else out.c = Math.floor(random() * FIRST);
  if (!isPerson(out) && out.h === OWN_CLOTHES) out.h = BEST[out.c];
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
