// Copies a signed-in pupil's marks from this browser to their account, so
// their dashboard and their teacher can see them on any computer. Answers
// themselves stay in the browser; only the marks are sent.
import { useCallback, useEffect, useRef } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { useWorkspace } from '../../data/workspace';
import { useLearning } from '../../learning/session';
import { useMember } from '../content/load';
import type { ExamState } from '../store';
import { results } from './api';

const KEY = 'examprep.sent.v1';
const STATE = 'examprep.v1';
const CHUNK = 500;
type Storage = ReturnType<typeof useWorkspace>['storage'];

/** How many marks of each question, and how many papers, the account has. */
export type Sent = { q: Record<string, number>; cs: Record<string, number>; papers: number };
type Answer = { q: string; at: string; score: number; auto: boolean; support?: string; mode?: string };

/**
 * What has not been sent yet. Lists only ever grow, so counting is enough and
 * does not depend on the computer's clock. An answer waiting for the pupil to
 * mark it is held back until they have.
 */
export function unsent(state: Pick<ExamState, 'attempts' | 'csHistory' | 'mockHistory'>, sent: Sent) {
  const answers: Answer[] = [];
  const next: Sent = { q: { ...sent.q }, cs: { ...sent.cs }, papers: state.mockHistory?.length ?? 0 };
  for (const [q, list] of Object.entries(state.attempts ?? {})) {
    const done = list.filter((a) => !a.pending);
    for (const a of done.slice(sent.q[q] ?? 0)) answers.push({ q, at: a.at, score: a.score, auto: a.auto, support: a.support, mode: a.mode });
    next.q[q] = done.length;
  }
  for (const [q, h] of Object.entries(state.csHistory ?? {})) {
    if ((sent.cs[q] ?? 0) < h.attempts) answers.push({ q, at: h.at, score: h.score, auto: true });
    next.cs[q] = h.attempts;
  }
  return { answers, papers: (state.mockHistory ?? []).slice(sent.papers), next };
}

const read = <T,>(storage: Storage, key: string): T | null => {
  try {
    return JSON.parse(storage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
};

export async function send(client: SupabaseClient, storage: Storage) {
  const state = read<ExamState>(storage, STATE);
  if (!state?.attempts) return;
  const { answers, papers, next } = unsent(state, { q: {}, cs: {}, papers: 0, ...read<Sent>(storage, KEY) });
  if (!answers.length && !papers.length) return;
  // Sending the same mark twice changes nothing, so a failure part of the way
  // through is simply sent again next time.
  for (let n = 0; n < Math.max(answers.length, 1); n += CHUNK)
    await results(client, 'save', { answers: answers.slice(n, n + CHUNK), papers: n === 0 ? papers.slice(-100) : [] });
  storage.setItem(KEY, JSON.stringify(next));
}

/** Sends new marks a few seconds after they are made, and when leaving. */
export function useResultsSync(state: ExamState) {
  const { storage } = useWorkspace();
  const { client } = useLearning();
  const member = useMember();
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const push = useCallback(async () => {
    clearTimeout(timer.current);
    if (member && client) await send(client, storage).catch(() => {});
  }, [client, member, storage]);
  const { attempts, csHistory, mockHistory } = state;
  useEffect(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void push(), 3000);
  }, [push, attempts, csHistory, mockHistory]);
  useEffect(() => {
    const hide = () => document.visibilityState === 'hidden' && void push();
    document.addEventListener('visibilitychange', hide);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      void push();
    };
  }, [push]);
}
