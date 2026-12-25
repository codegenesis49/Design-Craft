// Where to go after signing in. A new pupil confirms their email in between,
// often in a new tab, so the page they came from is kept in this browser for
// a week. Only pages inside the site that need an account are accepted.
const KEY = 'itcraft.pending';
const WEEK = 7 * 24 * 3600_000;
type Place = { pathname: string; search?: string };

export const allowed = (path: string) =>
  /^\/(account|dashboard|workspace|teacher)(\/|$)/.test(path) ||
  /^\/h\/[\w-]+(\/[\w-]+)?$/.test(path) ||
  /^\/lesson(\/[\w-]+)?$/.test(path) ||
  path === '/whiteboard/join';

/** A destination passed between pages, or null when it is not one we use. */
export function destination(value: unknown): Place | null {
  const p = value as Place | undefined;
  if (typeof p?.pathname !== 'string' || !allowed(p.pathname)) return null;
  const search = typeof p.search === 'string' && /^(\?[\w=&%.+-]*)?$/.test(p.search) ? p.search : '';
  return { pathname: p.pathname, search };
}

export function remember(value: unknown) {
  const p = destination(value);
  if (!p) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...p, at: Date.now() }));
  } catch {
    /* private browsing: the pupil opens the link again */
  }
}

/** The kept page as a route such as /h/ABCD, or null. */
export function recall(): string | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    const p = v && Date.now() - v.at < WEEK ? destination(v) : null;
    return p ? p.pathname + p.search : null;
  } catch {
    return null;
  }
}

export function forget() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing was kept */
  }
}
