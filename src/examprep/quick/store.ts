// Keeps Quick Marks tests. Each one is saved in the workspace store as it is
// answered (the same place as other ExamPrep progress), and signed-in learners
// also get a private copy on their account, so history follows them to another
// computer. Without a connection everything still works from this browser.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { useLearning } from '../../learning/session';
import { useWorkspace } from '../../data/workspace';
import { useMember } from '../content/load';
import { rowToItem, usable, type QuestionRow } from '../content/map';
import type { Item } from '../types';
import { summarise, type QuickSession, type QuickSummary } from './session';

const KEY = 'examprep.quick.v1';
type Storage = ReturnType<typeof useWorkspace>['storage'];

export const isSession = (v: unknown): v is QuickSession => {
  const s = v as QuickSession;
  return !!s && typeof s.id === 'string' && Array.isArray(s.questions) && (s.status === 'open' || s.status === 'finished')
    && s.questions.every((q) => q && typeof q.id === 'string' && Number.isFinite(q.max));
};
export function readList(storage: Storage): QuickSummary[] {
  try {
    const list = JSON.parse(storage.getItem(KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((x) => x && typeof x.id === 'string' && x.topics) : [];
  } catch {
    return [];
  }
}
export function readSession(storage: Storage, id: string): QuickSession | undefined {
  try {
    const s = JSON.parse(storage.getItem(`${KEY}:${id}`) ?? 'null');
    return isSession(s) ? s : undefined;
  } catch {
    return undefined;
  }
}
/** Saves one test and its line in the list. A finished test is never overwritten. */
export function writeSession(storage: Storage, s: QuickSession): QuickSummary[] {
  const list = readList(storage);
  if (readSession(storage, s.id)?.status === 'finished') return list;
  storage.setItem(`${KEY}:${s.id}`, JSON.stringify(s));
  const next = [summarise(s), ...list.filter((x) => x.id !== s.id)].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  storage.setItem(KEY, JSON.stringify(next));
  return next;
}

async function rpc<T>(client: SupabaseClient, action: string, payload: object = {}): Promise<T> {
  const { data, error } = await client.rpc('examprep_quick', { action, payload });
  if (error) throw error;
  return data as T;
}

/** Questions exactly as they were asked, for ones that have changed since. */
export async function askedVersions(client: SupabaseClient | null, list: { id: string; v: number }[]): Promise<Item[]> {
  if (!client || !list.length) return [];
  const rows = await rpc<QuestionRow[]>(client, 'versions', { questions: list.slice(0, 80) });
  return Array.isArray(rows) ? rows.filter(usable).map(rowToItem) : [];
}

export function useQuickStore() {
  const { storage } = useWorkspace();
  const { client } = useLearning();
  const member = useMember();
  const [list, setList] = useState(() => readList(storage));
  const [problem, setProblem] = useState('');
  const cloud = member ? client : null;
  const waiting = useRef(new Set<string>());
  const timer = useRef<ReturnType<typeof setTimeout>>();

  const push = useCallback(async () => {
    clearTimeout(timer.current);
    if (!cloud) return;
    for (const id of [...waiting.current]) {
      const s = readSession(storage, id);
      waiting.current.delete(id);
      // Anything that fails is sent the next time ExamPrep opens.
      if (s) await rpc(cloud, 'save', { session: s }).catch(() => {});
    }
  }, [cloud, storage]);

  useEffect(() => {
    if (!cloud) return;
    let live = true;
    (async () => {
      const there = await rpc<{ id: string; status: string; updated: string }[]>(cloud, 'list');
      const here = readList(storage);
      const older = (a: string, b: string) => Date.parse(a) < Date.parse(b);
      const wanted = there.filter((r) => {
        const h = here.find((x) => x.id === r.id);
        return !h || (h.status === 'open' && (r.status === 'finished' || older(h.updatedAt, r.updated)));
      });
      for (let n = 0; n < wanted.length; n += 25) {
        const rows = await rpc<QuickSession[]>(cloud, 'get', { ids: wanted.slice(n, n + 25).map((r) => r.id) });
        for (const s of rows) if (isSession(s)) writeSession(storage, s);
      }
      if (live && wanted.length) setList(readList(storage));
      for (const h of here) {
        const r = there.find((x) => x.id === h.id);
        if (!r || (r.status === 'open' && (h.status === 'finished' || older(r.updated, h.updatedAt)))) waiting.current.add(h.id);
      }
      await push();
    })().catch(() => {});
    const hide = () => document.visibilityState === 'hidden' && void push();
    document.addEventListener('visibilitychange', hide);
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', hide);
      void push();
    };
  }, [cloud, storage, push]);

  const save = useCallback((s: QuickSession) => {
    try {
      setList(writeSession(storage, s));
      setProblem('');
    } catch {
      setProblem('This test could not be saved in this browser. Keep the page open, or free up storage.');
    }
    waiting.current.add(s.id);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void push(), s.status === 'finished' ? 0 : 4000);
  }, [storage, push]);
  const get = useCallback((id: string) => readSession(storage, id), [storage]);
  return useMemo(() => ({ list, get, save, problem, synced: !!cloud }), [list, get, save, problem, cloud]);
}
export type QuickStore = ReturnType<typeof useQuickStore>;
