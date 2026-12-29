// What a pupil can choose for their game character. Only small numbers are
// sent to the server, so nothing a pupil types can appear on the big screen
// except the checked nickname.

export type Look = {
  /** Character: a creature below 16, then avatars (see `asAvatar`). */
  c: number;
  /** Colour of a creature. */
  h: number;
  /** Hat of a creature, or power of an avatar. */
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

// ---- Avatars: the 35 picture characters. The server stores five numbers from
// 0 to 63 and knows nothing about their meaning, so avatars take the character
// numbers after the creatures, and a power takes the number of a hat. Games
// store the numbers, so only ever add to the end. Files are in public/avatars.
// Creatures can no longer be picked, but older games still show them.
export const AVATARS: { id: string; name: string }[] = [
  { id: '01', name: 'Yellow puffer' },
  { id: '02', name: 'Mint braids' },
  { id: '03', name: 'Purple ninja' },
  { id: '04', name: 'Green skater' },
  { id: '05', name: 'Red varsity' },
  { id: '06', name: 'Violet glitch' },
  { id: '07', name: 'Orange racer' },
  { id: '08', name: 'Silver visor' },
  { id: '09', name: 'Neon courier' },
  { id: '10', name: 'Ice jacket' },
  { id: '11', name: 'Blue headphones' },
  { id: '12', name: 'Varsity peace' },
  { id: '13', name: 'Red shades' },
  { id: '14', name: 'Silver hair' },
  { id: '15', name: 'Lavender hoodie' },
  { id: '16', name: 'Flame striker' },
  { id: '17', name: 'Lightning winger' },
  { id: '18', name: 'Orbit basketball' },
  { id: '19', name: 'Shield keeper' },
  { id: '20', name: 'Emerald slide' },
  { id: '21', name: 'Gold tracksuit' },
  { id: '22', name: 'Pink beanie' },
  { id: '23', name: 'Banana dab' },
  { id: '24', name: 'Breakdance monitor' },
  { id: '25', name: 'Kicking locker' },
  { id: '26', name: 'Capy chill' },
  { id: '27', name: 'Toast Malone' },
  { id: '28', name: 'Chip thief' },
  { id: '29', name: 'Mr Ribbit' },
  { id: '30', name: 'Skate penguin' },
  { id: '31', name: 'Ice gauntlets' },
  { id: '32', name: 'Crimson racer' },
  { id: '33', name: 'Solar orbit' },
  { id: '34', name: 'Emerald wings' },
  { id: '35', name: 'Cyan coat' },
  // From here on they are 3D models, not pictures (scripts/avatars/collection).
  { id: '36', name: 'Ares' },
  { id: '37', name: 'Smiley' },
  { id: '38', name: 'Scout' },
];
/**
 * Who can be picked, in the order of the page. The owner asked to leave out
 * everyone who looks skewed from any side, so these are the ones modelled all
 * the way round. The others are only hidden: their files stay, games that were
 * played with them still show them, and adding an id here brings one back.
 */
export const CAST = ['38', '36', '37', '03', '26'].map((id) => AVATARS.findIndex((a) => a.id === id));
/** The eight moves again, under the names of what avatars do. */
export const AVATAR_MOVES = ['Groove', 'Spin', 'Flip', 'Shuffle', 'Star jump', 'Headbang', 'Moonwalk', 'Power up'];
/** A ninth move, only for some. It is also how they celebrate. */
export const SPECIAL_MOVES: Record<string, string> = { '38': 'Leaf storm' };
export const SPECIAL = AVATAR_MOVES.length;
const special = (n: number) => SPECIAL_MOVES[AVATARS[n].id];
export const movesOf = (n: number) => (special(n) ? [...AVATAR_MOVES, special(n)] : AVATAR_MOVES);
/** What avatars have in place of a hat. The colours run from the middle out. */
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
/** The colour number of an avatar, which keeps its own colours. */
export const OWN_COLOURS = COLOURS.length;
const FIRST = CHARACTERS.length;
export const isAvatar = (look: Look) => look.c >= FIRST;
export const avatarOf = (look: Look) => Math.max(0, look.c - FIRST) % AVATARS.length;
/** Becomes an avatar. A creature's hat does not turn into a power. */
export const asAvatar = (look: Look, n: number): Look => ({
  ...look,
  c: FIRST + n,
  h: OWN_COLOURS,
  a: isAvatar(look) ? look.a : 0,
  m: look.m === SPECIAL && !special(n) ? 0 : look.m,
});
/** For a new game: the same character, or somebody from the cast if theirs is hidden now. */
export const fromCast = (look: Look): Look => (isAvatar(look) && CAST.includes(avatarOf(look)) ? look : asAvatar(look, CAST[look.c % CAST.length]));
export const fontOf = (look: Look) => look.f;
export const withFont = (look: Look, f: number): Look => ({ ...look, f });

const SIZES = { c: FIRST + AVATARS.length, h: COLOURS.length + 1, a: EXTRAS.length, f: FONTS.length, m: MOVES.length };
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
  return { c: FIRST + CAST[take(CAST.length)], h: OWN_COLOURS, a: 0, f: 0, m: take(SIZES.m) };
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
  // Numbers past the end start again from the beginning.
  if (Number.isInteger(v.c) && (v.c as number) >= SIZES.c && (v.c as number) < 64) out.c = FIRST + (((v.c as number) - FIRST) % AVATARS.length);
  if (v.m === SPECIAL && isAvatar(out) && special(avatarOf(out))) out.m = SPECIAL;
  if (isAvatar(out)) out.h = OWN_COLOURS;
  else if (out.h === OWN_COLOURS) out.h = BEST[out.c];
  return out;
}

export function randomLook(random: () => number = Math.random): Look {
  const out = {} as Look;
  for (const k of KEYS) out[k] = Math.floor(random() * SIZES[k]);
  out.c = FIRST + CAST[Math.floor(random() * CAST.length)];
  out.h = OWN_COLOURS;
  // Most drawings look best without anything added.
  if (random() < 0.6) out.a = 0;
  return out;
}

/**
 * The PIN in whatever was typed or pasted: "437 363", "PIN: 437-363" or a
 * whole join link.
 */
export function pinFrom(text: string) {
  const link = /[?&]pin=(\d{6})/.exec(text);
  return link ? link[1] : text.replace(/\D/g, '').slice(0, 6);
}
