// Finds the part of a Read and Learn page that a question is about.
import type { SupabaseClient } from '@supabase/supabase-js';
import { curriculum } from '../../lessons/api';
import type { Section, TopicBody } from '../../lessons/TopicBody';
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
  /** From the topic notes, because no page has been published yet. */
  notes: boolean;
};
type Page = { title: string; body: TopicBody | null } | null;
const pages = new Map<string, Promise<Page>>();
export const forgetLessons = () => pages.clear();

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
export function pickSection(sections: Section[], item: Item): Section | undefined {
  const named = item.extras?.lesson?.section;
  if (named) {
    const s = sections.find((x) => x.heading.toLowerCase() === named.toLowerCase());
    if (s) return s;
  }
  const ask = words(wording(item));
  const area = words((subtopicOf(item)?.title ?? '') + ' ' + (item.element ?? ''));
  const best = sections
    .map((s) => {
      const head = [...words(s.heading)];
      const body = [...words(s.text + ' ' + (s.table?.rows.flat().join(' ') ?? ''))];
      const share = head.filter((w) => ask.has(w)).length / (head.length || 1);
      const place = head.filter((w) => area.has(w)).length / (head.length || 1);
      return { s, n: share * 6 + place * 3 + body.filter((w) => ask.has(w)).length / Math.sqrt(body.length || 1) };
    })
    .sort((a, b) => b.n - a.n);
  return best[0]?.s;
}

/** The reading for a question. Never empty: topic notes stand in for a page. */
export async function lessonFor(client: SupabaseClient | null, item: Item): Promise<Lesson | null> {
  const spec = item.extras?.lesson?.spec ?? item.spec ?? '';
  const key = `${unitOf(item)}/${spec}`;
  if (client && !pages.has(key)) {
    const job = curriculum<Page>(client, unitOf(item), spec);
    pages.set(key, job);
    job.catch(() => pages.delete(key));
  }
  const page = await (pages.get(key) ?? Promise.resolve(null)).catch(() => null);
  const sections = page?.body?.sections ?? [];
  if (page?.body && sections.length) {
    const section = pickSection(sections, item);
    return { title: page.title, spec, intro: page.body.intro, section, others: sections.filter((s) => s !== section), notes: false };
  }
  const sub = subtopicOf(item) ?? getTopic(item.topic)?.subtopics.find((s) => s.code === spec);
  if (!sub?.notes.length) return null;
  return { title: sub.title, spec, intro: '', section: { heading: sub.title, text: sub.notes.join('\n\n') }, others: [], notes: true };
}
