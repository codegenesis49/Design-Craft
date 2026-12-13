import { useWorkspace } from '../data/workspace';
import { useEffect, useState } from 'react';

export function usePreference<T>(
  key: string,
  fallback: T,
  valid: (value: unknown) => value is T,
) {
  const { storage: localStorage } = useWorkspace();
  const [value, setValue] = useState<T>(() => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
      return valid(stored) ? stored : fallback;
    } catch {
      return fallback;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* Session state remains usable. */
    }
  }, [key, value]);
  return [value, setValue] as const;
}

export type Activity = Record<
  string,
  { attempts: number; hints: number; complete: boolean }
>;
export const validActivity = (value: unknown): value is Activity =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  Object.values(value).every(
    (entry) =>
      entry &&
      Number.isInteger(entry.attempts) &&
      Number.isInteger(entry.hints) &&
      typeof entry.complete === 'boolean',
  );
