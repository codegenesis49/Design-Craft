// Which full-screen celebration to play, and for whom. No 3D code here, so
// the rules can be tested on their own.
import { isMilestone, praise } from '../celebrate/streak';

export type GiftKind = 'rocket' | 'dragon' | 'galaxy' | 'treasure';
/** Seconds each one lasts. */
export const LENGTH: Record<GiftKind, number> = { rocket: 3.6, dragon: 4, galaxy: 4.7, treasure: 4.7 };

/** Streaks of 3, 5, 10, 15… earn one. The biggest is kept for 10 and over. */
export function giftFor(streak: number): GiftKind | null {
  if (!isMilestone(streak)) return null;
  return streak >= 10 ? 'galaxy' : streak >= 5 ? 'dragon' : 'rocket';
}
export const giftTitle = (streak: number) => praise(streak);
export const heatOf = (streak: number) => (streak >= 10 ? 3 : streak >= 5 ? 2 : streak >= 2 ? 1 : 0);

/** The player with the longest streak that has just reached a milestone. */
export function giftOfClass(runs: Map<string, { streak: number }>) {
  const earned = [...runs]
    .map(([nickname, r]) => ({ nickname, streak: r.streak }))
    .filter((r) => giftFor(r.streak))
    .sort((a, b) => b.streak - a.streak || a.nickname.localeCompare(b.nickname));
  return earned.length ? { ...earned[0], others: earned.filter((r) => r.streak === earned[0].streak).length - 1 } : null;
}
