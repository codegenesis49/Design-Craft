// Loads the published catalogue: which questions, papers and topics exist. If
// the database cannot be reached the list that ships with the app is used, so
// menus and progress still work. Neither holds any question wording; the
// questions themselves are fetched when they are opened (./load.ts).
import { useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { bundled, bundledCsItems, setBank, setOpen, type BankData } from '../bank';
import { setCsItems } from '../j277';
import type { Context, Item, Qualification, TopicArea } from '../types';
import {
  listed,
  rowToPaper,
  stubToItem,
  type PaperRow,
  type ScenarioRow,
  type StubRow,
} from './map';

export type Hierarchy = {
  courses: Qualification[];
  units: {
    id: string;
    course: string;
    code: string;
    title: string;
    minutes: number | null;
    marks: number | null;
    structure: Record<string, number>;
  }[];
  topics: (Omit<TopicArea, 'qualification'> & { unit: string; course: string })[];
  specs: {
    unit: string;
    course: string;
    code: string;
    topic: string;
    topicCode: string;
    title: string;
    elements: string[];
    target: number;
  }[];
};
export type Catalogue = Hierarchy & {
  stamp: string;
  /** Visitors may open everything without an account. */
  open?: boolean;
  questions: StubRow[];
  scenarios: Pick<ScenarioRow, 'id' | 'course' | 'title'>[];
  papers: PaperRow[];
};

export const toContext = (s: Pick<ScenarioRow, 'id' | 'title'> & Partial<ScenarioRow>): Context => ({
  id: s.id,
  title: s.title,
  paragraphs: s.paragraphs ?? [],
  ...(s.facts?.length ? { facts: s.facts } : {}),
});

/** Turns the catalogue into the app's bank. Throws if it is not a catalogue. */
export function parseCatalogue(c: Catalogue): {
  bank: BankData;
  cs: Item[];
} {
  if (
    !c || typeof c.stamp !== 'string' ||
    [c.questions, c.scenarios, c.papers, c.courses, c.topics, c.specs].some((x) => !Array.isArray(x))
  )
    throw new Error('Invalid catalogue');
  const all = c.questions.filter(listed).map(stubToItem);
  const cs = all.filter((i) => i.qualification === 'j277');
  let items = all.filter((i) => i.qualification !== 'j277');
  // A course with no published questions keeps its bundled ones.
  const live = new Set(items.map((i) => i.qualification));
  const kept = bundled.items.filter((i) => !live.has(i.qualification));
  items = [...items, ...kept];
  const contexts: Record<string, Context> = {
    ...(kept.length ? bundled.contexts : {}),
    ...Object.fromEntries(c.scenarios.map((s) => [s.id, toContext(s)])),
  };
  const known = new Set([...items, ...cs].map((i) => i.id));
  const papers = c.papers
    .map(rowToPaper)
    // A paper with a missing question would have the wrong total.
    .filter((p) => p.visibility === 'protected' || (p.sections.length > 0 &&
      p.sections.every((s) => s.items.every((id) => known.has(id)))));
  const topics = c.topics
    .filter((t) => t.course !== 'j277')
    .map(({ course, unit: _unit, ...t }) => ({ ...t, qualification: course }) as TopicArea);
  return {
    bank: {
      items,
      papers: kept.length ? [...papers, ...bundled.papers.filter((p) => !papers.some((x) => x.id === p.id) && !live.has(p.qualification))] : papers,
      contexts,
      qualifications: c.courses.length ? c.courses : bundled.qualifications,
      topics: topics.length ? topics : bundled.topics,
      specs: c.specs.length
        ? c.specs.map((s) => ({ code: s.code, topic: s.topicCode, title: s.title, elements: s.elements, course: s.course }))
        : bundled.specs,
    },
    cs: cs.length ? cs : bundledCsItems,
  };
}

export type BankStatus = 'loading' | 'database' | 'offline';
const FRESH_MS = 5 * 60_000;
let last: { client: SupabaseClient; stamp: string; at: number } | null = null;

export async function loadBank(client: SupabaseClient | null, timeout = 5000): Promise<BankStatus> {
  if (client && last?.client === client && Date.now() - last.at < FRESH_MS) return 'database';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    if (!client) throw new Error('No database client');
    const { data, error } = await client
      .rpc('examprep_catalogue', { known: last?.client === client ? last.stamp : null })
      .abortSignal(controller.signal);
    if (error || !data) throw new Error('Catalogue unavailable');
    if (!(data as { unchanged?: boolean }).unchanged) {
      const { bank, cs } = parseCatalogue(data as Catalogue);
      setBank(bank, cs);
      setCsItems(cs);
      setOpen(!!(data as Catalogue).open);
    }
    last = { client, stamp: (data as Catalogue).stamp, at: Date.now() };
    return 'database';
  } catch {
    // Content already loaded in this visit is newer than the bundle: keep it.
    if (last && last.client === client) return 'database';
    setBank(bundled, bundledCsItems);
    setCsItems();
    return 'offline';
  } finally {
    clearTimeout(timer);
  }
}
/** Makes the next visit to ExamPrep fetch again (after publishing). */
export const expireBank = () => {
  if (last) last = { ...last, at: 0 };
};

/** Loads once when ExamPrep opens, so questions never change mid-session. */
export function useQuestionBank(client: SupabaseClient | null): BankStatus {
  const [status, setStatus] = useState<BankStatus>('loading');
  useEffect(() => {
    let active = true;
    void loadBank(client).then((s) => active && setStatus(s));
    return () => {
      active = false;
    };
  }, [client]);
  return status;
}
