// Calls to public.question_admin. The database checks the administrator role
// on every call; nothing here is a security control.
import { forgetDesigns } from '../data/designActivities';
import { createContext, useContext } from 'react';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { expireLearning } from '../examprep/content/learning';
import { expireBank, type Hierarchy } from '../examprep/content/remote';
import type { TopicBody } from '../lessons/TopicBody';
import type {
  PaperRow,
  QuestionRow,
  ScenarioRow,
} from '../examprep/content/map';

export type Status = 'draft' | 'reviewed' | 'published';
export type Start = Hierarchy & {
  types: { kind: string; label: string; protectable: boolean }[];
  scenarios: ScenarioRow[];
};
/** A question in the list: no content or answers. */
export type QuestionSummary = Omit<
  QuestionRow,
  'content' | 'answer' | 'points' | 'accepted' | 'misconceptions' | 'hints'
> & {
  id: string;
  status: Status;
  version: number;
  problems: number;
  papers: string[];
  reviewed_at?: string;
};
export type FullQuestion = QuestionRow & {
  id: string;
  status: Status;
  version: number;
  problems?: string[];
  reviewed_at?: string;
};
export type AdminPaper = PaperRow & {
  problems: string[];
  attempts?: number;
  have?: number;
};
export type CardRow = {
  id: string;
  v: number;
  qualification: string;
  topic: string;
  subtopic: string;
  spec: string;
  kind: string;
  front: string;
  back: string;
  answers: string[] | null;
  visual: string | null;
  note: string | null;
  published: boolean;
  review_status: 'needs_review' | 'reviewed';
};
export type CoverageRow = {
  unit: string;
  code: string;
  title: string;
  topic: string;
  target: number;
  published: number;
  unpublished: number;
  unreviewed: number;
  marks: number;
  kinds: Record<string, number>;
  gaps: string[];
  cards: number;
};
export type Revision = {
  id: number;
  entity:
    | 'question'
    | 'scenario'
    | 'paper'
    | 'flashcard'
    | 'term'
    | 'diagram'
    | 'page'
    | 'practical';
  entity_id: string;
  version: number;
  action: string;
  note?: string;
  at: string;
  by: string;
  title?: string;
};
export type ImportResult = {
  row: number;
  id?: string;
  result: 'added' | 'skipped' | 'failed';
  message?: string;
};

export type TermRow = {
  id: string;
  term: string;
  aliases: string[];
  definition: string;
  example?: string;
  course?: string;
  specs: string[];
  status: 'draft' | 'published';
  version: number;
};
export type DiagramRow = {
  name: string;
  title: string;
  alt: string;
  svg: string;
  version: number;
  questions: string[];
  pages: string[];
};
export type PageRow = {
  unit: string;
  spec: string;
  title: string;
  body: TopicBody;
  guidance: Record<string, unknown>;
  status: 'draft' | 'published';
  version: number;
};
/** One specification point, with its reading and what relies on it. */
export type PageSummary = {
  unit: string;
  spec: string;
  title: string;
  page: {
    title: string;
    status: 'draft' | 'published';
    version: number;
    sections: string[];
    /** What a question names to open a section, and what it is called. */
    places?: [id: string, name: string][];
  } | null;
  questions: number;
  unhinted: number;
  broken: string[];
  cards: number;
  terms: number;
};

/** Actions that can change what students see. */
const CHANGES = /^(save_|set_|import|release_feedback)/;
/** Terminology, diagrams and lesson pages have their own function. */
const LEARNING =
  /^(terms|term_uses|blocks|diagrams|pages?|save_(term|diagram|page)|set_(term|page)_status)$/;

export async function callAdmin<T>(
  client: SupabaseClient | null,
  action: string,
  payload: object = {},
): Promise<T> {
  if (!client) throw new Error('Sign-in is not available on this copy.');
  const learning = LEARNING.test(action);
  // DesignCraft's challenges and templates.
  const design = /^(save_practical|set_practical_status)$/.test(action);
  const { data, error } = design
    ? await client.rpc('design_admin', { action: action === 'save_practical' ? 'save' : 'status', payload })
    : await client.rpc(learning ? 'learning_admin' : 'question_admin', { action, payload });
  if (error) {
    // P0001: our own messages. 23xxx: a field breaks a table rule.
    if (error.code === 'P0001') throw new Error(error.message);
    if (error.code === 'PGRST202' || error.code === '42883')
      throw new Error(
        design || learning
          ? 'Terminology, diagrams and lesson pages have not been set up in the database yet. Apply the Quick Marks migrations first.'
          : 'The question bank has not been set up in the database yet. Apply the three question bank migrations first.',
      );
    if (error.code?.startsWith('23') || error.code?.startsWith('22'))
      throw new Error('The database refused a value: ' + error.message);
    throw new Error('Could not reach the question bank. Try again.');
  }
  if (design) forgetDesigns(client);
  else if (CHANGES.test(action)) {
    if (learning) expireLearning();
    else expireBank();
  }
  return data as T;
}

export const isContentAdmin = (user?: User | null) =>
  !!user?.email_confirmed_at &&
  !user.is_anonymous &&
  user.app_metadata?.itcraft_admin === true;

export type Admin = {
  call: <T>(action: string, payload?: object) => Promise<T>;
  client: SupabaseClient;
  start: Start;
  /** Fetches the hierarchy and scenarios again. */
  reload: () => Promise<void>;
  course: string;
  say: (message: string, bad?: boolean) => void;
};
export const AdminContext = createContext<Admin | null>(null);
export function useAdmin() {
  const a = useContext(AdminContext);
  if (!a) throw new Error('AdminContext is missing');
  return a;
}
export const reason = (e: unknown) =>
  e instanceof Error ? e.message : 'Something went wrong.';

export const STATUS_LABEL: Record<Status, string> = {
  draft: 'Draft',
  reviewed: 'Reviewed',
  published: 'Published',
};
/** Short random ID, e.g. q-7f3a91c2. IDs are permanent once saved. */
export const newId = (prefix: string) =>
  prefix + '-' + crypto.randomUUID().replace(/-/g, '').slice(0, 12);
export const when = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleString('en-GB', {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : '';
export function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
