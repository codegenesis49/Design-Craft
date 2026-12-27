// The live session on the teacher's screen. The server sends only what changed
// since the last call; this puts it back together and records the marks the
// rules can decide.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { useLiveState } from '../whiteboard/api';
import { lessonLive, type LiveState } from './api';
import { autoMarks, sendMarks, supportOf } from './autoMark';
import { index, keyOf } from './marking';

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
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const support = useMemo(() => supportOf(data), [data?.blocks]);

  // Marking: a moment after answers arrive, all together.
  const sent = useRef(new Set<string>());
  useEffect(() => {
    if (!data?.items) return;
    const t = window.setTimeout(async () => {
      const marks = await autoMarks(data, support, sent.current);
      if (!marks.length) return;
      try {
        await sendMarks(client, id, marks);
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
