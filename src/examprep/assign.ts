// Client for teacher-assigned ExamPrep exams (server function public.examprep,
// migration 20261220090000_examprep_assessments.sql, not yet applied).
// Each bank item is split into what pupils may see (content) and what only
// the server keeps (key: answers, mark scheme and model answer).
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Item } from './types';
import { shuffle } from './support';

export type AssignedItem = {
  ref: string;
  kind: Item['kind'];
  marks: number;
  content: Record<string, unknown>;
  key: Record<string, unknown>;
};

const SECRET: Record<string, true> = {
  answer: true,
  why: true,
  accept: true,
  reject: true,
  points: true,
  levels: true,
  indicative: true,
  model: true,
  criteria: true,
  misconceptions: true,
  improve: true,
  traps: true,
  tags: true,
  source: true,
  hint: true,
  pairs: true,
  policy: true, // marking rules stay on the server
  strict: true,
};

const PUBLIC_BASE = new Set([
  'qualification',
  'topic',
  'subtopic',
  'style',
  'command',
  'difficulty',
  'context',
  'group',
  'part',
  'prompt',
  'figure',
]);

export function splitItem(item: Item): AssignedItem {
  const content: Record<string, unknown> = {};
  const key: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(item)) {
    if (k === 'id' || k === 'kind' || k === 'marks') continue;
    (SECRET[k] ? key : content)[k] = v;
  }
  // Kind-specific answers nested inside otherwise public fields.
  if (item.kind === 'categorise') {
    content.cards = item.cards.map((c) => ({ text: c.text }));
    key.cards = item.cards.map((c) => c.category); // -1: a distractor
    key.policy = item.policy ?? 'scaled';
    key.why = item.cards.map((c) => c.why);
  }
  if (item.kind === 'multi') {
    delete content.answers;
    key.answers = item.answers;
    content.ticks = item.answers.length; // the paper says "Tick two boxes"
  }
  if (item.kind === 'match') {
    // Authoring order often lines the answers up with the terms, so the
    // pupil copy gets a shuffled right column and the key is remapped.
    const order = shuffle(
      item.right.map((_, i) => i),
      item.id + ':right',
    );
    content.right = order.map((i) => item.right[i]);
    key.pairs = item.pairs.map((p) => order.indexOf(p));
  }
  if (item.kind === 'label') {
    content.labels = item.labels.map((l) => ({ id: l.id }));
    key.labels = Object.fromEntries(item.labels.map((l) => [l.id, l.answer]));
  }
  if (item.kind === 'table' || item.kind === 'hierarchy') {
    // Cell answers and the tree structure are the answer itself, so pupils
    // get the question only and the teacher marks it from the key.
    for (const k of Object.keys(content))
      if (!PUBLIC_BASE.has(k)) delete content[k];
    key.full = item;
  }
  return { ref: item.id, kind: item.kind, marks: item.marks, content, key };
}

export async function examprep<T = unknown>(
  client: SupabaseClient | null,
  action: string,
  payload: object = {},
): Promise<T> {
  if (!client)
    throw new Error('Assigned exams are unavailable on this deployment.');
  const { data, error } = await client.rpc('examprep', { action, payload });
  if (error) {
    if (
      /examprep/.test(error.message) &&
      /(not find|does not exist)/.test(error.message)
    )
      throw new Error('Assigned exams have not been set up on the server yet.');
    throw new Error(error.message);
  }
  if (action === 'join' && data && typeof data.join_error === 'string')
    throw new Error(data.join_error);
  return data as T;
}
