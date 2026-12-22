// Pupils share school computers. Signing out must not leave the next person
// with this person's whiteboard seat, live game, draft answers or return page.
// Saved work kept under the account's own name in this browser is not removed;
// it only opens again for the same account.
import type { User } from '@supabase/supabase-js';

const OWNER = 'itcraft.tab.user';
// Set by useful features that hold no personal details.
const KEEP = new Set(['itcraft.updated', 'itcraft.usage']);
const LOCAL = ['itcraft.wb.seat', 'itcraft.pending', 'itcraft.systems.recent.v1'];
const HOUR = 3600_000;

export function clearPersonalLeftovers() {
  try {
    for (const key of Object.keys(sessionStorage))
      if (/^(itcraft|examprep|class)\./.test(key) && !KEEP.has(key)) sessionStorage.removeItem(key);
    for (const key of LOCAL) localStorage.removeItem(key);
  } catch {
    /* storage is blocked, so nothing was kept */
  }
}

/** Clears this tab's leftovers when a different account starts using it. */
export function noteAccount(id: string | undefined) {
  if (!id) return;
  try {
    const before = sessionStorage.getItem(OWNER);
    if (before && before !== id) clearPersonalLeftovers();
    sessionStorage.setItem(OWNER, id);
  } catch {
    /* storage is blocked */
  }
}

/**
 * Removes the saved session when the server could not be reached to end it.
 * Leaving a pupil signed in on a shared computer is worse than leaving an
 * unused session to expire.
 */
export function forgetSession() {
  try {
    for (const key of Object.keys(localStorage))
      if (/^sb-.+-auth-token/.test(key)) localStorage.removeItem(key);
  } catch {
    /* storage is blocked */
  }
}

/** A guest host's session is no longer needed once its whiteboards are over. */
export const guestHostExpired = (user: User | undefined, now = Date.now()) =>
  !!user?.is_anonymous && now - Date.parse(user.created_at) > 12 * HOUR;
