// Any saved assessment as a paper: the library, homework and Do Nows all
// print through this, without opening the builder.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { QuestionRow, ScenarioRow } from '../examprep/content/map';
import { bankList, lessons, type Bank, type FullLesson } from '../lessons/api';
import { ASSESS } from '../lessons/assess';
import { covers, minutesFor } from '../lessons/questions';
import { paperExport, type Saved } from './api';
import type { Setup, Which } from './build';
import { linesOf, openSheet, refOf, setupOf, sourceOf, type Bodies, type Line, type Sheet } from './sheet';
import type { Source } from './source';

export type Want = { id: string; mine?: true; v?: number; key: string };
export const wants = (list: Line[]): Want[] => list.flatMap((l): Omit<Want, 'key'>[] => (l.task.kind === 'mine' ? [{ id: l.task.question, mine: true, v: l.task.v }] : l.task.kind === 'bank' ? [{ id: l.task.question, v: l.v }] : [])).map((x) => ({ ...x, key: `${x.id}@${x.v ?? 0}` }));

/** Fetches questions with their answers. `pins` holds today's version of those asked for without one. */
export async function loadBodies(client: SupabaseClient | null, need: Want[]): Promise<{ fresh: Bodies; pins: Map<string, number> }> {
  type Got = { questions: QuestionRow[]; mine: (QuestionRow & { context?: ScenarioRow })[]; scenarios: ScenarioRow[] };
  const fresh: Bodies = new Map(), pins = new Map<string, number>(), all = [...new Map(need.map((x) => [x.key, x])).values()];
  // One question at two versions has to be asked for separately.
  const rounds: Want[][] = [];
  for (const x of all) { const r = rounds.find((l) => l.length < 200 && !l.some((y) => y.id === x.id)); if (r) r.push(x); else rounds.push([x]); }
  for (const list of rounds) {
    const r = await paperExport<Got>(client, 'questions', { list: list.map(({ key: _, ...x }) => x) }), scenes = new Map(r.scenarios.map((s) => [s.id, s]));
    for (const x of list) {
      const row: Got['mine'][number] | undefined = x.mine ? r.mine.find((q) => q.id === x.id) : r.questions.find((q) => q.id === x.id);
      if (!row) continue;
      const body = { row, context: row.context ?? (row.scenario ? scenes.get(row.scenario) : undefined) };
      fresh.set(x.key, body);
      if (!x.v && !x.mine && row.version) { fresh.set(`${x.id}@${row.version}`, body); pins.set(x.id, row.version); }
    }
  }
  return { fresh, pins };
}

export function aboutSheet(s: Sheet, bank: Bank) {
  const known = linesOf(s).flatMap((l) => { const id = refOf(l.task), q = id && (s.briefs[id] ?? bank.questions.find((x) => x.id === id)); return q ? [q] : []; }), about = covers(known);
  const unit = bank.units.find((u) => u.id === about.unit), course = bank.courses.find((c) => c.id === unit?.course);
  return { subject: unit?.title, qualification: course?.title, title: ASSESS[s.type].name, minutes: s.minutes ?? Math.max(1, Math.ceil(known.reduce((n, q) => n + minutesFor(q), 0))) };
}
export async function openSaved(client: SupabaseClient, id: string, className = ''): Promise<{ sheet: Sheet; source: Source; setup: Setup }> {
  const [l, bank, look] = await Promise.all([lessons<FullLesson>(client, 'get', { id }), bankList(client), paperExport<Saved>(client, 'settings').catch((): Saved => ({ look: {}, logo: null }))]);
  const sheet = openSheet(l), { fresh } = await loadBodies(client, wants(linesOf(sheet)));
  if (!linesOf(sheet).length) throw new Error('This assessment has no questions to print yet.');
  return { sheet, source: sourceOf(sheet, fresh), setup: setupOf(sheet, { ...look.look, logo: look.logo ?? '', className }, aboutSheet(sheet, bank)) };
}
/** One action from a list: a file, or the print window. */
export async function exportNow(client: SupabaseClient, id: string, how: 'word' | 'pdf' | 'print', which: Which, say: (t: string) => void) {
  say('Preparing the paper');
  const [{ source, setup }, make] = await Promise.all([openSaved(client, id), import('./make')]);
  if (how === 'word') { const f = await make.makeWord(client, source, setup, which); return make.download(f.bytes, f.file, 'docx'); }
  const f = await make.makePdf(client, source, setup, which);
  if (how === 'pdf') return make.download(f.bytes, f.file, 'pdf');
  await (await import('./ui/Viewer')).printPdf(f.bytes, say);
}
