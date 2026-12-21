// Public revision catalogue only. Never use this for secure assessment answers.
import { useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  bundledFlashcards, CARD_KIND_LABEL, setFlashcardCatalogue, type Flashcard,
} from './bank/flashcards';

import { paperOneCards } from './bank/paperOne';
import { paperTwoCards } from './bank/paperTwo';
type Course = Flashcard['qualification'];
const COLUMN_LIST = 'id,v,qualification,topic,subtopic,spec,kind,front,back,answers,visual,note,sort_order';
const PAGE = 100;
const MAX = 10000;
const VISUALS = new Set([
  'flow-terminator','flow-process','flow-decision','flow-io','flow-arrow',
  'wire-image','wire-button','wire-nav','wire-text','mind-central','mind-sub',
  'riverside-wireframe','riverside-poster','riverside-mindmap','riverside-flowchart',
  'flowchart-symbols','community-centre','wireframe-symbols','library-poster','kiosk-flowchart',
]);
export function parseCatalogue(rows: unknown[], course: Course = 'j836-r050'): Flashcard[] {
  const ids = new Set<string>();
  return rows.map((raw) => {
    if (!raw || typeof raw !== 'object') throw new Error('Invalid flashcard');
    const r = raw as Record<string, unknown>;
    const strings = ['id','topic','subtopic','spec','front','back'];
    if (strings.some((k) => typeof r[k] !== 'string' || !(r[k] as string).trim()) ||
        r.qualification !== course || (course === 'j277' && (!/^(?:1[.][1-6]|2[.][1-5])$/.test(String(r.topic)) || !String(r.spec).startsWith(r.topic + '.'))) ||
        !Number.isInteger(r.v) || (r.v as number) < 1 || (r.v as number) > 9999 ||
        typeof r.kind !== 'string' || !Object.prototype.hasOwnProperty.call(CARD_KIND_LABEL, r.kind) ||
        !/^[a-z0-9.-]{1,60}$/.test(r.id as string) || ids.has(r.id as string) ||
        (r.answers != null && (!Array.isArray(r.answers) ||
          !r.answers.length || r.answers.some((a: unknown) => typeof a !== 'string' || !a.trim()))) ||
        (r.visual != null && (typeof r.visual !== 'string' || !VISUALS.has(r.visual))) ||
        (r.note != null && typeof r.note !== 'string')) throw new Error('Invalid flashcard');
    ids.add(r.id as string);
    const { id, v, qualification, topic, subtopic, spec, kind, front, back, answers, visual, note } = r;
    return { id, v, qualification, topic, subtopic, spec, kind, front, back,
      answers: answers ?? undefined, visual: visual ?? undefined, note: note ?? undefined } as Flashcard;
  });
}

export async function fetchFlashcardCatalogue(client: SupabaseClient, signal: AbortSignal, course: Course = 'j836-r050') {
  const collected: unknown[] = [];
  for (let offset = 0; offset < MAX; offset += PAGE) {
    const { data, error } = await client.from('examprep_flashcards')
      .select(COLUMN_LIST).eq('qualification', course)
      .eq('published', true).order('sort_order').order('id')
      .range(offset, offset + PAGE - 1).abortSignal(signal);
    if (error || !Array.isArray(data)) throw new Error('Catalogue unavailable');
    collected.push(...data);
    if (data.length < PAGE) return parseCatalogue(collected, course);
  }
  throw new Error('Catalogue too large; update pagination limit');
}

type Status = 'loading' | 'database' | 'offline';
export function useFlashcardCatalogue(client: SupabaseClient | null, course: Course = 'j836-r050', paper = '2'): Status {
  const [ready, setReady] = useState<{ client: SupabaseClient | null; course: Course; paper: string; status: Status } | null>(null);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    async function load() {
      try {
        if (!client) throw new Error('No database client');
        const rows = await fetchFlashcardCatalogue(client, controller.signal, course);
        const cards = course === 'j277' ? rows.filter(c => c.topic.startsWith(paper+'.')) : rows;
        if (!cards.length) throw new Error('Empty deck');
        if (active) {
          setFlashcardCatalogue(cards);
          setReady({ client, course, paper, status: 'database' });
        }
      } catch {
        if (active) {
          setFlashcardCatalogue(course === 'j277' ? (paper === '1' ? paperOneCards : paperTwoCards) : bundledFlashcards);
          setReady({ client, course, paper, status: 'offline' });
        }
      } finally {
        clearTimeout(timer);
      }
    }
    void load();
    return () => { active = false; clearTimeout(timer); controller.abort(); };
  }, [client, course, paper]);
  return ready && ready.client === client && ready.course === course && ready.paper === paper ? ready.status : 'loading';
}

