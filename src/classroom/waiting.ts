import { useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { classroom } from './api';

/** How many students are waiting, for each class. Checked once a minute. */
export function useWaiting(client: SupabaseClient | null, on: boolean) {
  const [waiting, setWaiting] = useState<Record<string, number>>({});
  useEffect(() => {
    if (!on || !client) return;
    let current = true;
    const look = () => {
      if (!document.hidden) void classroom<Record<string, number>>(client, 'waiting').then((w) => current && setWaiting(w ?? {}), () => undefined);
    };
    look();
    const t = window.setInterval(look, 60_000);
    window.addEventListener('itcraft-class-changed', look);
    document.addEventListener('visibilitychange', look);
    return () => { current = false; clearInterval(t); window.removeEventListener('itcraft-class-changed', look); document.removeEventListener('visibilitychange', look); };
  }, [client, on]);
  return waiting;
}
export const classChanged = () => window.dispatchEvent(new Event('itcraft-class-changed'));
