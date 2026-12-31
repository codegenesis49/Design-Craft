// Terminology and diagrams kept in the database, so an administrator can
// correct one definition or drawing and every page that uses it changes
// (public.examprep_learning, public.examprep_diagrams). Pages work without
// them: a term simply has no information button.
import { useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Item } from '../types';

export type Term = {
  id: string;
  term: string;
  aliases: string[];
  definition: string;
  example?: string;
  specs: string[];
};
export type Diagram = { name: string; title: string; alt: string; svg: string; version: number };
type Library = { terms: Term[]; diagrams: Record<string, number> };
/** J277 lesson terms include everyday words such as cost, input and process.
 *  They belong to the lessons, not to every question that uses the word. */
const LESSON_ONLY = 'cs-';
const EMPTY: Library = { terms: [], diagrams: {} };

let library: { client: SupabaseClient; data: Library } | undefined;
let loading: { client: SupabaseClient; job: Promise<Library> } | undefined;
const drawings = new Map<string, Diagram>();
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((f) => f());

/** After an edit in Content Management, or in a test. */
export function expireLearning() {
  library = loading = undefined;
  drawings.clear();
  tell();
}
async function load(client: SupabaseClient): Promise<Library> {
  if (library?.client === client) return library.data;
  if (loading?.client !== client) {
    const job = (async () => {
      const { data, error } = await client.rpc('examprep_learning');
      const d = data as Library | null;
      return error || !d || !Array.isArray(d.terms) ? EMPTY : { terms: d.terms.filter((t) => !t.id.startsWith(LESSON_ONLY)), diagrams: d.diagrams ?? {} };
    })().catch(() => EMPTY);
    loading = { client, job };
  }
  const data = await loading!.job;
  library = { client, data };
  return data;
}
export function useLibrary(client: SupabaseClient | null): Library {
  const [, bump] = useState(0);
  const [data, setData] = useState<Library>(library && library.client === client ? library.data : EMPTY);
  useEffect(() => {
    let live = true;
    const get = () => client && void load(client).then((d) => live && (setData(d), bump((n) => n + 1)));
    get();
    listeners.add(get as () => void);
    return () => {
      live = false;
      listeners.delete(get as () => void);
    };
  }, [client]);
  return data;
}

/** One drawing: undefined while loading, null when there is none. */
export function useDiagram(client: SupabaseClient | null, name: string, wanted: boolean): Diagram | null | undefined {
  const [found, setFound] = useState<Diagram | null | undefined>(() => drawings.get(name));
  useEffect(() => {
    if (!wanted) return;
    const have = drawings.get(name);
    if (have) return setFound(have);
    if (!client) return setFound(null);
    let live = true;
    setFound(undefined);
    void Promise.resolve(client.rpc('examprep_diagrams', { names: [name] })).then(
      ({ data, error }) => {
        const d = !error && Array.isArray(data) ? (data[0] as Diagram | undefined) : undefined;
        if (d) drawings.set(name, d);
        if (live) setFound(d ?? null);
      },
      () => live && setFound(null),
    );
    return () => {
      live = false;
    };
  }, [client, name, wanted]);
  return found;
}
/** Shown as a picture, so nothing inside a drawing can run on the page. */
export const drawingUrl = (svg: string) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);

// ------------------------------------------------------------- finding terms

const plain = (s: string) => ` ${s.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9+]+/g, ' ').trim()} `;
const names = (t: Term) => [t.term, ...t.aliases];

/** The term a heading or label is, e.g. "Technical testing". */
export const termFor = (text: string, terms: Term[]) => {
  const want = plain(text);
  return terms.find((t) => names(t).some((n) => plain(n) === want));
};
/** Terms used in some text, longest first, without ones inside another. */
export function termsIn(text: string, terms: Term[]): Term[] {
  let left = plain(text);
  const out: Term[] = [];
  const all = terms.flatMap((t) => names(t).map((n) => [plain(n), t] as const)).sort((a, b) => b[0].length - a[0].length);
  for (const [n, t] of all) {
    // A plural counts as the same term.
    const at = [n, n.trimEnd() + 's '].find((x) => left.includes(x));
    if (!at) continue;
    left = left.replace(at, ' | ');
    if (!out.includes(t)) out.push(t);
  }
  return out;
}

const SMALL = new Set('a an and are as at be by can for from has have in into is it its of on or so that the their them they this to used use uses using what when which who will with you your one each'.split(' '));
const words = (s: string) => new Set(plain(s).split(' ').filter((w) => w.length > 2 && !SMALL.has(w)).map((w) => w.replace(/(ing|ed|es|s)$/, '')));

/** The wording that would give an answer away. */
export function answersOf(item: Item): string[] {
  switch (item.kind) {
    case 'choice': return [item.options[item.answer] ?? ''];
    case 'multi': return item.answers.map((a) => item.options[a] ?? '');
    case 'match': return item.right;
    case 'short': return item.accept.flat();
    case 'table': return item.rows.flat().flatMap((c) => ('bank' in c ? c.bank : 'text' in c ? [c.text] : []));
    case 'label': return item.labels.flatMap((l) => l.answer);
    case 'hierarchy': return [];
    default: return [];
  }
}
/** Would this text tell the learner an answer? */
export function reveals(text: string, item: Item): boolean {
  const have = words(text);
  return answersOf(item).some((a) => {
    const w = [...words(a)];
    return w.length > 0 && w.filter((x) => have.has(x)).length / w.length >= (w.length < 3 ? 1 : 0.6);
  });
}
/** Asks what a word means, so its definition is the answer. */
const DEFINES = /\b(what is|what are|meant by|definition|defin(e|es)|describes?|which (term|word|type|tool|statement))\b/i;

/** Terms safe to explain before the question is answered. */
export function safeTerms(item: Item, terms: Term[]): Term[] {
  const headings = item.kind === 'categorise' ? item.categories : item.kind === 'table' ? item.columns : [];
  const named = (item.extras?.terms ?? []).flatMap((id) => terms.find((t) => t.id === id) ?? []);
  const found = DEFINES.test(item.prompt) ? [] : termsIn(item.prompt, terms);
  const about = headings.flatMap((h) => termsIn(h, terms));
  const said = answersOf(item).map(plain);
  return [...new Set([...named, ...about, ...found])].filter(
    (t) => !reveals(t.definition + ' ' + (t.example ?? ''), item) && !(item.kind !== 'categorise' && names(t).some((n) => said.includes(plain(n)))),
  );
}
