// A pupil's answers on this device: shown at once, saved a moment after the
// last change, and kept in this tab until the server has them, so a refresh or
// a dropped connection loses nothing.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { useLearning } from '../learning/session';
import { isOffline, lessonLive, message, type PupilItem } from './api';

export type Local = { response: any; status: 'draft' | 'submitted' };
const keyOf = (i: Pick<PupilItem, 'id' | 'round'>) => `${i.id}|${i.round}`;
const backup = (session: string) => `itcraft.lesson.draft.${session}`;
const PAUSE = 1200;

export function useAnswers(client: SupabaseClient | null, session: string, refresh: () => Promise<unknown>) {
  const [local, setLocal] = useState<Record<string, Local>>({});
  const [state, setState] = useState<'saved' | 'saving' | 'offline'>('saved');
  const [problem, setProblem] = useState('');
  const pending = useRef(new Map<string, { response: any; submit: boolean }>());
  const timer = useRef(0);
  const running = useRef<Promise<unknown>>(Promise.resolve());
  const again = useRef(refresh);
  again.current = refresh;

  const keep = useCallback(() => {
    try {
      const drafts = [...pending.current].map(([k, v]) => [k, v.response]);
      if (drafts.length) sessionStorage.setItem(backup(session), JSON.stringify(drafts));
      else sessionStorage.removeItem(backup(session));
    } catch {
      /* the answer still goes to the server */
    }
  }, [session]);

  /** Sends everything waiting. True only when the server has all of it. */
  const flush = useCallback((): Promise<boolean> => {
    window.clearTimeout(timer.current);
    // One save at a time, so an older answer can never land after a newer one.
    const run = running.current.catch(() => {}).then(async () => {
      let refused = false;
      for (const [key, value] of [...pending.current]) {
        const [item, attempt] = key.split('|');
        try {
          const r = await lessonLive<{ status: string; refresh?: boolean }>(client, value.submit ? 'submit' : 'save', { id: session, item, attempt: Number(attempt), response: value.response });
          if (pending.current.get(key) === value) pending.current.delete(key);
          setProblem('');
          if (r.refresh) await again.current();
        } catch (e) {
          if (isOffline(e)) {
            setState('offline');
            timer.current = window.setTimeout(() => void flush(), 5000);
            return false;
          }
          // Locked or moved on: the server's copy is the one that counts.
          pending.current.delete(key);
          refused = true;
          setProblem(message(e));
          await again.current();
        }
      }
      keep();
      if (!pending.current.size) setState('saved');
      return !refused && !pending.current.size;
    });
    running.current = run;
    return run;
  }, [client, session, keep]);

  const change = useCallback((item: PupilItem, response: any, submit = false) => {
    const key = keyOf(item);
    setLocal((l) => ({ ...l, [key]: { response, status: submit ? 'submitted' : 'draft' } }));
    pending.current.set(key, { response, submit });
    keep();
    setState('saving');
    window.clearTimeout(timer.current);
    if (submit) return flush();
    timer.current = window.setTimeout(() => void flush(), PAUSE);
    return Promise.resolve(false);
  }, [flush, keep]);

  /** Takes the server's copy for every answer with nothing waiting to be sent. */
  const merge = useCallback((items: PupilItem[]) => {
    let kept: [string, any][] = [];
    try {
      kept = JSON.parse(sessionStorage.getItem(backup(session)) ?? '[]');
    } catch {
      /* nothing was kept */
    }
    let restored = false;
    setLocal((l) => {
      const next = { ...l };
      for (const i of items) {
        const key = keyOf(i);
        if (pending.current.has(key)) continue;
        const a = i.answers.find((x) => x.attempt === i.round);
        if (a) next[key] = { response: a.response, status: a.status };
        else delete next[key];
      }
      return next;
    });
    for (const i of items) {
      const key = keyOf(i);
      const mine = kept.find(([k]) => k === key);
      const a = i.answers.find((x) => x.attempt === i.round);
      if (mine && !pending.current.has(key) && !i.closed && a?.status !== 'submitted') {
        pending.current.set(key, { response: mine[1], submit: false });
        setLocal((l) => ({ ...l, [key]: { response: mine[1], status: 'draft' } }));
        restored = true;
      }
    }
    if (restored) void flush();
  }, [session, flush]);

  useEffect(() => {
    const hide = () => { if (document.visibilityState === 'hidden' && pending.current.size) void flush(); };
    const online = () => { if (pending.current.size) void flush(); };
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('online', online);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('online', online);
      if (pending.current.size) void flush();
      window.clearTimeout(timer.current);
    };
  }, [flush]);

  const get = useCallback((item: PupilItem): Local | undefined => local[keyOf(item)], [local]);
  /** Changed here, and the server does not have it yet. */
  const waiting = useCallback((item: PupilItem) => pending.current.has(keyOf(item)), []);
  return { get, change, merge, flush, waiting, state, problem, setProblem };
}
/** Who is answering: a pupil with an account, or a guest's own seat. */
export function useUid() {
  const { client, user } = useLearning();
  const [uid, setUid] = useState(user?.id);
  useEffect(() => {
    if (!user) void client?.auth.getSession().then(({ data }) => setUid(data.session?.user.id));
  }, [client, user]);
  return user?.id ?? uid;
}
export type Answers = ReturnType<typeof useAnswers>;
