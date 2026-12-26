// What Cache Dash remembers on this device: best runs and the player's choices.
// Kept in the workspace store, so pupils on one computer do not share it.
import type { Mode, Pace } from './engine';

export type Saved = {
  topic: string;
  mode: Mode;
  pace: Pace;
  untimed: boolean;
  coins: number; // over all runs
  runs: number;
  bestDistance: number;
  bestTime: number | null; // fastest race, in seconds
  bestStreak: number;
};
const KEY = 'cachedash.v1';
export const fresh = (): Saved => ({
  topic: 'r050', mode: 'race', pace: 'normal', untimed: false, coins: 0, runs: 0, bestDistance: 0, bestTime: null, bestStreak: 0,
});
type Store = { getItem: (k: string) => string | null; setItem: (k: string, v: string) => void };

export function read(store: Store): Saved {
  const base = fresh();
  try {
    const v = JSON.parse(store.getItem(KEY) ?? 'null') as Partial<Saved> | null;
    if (!v || typeof v !== 'object') return base;
    const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : 0);
    return {
      topic: typeof v.topic === 'string' ? v.topic : base.topic,
      mode: v.mode === 'endless' ? 'endless' : 'race',
      pace: v.pace === 'gentle' || v.pace === 'fast' ? v.pace : 'normal',
      untimed: v.untimed === true,
      coins: n(v.coins),
      runs: n(v.runs),
      bestDistance: n(v.bestDistance),
      bestTime: n(v.bestTime) || null,
      bestStreak: n(v.bestStreak),
    };
  } catch {
    return base;
  }
}
export function write(store: Store, s: Saved) {
  try {
    store.setItem(KEY, JSON.stringify(s));
  } catch {
    /* A full or blocked store only costs the best scores. */
  }
}
