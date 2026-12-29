// Lays a document out on A4 pages and writes it as a PDF with real text and
// its own fonts. Questions are kept together: a question never loses its
// first line, its marks or its diagram to another page.
import { PDFDocument, rgb, type PDFFont, type PDFImage, type PDFPage, type RGB } from '@cantoo/pdf-lib';
import { fitWidths, type Block, type Cell, type Doc, type Look, type Text } from './doc';
import type { Picture, Pictures } from './figures';
import { embed, type Faces } from './fonts';

const MM = 72 / 25.4;
const A4 = { w: 595.28, h: 841.89 };
export type Sheet = { w: number; h: number; side: number; top: number; bottom: number };
export const SHEET: Sheet = { ...A4, side: 18 * MM, top: 19 * MM, bottom: 17 * MM };

type Seg = { x: number; w: number; t: string; f?: PDFFont; size: number; grey?: boolean; gap?: boolean };
type Line = { segs: Seg[]; w: number };
/** One piece that never breaks. keep: 0 free, 1 better together, 2 always together with the next. */
type Atom = { h: number; before: number; keep: 0 | 1 | 2; art?: boolean; /** The least height of a drawing space, when a page is nearly full. */ least?: number; resize?: (h: number) => Atom; draw: (g: PDFPage, x: number, y: number) => void; head?: Atom[]; page?: boolean; /** The end of a scenario: a page may end here when it would be mostly empty otherwise. */ soft?: boolean; /** An answer line that may go: how many of its group may. */ spare?: number; split?: (room: number) => [Atom, Atom] | null };

export type Spot = { id: string; page: number; y: number };
export type Laid = { bytes: Uint8Array; pages: number; /** How full the last page is, 0 to 1. */ last: number; /** Where each question starts, in points from the top of its page, so the preview can point at it. */ where: Spot[]; warnings: string[]; /** Questions that need more than half a page, which Word may break too. */ tall: string[] };

export async function writePdf(doc: Doc, look: Look, pics: Pictures, o: { logo?: Picture; sheet?: Sheet } = {}): Promise<Laid> {
  const pdf = await PDFDocument.create();
  const faces = await embed(pdf, look);
  const images = new Map<Picture, PDFImage>();
  for (const p of [...[...pics.values()].flat(), ...(o.logo ? [o.logo] : [])]) images.set(p, await pdf.embedPng(p.png));
  pdf.setTitle(doc.title, { showInWindowTitleBar: true });
  pdf.setSubject(doc.subject ?? '');
  pdf.setAuthor('ITCraft Lab'); pdf.setCreator('ITCraft Lab'); pdf.setProducer('ITCraft Lab'); pdf.setLanguage('en-GB');
  const l = new Layout(pdf, doc, look, faces, pics, images, o.logo, o.sheet ?? SHEET);
  l.run();
  return { bytes: await pdf.save(), pages: l.pages.length, last: l.last, where: l.where, warnings: l.warnings, tall: l.tall };
}

class Layout {
  pages: PDFPage[] = [];
  where: Spot[] = [];
  warnings: string[] = [];
  tall: string[] = [];
  last = 1;
  private S: number; private ink = rgb(0, 0, 0); private grey: RGB; private shade: RGB; private rule: RGB; private thin: number;
  constructor(private pdf: PDFDocument, private doc: Doc, private look: Look, private faces: Faces, private pics: Pictures, private images: Map<Picture, PDFImage>, private logo: Picture | undefined, private sheet: Sheet) {
    this.S = look.size;
    this.grey = look.contrast ? rgb(0, 0, 0) : rgb(0.33, 0.33, 0.33);
    this.shade = look.contrast ? rgb(1, 1, 1) : look.paper === 'cream' ? rgb(0.92, 0.89, 0.8) : rgb(0.925, 0.925, 0.925);
    this.rule = look.contrast ? rgb(0, 0, 0) : rgb(0.25, 0.25, 0.25);
    this.thin = look.contrast ? 1.2 : 0.75;
  }
  private get W() { return this.sheet.w - this.sheet.side * 2; }
  private get H() { return this.sheet.h - this.sheet.top - this.sheet.bottom; }
  private lead(size: number) { return size * 1.17 * this.look.line; }

  // ------------------------------------------------------------ text

  flow(text: Text, width: number, size: number): Line[] {
    const lines: Line[] = [{ segs: [], w: 0 }];
    let space: Seg | undefined;
    const put = (s: Omit<Seg, 'x'>, glue = false) => {
      let line = lines[lines.length - 1];
      const lead = space && line.segs.length ? space.w : 0;
      if (line.w + lead + s.w > width + 0.01 && line.segs.length && !glue) { lines.push(line = { segs: [], w: 0 }); space = undefined; }
      else if (space && line.segs.length) { line.segs.push({ ...space, x: line.w }); line.w += space.w; }
      space = undefined;
      line.segs.push({ ...s, x: line.w }); line.w += s.w;
    };
    // Words are measured whole, even when bold starts inside one.
    type Bit = { t: string; f?: PDFFont; w: number; grey?: boolean; gap?: boolean };
    let word: Bit[] = [];
    const end = () => {
      if (!word.length) return;
      const w = word.reduce((a, b) => a + b.w, 0), line = lines[lines.length - 1], lead = space && line.segs.length ? space.w : 0;
      if (w > width && word.every((b) => b.f)) { // longer than the line: break it anywhere
        for (const b of word) for (const ch of b.t) put({ t: ch, f: b.f, w: this.faces.width(b.f!, ch, size), size, grey: b.grey });
      } else {
        if (line.w + lead + w > width + 0.01 && line.segs.length) { lines.push({ segs: [], w: 0 }); space = undefined; }
        for (const b of word) put({ t: b.t, f: b.f, w: b.w, size, grey: b.grey, gap: b.gap }, true);
      }
      word = [];
    };
    for (const r of text) {
      if (r.gap) { word.push({ t: '', w: Math.min(r.gap * MM * Math.max(1, this.look.answer), width * 0.8), gap: true }); continue; }
      for (const piece of r.t.split(/([ \t\n\r]+)/)) {
        if (!piece) continue;
        if (/^[ \t\n\r]+$/.test(piece)) {
          if (piece.includes('\n')) { end(); lines.push({ segs: [], w: 0 }); space = undefined; continue; }
          end(); const f = this.faces.pick(r, ' '), t = r.m || piece.length > 1 ? piece.replace(/\t/g, '    ') : ' '; space = { t, f, w: this.faces.width(f, t, size), size, x: 0 }; continue;
        }
        let cur = '', f: PDFFont | undefined;
        const flush = () => { if (cur) word.push({ t: cur, f, w: this.faces.width(f!, cur, size), grey: r.c === 'grey' }); cur = ''; };
        for (const ch of piece) { const g = this.faces.pick(r, ch); if (g !== f) flush(); f = g; cur += ch; }
        flush();
      }
    }
    end();
    return lines;
  }
  private write(g: PDFPage, line: Line, x: number, y: number, size: number) {
    // Neighbouring pieces in one style are written together, so a search finds whole phrases.
    let i = 0;
    while (i < line.segs.length) {
      const s = line.segs[i];
      if (s.gap) { this.dots(g, x + s.x, y + size * 0.95, s.w); i++; continue; }
      let t = s.t, j = i + 1;
      while (j < line.segs.length && line.segs[j].f === s.f && line.segs[j].grey === s.grey && !line.segs[j].gap) t += line.segs[j++].t;
      if (t) g.drawText(t, { x: x + s.x, y: this.up(y + size * 0.93), size: s.size, font: s.f, color: s.grey ? this.grey : this.ink });
      i = j;
    }
  }
  private up(y: number) { return this.sheet.h - y; }
  private dots(g: PDFPage, x: number, y: number, w: number) {
    const solid = this.look.lines === 'solid';
    g.drawLine({ start: { x, y: this.up(y) }, end: { x: x + w, y: this.up(y) }, thickness: solid ? this.thin : this.look.contrast ? 1.3 : 0.95, color: solid ? this.rule : this.ink, ...(solid ? {} : { dashArray: [0.95, 2.1] }) });
  }
  private box(g: PDFPage, x: number, y: number, w: number, h: number, o: { fill?: RGB; line?: number; dash?: boolean } = {}) {
    g.drawRectangle({ x, y: this.up(y + h), width: w, height: h, ...(o.fill ? { color: o.fill } : {}), ...(o.line === 0 ? {} : { borderColor: this.ink, borderWidth: o.line ?? this.thin, ...(o.dash ? { borderDashArray: [4, 3] } : {}) }) });
  }

  // ------------------------------------------------------------ blocks

  atoms(blocks: Block[], width: number, k = 1): Atom[] {
    const out: Atom[] = [];
    for (const b of blocks) {
      const add = this.block(b, width, k);
      // A scenario stays with the question that follows it.
      if (out.length && blocks[blocks.indexOf(b) - 1]?.k === 'box' && b.k === 'p') for (let i = out.length - 1; i >= 0 && !out[i].page; i--) { out[i].keep = 2; if (out[i].h) { out[i].soft = true; break; } }
      // Marks, totals and the closing line belong to what is above them.
      if (['marks', 'total'].includes(b.k) || (b.k === 'p' && b.style === 'end')) { for (let i = out.length - 1; i >= 0 && !out[i].page; i--) { out[i].keep = 2; if (out[i].h) break; } }
      out.push(...add);
    }
    return out;
  }
  private para(b: Extract<Block, { k: 'p' }>, width: number, k: number): Atom[] {
    const S = this.S * k, style = b.style ?? 'body';
    const size = { body: S, small: S * 0.9, note: S * 0.9, title: S * 1.75, subtitle: S * 1.2, heading: S * 1.05, tag: S * 0.82, end: S }[style];
    const inset = (b.indent ?? 0) * S * 1.1 + (b.bullet ? S * 1.25 : 0), lh = this.lead(size) * (style === 'title' ? 0.95 : 1);
    const align = b.align ?? (style === 'end' ? 'center' : 'left');
    if (style === 'tag') {
      const line = this.flow(b.text, width, size)[0], w = line.w + 14, h = lh + 6;
      return [{ h, before: 4, keep: 2, draw: (g, x, y) => { this.box(g, x, y, w, h, { line: 1.1 }); this.write(g, line, x + 7, y + 3.4, size); } }, this.air(6, 2)];
    }
    const lines = this.flow(b.text, width - inset, size), after = (b.after ?? 1) * S * 0.62 * this.look.para * (style === 'title' ? 0.7 : 1);
    return lines.map((line, i): Atom => ({
      h: lh + (i === lines.length - 1 ? after : 0), before: i === 0 && style === 'end' ? S * 1.5 : 0,
      // No single line of a paragraph is left alone at a page end.
      keep: b.keep || style === 'title' || style === 'heading' || style === 'subtitle' ? 2 : i < lines.length - 1 && (i === 0 || i === lines.length - 2 || lines.length < 5) ? 2 : 0,
      draw: (g, x, y) => {
        if (i === 0 && b.bullet) this.write(g, this.flow([{ t: b.bullet }], 40, size)[0], x + inset - S * 1.0, y, size);
        this.write(g, line, x + inset + (align === 'left' ? 0 : (width - inset - line.w) / (align === 'center' ? 2 : 1)), y, size);
      },
    }));
  }
  private air(h: number, keep: 0 | 1 | 2 = 0): Atom { return { h: 0, before: h, keep, draw: () => {} }; }

  private block(b: Block, width: number, k: number): Atom[] {
    const S = this.S * k;
    switch (b.k) {
      case 'p': return this.para(b, width, k);
      case 'gap': return [this.air(b.mm * MM, 1)];
      case 'break': return [{ h: 0, before: 0, keep: 0, page: true, draw: () => {} }];
      case 'logo': {
        if (!this.logo) return [];
        const h = Math.min(20 * MM, (60 * MM * this.logo.h) / this.logo.w), w = (h * this.logo.w) / this.logo.h, img = this.images.get(this.logo)!;
        return [{ h: h + 6, before: 0, keep: 2, draw: (g, x, y) => g.drawImage(img, { x, y: this.up(y + h), width: w, height: h }) }];
      }
      case 'bar': {
        const size = S * 1.05, h = size * 2, white = rgb(1, 1, 1);
        const words = [b.left, b.title].filter(Boolean).join('   ');
        const f = this.faces.pick({ b: true }, 'A');
        const lines = this.flow([{ t: words, b: true }], width - 100, size), full = h + (lines.length - 1) * this.lead(size);
        return [{ h: full + S * 0.8, before: S * 0.9, keep: 2, draw: (g, x, y) => {
          g.drawRectangle({ x, y: this.up(y + full), width, height: full, color: this.ink });
          lines.forEach((ln, i) => ln.segs.forEach((s) => s.t.trim() && g.drawText(s.t, { x: x + 9 + s.x, y: this.up(y + size * 1.36 + i * this.lead(size)), size, font: s.f, color: white })));
          if (b.right) g.drawText(b.right, { x: x + width - 9 - this.faces.width(f, b.right, size), y: this.up(y + size * 1.36), size, font: f, color: white });
        } }];
      }
      case 'box': {
        const pad = S * 0.75, inner = this.atoms(b.blocks, width - pad * 2, k), n = inner.length;
        const total = inner.reduce((a, x) => a + x.h + x.before, 0) + pad * 2;
        const list = inner.map((a, i): Atom => {
          const top = (i === 0 ? pad : 0) + a.before, h = top + a.h + (i === n - 1 ? pad * 0.55 : 0);
          return { h, before: 0, keep: i === n - 1 ? 0 : b.keep && total < this.H * 0.8 ? 2 : a.keep || (i === 0 || i >= n - 2 ? 2 : 0), draw: (g, x, y) => {
            if (b.tone === 'grey') this.box(g, x + this.thin / 2, y - 0.3, width - this.thin, h + 0.6, { fill: this.shade, line: 0 });
            const edge = (x1: number, y1: number, x2: number, y2: number) => g.drawLine({ start: { x: x1, y: this.up(y1) }, end: { x: x2, y: this.up(y2) }, thickness: this.thin, color: this.rule, ...(b.tone === 'dashed' ? { dashArray: [4, 3] } : {}) });
            edge(x, y, x, y + h); edge(x + width, y, x + width, y + h);
            if (i === 0) edge(x, y, x + width, y);
            if (i === n - 1) edge(x, y + h, x + width, y + h);
            a.draw(g, x + pad, y + top);
          } };
        });
        return [...list, this.air(S * 0.8)].map((a, i, all) => (i === all.length - 2 ? { ...a, keep: 1 as const } : a));
      }
      case 'bank': {
        // Words in bold with a bar between them, never broken across lines when they fit.
        const size = S, gapW = S * 1.7, pad = S * 0.65, rows: Line[][] = [[]];
        let at = 0;
        const items = b.words.map((w) => this.flow([{ t: w, b: true }], width - pad * 2, size));
        for (const it of items) {
          if (it.length > 1) { if (rows[rows.length - 1].length) rows.push([]); it.forEach((x) => { rows[rows.length - 1].push(x); rows.push([]); }); at = 0; continue; }
          const w = it[0].w;
          if (rows[rows.length - 1].length && at + gapW + w > width - pad * 2) { rows.push([]); at = 0; }
          at += (rows[rows.length - 1].length ? gapW : 0) + w; rows[rows.length - 1].push(it[0]);
        }
        const list = rows.filter((r) => r.length), lh = this.lead(size) * 1.18, h = list.length * lh + pad * 1.3;
        return [{ h: h + S * 0.75, before: 1, keep: 2, draw: (g, x, y) => {
          this.box(g, x, y, width, h);
          list.forEach((r, i) => {
            const w = r.reduce((a, z) => a + z.w, 0) + gapW * (r.length - 1);
            let px = x + (width - w) / 2;
            const py = y + pad * 0.65 + i * lh + lh * 0.09;
            r.forEach((z, n) => { this.write(g, z, px, py, size); px += z.w; if (n < r.length - 1) g.drawLine({ start: { x: px + gapW / 2, y: this.up(py + size * 0.05) }, end: { x: px + gapW / 2, y: this.up(py + size * 1.12) }, thickness: 0.8, color: this.rule }); px += gapW; });
          });
        } }];
      }
      case 'lines': {
        const lh = Math.max(8 * MM, this.S * 1.95) * this.look.answer, size = S, inset = b.label ? Math.max(S * 1.5, this.flow([{ t: b.label }], width, size)[0].w + S * 0.8) : 0;
        const mark = b.marks ? this.flow([{ t: `[${b.marks}]`, b: true }], 80, size)[0] : undefined, end = mark ? mark.w + S * 0.6 : 0;
        return Array.from({ length: b.n }, (_, i): Atom => ({
          h: lh + (i === b.n - 1 ? S * (b.more ? 0.1 : 0.75) : 0), before: 0,
          spare: b.auto && b.n >= 12 && i >= 3 && i < b.n - 1 ? Math.floor(b.n / 5) : undefined,
          keep: i === b.n - 1 ? (b.more ? 1 : 0) : b.n <= 6 || i < 3 || i > b.n - 5 ? 2 : 0,
          draw: (g, x, y) => {
            const base = y + lh - S * 0.2;
            if (i === 0 && b.label) this.write(g, this.flow([{ t: b.label }], width, size)[0], x, base - size * 0.97, size);
            this.dots(g, x + inset, base, width - inset - (i === b.n - 1 ? end : 0));
            if (mark && i === b.n - 1) this.write(g, mark, x + width - mark.w, base - size * 0.97, size);
          },
        }));
      }
      case 'marks': case 'total': {
        const line = this.flow([{ t: b.text, b: true }], width, S)[0];
        if (b.k === 'marks') return [{ h: this.lead(S) + S * 0.75, before: 0, keep: 0, draw: (g, x, y) => this.write(g, line, x + width - line.w, y, S) }];
        const left = b.left ? this.flow([{ t: b.left, b: true }], width, S)[0] : undefined, w = line.w + S * 1.6, h = this.lead(S) + S * 0.8;
        return [{ h: h + S * 1.1, before: S * (left ? 0.9 : 0.2), keep: 0, draw: (g, x, y) => {
          this.box(g, left ? x : x + width - w, y, left ? width : w, h, { dash: !!left });
          if (left) this.write(g, left, x + S * 0.8, y + S * 0.42, S);
          this.write(g, line, x + width - line.w - S * 0.8, y + S * 0.42, S);
        } }];
      }
      case 'space': {
        const h = Math.min(b.mm * MM * this.look.answer, this.H * 0.86), lab = b.label ? this.flow([{ t: b.label, c: 'grey' }], width, S * 0.86)[0] : undefined;
        const make = (h: number): Atom => ({ h: h + S * 0.6, before: 2, keep: 0, draw: (g, x, y) => {
          if (b.frame === 'grid') {
            const step = 5 * MM, cols = Math.floor(width / step), rows = Math.floor(h / step), light = rgb(0.72, 0.72, 0.72);
            for (let i = 0; i <= cols; i++) g.drawLine({ start: { x: x + i * step, y: this.up(y) }, end: { x: x + i * step, y: this.up(y + rows * step) }, thickness: 0.4, color: light });
            for (let i = 0; i <= rows; i++) g.drawLine({ start: { x, y: this.up(y + i * step) }, end: { x: x + cols * step, y: this.up(y + i * step) }, thickness: 0.4, color: light });
          }
          if (b.frame === 'box') this.box(g, x, y, width, h);
          if (lab) this.write(g, lab, x + 6, y + 4, S * 0.86);
        } });
        const atom = make(h);
        if (h > 60 * MM) { atom.least = h * 0.68; atom.resize = make; }
        return [atom];
      }
      case 'options': {
        const size = S, bx = S * 1.35, L = S * 2, lines = b.items.map((it) => this.flow(it.text, width - L - bx - S * 1.2, size));
        const far = Math.min(width - bx, Math.max(width * 0.6, L + Math.max(...lines.flat().map((x) => x.w)) + S * 1.2)), lh = this.lead(size);
        return b.items.map((it, i): Atom => { const h = Math.max(lines[i].length * lh, bx) + S * 0.55; return { h, before: 0, keep: i === b.items.length - 1 ? 0 : 2, draw: (g, x, y) => {
          this.write(g, this.flow([{ t: it.letter, b: true }], 40, size)[0], x, y + S * 0.12, size);
          lines[i].forEach((z, n) => this.write(g, z, x + L, y + S * 0.12 + n * lh, size));
          this.box(g, x + far, y, bx, bx, { line: Math.max(0.9, this.thin) });
          if (it.on) this.write(g, this.flow([{ t: '✓', b: true }], 40, size * 1.15)[0], x + far + bx * 0.16, y + bx * 0.06, size * 1.15);
        } }; });
      }
      case 'code': {
        const size = S * 0.94, pad = S * 0.6, raw = b.text.replace(/\t/g, '    ').split('\n'), cw = this.faces.width(this.faces.pick({ m: true }, 'm'), 'm', size), num = b.numbers ? cw * 3.2 : 0, fit = Math.max(8, Math.floor((width - pad * 2 - num) / cw));
        const rows = raw.flatMap((r, n) => { const bits: { t: string; n?: number }[] = []; let rest = r, lead = /^\s*/.exec(r)![0]; if (lead.length > fit / 2) lead = ''; bits.push({ t: rest.slice(0, fit), n: n + 1 }); rest = rest.slice(fit); while (rest) { bits.push({ t: lead + '    ' + rest.slice(0, fit - lead.length - 4) }); rest = rest.slice(fit - lead.length - 4); } return bits; });
        const lh = size * 1.32;
        return rows.map((r, i): Atom => { const top = i === 0 ? pad : 0, h = lh + top + (i === rows.length - 1 ? pad : 0); return { h: h + (i === rows.length - 1 ? S * 0.75 : 0), before: 0, keep: 2, draw: (g, x, y) => {
          this.box(g, x + 0.3, y - 0.2, width - 0.6, h + 0.4, { fill: this.look.contrast ? undefined : rgb(0.955, 0.955, 0.955), line: 0 });
          const edge = (x1: number, y1: number, x2: number, y2: number) => g.drawLine({ start: { x: x1, y: this.up(y1) }, end: { x: x2, y: this.up(y2) }, thickness: 0.6, color: this.rule });
          edge(x, y, x, y + h); edge(x + width, y, x + width, y + h); if (i === 0) edge(x, y, x + width, y); if (i === rows.length - 1) edge(x, y + h, x + width, y + h);
          if (b.numbers && r.n) this.write(g, this.flow([{ t: String(r.n).padStart(2), m: true, c: 'grey' }], 60, size)[0], x + pad, y + top, size);
          const f = this.faces.pick({ m: true }, 'a'); if (r.t.trim()) g.drawText(r.t, { x: x + pad + num, y: this.up(y + top + size * 0.95), size, font: f, color: this.ink });
        } }; });
      }
      case 'figure': return this.figure(b, width, S);
      case 'row': return this.gallery(b, width, S);
      case 'table': return this.table(b, width, k);
      case 'item': return this.item(b, width, k);
    }
  }
  private figure(b: Extract<Block, { k: 'figure' }>, width: number, S: number): Atom[] {
    let list = this.pics.get(b.key) ?? [];
    if (b.only !== undefined) list = list.slice(b.only, b.only + 1);
    if (!list.length) { this.warnings.push(`A diagram (${b.key}) could not be loaded.`); return this.para({ k: 'p', text: [{ t: 'The diagram for this question could not be loaded.', i: true }], keep: true }, width, 1); }
    const big = this.look.figure * (b.scale ?? 1), gap = S * 1.2, rows: { p: Picture; w: number; h: number }[][] = [];
    const cap = (p: Picture) => (p.h > p.w * 1.1 ? 112 : p.h > p.w * 0.85 ? 100 : 88) * MM * big;
    for (let i = 0; i < list.length; i++) {
      const p = list[i], q = list[i + 1];
      if (q) { const h = Math.min(cap(p), cap(q), (width - gap) / (p.w / p.h + q.w / q.h)); if (h > 58 * MM) { rows.push([p, q].map((x) => ({ p: x, h, w: (h * x.w) / x.h }))); i++; continue; } }
      const h = Math.min(cap(p), (Math.min(width, 168 * MM) * p.h) / p.w, this.H * 0.8); rows.push([{ p, h, w: (h * p.w) / p.h }]);
    }
    const size = S * 0.92;
    return rows.map((r, n): Atom => {
      const words = r.map((x) => x.p.caption ?? (list.length === 1 ? b.auto : undefined)), any = words.some(Boolean), h = Math.max(...r.map((x) => x.h));
      return { h: h + (any ? this.lead(size) + 5 : 2) + S * 0.8, before: 2, art: true, keep: n === rows.length - 1 && !b.keep ? 0 : 2, draw: (g, x, y) => {
        const all = r.reduce((a, z) => a + z.w, 0) + gap * (r.length - 1);
        let px = x + (width - all) / 2;
        r.forEach((z, i) => {
          g.drawImage(this.images.get(z.p)!, { x: px, y: this.up(y + h), width: z.w, height: z.h });
          this.box(g, px, y + h - z.h, z.w, z.h, { line: 0.5 });
          if (words[i]) { const c = this.flow([{ t: words[i]!, b: true }], z.w + 60, size)[0]; this.write(g, c, px + (z.w - c.w) / 2, y + h + 5, size); }
          px += z.w + gap;
        });
      } };
    });
  }
  /** Several diagrams side by side, each with its own answer line. */
  private gallery(b: Extract<Block, { k: 'row' }>, width: number, S: number): Atom[] {
    const big = this.look.figure > 1.1 || this.S > 14, per = big || b.figures.length === 4 || b.figures.length < 3 ? Math.min(2, b.figures.length) : 3, gap = S, cw = (width - gap * (per - 1)) / per, out: Atom[] = [];
    for (let i = 0; i < b.figures.length; i += per) {
      const set = b.figures.slice(i, i + per).map((f) => ({ f, p: this.pics.get(f.key)?.[0] }));
      const h = Math.max(...set.map(({ p }) => (p ? Math.min(cw * (p.h / p.w), 80 * MM) : 30))), foot = Math.max(9 * MM, S * 2.1);
      out.push({ h: h + foot + S * 0.9, before: 2, keep: 2, draw: (g, x, y) => set.forEach(({ f, p }, n) => {
        const px = x + n * (cw + gap);
        if (p) { const w = Math.min(cw, (h * p.w) / p.h), ph = (w * p.h) / p.w; g.drawImage(this.images.get(p)!, { x: px + (cw - w) / 2, y: this.up(y + h - (h - ph) / 2), width: w, height: ph }); }
        this.box(g, px, y, cw, h, { line: 0.5 });
        const lab = this.flow([{ t: f.label, b: true }, ...(f.words ? [{ t: '  ' + f.words, b: true }] : [])], cw, S)[0], base = y + h + foot - S * 0.3;
        this.write(g, lab, px, base - S * 0.97, S);
        if (f.answer && !f.words) this.dots(g, px + lab.w + S * 0.5, base, cw - lab.w - S * 0.5);
      }) });
    }
    if (out.length) out[out.length - 1].keep = 0;
    return out;
  }
  private item(b: Extract<Block, { k: 'item' }>, width: number, k: number): Atom[] {
    const S = this.S * k, numW = S * 2.1, partW = this.doc.parts ? S * 2.1 : 0, subW = b.sub ? S * 1.9 : 0, inset = numW + partW + subW;
    const list = this.atoms(b.body, width - inset, k), total = list.reduce((a, x) => a + x.h + x.before, 0);
    if (!list.length) return [];
    const whole = b.whole && total < this.H * 0.52; if (!whole && b.id) this.tall.push(b.id);
    const H2 = [b.num && [0, b.num], b.part && [numW, b.part], b.sub && [numW + partW, b.sub]].filter(Boolean) as [number, string][];
    if (b.tie) { const end = [...list].reverse().find((a) => a.h); if (end) end.soft = true; }
    return list.map((a, i): Atom => this.shift(a, inset, {
      before: a.before + (i === 0 ? S * 0.45 : 0), keep: b.tie ? 2 : i === list.length - 1 ? 0 : a.keep === 2 ? (a.art && !whole ? 1 : 2) : whole ? 1 : a.keep,
      extra: i === 0 ? (g, x, y) => { H2.forEach(([dx, t]) => this.write(g, this.flow([{ t, b: true }], 80, S)[0], x + dx, y, S)); if (b.id && !this.where.some((w) => w.id === b.id)) this.where.push({ id: b.id, page: this.pages.length, y }); } : undefined,
    }));
  }
  private shift(a: Atom, dx: number, o: { before?: number; keep?: 0 | 1 | 2; extra?: Atom['draw'] } = {}): Atom {
    return { ...a, before: o.before ?? a.before, keep: o.keep ?? a.keep, draw: (g, x, y) => { o.extra?.(g, x, y); a.draw(g, x + dx, y); }, head: a.head?.map((h) => this.shift(h, dx)), resize: a.resize && ((h) => this.shift(a.resize!(h), dx, { ...o, before: undefined })), split: a.split && ((r) => { const s = a.split!(r); return s && [this.shift(s[0], dx, { keep: 0, extra: o.extra }), this.shift(s[1], dx, { keep: o.keep })]; }) };
  }

  /** The longest word in each column, so no word is broken in two. */
  private least(b: Extract<Block, { k: 'table' }>, S: number, pad: number): number[] {
    const out = b.widths.map(() => 0);
    for (const r of [...(b.head ?? []), ...b.rows]) {
      let i = 0;
      for (const c of r) {
        if (!c.span || c.span === 1) for (const t of c.blocks ? c.blocks.flatMap((x) => (x.k === 'p' ? [x.text] : [])) : [c.text ?? []]) for (const x of t) for (const w of x.t.split(/[\s-]+/)) if (w && w.length < 26) out[i] = Math.max(out[i], this.faces.width(this.faces.pick(x, w[0]), w, S) + pad * 2 + 1.5);
        i += c.span ?? 1;
      }
    }
    return out;
  }
  private table(b: Extract<Block, { k: 'table' }>, width: number, k: number): Atom[] {
    const kk = k * (b.size ?? 1), S = this.S * kk, padX = Math.min(5.5, S * 0.5), padY = S * 0.42, ws = fitWidths(b.widths, this.least(b, S, padX), width), empty = Math.max(1, this.S / 12) * this.look.answer;
    type Laid = { c: Cell; x: number; w: number; kids: Atom[]; h: number; at: number };
    const lay = (cells: Cell[]): Laid[] => {
      let x = 0, i = 0;
      return cells.map((c) => {
        const w = ws.slice(i, i + (c.span ?? 1)).reduce((a, z) => a + z, 0), blocks: Block[] = c.blocks ?? [{ k: 'p', text: c.text ?? [], after: 0, align: c.align }];
        const kids = this.atoms(blocks, w - padX * 2, kk).map((a) => ({ ...a }));
        if (kids.length && c.blocks) kids[kids.length - 1].h -= Math.min(S * 0.3, kids[kids.length - 1].h * 0.2);
        const one = { c, x, w, kids, h: kids.reduce((a, z) => a + z.h + z.before, 0), at: 0 };
        x += w; i += c.span ?? 1;
        return one;
      });
    };
    const shell = (cells: Laid[], h: number, keep: 0 | 1 | 2): Atom => ({
      h, before: 0, keep,
      draw: (g, x, y) => {
        const top = !b.mid && cells.some((c) => c.c.blocks || h - c.h > S * 3);
        // Shading first, then every line, so no fill covers a neighbour's border.
        for (const c of cells) if ((c.c.head || c.c.shade) && !this.look.contrast) this.box(g, x + c.x, y, c.w, h, { fill: this.shade, line: 0 });
        for (const c of cells) {
          if (!c.c.plain) this.box(g, x + c.x, y, c.w, h, { line: this.thin });
          let cy = y + (top ? padY : Math.max(padY, (h - c.h) / 2));
          for (const a of c.kids) { a.draw(g, x + c.x + padX, cy + a.before); cy += a.before + a.h; }
        }
      },
    });
    const row = (cells: Laid[], min: number, keep: 0 | 1 | 2): Atom => {
      const h = Math.max(min, ...cells.map((c) => c.h + padY * 2)), atom = shell(cells, h, keep);
      // A very tall row, such as an extended answer in a mark scheme, may run over two pages.
      if (b.split && h > this.H * 0.3) atom.split = (room) => {
        const first: Laid[] = [], rest: Laid[] = [];
        for (const c of cells) {
          let used = padY * 2, n = 0;
          while (n < c.kids.length && used + c.kids[n].h + c.kids[n].before <= room) used += c.kids[n].h + c.kids[n].before, n++;
          while (n > 0 && n < c.kids.length && c.kids[n - 1].keep === 2) n--;
          if (n === 0 && c.kids.length && c.h > 0 && c.c.blocks) return null;
          first.push({ ...c, kids: c.kids.slice(0, n), h: c.kids.slice(0, n).reduce((a, z) => a + z.h + z.before, 0) });
          const tail = c.kids.slice(n); rest.push({ ...c, kids: tail, h: tail.reduce((a, z) => a + z.h + z.before, 0) });
        }
        if (rest.every((c) => !c.kids.length)) return null;
        const fh = Math.max(...first.map((c) => c.h + padY * 2));
        return [shell(first, Math.min(room, fh), 0), row(rest, 0, keep)];
      };
      return atom;
    };
    const heads = (b.head ?? []).map((r) => row(lay(r), 0, 2)), min = (b.min ?? 0) * MM * empty;
    const rows = b.rows.map((r) => row(lay(r), min, 0)), total = [...heads, ...rows].reduce((a, r) => a + r.h, 0);
    const together = (b.keep || (!b.split && total < this.H * 0.6)) && total < this.H * 0.9;
    rows.forEach((r, i) => { r.keep = i === rows.length - 1 ? 0 : together || (!b.split && (i === 0 || i === rows.length - 2)) ? 2 : 0; if (heads.length) r.head = heads; });
    return [...heads, ...rows, this.air(S * 0.85)].map((a, i, all) => (i === all.length - 2 ? { ...a, keep: 1 as const } : a));
  }

  // ------------------------------------------------------------ pages

  run() {
    const list = this.atoms(this.doc.blocks, this.W), bottom = this.sheet.top + this.H;
    let y = 0, page: PDFPage | undefined, fresh = true;
    const start = () => {
      page = this.pdf.addPage([this.sheet.w, this.sheet.h]); this.pages.push(page);
      if (this.look.paper === 'cream') page.drawRectangle({ x: 0, y: 0, width: this.sheet.w, height: this.sheet.h, color: rgb(1, 0.98, 0.92) });
      y = this.sheet.top; fresh = true;
    };
    const put = (a: Atom) => { if (!fresh) y += a.before; a.draw(page!, this.sheet.side, y); y += a.h; if (a.h) fresh = false; };
    const size = (from: number, to: number) => { let h = 0; for (let i = from; i <= to; i++) h += list[i].h + (i === from && fresh ? 0 : list[i].before); return h; };
    const upto = (from: number, level: number) => { let j = from; while (j < list.length - 1 && list[j].keep >= level && !list[j + 1].page) j++; return j; };
    start();
    let i = 0;
    while (i < list.length) {
      const a = list[i];
      if (a.page) { if (!fresh) start(); i++; continue; }
      if (a.spare) { // two or three lines alone on a new page help nobody
        let end = i; while (list[end].spare) end++;
        const extra = Math.ceil((size(i, end) - (bottom - y) - 0.5) / a.h);
        if (extra > 0 && extra <= a.spare && extra < end - i) { list.splice(i, extra); continue; }
      }
      const room = bottom - y, all = upto(i, 1), must = upto(i, 2);
      const over = () => { // a table that carries on repeats its heading
        start(); const at = list[i]; if (at.head && !at.head.includes(at) && i > 0 && list[i - 1].head === at.head) at.head.forEach((h) => put({ ...h }));
      };
      if (size(i, all) <= room + 0.5) { for (; i <= all; i++) put(list[i]); continue; }
      // A drawing space may be a little smaller, so its question stays on this page.
      const flex = list.findIndex((x, n) => n >= i && n <= all && !!x.resize), short = size(i, all) - room;
      if (flex >= 0 && short > 0 && list[flex].h - short >= list[flex].least!) { const old = list[flex]; list[flex] = { ...old.resize!(old.h - short - this.S * 0.6 - 1), before: old.before, keep: old.keep }; for (; i <= all; i++) put(list[i]); continue; }
      if (size(i, must) <= room + 0.5 && (fresh || room > this.H * 0.3 || size(i, all) > this.H)) { for (; i <= must; i++) put(list[i]); continue; }
      const soft = list.findIndex((x, n) => n >= i && n < must && !!x.soft);
      if (soft >= 0 && !fresh && room > this.H * 0.45 && size(i, soft) <= room) { for (; i <= soft; i++) put(list[i]); start(); continue; }
      if (a.split && room > this.H * 0.12) { const two = a.split(room); if (two) { put(two[0]); list.splice(i, 1, { ...two[1], head: a.head }); if (a.head && i > 0) { start(); a.head.forEach((h) => put({ ...h })); } else start(); continue; } }
      if (!fresh && !(a.head && y - this.sheet.top < a.head.reduce((t, h) => t + h.h, 0) + 2)) { over(); continue; }
      // Taller than a page even on its own: place what fits.
      let n = 0;
      while (i <= must && (n === 0 || y + list[i].before + list[i].h <= bottom + 0.5)) { if (n === 0 && list[i].h > bottom - y + 1) this.warnings.push('Something on this page is taller than the page.'); put(list[i]); i++; n++; }
      if (i <= must) start();
    }
    this.last = fresh ? 1 : (y - this.sheet.top) / this.H;
    // A break at the very end leaves no empty page.
    if (fresh && this.pages.length > 1) { this.pdf.removePage(this.pages.length - 1); this.pages.pop(); }
    this.edges();
  }
  private edges() {
    const n = this.pages.length, size = Math.min(10, this.S * 0.78), { side, w, h } = this.sheet, max = this.W;
    const cut = (t: string, width: number) => { let s = t; const f = this.faces.pick({}, 'a'); while (s.length > 4 && this.faces.width(f, s, size) > width) s = s.slice(0, -2).trimEnd() + '…'; return this.flow([{ t: s, c: 'grey' }], width + 40, size)[0]; };
    this.pages.forEach((g, i) => {
      const { header, footer, cover } = this.doc;
      if (header && !(cover && i === 0)) {
        const r = cut(header.right, max * 0.4), l = cut(header.left, max - r.w - 20);
        this.write(g, l, side, 26, size); this.write(g, r, side + max - r.w, 26, size);
      }
      if (footer) {
        const y = h - this.sheet.bottom + 13;
        g.drawLine({ start: { x: side, y: this.up(y) }, end: { x: w - side, y: this.up(y) }, thickness: 0.5, color: this.grey });
        const over = footer.turn && i % 2 === 0 && i < n - 1 && n > 2;
        const right = cut([footer.numbers && `Page ${i + 1} of ${n}`, over && 'Turn over'].filter(Boolean).join('   ·   '), max * 0.5);
        this.write(g, right, side + max - right.w, y + 5, size);
        this.write(g, cut(footer.left, max - right.w - 20), side, y + 5, size);
      }
    });
  }
}
