// Turns a PowerPoint file into editable slides, in the teacher's own browser.
// Nothing in the file is run: only its text, layout and pictures are read.
import { cornerOf } from './geom';
import { clean, objText, round, textOf, tidy, uid, type Canvas, type Cell, type Edge, type Obj, type Para, type ShapeObj } from './doc';
import { loadPicture, readPptx, type Deck, type Gradient, type Shape, type SlideModel } from '../slides/pptx';

export type Imported = {
  canvas: Canvas; title: string; notes: string; minutes: number; hidden: boolean;
  /** Everything a teacher should look at, in plain words. */
  check: string[];
  editable: number; unsupported: number;
  /** Text of a slide kept as a picture, for turning it into questions. */
  words?: string;
};
const EMU = 9525;
const hexOf = (c: string) => c.toLowerCase();
const align: Record<string, Para['al']> = { ctr: 'c', r: 'r', just: 'j', dist: 'j' };

function parasOf(t: NonNullable<Shape['text']>, k: number, steps?: Map<number, number>): Para[] {
  const px = k / EMU;
  return tidy(t.paras.map((p, i) => clean({
    r: p.runs.map((r) => clean({ t: r.text, s: round(r.size * k), b: r.bold ? 1 : undefined, i: r.italic ? 1 : undefined, u: r.underline ? 1 : undefined, c: hexOf(r.color), f: r.font, h: r.mark, a: r.link })),
    al: align[p.align], bu: p.auto ? '#' + numbering(p.auto) : p.bullet || undefined,
    in: p.indent ? round(p.indent * px) : undefined, hg: p.hang ? round(p.hang * px) : undefined,
    sb: p.before ? (p.before < 0 ? round(-p.before * (p.runs[0]?.size ?? 18) * 1.2 * k) : round(p.before * k)) : undefined,
    sa: p.after ? round(p.after * k) : undefined, lh: p.line !== 1 ? round(p.line * 100) / 100 : undefined, st: steps?.get(i),
  } as Para)));
}
const numbering = (auto: string) => (/alphaLc/.test(auto) ? 'a' : /alphaUc/.test(auto) ? 'A' : '1') + (/ParenR/.test(auto) ? ')' : '.');
const gradient = (g?: Gradient) => g && { a: round(g.angle), c: g.stops.map(([c, at]): [string, number] => [hexOf(c), Math.round(at * 100) / 100]) };

/** One slide. Pictures are named `file:` until they have been uploaded. */
export function toCanvas(deck: Deck, m: SlideModel): Imported {
  const k = 720 / (deck.height / EMU), px = k / EMU;
  const edge = (l: Shape['line']): Edge | undefined => l && clean({ c: hexOf(l.color), w: round(Math.max(0.5, l.width * px)), d: l.dash ? 1 : undefined } as Edge);
  const pads = (i: [number, number, number, number]) => i.map((n) => round(n * px)) as [number, number, number, number];
  const whole = new Map(m.reveals.filter((r) => r.from === undefined).map((r) => [r.id, r.step]));
  const groups = new Map<string, number>();
  for (const s of m.shapes) if (s.group) groups.set(s.group, (groups.get(s.group) ?? 0) + 1);
  const names = new Map([...groups].map(([g]) => [g, uid()]));
  const objs = m.shapes.flatMap((s): Obj[] => {
    const own = s.ids[s.ids.length - 1];
    const parts = new Map(m.reveals.filter((r) => r.id === own && r.from !== undefined).flatMap((r) => Array.from({ length: r.to! - r.from! + 1 }, (_, i): [number, number] => [r.from! + i, r.step])));
    const base = {
      id: uid(), x: round(s.x * px), y: round(s.y * px), w: round(s.w * px), h: round(s.h * px), rot: s.rot ? round(s.rot) : undefined,
      g: s.group && groups.get(s.group)! > 1 ? names.get(s.group) : undefined, lock: s.fixed ? 1 as const : undefined, a: s.link,
      st: s.ids.map((id) => whole.get(id)).find(Boolean), name: s.name?.slice(0, 60),
    };
    if (s.missing) return [clean({ ...base, k: 'missing', what: s.missing } as Obj)];
    if (s.table) {
      const { cols, rows, cells } = s.table;
      const grid: Cell[][] = rows.map(() => cols.map(() => ({ p: [], off: 1 })));
      for (const c of cells) grid[c.row][c.col] = clean({ p: c.text ? parasOf(c.text, k) : [{ r: [{ t: '', s: 14 }] }], fill: c.fill, an: c.text?.anchor === 'ctr' ? 'm' : c.text?.anchor === 'b' ? 'b' : undefined, cs: c.cs > 1 ? c.cs : undefined, rs: c.rs > 1 ? c.rs : undefined, pad: c.text && pads(c.text.inset), line: edge(c.line) ?? 0 } as Cell);
      return [clean({ ...base, k: 'table', cols: cols.map((c) => round(c * px)), rows: rows.map((r) => round(r * px)), cells: grid } as Obj)];
    }
    if (/^(line|straightConnector|bentConnector|curvedConnector)/.test(s.geom))
      return s.line ? [clean({ ...base, k: 'line', c: hexOf(s.line.color), t: round(Math.max(0.75, s.line.width * px)), d: s.line.dash ? 1 : undefined, head: s.line.head ? 1 : undefined, tail: s.line.tail ? 1 : undefined, fx: s.flipH ? 1 : undefined, fy: s.flipV ? 1 : undefined, bend: /^bent/.test(s.geom) ? 1 : undefined } as Obj)] : [];
    const rad = cornerOf(s.geom, s.rad) || undefined;
    const flips = { fx: s.flipH ? 1 as const : undefined, fy: s.flipV ? 1 as const : undefined };
    const out: Obj[] = [];
    if (s.image?.path) out.push(clean({ ...base, ...flips, k: 'image', src: 'file:' + s.image.path, crop: s.image.crop.some(Boolean) ? s.image.crop : undefined, geom: s.geom === 'rect' ? undefined : s.geom, rad, line: edge(s.line), alt: s.alt && !/preencoded|^picture \d+$|\.(png|jpe?g)$/i.test(s.alt) ? s.alt.slice(0, 300) : undefined } as Obj));
    if (!s.image?.path || s.text) {
      const t = s.text;
      out.push(clean({ ...base, id: uid(), ...flips, k: 'shape', geom: s.geom === 'rect' || s.geom === 'custom' ? undefined : s.geom, path: s.path, rad, fill: s.image?.path ? undefined : s.fill, grad: gradient(s.grad), line: s.image?.path ? undefined : edge(s.line),
        p: t && parasOf(t, k, parts), an: t?.anchor === 'ctr' ? 'm' : t?.anchor === 'b' ? 'b' : undefined, pad: t && pads(t.inset), nowrap: t && !t.wrap ? 1 : undefined, role: s.role } as ShapeObj));
    }
    return out;
  });
  const canvas: Canvas = { v: 1, w: Math.round(deck.width * px), h: 720, bg: clean({ c: hexOf(m.background.color), img: m.background.image && 'file:' + m.background.image, grad: gradient(m.background.grad) }), o: objs, bare: 1 };
  const texts = objs.filter((o) => objText(o).trim());
  // "5 minutes" on the slide is the teacher's own plan for it.
  const said = texts.map((o) => /^\s*(\d{1,2}(?:\.5)?)\s*min(?:ute)?s?\.?\s*$/i.exec(objText(o))).find(Boolean);
  return {
    canvas, title: m.title || guessTitle(texts), notes: m.notes, minutes: said ? Number(said[1]) : 2, hidden: m.hidden, check: [...m.missing],
    editable: objs.filter((o) => o.k !== 'missing').length, unsupported: objs.filter((o) => o.k === 'missing').length,
  };
}
function guessTitle(list: Obj[]): string {
  const size = (o: Obj) => (o.k === 'shape' ? Math.max(0, ...(o.p ?? []).flatMap((p) => p.r.map((r) => r.s ?? 0))) : 0);
  const best = list.filter((o) => o.k === 'shape' && o.y < 360).sort((a, b) => size(b) - size(a))[0];
  return best?.k === 'shape' ? textOf(best.p).replace(/\s+/g, ' ').trim().slice(0, 120) : '';
}
/** Fonts in the deck that this computer does not have. */
export function missingFonts(slides: Imported[]): string[] {
  const used = new Set(slides.flatMap((s) => s.canvas.o.flatMap((o) => (o.k === 'shape' ? o.p ?? [] : o.k === 'table' ? o.cells.flat().flatMap((c) => c.p) : []).flatMap((p) => p.r.flatMap((r) => (r.f && r.t.trim() ? [r.f] : []))))));
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return [];
  const width = (f: string) => { ctx.font = `40px ${f}`; return ctx.measureText('mmmwwwiiiQ1').width; };
  return [...used].filter((f) => !f.startsWith('@') && ['monospace', 'serif'].every((g) => width(`"${f.replace(/["\\]/g, '')}", ${g}`) === width(g)));
}

export const openDeck = (data: ArrayBuffer) => {
  const deck = readPptx(new Uint8Array(data), true);
  return { deck, slides: deck.slides.map((m) => toCanvas(deck, m)) };
};
/** A picture ready to keep: a common type, and no larger than a board needs. */
export async function pictureFile(deck: Deck, path: string): Promise<Blob | undefined> {
  const type = path.split('.').pop()!.toLowerCase().replace('jpg', 'jpeg');
  const data = deck.files[path];
  if (!data) return undefined;
  if (/^(png|jpeg|webp)$/.test(type) && data.length < 900_000) return new Blob([data as BlobPart], { type: 'image/' + type });
  const img = await loadPicture(deck.files, path);
  if (!img) return undefined;
  const k = Math.min(1, 1920 / Math.max(img.naturalWidth || 800, img.naturalHeight || 600));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round((img.naturalWidth || 800) * k));
  c.height = Math.max(1, Math.round((img.naturalHeight || 600) * k));
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((done) => c.toBlob((b) => done(b ?? undefined), 'image/webp', 0.9));
}
export const swapPictures = (c: Canvas, to: Map<string, string>): Canvas => ({
  ...c, bg: c.bg.img ? clean({ ...c.bg, img: to.get(c.bg.img) }) : c.bg,
  o: c.o.map((o): Obj => (o.k === 'image' && o.src.startsWith('file:') ? (to.get(o.src) ? { ...o, src: to.get(o.src)! } : { id: o.id, k: 'missing', x: o.x, y: o.y, w: o.w, h: o.h, what: 'Picture' }) : o)),
});
