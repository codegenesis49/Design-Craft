// Local persistence for lab work and practice progress. Uses the workspace
// storage, so signed-in users get keys scoped to their account and guests
// keep everything in this browser. Assignment submissions go through
// studio/api.ts instead, which can use the backend.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useWorkspace } from '../../data/workspace';
import type { MarkResult } from './activity';

const WORK = 'itcraft.labs.work.v1:';
const PROGRESS = 'itcraft.labs.progress.v1';

type Storage = { getItem(k: string): string | null; setItem(k: string, v: string): void };

function read<T>(s: Storage, key: string, fallback: T): T {
  try {
    const raw = s.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(s: Storage, key: string, value: unknown) {
  try {
    s.setItem(key, JSON.stringify(value));
  } catch {
    /* quota or private mode: keep working in memory */
  }
}

/** Saved artefact for an activity (circuit, code, rules). */
export function useArtefact<A>(key: string, initial: () => A) {
  const { storage } = useWorkspace();
  const [value, setValue] = useState<A>(() => read(storage, WORK + key, initial()));
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => write(storage, WORK + key, value), 250);
    return () => clearTimeout(t);
  }, [storage, key, value]);
  const reset = useCallback(() => setValue(initial()), [initial]);
  return [value, setValue, reset] as const;
}

export type Progress = Record<
  string,
  { best: number; max: number; attempts: number; passed: boolean; at: string }
>;

export function useProgress() {
  const { storage } = useWorkspace();
  const [progress, setProgress] = useState<Progress>(() => read(storage, PROGRESS, {}));
  const record = useCallback(
    (activityId: string, r: MarkResult) => {
      setProgress((p) => {
        const prev = p[activityId];
        const next: Progress = {
          ...p,
          [activityId]: {
            best: Math.max(prev?.best ?? 0, r.score),
            max: r.max,
            attempts: (prev?.attempts ?? 0) + 1,
            passed: (prev?.passed ?? false) || r.score === r.max,
            at: new Date().toISOString(),
          },
        };
        write(storage, PROGRESS, next);
        return next;
      });
    },
    [storage],
  );
  return { progress, record };
}
