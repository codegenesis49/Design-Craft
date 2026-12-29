// Makes the files: a paper goes in, PDF, Word or a zip of everything comes
// out. All of it happens in the teacher's own browser.
import type { SupabaseClient } from '@supabase/supabase-js';
import { buildDoc, wanted, WHICH, type Setup, type Which } from './build';
import type { Doc } from './doc';
import { loadPictures, type Picture, type Pictures } from './figures';
import type { Laid, Sheet } from './pdf';
import type { Source } from './source';

export type Made = Laid & { file: string; which: Which };
const A5: Sheet = { w: 419.53, h: 595.28, side: 34, top: 36, bottom: 30 }, A6: Sheet = { w: 297.64, h: 420.94, side: 22, top: 24, bottom: 20 };
/** The size of one copy when two or four share a sheet of A4. */
export const sheetFor = (copies: number) => (copies === 2 ? A5 : copies === 4 ? A6 : undefined);

// Pictures are drawn once and used again while the settings change.
let drawn: { client: SupabaseClient | null; mono: boolean; pics: Pictures } | undefined;
async function pictures(client: SupabaseClient | null, doc: Doc, mono: boolean): Promise<Pictures> {
  if (!drawn || drawn.client !== client || drawn.mono !== mono) drawn = { client, mono, pics: new Map() };
  const { pics } = drawn, all = wanted(doc), need = all.filter((x) => !pics.has(x.key));
  if (need.length) for (const [k, v] of await loadPictures(client, need, mono)) pics.set(k, v);
  // Only this document's own pictures: a student paper must not carry one that shows an answer.
  return new Map(all.flatMap((x) => (pics.has(x.key) ? [[x.key, pics.get(x.key)!] as const] : [])));
}
let badge: { data: string; mono: boolean; job: Promise<Picture | undefined> } | undefined;
function logo(s: Setup): Promise<Picture | undefined> {
  if (!s.logo) return Promise.resolve(undefined);
  if (badge?.data !== s.logo || badge.mono !== s.mono) badge = { data: s.logo, mono: s.mono, job: loadPictures(null, [{ key: 'logo', src: s.logo, alt: s.school || 'School logo' }], s.mono).then((m) => m.get('logo')?.[0], () => undefined) };
  return badge.job;
}
/** Small sheets have no room for a front cover. A mark scheme is for the teacher, so large print leaves it at 12 point. */
const fitted = (s: Setup, which: Which): Setup => (s.copies > 1 && which !== 'scheme' && which !== 'both' ? { ...s, cover: s.cover === 'page' ? 'top' : s.cover } : { ...s, copies: 1, ...(which === 'scheme' ? { size: Math.min(s.size, 12), figure: Math.min(s.figure, 1), onePer: false, paper: 'white' } : {}) });

async function lay(client: SupabaseClient | null, src: Source, setup: Setup, which: Which) {
  const s = fitted(setup, which), doc = buildDoc(src, s, which);
  const [pics, crest, { writePdf }] = await Promise.all([pictures(client, doc, s.mono), logo(s), import('./pdf')]);
  if (s.copies === 1) {
    const laid = await writePdf(doc, s, pics, { logo: crest });
    // A few lines alone on a last page: slightly closer spacing usually brings them back. The print itself stays the same size.
    if (laid.pages > 1 && laid.last < 0.2) for (const t of [1, 2]) {
      const look = { ...s, line: s.line * (1 - t * 0.025), para: s.para * (1 - t * 0.15), answer: s.answer * (1 - t * 0.03) }, again = await writePdf(doc, look, pics, { logo: crest });
      if (again.pages < laid.pages) return { s: look, doc, pics, crest, laid: again };
    }
    return { s, doc, pics, crest, laid };
  }
  // A small sheet has no running title or footer. Ordinary print may go down to 9 point if that puts it all on one side; larger print is never made smaller.
  const small = async (size: number, para = s.para) => {
    const look = { ...s, size, para }, d = { ...buildDoc(src, look, which), header: undefined, footer: undefined };
    return { s: look, doc: d, pics, crest, laid: await writePdf(d, look, pics, { logo: crest, sheet: sheetFor(s.copies) }) };
  };
  const first = await small(s.size);
  for (let size = s.size; first.laid.pages > 1 && s.size <= 11 && size > 9; ) { const t = await small(--size, Math.min(s.para, 0.7)); if (t.laid.pages === 1) return t; }
  return first;
}
export async function makePdf(client: SupabaseClient | null, src: Source, setup: Setup, which: Which): Promise<Made> {
  const { s, doc, laid } = await lay(client, src, setup, which);
  if (s.copies === 1) return { ...laid, file: doc.file, which };
  const { shareSheet } = await import('./share');
  return { ...laid, bytes: await shareSheet(laid.bytes, s.copies), file: doc.file, which };
}
export async function makeWord(client: SupabaseClient | null, src: Source, setup: Setup, which: Which): Promise<{ bytes: Uint8Array; file: string }> {
  const { s, doc, pics, crest, laid } = await lay(client, src, setup, which);
  const { writeWord } = await import('./word');
  return { bytes: await writeWord(doc, s, pics, { logo: crest, tall: laid.tall, copies: s.copies, page: sheetFor(s.copies), pages: laid.pages }), file: doc.file };
}
/** The whole pack: student paper, mark scheme and model answers, in Word and PDF. */
export async function makePack(client: SupabaseClient | null, src: Source, setup: Setup, say: (step: string) => void): Promise<{ bytes: Uint8Array; file: string }> {
  const { zipSync } = await import('fflate');
  const files: Record<string, Uint8Array> = {}, list: Which[] = ['student', ...(setup.answers === 'booklet' ? ['booklet' as const] : []), 'scheme', 'answers'];
  let name = src.name;
  for (const w of list) {
    say(WHICH[w]);
    const p = await makePdf(client, src, setup, w), d = await makeWord(client, src, setup, w);
    if (w === 'student') name = p.file;
    files[`${p.file}.pdf`] = p.bytes; files[`${d.file}.docx`] = d.bytes;
  }
  return { bytes: zipSync(files, { level: 0 }), file: `${name} - complete pack` };
}

const TYPES = { pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', zip: 'application/zip' };
export function download(bytes: Uint8Array, file: string, type: keyof typeof TYPES) {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: TYPES[type] })), a = document.createElement('a');
  a.href = url; a.download = `${file}.${type}`;
  document.body.append(a); a.click(); a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}
