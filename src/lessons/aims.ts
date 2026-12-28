// Learning objectives, success criteria and key questions for each topic. They
// live in the database (lessons.topic_aims), so they can be improved without a
// new version of the site. A lesson starts from them and keeps its own copy.
import { useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { useLearning } from '../learning/session';
import type { Bank } from './api';
import { aboutPlaces, placeKey } from './questions';

export type Aims = { objectives: string[]; criteria: string[]; questions: string[] };
export type AimRow = Aims & { id: string; unit: string; course: string; topic: string; code: string; title: string; version: number };
export const AIMS: [keyof Aims, string][] = [['objectives', 'Learning objectives'], ['criteria', 'Success criteria'], ['questions', 'Key questions']];
/** What was typed or pasted, as a list: one item on each line, without bullets. */
export const lines = (t: string) => t.split('\n').map((l) => l.replace(/^\s*(?:[-•*–]|\d+[.)])\s+/, '').trim()).filter(Boolean);

let kept: { client: SupabaseClient; at: number; rows: Promise<AimRow[]> } | undefined;
export const forgetAims = () => { kept = undefined; };
export async function loadAims(client: SupabaseClient): Promise<AimRow[]> {
  const { data, error } = await client.rpc('topic_aims');
  if (error) throw error;
  return data as AimRow[];
}
/** Undefined until they arrive. If they cannot be read, planning works without them. */
export function useAims(): AimRow[] | undefined {
  const { client } = useLearning();
  const [rows, setRows] = useState<AimRow[]>();
  useEffect(() => {
    if (!client) return;
    if (!kept || kept.client !== client || Date.now() - kept.at > 10 * 60_000) kept = { client, at: Date.now(), rows: loadAims(client) };
    let stop = false;
    kept.rows.then((r) => !stop && setRows(r), () => { forgetAims(); });
    return () => { stop = true; };
  }, [client]);
  return rows;
}

/** The aims for the chosen places. A whole topic has its own; several places
 *  take turns, so each is heard before the lists are full. */
export function aimsFor(places: string[], rows: AimRow[], bank: Bank, most = 6): Aims {
  const row = (id: string) => rows.find((r) => r.id === id);
  const whole = bank.topics.filter((t) => {
    const all = (keys: string[]) => keys.length > 0 && keys.every((k) => places.includes(k));
    return row(placeKey.topic(t.id)) && (places.includes(placeKey.topic(t.id)) || all(bank.specs.filter((s) => s.topic === t.id).map((s) => placeKey.spec(s.unit, s.code))) || all(bank.subtopics.filter((s) => s.topic === t.id).map((s) => placeKey.subtopic(s.id))));
  }).map((t) => t.id);
  const found = new Map<string, AimRow>();
  const keep = (r?: AimRow) => { if (r) found.set(r.id, r); return !!r; };
  for (const p of places) {
    const a = p.startsWith('u|') ? undefined : aboutPlaces([p], bank), topic = a?.topics[0];
    if (!a || !topic) continue;
    if (whole.includes(topic)) keep(row(placeKey.topic(topic)));
    else if (!keep(row(p)) && !a.specs.map((s) => keep(row(placeKey.spec(a.unit!, s)))).some(Boolean)) keep(row(placeKey.topic(topic)));
  }
  const list = [...found.values()];
  const turns = (k: keyof Aims) => [...new Set(Array.from({ length: 12 }, (_, i) => list.map((r) => r[k][i])).flat().filter(Boolean))].slice(0, most);
  return { objectives: turns('objectives'), criteria: turns('criteria'), questions: turns('questions') };
}

/** Rows as text that a person or an AI assistant can edit and send back. */
export const asText = (rows: AimRow[]) => rows.map((r) => [`[${r.id}] ${r.code} ${r.title}`.replace(/\s+/g, ' '), ...AIMS.flatMap(([k, name]) => [name + ':', ...r[k].map((x) => '- ' + x)])].join('\n')).join('\n\n');
/** Reads that text back. Bold marks, headings and code fences are ignored. */
export function fromText(text: string, rows: AimRow[]): { changed: AimRow[]; problems: string[] } {
  const got = new Map<string, Aims>(), problems: string[] = [];
  let at: Aims | undefined, part: keyof Aims | undefined;
  for (const raw of text.split('\n')) {
    const l = raw.replace(/\*\*|^#+\s*|^```.*$/g, '').trim(), id = l.match(/^\[([tsb]\|[^\]]+)\]/)?.[1];
    if (id) {
      part = undefined;
      at = undefined;
      if (!rows.some((r) => r.id === id)) problems.push(`There is no topic called ${id}.`);
      else got.set(id, (at = { objectives: [], criteria: [], questions: [] }));
      continue;
    }
    const head = AIMS.find(([, name]) => l.toLowerCase().replace(/:$/, '') === name.toLowerCase())?.[0];
    if (head) part = head;
    else if (at && part && l) at[part].push(...lines(l));
  }
  if (!got.size) problems.push('No topics were found. Keep the line in square brackets above each topic.');
  const changed: AimRow[] = [];
  for (const r of rows) {
    const a = got.get(r.id);
    if (!a) continue;
    for (const [k, name] of AIMS) if (!a[k].length || a[k].length > 12 || a[k].some((x) => x.length > 300)) problems.push(`${r.title}: ${name.toLowerCase()} needs 1 to 12 lines, each up to 300 characters.`);
    if (AIMS.some(([k]) => a[k].join('\n') !== r[k].join('\n'))) changed.push({ ...r, ...a });
  }
  return { changed, problems };
}
