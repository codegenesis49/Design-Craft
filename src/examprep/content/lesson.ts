// Finds the part of a Read and Learn page that a question is about.
import type { SupabaseClient } from '@supabase/supabase-js';
import { forgetPages, lessonPage, reads, sectionsAt, type Where } from '../../lessons/pages';
import { findSection, wordsOf, type LessonTerm, type Section } from '../../lessons/TopicBody';
import { getTopic, subtopicOf } from '../bank';
import type { Item } from '../types';
import { unitOf } from './map';

export type Lesson = {
  title: string;
  spec: string;
  intro: string;
  /** Best match first; the rest of the page follows. */
  section?: Section;
  others: Section[];
  /** Meanings kept in Terminology. */
  terms: LessonTerm[];
  /** From the topic notes, because no page has been published yet. */
  notes: boolean;
};
export const forgetLessons = forgetPages;

const words = (s: string) => new Set(s.toLowerCase().match(/[a-z]{4,}/g)?.map((w) => w.replace(/(ing|es|s)$/, '')) ?? []);
const wording = (item: Item) =>
  [
    item.prompt,
    'options' in item ? item.options.join(' ') : '',
    item.kind === 'match' ? [...item.left, ...item.right].join(' ') : '',
    item.kind === 'categorise' ? [...item.categories, ...item.cards.map((c) => c.text)].join(' ') : '',
    item.kind === 'table' ? [...item.columns, ...(item.bank ?? [])].join(' ') : '',
    item.kind === 'label' ? item.bank.join(' ') : '',
    item.kind === 'short' ? item.why : '',
  ].join(' ');

/** How well a section fits: its heading counts for most. */
export function pickSection(sections: Section[], item: Item, terms: LessonTerm[] = []): Section | undefined {
  const named = item.extras?.lesson?.section;
  if (named) {
    const s = findSection(sections, named);
    if (s) return s;
  }
  return closest(sections, wording(item), (subtopicOf(item)?.title ?? '') + ' ' + (item.element ?? ''), terms);
}
function closest(sections: Section[], said: string, place: string, terms: LessonTerm[]): Section | undefined {
  const ask = words(said);
  const area = words(place);
  const best = sections
    .filter(reads)
    .map((s) => {
      const head = [...words(`${s.group ?? ''} ${s.heading}`)];
      const body = [...words(wordsOf(s, terms))];
      const share = head.filter((w) => ask.has(w)).length / (head.length || 1);
      const place = head.filter((w) => area.has(w)).length / (head.length || 1);
      return { s, n: share * 6 + place * 3 + body.filter((w) => ask.has(w)).length / Math.sqrt(body.length || 1) };
    })
    .sort((a, b) => b.n - a.n);
  return best[0]?.s;
}

/** The reading at one place in the curriculum. */
export async function lessonAt(client: SupabaseClient | null, at: Where): Promise<Lesson | null> {
  const page = await lessonPage(client, at.unit, at.spec).catch(() => null);
  if (!page?.body?.sections.length) return null;
  const near = at.about && !at.section ? closest(page.body.sections, at.about, '', page.terms ?? []) : undefined;
  const { section, others } = sectionsAt(page.body, near ? { ...at, section: near.id ?? near.heading } : at);
  return { title: page.title, spec: at.spec, intro: page.body.intro, section, others, terms: page.terms ?? [], notes: false };
}

/** The reading for a question. Never empty: topic notes stand in for a page. */
export async function lessonFor(client: SupabaseClient | null, item: Item): Promise<Lesson | null> {
  const spec = item.extras?.lesson?.spec ?? item.spec ?? '';
  const unit = unitOf(item);
  const page = await lessonPage(client, unit, spec).catch(() => null);
  const section = page?.body && pickSection(page.body.sections, item, page.terms);
  if (page?.body && section)
    return { title: page.title, spec, intro: page.body.intro, section, others: sectionsAt(page.body, { unit, spec, section: section.id ?? section.heading }).others, terms: page.terms ?? [], notes: false };
  const sub = subtopicOf(item) ?? getTopic(item.topic)?.subtopics.find((s) => s.code === spec);
  if (!sub?.notes.length) return null;
  return { title: sub.title, spec, intro: '', section: { heading: sub.title, text: sub.notes.join('\n\n') }, others: [], terms: [], notes: true };
}
