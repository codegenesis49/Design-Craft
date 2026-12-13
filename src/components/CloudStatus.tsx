import { useEffect, useState } from 'react';
import { syncEvent, projectsChangedEvent, type SyncState } from '../data/cloud';
import { useWorkspace } from '../data/workspace';

/** Shows whether a signed-in user's projects have reached their account. */
export default function CloudStatus() {
  const { cloud } = useWorkspace();
  const [state, setState] = useState<SyncState | null>(null);
  useEffect(() => {
    const h = (e: Event) => setState((e as CustomEvent<SyncState>).detail);
    window.addEventListener(syncEvent, h);
    return () => window.removeEventListener(syncEvent, h);
  }, []);
  if (!cloud || !state) return null;
  const bad = state.state === 'error' || state.state === 'offline';
  return <p className={`small ${bad ? 'feedback bad' : 'muted'}`} role={bad ? 'alert' : 'status'}>{state.message}</p>;
}

/** Re-reads a list whenever a cloud download changes the browser cache. */
export function useProjectsChanged(reload: () => void) {
  useEffect(() => {
    window.addEventListener(projectsChangedEvent, reload);
    return () => window.removeEventListener(projectsChangedEvent, reload);
  }, [reload]);
}
