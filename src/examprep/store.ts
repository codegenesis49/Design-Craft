// ExamPrep progress for independent practice. Kept in the workspace store,
// which prefixes keys with the signed-in user's id (or uses session storage
// for temporary class visitors), so learners on a shared computer do not see
// each other's work. This is practice evidence, not an assessment record.
import { useCallback, useEffect, useState } from 'react';
import { useWorkspace } from '../data/workspace';
import type { Outcome } from './types';

export type Attempt = {
  at: string;
  score: number;
  max: number;
  auto: boolean;
  pending?: boolean;
  tags?: string[];
  mode: 'practice' | 'mock';
  /** Support given: guided work never counts as independent evidence. */
  support?: 'full' | 'reduced' | 'none';
  source?: Outcome['source'];
};

/** The paper as it was when the learner started it. */
export type PaperSnapshot = {
  paper: import('./types').Paper;
  items: import('./types').Item[];
  contexts: Record<string, import('./types').Context>;
};

export type MockSession = {
  paper: string;
  /**
   * Frozen at the start, so editing or unpublishing a question or paper never
   * changes an attempt. Absent on attempts made before the question bank
   * moved to the database: those are read against version 1 of each question,
   * which is then saved here.
   */
  snapshot?: PaperSnapshot;
  /** Server attempt this came from (protected papers). */
  attempt?: string;
  mode: 'exam' | 'practice';
  startedAt: string;
  minutes: number | null; // null: no timer
  pausedMs?: number;
  responses: Record<string, unknown>;
  flags: string[];
  submittedAt?: string;
  outcomes?: Record<string, Outcome>;
};

export type Settings = {
  textScale: number; // 1, 1.15, 1.3
  readable: boolean; // dyslexia-friendly spacing and font
  reduceMotion: boolean;
  practiceTimer: boolean; // show an optional session timer in practice
  /** Older saves only: the page colour is now site-wide (reading/colour.tsx). */
  tint: 'cream' | 'white' | 'blue' | 'green' | 'grey';
  font: 'lexend' | 'standard';
  ruler: boolean; // reading ruler that follows the pointer
  /** Help given in topic practice (support.ts). */
  practiceSupport?: 'full' | 'reduced' | 'none';
};

export type ExamState = {
  version: 1;
  csHistory?: import("./j277").CSHistory;
  qualification: string | null;
  responses: Record<string, unknown>;
  attempts: Record<string, Attempt[]>;
  flags: string[];
  reviewed: string[];
  mocks: Record<string, MockSession>; // paper id -> current session
  mockHistory: {
    paper: string;
    mode: string;
    at: string;
    score: number;
    max: number;
    pending: number;
  }[];
  settings: Settings;
  recent: { id: string; at: string }[];
  /** Flashcard progress by card id and version (flash.ts). */
  cards?: Record<string, import('./flash').CardState>;
  /** Bookmarked flashcard ids. */
  cardMarks?: string[];
};

const KEY = 'examprep.v1';
export const emptyState = (): ExamState => ({
  version: 1,
  qualification: null,
  responses: {},
  attempts: {},
  flags: [],
  reviewed: [],
  mocks: {},
  mockHistory: [],
  settings: {
    textScale: 1,
    readable: false,
    reduceMotion: false,
    practiceTimer: false,
    tint: 'cream',
    font: 'lexend',
    ruler: false,
  },
  recent: [],
});

function valid(v: unknown): v is ExamState {
  const s = v as ExamState;
  return (
    !!s &&
    s.version === 1 &&
    typeof s.responses === 'object' &&
    typeof s.attempts === 'object' &&
    Array.isArray(s.flags)
  );
}

export function useExamState() {
  const { storage } = useWorkspace();
  const [problem, setProblem] = useState('');
  const [state, setState] = useState<ExamState>(() => {
    try {
      const raw = storage.getItem(KEY);
      if (!raw) return emptyState();
      const parsed = JSON.parse(raw);
      if (!valid(parsed)) throw new Error();
      return {
        ...emptyState(),
        ...parsed,
        settings: { ...emptyState().settings, ...parsed.settings },
      };
    } catch {
      return emptyState();
    }
  });
  // Keep tabs in step: another tab saving progress updates this one.
  useEffect(() => {
    const sync = (e: StorageEvent) => {
      if (!e.key?.endsWith(KEY) || !e.newValue) return;
      try {
        // Ignore stale writes and updates belonging to other workspaces on this device.
        if (storage.getItem(KEY) !== e.newValue) return;
        const parsed = JSON.parse(e.newValue);
        if (valid(parsed)) setState((s) => ({ ...s, ...parsed, qualification: s.qualification }));
      } catch {
        /* ignore */
      }
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [storage]);
  const update = useCallback(
    (fn: (s: ExamState) => ExamState) =>
      setState((prev) => {
        const next = fn(prev);
        try {
          storage.setItem(KEY, JSON.stringify(next));
          setProblem('');
        } catch {
          setProblem(
            'Progress could not be saved in this browser. Keep this page open, or free up storage.',
          );
        }
        return next;
      }),
    [storage],
  );
  return { state, update, problem };
}

export type Store = ReturnType<typeof useExamState>;

export const recordAttempt = (
  s: ExamState,
  id: string,
  o: Outcome,
  mode: Attempt['mode'] = 'practice',
  support?: Attempt['support'],
): ExamState => {
  const list = s.attempts[id] ?? [];
  const attempt: Attempt = {
    at: new Date().toISOString(),
    score: o.score,
    max: o.max,
    auto: o.auto,
    pending: o.pending,
    tags: o.tags,
    mode,
    support,
    source: o.source,
  };
  // A self-assessment completes the pending attempt rather than adding one.
  const last = list[list.length - 1];
  const nextList = last?.pending
    ? [...list.slice(0, -1), attempt]
    : [...list, attempt];
  return {
    ...s,
    attempts: { ...s.attempts, [id]: nextList },
    recent: [
      { id, at: attempt.at },
      ...s.recent.filter((r) => r.id !== id),
    ].slice(0, 30),
  };
};

export const toggle = (list: string[], id: string) =>
  list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
