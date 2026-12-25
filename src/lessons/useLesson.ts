// The live session on the teacher's screen. The server sends only what changed
// since the last call; this puts it back together and records the marks the
// rules can decide.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { useLiveState } from '../whiteboard/api';
import { lessonLive, type Answer, type LiveState } from './api';
import { given, index, isAnswered, keyOf, unmarked, type Support } from './marking';

type Part = Pick<LiveState, 'rev' | 'server_time' | 'people' | 'answers'> & Partial<LiveState>;
export function useLesson(client: SupabaseClient | null, id: string) {
  const held = useRef<LiveState>();
  const [topic, setTopic] = useState<string | null>(null);
  const load = useCallback(async () => {
    const before = held.current;
    const next = await lessonLive<Part>(client, 'live', { id, rev: before?.rev, since: before?.server_time });
    const answers = new Map((before?.answers ?? []).map((a) => [keyOf(a.item, a.user, a.attempt), a]));
    for (const a of next.answers) answers.set(keyOf(a.item, a.user, a.attempt), a);
    held.current = { ...before!, ...next, answers: next.answers.length || !before ? [...answers.values()] : before.answers };
    return held.current;
  }, [client, id]);
  const live = useLiveState(client, load, { ms: 3000, topic });
  const { data, refresh } = live;
  useEffect(() => { if (data?.session.topic) setTopic(data.session.topic); }, [data?.session.topic]);
  const support = useMemo(() => {
    const by = new Map((data?.blocks ?? []).map((b) => [b.id, b.settings.support ?? 'none']));
    return (block: string): Support => (by.get(block) === 'full' ? 'full' : 'none');
  }, [data?.blocks]);

  // Marking: a moment after answers arrive, all together.
  const sent = useRef(new Set<string>());
  useEffect(() => {
    if (!data?.items) return;
    const t = window.setTimeout(async () => {
      const polls = new Set(data.blocks.filter((b) => b.type === 'poll').map((b) => b.id)); // no right answer
      const marks = unmarked(data.items.filter((i) => !polls.has(i.block)), data.answers, support);
      const items = new Map(data.items.map((i) => [i.id, i]));
      const queries: Answer[] = data.answers.filter((a) => items.get(a.item)?.kind === 'sql' && a.status === 'submitted' && given(a) === null && isAnswered(items.get(a.item)!, a.response));
      if (queries.length) {
        const { markSql } = await import('./SqlView');
        for (const a of queries) {
          const key = keyOf(a.item, a.user, a.attempt) + a.at;
          if (sent.current.has(key)) continue;
          sent.current.add(key);
          const i = items.get(a.item)!;
          marks.push({ item: a.item, user: a.user, attempt: a.attempt, marks: (await markSql(i.body.id, a.response.sql)) ? i.marks : 0, auto: true });
        }
      }
      if (!marks.length) return;
      try {
        for (let n = 0; n < marks.length; n += 100) await lessonLive(client, 'mark', { id, marks: marks.slice(n, n + 100) });
        await refresh();
      } catch {
        sent.current.clear(); // tried again with the next answer
      }
    }, 700);
    return () => window.clearTimeout(t);
  }, [client, id, data, support, refresh]);

  const answers = useMemo(() => index(data?.answers ?? []), [data?.answers]);
  return { ...live, answers, support };
}
export type Lesson = ReturnType<typeof useLesson>;
