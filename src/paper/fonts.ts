// The fonts a PDF carries inside it. Liberation Sans has the same widths as
// Arial and Carlito the same as Calibri, and both may be given away freely,
// so a page breaks in the same place in Word and PDF.
import { PDFFont, type PDFDocument } from '@cantoo/pdf-lib';
import fontkit from '@cantoo/fontkit';
import type { Look, Run } from './doc';

const files = {
  arial: ['LiberationSans-Regular', 'LiberationSans-Bold', 'LiberationSans-Italic', 'LiberationSans-BoldItalic'],
  calibri: ['Carlito-Regular', 'Carlito-Bold', 'Carlito-Italic', 'Carlito-BoldItalic'],
} as const;
const kept = new Map<string, Promise<ArrayBuffer>>();
const bytes = (name: string) => {
  let job = kept.get(name);
  if (!job) {
    job = fetch(new URL(`fonts/paper/${name}.ttf`, new URL(import.meta.env.BASE_URL, location.origin + (import.meta.env.DEV ? '/' : appRoot())))).then((r) => { if (!r.ok) throw new Error('The fonts for this document could not be loaded. Check your connection and try again.'); return r.arrayBuffer(); });
    job.catch(() => kept.delete(name));
    kept.set(name, job);
  }
  return job;
};
/** Built pages use relative addresses, so find the folder the app was loaded from. */
const appRoot = () => { const s = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src; return s ? new URL('..', s).pathname : '/'; };

export type Faces = { pick: (r: Pick<Run, 'b' | 'i' | 'm'>, ch: string) => PDFFont; width: (f: PDFFont, t: string, size: number) => number };
export async function embed(pdf: PDFDocument, look: Look): Promise<Faces> {
  pdf.registerFontkit(fontkit);
  const names = [...files[look.font], 'LiberationMono-Regular', 'LiberationMono-Bold', 'DejaVuSans'];
  const data = await Promise.all(names.map(bytes));
  // Joined letters such as "ti" would make the words impossible to search, and Word does not kern.
  const made = await Promise.all(data.map((d) => pdf.embedFont(d, { subset: true, features: { liga: false, clig: false, dlig: false, kern: false } })));
  const has = made.map((f) => new Set(f.getCharacterSet()));
  const [reg, bold, ital, both, mono, monoB, sym] = made.map((_, i) => i);
  const memo = new Map<PDFFont, Map<string, number>>();
  return {
    pick: (r, ch) => { const i = r.m ? (r.b ? monoB : mono) : r.b ? (r.i ? both : bold) : r.i ? ital : reg; return has[i].has(ch.codePointAt(0)!) ? made[i] : made[sym]; },
    width: (f, t, size) => { let m = memo.get(f); if (!m) memo.set(f, m = new Map()); let w = m.get(t); if (w === undefined) m.set(t, w = f.widthOfTextAtSize(t, 100) / 100); return w * size; },
  };
}
