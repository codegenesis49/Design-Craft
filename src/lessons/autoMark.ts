// Marks the answers that rules can mark. A lesson on screen marks as answers
// arrive. Work that is set for later can be handed in while no teacher is
// watching, so the dashboard, reports and marking list catch up when they open.
import { useEffect } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { lessonLive, type Answer, type LiveState, type SessionRow } from './api';
import { given, isAnswered, keyOf, unmarked, type Support, type Unmarked } from './marking';

export const supportOf = (data?: LiveState) => {
  const by = new Map((data?.blocks ?? []).map((b) => [b.id, b.settings.support ?? 'none']));
  return (block: string): Support => (by.get(block) === 'full' ? 'full' : 'none');
};

/** `tried` keeps an SQL answer from being run twice. */
export async function autoMarks(data: LiveState, support: (block: string) => Support, tried: Set<string>): Promise<Unmarked[]> {
  if (data.session.delivery?.marking === 'teacher') return []; // the teacher chose to mark every answer
  const polls = new Set(data.blocks.filter((b) => b.type === 'poll').map((b) => b.id)); // no right answer
  const marks = unmarked(data.items.filter((i) => !polls.has(i.block)), data.answers, support);
  const items = new Map(data.items.map((i) => [i.id, i]));
  const queries: Answer[] = data.answers.filter((a) => items.get(a.item)?.kind === 'sql' && a.status === 'submitted' && given(a) === null && isAnswered(items.get(a.item)!, a.response));
  if (queries.length) {
    const { markSql } = await import('./SqlView');
    for (const a of queries) {
      const key = keyOf(a.item, a.user, a.attempt) + a.at;
      if (tried.has(key)) continue;
      tried.add(key);
      const i = items.get(a.item)!;
      marks.push({ item: a.item, user: a.user, attempt: a.attempt, marks: (await markSql(i.body.id, a.response.sql)) ? i.marks : 0, auto: true });
    }
  }
  return marks;
}

export async function sendMarks(client: SupabaseClient | null, id: string, marks: Unmarked[]) {
  for (let n = 0; n < marks.length; n += 100) await lessonLive(client, 'mark', { id, marks: marks.slice(n, n + 100) });
}

/** Sessions already looked at, with how much was waiting then. */
const seen = new Map<string, number>();
/** Marks what rules can mark in work nobody has open. True if marks were added. */
export async function catchUp(client: SupabaseClient | null): Promise<boolean> {
  const rows = (await lessonLive<SessionRow[]>(client, 'sessions')).filter((s) => (s.to_mark ?? 0) > 0 && seen.get(s.id) !== s.to_mark).slice(0, 12);
  let added = false;
  for (const s of rows) {
    const data = await lessonLive<LiveState>(client, 'live', { id: s.id });
    const marks = await autoMarks(data, supportOf(data), new Set());
    await sendMarks(client, s.id, marks);
    // What is left needs the teacher, so it is not fetched again until it changes.
    seen.set(s.id, s.to_mark! - marks.length);
    added ||= marks.length > 0;
  }
  return added;
}
export function useCatchUp(client: SupabaseClient | null, waiting: number | undefined, reload: () => Promise<unknown>) {
  useEffect(() => {
    if (!waiting) return;
    let stop = false;
    // A failure changes nothing on the page. It is tried again on the next visit.
    catchUp(client).then((added) => { if (added && !stop) void reload(); }, () => undefined);
    return () => { stop = true; };
  }, [client, waiting, reload]);
}
