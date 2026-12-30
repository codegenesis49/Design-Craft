// Fetches full questions, only the ones a learner is about to see. The database
// decides what it hands over: nothing to
// visitors except the questions in a lesson or Cache Dash, and a daily limit for
// signed-in pupils (public.examprep_questions).
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import type { SupabaseClient } from '@supabase/supabase-js';
import { useLearning } from '../../learning/session';
import { addLoaded, getItem } from '../bank';
import type { Context, Item } from '../types';
import { rowToItem, usable, type QuestionRow, type ScenarioRow } from './map';
import { toContext } from './remote';

export type Loaded = {
  items: Item[];
  contexts: Record<string, Context>;
  member: boolean;
  limited: boolean;
};
type Reply = { member: boolean; limited: boolean; questions: QuestionRow[]; scenarios: ScenarioRow[] };

export const OFFLINE = 'Questions could not be loaded. Check your connection and try again.';
export const LIMITED =
  'You have opened today’s limit of 150 new questions. Questions you have already opened today still work, and more unlock tomorrow.';

/** Full copies straight from the database, without changing the bank. */
export async function fetchQuestions(client: SupabaseClient | null, ids: string[], original = false): Promise<Loaded> {
  if (!client) throw new Error(OFFLINE);
  const { data, error } = await client.rpc('examprep_questions', original ? { ids, original } : { ids });
  const r = data as Reply | null;
  if (error || !r || !Array.isArray(r.questions)) throw new Error(OFFLINE);
  return {
    items: r.questions.filter(usable).map(rowToItem),
    contexts: Object.fromEntries((r.scenarios ?? []).map((s) => [s.id, toContext(s)])),
    member: r.member,
    limited: r.limited,
  };
}

const waiting = new Map<string, Promise<Loaded>>();
const missing = (ids: string[]) => ids.filter((id) => getItem(id)?.stub);

export type LoadState = 'ready' | 'loading' | 'sign-in' | 'limit' | 'offline';

/**
 * Makes sure these questions are in the bank. The first is the one on screen:
 * its state is returned. The rest are fetched ahead.
 */
export function useQuestions(ids: string[]): { state: LoadState; retry: () => void; version: number } {
  const { client } = useLearning();
  const [version, bump] = useState(0);
  const [problem, setProblem] = useState<Record<string, LoadState>>({});
  const need = missing(ids).filter((id) => !problem[id]);
  const key = need.join(',');
  useEffect(() => {
    if (!key) return;
    let active = true;
    let job = waiting.get(key);
    if (!job) {
      job = fetchQuestions(client, key.split(','));
      waiting.set(key, job);
      void job.catch(() => {}).then(() => waiting.delete(key));
    }
    job.then(
      (r) => {
        addLoaded(r.items, Object.values(r.contexts));
        if (!active) return;
        const left = missing(key.split(','));
        if (left.length)
          setProblem((p) => ({
            ...p,
            ...Object.fromEntries(left.map((id) => [id, !r.member ? 'sign-in' : r.limited ? 'limit' : 'offline'])),
          }));
        bump((n) => n + 1);
      },
      () => active && setProblem((p) => ({ ...p, ...Object.fromEntries(key.split(',').map((id) => [id, 'offline'])) })),
    );
    return () => {
      active = false;
    };
  }, [client, key]);
  const first = ids[0];
  const state = !first || !getItem(first)?.stub ? 'ready' : (problem[first] ?? 'loading');
  return { state, retry: () => setProblem({}), version };
}

/** Pages that show questions, papers or flashcards. The database refuses them too. */
export const NEEDS_ACCOUNT = /^\/examprep\/(practice|practical|quick|mocks|secure|flashcards|spec\/j277\/(paper1\/)?flashcards)(\/|$)/;

/** Signed in with an account of their own (a guest session is not one). */
export function useMember() {
  const { user } = useLearning();
  return !!user && !user.is_anonymous;
}

export function SignInPrompt({ children }: { children?: ReactNode }) {
  const location = useLocation();
  return (
    <div className="ep-empty">
      <h2>Sign in to carry on</h2>
      <p>{children ?? 'ExamPrep questions, papers and flashcards need a student account. It is free, and it keeps your marks.'}</p>
      <div className="ep-row">
        <Link className="ep-btn primary" to="/login" state={{ destination: location }}>Sign in</Link>
        <Link className="ep-btn" to="/join">Join with a class code</Link>
        <Link className="ep-btn" to="/register">Create an account</Link>
      </div>
    </div>
  );
}

/** What to show in place of a question that is not here. */
export function LoadMessage({ state, retry }: { state: LoadState; retry: () => void }) {
  if (state === 'sign-in') return <SignInPrompt />;
  if (state === 'limit') return <p className="ep-empty" role="status">{LIMITED}</p>;
  if (state === 'offline')
    return (
      <div className="ep-empty" role="alert">
        <p>{OFFLINE}</p>
        <button className="ep-btn" onClick={retry}>Try again</button>
      </div>
    );
  return <p className="ep-empty" role="status">Loading the question…</p>;
}
