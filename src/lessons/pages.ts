// Read and Learn pages opened from outside the curriculum library: the help
// drawer in ExamPrep and Quick Marks, DesignCraft and Flashcards. Each page is
// fetched once a visit.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { User } from '@supabase/supabase-js';
import { teacher } from '../learning/session';
import { curriculum } from './api';
import { findSection, slug, type LessonTerm, type Section, type TopicBody } from './TopicBody';

export type Page = { title: string; body: TopicBody | null; terms?: LessonTerm[] } | null;
/** A place in the curriculum. The section is an ID or a heading; the group is a design tool in 1.1. */
export type Where = { unit: string; spec: string; section?: string; group?: string; /** Words to find the closest section with, when it is not named. */ about?: string };

let kept = new WeakMap<SupabaseClient, Map<string, Promise<Page>>>();
export const forgetPages = () => { kept = new WeakMap(); };
export function lessonPage(client: SupabaseClient | null, unit: string, spec: string): Promise<Page> {
  if (!client) return Promise.resolve(null);
  const mine = kept.get(client) ?? new Map<string, Promise<Page>>();
  kept.set(client, mine);
  const key = `${unit}/${spec}`;
  const job = mine.get(key) ?? curriculum<Page>(client, unit, spec);
  mine.set(key, job);
  job.catch(() => mine.delete(key));
  return job;
}

/** Questions and activities are not shown beside a question, so a part with nothing else is left out. */
const PRACTICE = ['diagnostic_question', 'interactive_activity', 'exam_question', 'practical_challenge'];
export const reads = (s: Section) => !!s.text || !!s.art || !!s.table || !!s.code || !!s.blocks?.some((b) => !PRACTICE.includes(b.type));

/** The sections to read at one place, the one asked for first. */
export function sectionsAt(body: TopicBody, at: Where): { section?: Section; others: Section[] } {
  const section = at.section ? findSection(body.sections, at.section) : undefined;
  const group = section?.group ?? body.sections.find((s) => s.group && at.group && slug(s.group) === slug(at.group))?.group;
  return { section, others: body.sections.filter((s) => s !== section && (!group || s.group === group) && reads(s)) };
}

/** Where a teacher, a pupil and a visitor each have the library. */
export const libraryRoot = (user?: User | null) => (teacher(user) ? '/teacher' : user ? '/dashboard' : '') + '/curriculum';
export const lessonPath = (at: Where, root = '/curriculum') =>
  `${root}/${at.unit}/${encodeURIComponent(at.spec)}${at.group ? '/' + slug(at.group) : ''}${at.section ? '?at=' + slug(at.section) : ''}`;
