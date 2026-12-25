// Homework links, classes and pupil accounts. Every request goes through one
// server function (supabase/migrations/20261222110000_homework.sql), which
// checks who is asking and enforces the link's expiry with its own clock.
import { useCallback, useEffect, useState } from 'react';
import type { Suggestion } from '../craftmark/api';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { PaperRow, QuestionRow, ScenarioRow } from '../examprep/content/map';

export type Kind = 'homework' | 'assignment';
export type FeedbackRule = 'on_submit' | 'after_expiry' | 'on_release';
export const FEEDBACK: Record<FeedbackRule, string> = {
  after_expiry: 'When the link expires',
  on_submit: 'As soon as they hand in',
  on_release: 'When I release them',
};
export const KIND: Record<Kind, string> = { homework: 'Homework', assignment: 'Assignment' };

export type ClassRow = {
  id: string;
  name: string;
  qualification: string;
  code: string;
  pupils: { id: string; name: string; joined_at: string }[];
};
export type SetRow = {
  id: string;
  kind: Kind;
  title: string;
  instructions: string;
  expires_at: string;
  expired: boolean;
  feedback: FeedbackRule;
  released: boolean;
  created_at: string;
  class_id: string | null;
  class: string | null;
  tasks: number;
  marks: number;
};
export type ListRow = SetRow & { code: string; pupils: number; started: number; submitted: number };
export type ActivityBody = { id: string; version: number; title: string; lab: string; summary: string };
export type HomeworkItem = { position: number; marks: number } & (
  | { kind: 'question'; body: QuestionRow }
  | { kind: 'activity'; body: ActivityBody }
);
export type Saved = {
  response: any;
  auto_marks?: number | null;
  teacher_marks?: number | null;
  comment?: string;
  /** The auto-marker's verdict on a written or short answer (teachers only). */
  ai_suggestion?: Suggestion | null;
};
export type PupilRow = {
  id: string;
  name: string;
  attempt: string | null;
  started_at: string | null;
  submitted_at: string | null;
  auto_submitted: boolean | null;
  in_class: boolean;
  responses: Record<string, Saved>;
};
export type Results = SetRow & { code: string; scenarios: ScenarioRow[]; items: HomeworkItem[]; pupils: PupilRow[] };
export type WorkRow = SetRow & {
  status: 'new' | 'started' | 'submitted' | 'missed';
  submitted_at: string | null;
  auto_submitted: boolean;
  results: boolean;
  result: { score: number; waiting: number } | null;
};
export type Work = WorkRow & {
  attempt: string;
  server_time: string;
  paper: PaperRow | null;
  scenarios: ScenarioRow[];
  items: HomeworkItem[];
  responses: Record<string, Saved>;
};
export type BoardRow = {
  id: string;
  title: string;
  class: string;
  topic: string;
  joined_at: string;
  active: boolean;
  answers: number;
  kept_until: string;
};
export type Me = {
  first_name: string | null;
  last_name: string | null;
  classes: { id: string; name: string; qualification: string; joined_at: string }[];
  work: WorkRow[];
  whiteboards: BoardRow[];
};
export type Peek = { title: string; kind: Kind; expires_at: string; expired: boolean; server_time: string };
export type Bank = {
  courses: { id: string; title: string }[];
  topics: { id: string; course: string; code: string; title: string }[];
  questions: { id: string; topic: string; spec: string; kind: string; marks: number; difficulty: number; prompt: string; scenario: boolean }[];
  papers: { id: string; course: string; series: string; number: number; title: string; marks: number; minutes: number; left_out: number }[];
  activities: (ActivityBody & { marks: number; minutes: number })[];
};

export const NOT_READY = 'Homework and classes have not been set up on the server yet.';

export async function homework<T = unknown>(
  client: SupabaseClient | null,
  action: string,
  payload: object = {},
): Promise<T> {
  if (!client) throw new Error('Homework is unavailable on this deployment.');
  const { data, error } = await client.rpc('homework', { action, payload });
  if (error) {
    if (error.code === 'PGRST202' || (/homework/.test(error.message) && /(not find|does not exist)/.test(error.message)))
      throw new Error(NOT_READY);
    throw new Error(error.code === 'P0001' ? error.message : 'Could not reach the server. Check your connection and try again.');
  }
  if (data && typeof data === 'object' && 'join_error' in data) throw new Error(String(data.join_error));
  return data as T;
}

export const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Try again.');

/** Loads once and again on request. */
export function useHomework<T>(client: SupabaseClient | null, action: string, payload: object = {}) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const key = JSON.stringify(payload);
  const load = useCallback(async () => {
    try {
      setData(await homework<T>(client, action, JSON.parse(key)));
      setError('');
    } catch (e) {
      setError(message(e));
    }
  }, [client, action, key]);
  useEffect(() => {
    setData(undefined);
    void load();
  }, [load]);
  return { data, error, load };
}

export const site = () => window.location.origin + window.location.pathname;
export const homeworkLink = (code: string) => site() + '#/h/' + code;
export const classLink = (code: string) => site() + '#/dashboard/class?code=' + code;

export const when = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const day = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** "2 days 3 hours left", from a number of milliseconds. */
export function timeLeft(ms: number) {
  if (ms <= 0) return 'Expired';
  const m = Math.floor(ms / 60000);
  const part = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
  if (m < 1) return 'Less than a minute left';
  if (m < 60) return part(m, 'minute') + ' left';
  const h = Math.floor(m / 60);
  if (h < 24) return part(h, 'hour') + (m % 60 ? ' ' + part(m % 60, 'minute') : '') + ' left';
  const d = Math.floor(h / 24);
  return part(d, 'day') + (h % 24 ? ' ' + part(h % 24, 'hour') : '') + ' left';
}

/** Value for <input type="datetime-local"> in the reader's own time zone. */
export function localInput(d: Date) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return 'Copied.';
  } catch {
    return 'Could not copy. Select the link and copy it yourself.';
  }
}
