// Papers and questions to print, from the one server function that decides who
// may have them (supabase/migrations/20270102090000_paper_export.sql).
import { useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { PaperRow, QuestionRow, ScenarioRow } from '../examprep/content/map';
import { teacher, useLearning } from '../learning/session';
import type { Setup } from './build';

export async function paperExport<T>(client: SupabaseClient | null, action: string, payload: object = {}): Promise<T> {
  if (!client) throw new Error('Sign in with a teacher account to export papers.');
  const { data, error } = await client.rpc('paper_export', { action, payload });
  if (error) throw new Error(/fetch|network/i.test(error.message) ? 'The site could not be reached. Check your connection and try again.' : error.message);
  return data as T;
}
export type FullPaper = { paper: PaperRow; unit: { title: string; code: string; course: string }; questions: QuestionRow[]; scenarios: ScenarioRow[] };
export type Saved = { look: Partial<Setup>; logo: string | null };

/** The papers this person may export. Empty for students and visitors. */
export function usePrintable(): Set<string> {
  const { client, user } = useLearning(), [ids, setIds] = useState<Set<string>>(() => new Set()), on = teacher(user);
  useEffect(() => {
    let stop = false;
    if (!on || !client) { setIds(new Set()); return; }
    paperExport<{ id: string }[]>(client, 'papers').then((l) => !stop && setIds(new Set(l.map((x) => x.id))), () => undefined);
    return () => { stop = true; };
  }, [client, on]);
  return ids;
}

/** What belongs to one paper and is never kept as a teacher's usual setting. */
const OWN: (keyof Setup)[] = ['title', 'subtitle', 'subject', 'qualification', 'paperNumber', 'className', 'date', 'minutes', 'logo', 'copies', 'onePer', 'extraPages'];
export const usual = (s: Setup): Partial<Setup> => Object.fromEntries(Object.entries(s).filter(([k]) => !OWN.includes(k as keyof Setup)));
