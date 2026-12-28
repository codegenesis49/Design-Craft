// The questions a teacher has picked. They stay picked while the filters
// change and while other pages are opened, until they are used or cleared.
// Kept for this tab and this account only.
import { useMemo, useSyncExternalStore } from 'react';
import { useLearning } from '../learning/session';
import type { Brief } from './api';

const KEY = 'itcraft.selection';
type Kept = { user: string; list: Brief[] };
const read = (): Kept => { try { return JSON.parse(sessionStorage.getItem(KEY) ?? '') as Kept; } catch { return { user: '', list: [] }; } };
let kept = read();
const listeners = new Set<() => void>();
function write(next: Kept) {
  kept = next;
  try { if (next.list.length) sessionStorage.setItem(KEY, JSON.stringify(next)); else sessionStorage.removeItem(KEY); } catch { /* private mode: it lasts until the page is closed */ }
  listeners.forEach((f) => f());
}
const watch = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
const NONE: Brief[] = [];

export function useSelection() {
  const { user } = useLearning();
  const id = user?.id ?? '';
  const now = useSyncExternalStore(watch, () => kept);
  const list = now.user === id ? now.list : NONE;
  return useMemo(() => {
    const set = (l: Brief[]) => write({ user: id, list: l.slice(0, 60) });
    return {
      list, set, clear: () => set([]), has: (q: string) => list.some((x) => x.id === q),
      flip: (q: Brief) => set(list.some((x) => x.id === q.id) ? list.filter((x) => x.id !== q.id) : [...list, q]),
      add: (l: Brief[]) => set([...list, ...l.filter((q) => !list.some((x) => x.id === q.id))]),
    };
  }, [list, id]);
}
