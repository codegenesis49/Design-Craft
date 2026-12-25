// CraftMark: the auto-marking model. Reads and settings go through
// public.craftmark (the database checks the role on every call); marking and
// training go through the craftmark Edge Function, which checks it too.
import type { SupabaseClient } from '@supabase/supabase-js';

export type PointVerdict = { id: string; tag?: string; text: string; p: number; credited: boolean; evidence: string };
export type Suggestion = {
  v: 1;
  model: string;
  mode: 'points' | 'levels' | 'short' | 'none';
  marks: number;
  max: number;
  expected: number;
  confidence: number;
  points?: PointVerdict[];
  level?: { label: string; marks: [number, number]; text: string } | null;
  areas?: { label: string; covered: boolean; strength: number; evidence: string }[];
  answers?: { text: string; verdict: 'right' | 'wrong' | 'unsure'; how: string }[];
  notes: string[];
  feedback: string;
  release?: boolean;
  at?: string;
};

export type Release = { n: number; rate: number; exact: number };
export type Metrics = {
  examples?: number;
  trained_at?: string;
  ms?: number;
  points?: { n: number; exact: number; within1: number; mae: number; point_accuracy: number | null; release: Record<string, Release> } | null;
  levels?: { n: number; exact: number; within1: number; mae: number; level_agreement: number; release: Record<string, Release> } | null;
  short?: { n: number; exact: number; within1: number; release: Record<string, Release> } | null;
  questions?: Record<string, { n: number; exact: number }>;
};
export type Overview = {
  admin: boolean;
  settings: { enabled: boolean; auto_release: boolean; release_levels: boolean; min_confidence: number; updated_at: string };
  model: { id: number; metrics: Metrics; examples: number; created_at: string; version: string } | null;
  history: { id: number; metrics: Metrics; examples: number; active: boolean; created_at: string }[];
  examples: { total: number; teacher: number; exemplar: number; starter: number; questions: number };
  queue: number;
  released: number;
  waiting: number;
};
export type QueueItem = {
  attempt: string;
  position: number;
  set: string;
  set_title: string;
  pupil: string;
  submitted_at: string;
  question_id: string;
  question: { prompt?: string; marks: number; kind: string; points?: { id: string; tag?: string; text: string }[]; model?: string };
  response: { value?: { text?: string; answers?: string[] } } | null;
  auto_marks: number | null;
  suggestion: Suggestion;
};
export type QuestionRow = { id: string; kind: string; marks: number; prompt: string; unit: string; topic: string; source: string | null; levels: boolean; examples: number; teacher: number };
export type Example = { id: number; answer: string; marks: number; points: Record<string, boolean> | null; source: 'teacher' | 'exemplar' | 'starter'; note: string | null; created_at: string };
export type QuestionDetail = {
  id: string; kind: string; marks: number; prompt: string; model?: string;
  points?: { id: string; tag?: string; text: string }[];
  answer?: { levels?: { label: string; marks: [number, number]; text: string }[]; indicative?: string[] };
  accepted?: string[][];
  examples: Example[];
};

function why(e: unknown): string {
  const m = (e as { message?: string })?.message ?? String(e);
  return m.replace(/^.*?P0001:\s*/, '');
}

export async function craftmark<T = unknown>(client: SupabaseClient, action: string, payload: object = {}): Promise<T> {
  const { data, error } = await client.rpc('craftmark', { action, payload });
  if (error) throw new Error(why(error));
  return data as T;
}

/** Calls the model. Its errors come back as { error } with a plain message. */
export async function runModel<T = unknown>(client: SupabaseClient, body: object): Promise<T> {
  const { data, error } = await client.functions.invoke('craftmark', { body });
  if (error) {
    let msg = 'Auto-marking is unavailable just now.';
    try {
      const j = await (error as { context?: Response }).context?.json();
      if (j?.error) msg = j.error;
    } catch { /* keep the plain message */ }
    throw new Error(msg);
  }
  if ((data as { error?: string })?.error) throw new Error((data as { error: string }).error);
  return data as T;
}

/** The answer text of a saved written or short response. */
export function answerOf(response: QueueItem['response']): string {
  const v = response?.value;
  if (!v) return '';
  if (Array.isArray(v.answers)) return v.answers.filter(Boolean).join('\n');
  return String(v.text ?? '');
}

export const pct = (x: number | null | undefined) => (x == null ? '–' : `${Math.round(x * 100)}%`);
