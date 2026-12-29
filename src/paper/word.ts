// Writes the same document as a real Word file: styles, paragraphs, tables
// and page fields that a teacher can edit. Only diagrams are pictures.
import {
  AlignmentType, BorderStyle, ColumnBreak, convertMillimetersToTwip, Document, Footer, Header, HeadingLevel, HeightRule, ImageRun, LeaderType, LineRuleType, Packer, PageNumber, PageOrientation,
  Paragraph, SectionType, ShadingType, Table, TableCell, TableLayoutType, TableRow, TabStopType, TextRun, VerticalAlign, WidthType, type IParagraphOptions, type ISectionOptions,
} from 'docx';
import { fitWidths, FONT_NAME, type Block, type Cell, type Doc, type Look, type Text } from './doc';
import type { Picture, Pictures } from './figures';

type Child = Paragraph | Table;
type Env = { width: number; left: number; k: number; keep: boolean; /** The question is too long for one page, so its diagrams may part from it. */ loose?: boolean; inCell?: boolean };
const tw = (pt: number) => Math.round(pt * 20);
const NONE = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' } as const;
const NO_BORDERS = { top: NONE, bottom: NONE, left: NONE, right: NONE, insideHorizontal: NONE, insideVertical: NONE };

export async function writeWord(doc: Doc, look: Look, pics: Pictures, o: { logo?: Picture; tall?: string[]; page?: { w: number; h: number; side: number; top: number; bottom: number }; copies?: number; /** How many small sheets one copy takes. */ pages?: number } = {}): Promise<Uint8Array> {
  const w = new Writer(doc, look, pics, o.logo, new Set(o.tall ?? []));
  const page = o.page ?? { w: 595.28, h: 841.89, side: 51, top: 54, bottom: 48 };
  const font = FONT_NAME[look.font], size = look.size * 2, copies = o.copies ?? 1;
  const section = copies > 1 ? shared(w, doc, page, copies, o.pages ?? 1) : ((): ISectionOptions => {
    const children = w.blocks(doc.blocks, { width: page.w - page.side * 2, left: 0, k: 1, keep: false });
    return {
      properties: {
        type: SectionType.NEXT_PAGE, titlePage: !!doc.cover,
        page: { size: { width: tw(page.w), height: tw(page.h) }, margin: { top: tw(page.top), bottom: tw(page.bottom + 6), left: tw(page.side), right: tw(page.side), header: tw(24), footer: tw(20) } },
      },
      headers: { default: w.header(page.w - page.side * 2), first: new Header({ children: [new Paragraph('')] }) },
      footers: { default: w.footer(page.w - page.side * 2), first: w.footer(page.w - page.side * 2) },
      children: children.length ? children : [new Paragraph('')],
    };
  })();
  const file = new Document({
    title: doc.title, subject: doc.subject, creator: 'ITCraft Lab', lastModifiedBy: 'ITCraft Lab', description: '',
    ...(look.paper === 'cream' ? { background: { color: 'FFFAEB' } } : {}),
    styles: {
      default: {
        document: { run: { font, size, language: { value: 'en-GB' } }, paragraph: { spacing: { line: Math.round(240 * look.line), lineRule: LineRuleType.AUTO, after: tw(look.size * 0.62 * look.para) } } },
        title: { run: { font, size: Math.round(size * 1.75), bold: true, color: '000000' }, paragraph: { spacing: { before: 0, after: tw(look.size * 0.45) }, keepNext: true } },
        heading1: { run: { font, size: Math.round(size * 1.05), bold: true, color: 'FFFFFF' }, paragraph: { spacing: { before: tw(look.size * 1.1), after: tw(look.size * 0.95) }, keepNext: true } },
        heading2: { run: { font, size: Math.round(size * 1.05), bold: true, color: '000000' }, paragraph: { spacing: { before: 0, after: tw(look.size * 0.4) }, keepNext: true } },
      },
      paragraphStyles: [
        { id: 'Question', name: 'Question', basedOn: 'Normal', next: 'Normal', quickFormat: true },
        { id: 'Marks', name: 'Marks', basedOn: 'Normal', quickFormat: true, run: { bold: true }, paragraph: { alignment: AlignmentType.RIGHT } },
        { id: 'AnswerLine', name: 'Answer line', basedOn: 'Normal', quickFormat: true },
        { id: 'Code', name: 'Code', basedOn: 'Normal', quickFormat: true, run: { font: 'Courier New', size: Math.round(size * 0.94) }, paragraph: { spacing: { after: 0, line: 276 } } },
        { id: 'Caption', name: 'Figure caption', basedOn: 'Normal', quickFormat: true, run: { bold: true, size: Math.round(size * 0.92) }, paragraph: { alignment: AlignmentType.CENTER } },
      ],
    },
    sections: [section],
  });
  const blob = await Packer.toBlob(file);
  return new Uint8Array(await blob.arrayBuffer());
}

/** Two or four copies on a sheet of A4. A copy that fits its share of the page goes in a table with lines to cut along; a longer one runs on in two columns. */
function shared(w: Writer, doc: Doc, page: { w: number; h: number; side: number; top: number; bottom: number }, copies: number, pages: number): ISectionOptions {
  const wide = copies === 2, W = wide ? 841.89 : 595.28, H = wide ? 595.28 : 841.89, cut = { style: BorderStyle.DASHED, size: 4, color: '8C8C8C' };
  const make = (width: number) => w.blocks(doc.blocks, { width, left: 0, k: 1, keep: false });
  // The docx library turns a landscape page itself, so it is given the portrait size.
  const size = { width: tw(595.28), height: tw(841.89), orientation: wide ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT };
  if (pages === 1) {
    const tall = (H - 14) / (copies / 2), cell = () => new TableCell({ width: { size: tw(W / 2), type: WidthType.DXA }, margins: { top: tw(page.top - 6), bottom: 0, left: tw(page.side), right: tw(page.side) }, children: w.closed(make(W / 2 - page.side * 2)) });
    const rows = Array.from({ length: copies / 2 }, () => new TableRow({ cantSplit: true, height: { value: tw(tall), rule: HeightRule.EXACT }, children: [cell(), cell()] }));
    return {
      properties: { page: { size, margin: { top: tw(6), bottom: tw(2), left: 0, right: 0, header: 0, footer: 0 } } },
      children: [new Table({ rows, layout: TableLayoutType.FIXED, width: { size: tw(W), type: WidthType.DXA }, columnWidths: [tw(W / 2), tw(W / 2)], borders: { ...NO_BORDERS, insideHorizontal: cut, insideVertical: cut } as never }), new Paragraph({ children: [], spacing: { before: 0, after: 0, line: 20, lineRule: LineRuleType.EXACT } })],
    };
  }
  const side = 34, gap = 40, width = (W - side * 2 - gap) / 2;
  return {
    properties: { page: { size, margin: { top: tw(34), bottom: tw(34), left: tw(side), right: tw(side), header: 0, footer: 0 } }, column: { count: 2, space: tw(gap), equalWidth: true, separate: true } },
    children: Array.from({ length: copies }, (_, i) => [...(i ? [new Paragraph({ children: [new ColumnBreak()], spacing: { before: 0, after: 0, line: 20, lineRule: LineRuleType.EXACT } })] : []), ...make(width)]).flat(),
  };
}

/** Roughly how much a cell holds, to decide whether its row may break over two pages. */
const sizeOf = (c: Cell): number => (c.blocks ?? []).reduce((n, b) => n + (b.k === 'p' ? 45 + b.text.reduce((m, r) => m + r.t.length, 0) : b.k === 'table' ? b.rows.length * 70 : b.k === 'figure' ? 600 : 60), 0);

class Writer {
  private S: number; private grey: string; private shade: string; private line: number;
  constructor(private doc: Doc, private look: Look, private pics: Pictures, private logo: Picture | undefined, private tall: Set<string>) {
    this.S = look.size;
    this.grey = look.contrast ? '000000' : '545454';
    this.shade = look.contrast ? 'FFFFFF' : look.paper === 'cream' ? 'EBE3CC' : 'ECECEC';
    this.line = look.contrast ? 10 : 6;
  }
  private edge(style: (typeof BorderStyle)[keyof typeof BorderStyle] = BorderStyle.SINGLE) { return { style, size: this.line, color: '000000' }; }
  private all(style?: (typeof BorderStyle)[keyof typeof BorderStyle]) { const e = this.edge(style); return { top: e, bottom: e, left: e, right: e }; }

  runs(text: Text, k = 1, extra: { bold?: boolean; size?: number; color?: string } = {}): TextRun[] {
    const size = extra.size ?? (k === 1 ? undefined : Math.round(this.S * k * 2));
    return text.flatMap((r) => {
      if (r.gap) return [new TextRun({ text: '.'.repeat(Math.round((r.gap * 72) / 25.4 / (this.S * 0.278))), size, bold: false })];
      // Symbols missing from Arial and Calibri name a font that has them.
      return r.t.split(/([✓●☐☑]+)/).filter(Boolean).map((t) => new TextRun({
        text: t, bold: r.b || extra.bold, italics: r.i, size: r.m && !extra.size ? Math.round(this.S * k * 0.94 * 2) : size, color: extra.color ?? (r.c === 'grey' ? this.grey : undefined),
        font: /[✓●☐☑]/.test(t) ? 'Segoe UI Symbol' : r.m ? 'Courier New' : undefined,
      }));
    });
  }
  private space(after: number, e: Env): NonNullable<IParagraphOptions['spacing']> { return { after: tw(after * this.S * e.k * 0.62 * this.look.para), before: 0, line: Math.round(240 * this.look.line), lineRule: LineRuleType.AUTO }; }
  /** Word joins two tables that touch, so a thin line of space goes between them. */
  private thin(e: Env, h = 0.55): Paragraph { return new Paragraph({ children: [], keepNext: e.keep, spacing: { before: 0, after: 0, line: Math.max(20, tw(this.S * h)), lineRule: LineRuleType.EXACT } }); }

  blocks(list: Block[], e: Env, column = false): Child[] {
    const out: Child[] = [];
    let newPage = column;
    list.forEach((b, i) => {
      const next = list[i + 1];
      if (b.k === 'break') { newPage = true; return; }
      const tied = !!next && (['marks', 'total'].includes(next.k) || (next.k === 'p' && next.style === 'end') || b.k === 'box' && next.k === 'p');
      const made = this.block(b, { ...e, keep: e.keep || tied }, newPage);
      if (made.length) newPage = false;
      out.push(...made);
    });
    return out;
  }
  private p(o: IParagraphOptions, e: Env, newPage = false): Paragraph {
    return new Paragraph({ ...o, indent: { ...(o.indent as object), left: tw(e.left) + Number((o.indent as { left?: number })?.left ?? 0) }, keepNext: o.keepNext ?? e.keep, pageBreakBefore: newPage || undefined });
  }
  private table(rows: TableRow[], widths: number[], e: Env, borders: object = NO_BORDERS): Table {
    return new Table({ rows, layout: TableLayoutType.FIXED, width: { size: tw(widths.reduce((a, b) => a + b, 0)), type: WidthType.DXA }, columnWidths: widths.map(tw), indent: { size: tw(e.left), type: WidthType.DXA }, borders: borders as never });
  }
  /** A paragraph that only starts a new page, for a table that opens one. */
  private lead(newPage: boolean, e: Env): Child[] { return newPage ? [new Paragraph({ children: [], pageBreakBefore: true, keepNext: true, spacing: { before: 0, after: 0, line: 20, lineRule: LineRuleType.EXACT } })] : []; }

  private block(b: Block, e: Env, newPage: boolean): Child[] {
    const S = this.S * e.k;
    switch (b.k) {
      case 'p': {
        const st = b.style ?? 'body', align = b.align ?? (st === 'end' ? 'center' : 'left');
        const inset = (b.indent ?? 0) * S * 1.1;
        const base: IParagraphOptions = {
          alignment: { left: AlignmentType.LEFT, center: AlignmentType.CENTER, right: AlignmentType.RIGHT }[align], spacing: this.space(b.after ?? 1, e), keepNext: b.keep || e.keep || undefined, keepLines: b.text.reduce((n, r) => n + r.t.length, 0) < 500,
          ...(b.bullet ? { indent: { left: tw(inset + S * 1.25), hanging: tw(S * 1.0) }, tabStops: [{ type: TabStopType.LEFT, position: tw(e.left + inset + S * 1.25) }] } : inset ? { indent: { left: tw(inset) } } : {}),
        };
        if (st === 'title') return [this.p({ ...base, heading: HeadingLevel.TITLE, spacing: undefined, children: this.runs(b.text, 1, { size: Math.round(this.S * 3.5) }) }, e, newPage)];
        if (st === 'heading') return [this.p({ ...base, heading: HeadingLevel.HEADING_2, spacing: undefined, children: this.runs(b.text, 1, { size: Math.round(this.S * 2.1) }) }, e, newPage)];
        if (st === 'tag') {
          const chars = b.text.reduce((n, r) => n + r.t.length, 0), w = chars * this.S * 0.82 * 0.72 + 16;
          return [...this.lead(newPage, e), this.table([new TableRow({ children: [new TableCell({ borders: this.all(), margins: { top: 40, bottom: 40, left: 110, right: 60 }, children: [new Paragraph({ keepNext: true, spacing: { after: 0 }, children: this.runs(b.text, 1, { size: Math.round(this.S * 1.64) }) })] })] })], [w], e), this.thin({ ...e, keep: true })];
        }
        const scale = st === 'small' || st === 'note' ? 0.9 : st === 'subtitle' ? 1.2 : 1;
        return [this.p({ ...base, ...(st === 'end' ? { spacing: { before: tw(S * 1.5) } } : {}), children: [...(b.bullet ? [new TextRun({ text: b.bullet + '\t' })] : []), ...this.runs(b.text, e.k * scale)] }, e, newPage)];
      }
      case 'gap': return [new Paragraph({ children: [], keepNext: e.keep, pageBreakBefore: newPage || undefined, spacing: { before: 0, after: 0, line: Math.max(20, Math.round((b.mm * 1440) / 25.4)), lineRule: LineRuleType.EXACT } })];
      case 'break': return [];
      case 'logo': {
        if (!this.logo) return [];
        const h = Math.min(56, (170 * this.logo.h) / this.logo.w);
        return [this.p({ children: [this.image(this.logo, (h * this.logo.w) / this.logo.h, h)], spacing: { after: 120 }, keepNext: true }, e, newPage)];
      }
      case 'bar': return [this.p({
        heading: HeadingLevel.HEADING_1, keepNext: true, shading: { type: ShadingType.CLEAR, fill: '000000', color: 'auto' }, tabStops: [{ type: TabStopType.RIGHT, position: tw(e.width - 6) }], indent: { left: 120, right: 120 },
        border: { top: { style: BorderStyle.SINGLE, size: 24, color: '000000', space: 2 }, bottom: { style: BorderStyle.SINGLE, size: 24, color: '000000', space: 2 }, left: { style: BorderStyle.SINGLE, size: 24, color: '000000', space: 2 }, right: { style: BorderStyle.SINGLE, size: 24, color: '000000', space: 2 } },
        children: [new TextRun({ text: [b.left, b.title].filter(Boolean).join('   '), color: 'FFFFFF', bold: true }), ...(b.right ? [new TextRun({ text: '\t' + b.right, color: 'FFFFFF', bold: true })] : [])],
      }, e, newPage)];
      case 'box': {
        const only = b.blocks.length === 1 && b.blocks[0].k === 'p' ? b.blocks[0] : undefined;
        if (only && b.tone !== 'grey') { const edge = { ...this.edge(b.tone === 'dashed' ? BorderStyle.DASHED : BorderStyle.SINGLE), space: 5 }; return [this.p({ keepLines: true, keepNext: e.keep, border: { top: edge, bottom: edge, left: edge, right: edge }, indent: { left: 110, right: 110 }, spacing: { before: tw(S * 0.45), after: tw(S * 0.9) }, children: this.runs(only.text, e.k) }, e, newPage)]; }
        const pad = S * 0.75, kids = this.blocks(b.blocks, { ...e, width: e.width - pad * 2, left: 0, keep: e.keep || !!b.keep, inCell: true });
        return [...this.lead(newPage, e), this.table([new TableRow({ cantSplit: b.keep, children: [new TableCell({ borders: this.all(b.tone === 'dashed' ? BorderStyle.DASHED : BorderStyle.SINGLE), shading: b.tone === 'grey' ? { type: ShadingType.CLEAR, fill: this.shade, color: 'auto' } : undefined, margins: { top: tw(pad), bottom: tw(pad * 0.4), left: tw(pad), right: tw(pad) }, children: this.closed(kids) })] })], [e.width], e), this.thin(e, 0.8)];
      }
      case 'bank': {
        const words = b.words.map((x) => x.replace(/ /g, x.length < 44 ? '\u00a0' : ' ')), edge = { ...this.edge(), space: 5 };
        return [this.p({ keepNext: true, keepLines: true, alignment: AlignmentType.CENTER, border: { top: edge, bottom: edge, left: edge, right: edge }, indent: { left: 110, right: 110 }, spacing: { before: tw(S * 0.45), after: tw(S * 1.15), line: Math.round(290 * this.look.line) }, children: words.flatMap((w, i) => [...(i ? [new TextRun({ text: '\u00a0\u00a0 |\u00a0\u00a0 ', color: this.grey })] : []), new TextRun({ text: w, bold: true })]) }, e, newPage)];
      }
      case 'lines': {
        const lh = Math.max(22.7, this.S * 1.95) * this.look.answer, inset = b.label ? S * 1.5 : 0, right = tw(e.left + e.width), mw = b.marks ? tw(S * (b.marks > 9 ? 2.6 : 2.1)) : 0, leader = this.look.lines === 'solid' ? LeaderType.UNDERSCORE : LeaderType.DOT;
        // Word sets the page breaks itself, so a long answer leaves it a little room to spare.
        const count = b.auto && b.n >= 12 ? b.n - Math.round(b.n / 8) : b.n;
        return Array.from({ length: count }, (_, i) => {
          const last = i === count - 1, mark = last && b.marks;
          return this.p({
            style: 'AnswerLine', keepNext: e.keep || (last ? undefined : b.n <= 6 || i < 3 || i > count - 5) || (last && b.more) || undefined,
            spacing: { before: 0, after: last && !b.more ? tw(S * 0.7) : 0, line: tw(lh), lineRule: LineRuleType.EXACT },
            tabStops: [...(b.label ? [{ type: TabStopType.LEFT, position: tw(e.left + inset) }] : []), { type: TabStopType.RIGHT, position: right - (mark ? mw : 0), leader }, ...(mark ? [{ type: TabStopType.RIGHT, position: right }] : [])],
            // The tiny space gives the line some text: without any, LibreOffice ignores its height.
            children: [...(b.label ? [new TextRun({ text: (i === 0 ? b.label : '') + '\t' })] : []), new TextRun({ text: '\u00a0', size: 2 }), new TextRun({ text: '\t' }), ...(mark ? [new TextRun({ text: `\t[${b.marks}]`, bold: true })] : [])],
          }, e, newPage && i === 0);
        });
      }
      case 'marks': return [this.p({ style: 'Marks', alignment: AlignmentType.RIGHT, spacing: this.space(1.1, e), children: [new TextRun({ text: b.text, bold: true })] }, e, newPage)];
      case 'total': {
        const edge = { ...this.edge(b.left ? BorderStyle.DASHED : BorderStyle.SINGLE), space: 5 }, w = b.text.length * S * 0.6 + S * 1.2;
        return [this.p({
          spacing: { before: tw(S * (b.left ? 1.1 : 0.7)), after: tw(S * 1.3) }, border: { top: edge, bottom: edge, left: edge, right: edge }, indent: b.left ? { left: 100, right: 100 } : { left: tw(e.width - w), right: 100 },
          alignment: b.left ? AlignmentType.LEFT : AlignmentType.CENTER, tabStops: b.left ? [{ type: TabStopType.RIGHT, position: tw(e.left + e.width - 5) }] : undefined,
          children: [new TextRun({ text: b.left ? `${b.left}\t${b.text}` : b.text, bold: true })],
        }, e, newPage)];
      }
      case 'space': {
        if (b.frame === 'none') return [];
        const h = Math.min(b.mm * this.look.answer, 205);
        if (b.frame === 'grid') return [...this.lead(newPage, e), this.grid(e, h), this.thin(e)];
        return [...this.lead(newPage, e), this.table([new TableRow({ cantSplit: true, height: { value: convertMillimetersToTwip(h), rule: HeightRule.ATLEAST }, children: [new TableCell({ borders: this.all(), margins: { top: 60, bottom: 60, left: 100, right: 100 }, children: [new Paragraph({ keepNext: true, children: b.label ? [new TextRun({ text: b.label, color: this.grey, size: Math.round(this.S * 1.72) })] : [] })] })] })], [e.width], e), this.thin(e)];
      }
      case 'options': {
        const letter = S * 2, box = S * 2.4, longest = Math.max(...b.items.map((x) => x.text.reduce((n, r) => n + r.t.length, 0))), text = Math.min(e.width - letter - box, Math.max(e.width * 0.6 - letter, longest * S * 0.56));
        const rows = b.items.map((it, i) => new TableRow({ cantSplit: true, children: [
          this.bare(new Paragraph({ keepNext: true, spacing: { after: 40, before: 40 }, children: [new TextRun({ text: it.letter, bold: true })] }), letter),
          this.bare(new Paragraph({ keepNext: true, spacing: { after: 40, before: 40 }, children: this.runs(it.text) }), text),
          this.bare(new Paragraph({ keepNext: i < b.items.length - 1 || e.keep, spacing: { after: 0, line: tw(S * 1.55), lineRule: LineRuleType.EXACT }, alignment: AlignmentType.CENTER, children: [new TextRun({ text: it.on ? '☑' : '☐', font: 'Segoe UI Symbol', size: Math.round(S * 3) })] }), box),
        ] }));
        return [...this.lead(newPage, e), this.table(rows, [letter, text, box], e), this.thin(e, 0.3)];
      }
      case 'code': {
        const rows = b.text.replace(/\t/g, '    ').split('\n');
        return [...this.lead(newPage, e), this.table([new TableRow({ cantSplit: rows.length < 25, children: [new TableCell({ borders: this.all(), shading: this.look.contrast ? undefined : { type: ShadingType.CLEAR, fill: 'F4F4F4', color: 'auto' }, margins: { top: tw(S * 0.45), bottom: tw(S * 0.45), left: 120, right: 100 }, children: rows.map((r, i) => new Paragraph({ style: 'Code', keepNext: true, children: [...(b.numbers ? [new TextRun({ text: String(i + 1).padStart(2) + '  ', color: this.grey })] : []), new TextRun({ text: r })] })) })] })], [e.width], e), this.thin(e, 0.75)];
      }
      case 'figure': return this.figure(b, e, newPage);
      case 'row': return this.gallery(b, e, newPage);
      case 'table': return this.grid2(b, e, newPage);
      case 'item': return this.item(b, e, newPage);
    }
  }
  closed(kids: Child[]): Child[] { return kids.length && kids[kids.length - 1] instanceof Table ? [...kids, new Paragraph({ children: [], spacing: { before: 0, after: 0, line: 20, lineRule: LineRuleType.EXACT } })] : kids.length ? kids : [new Paragraph('')]; }
  private bare(child: Paragraph | Paragraph[], w: number): TableCell { return new TableCell({ borders: NO_BORDERS as never, width: { size: tw(w), type: WidthType.DXA }, margins: { top: 0, bottom: 0, left: 0, right: 40 }, verticalAlign: VerticalAlign.CENTER, children: Array.isArray(child) ? child : [child] }); }
  private image(p: Picture, w: number, h: number): ImageRun {
    return new ImageRun({ type: 'png', data: p.png, transformation: { width: Math.round((w * 96) / 72), height: Math.round((h * 96) / 72) }, altText: { title: p.caption ?? 'Diagram', description: p.alt, name: p.caption ?? 'Diagram' } });
  }
  private figure(b: Extract<Block, { k: 'figure' }>, e: Env, newPage: boolean): Child[] {
    let list = this.pics.get(b.key) ?? [];
    if (b.only !== undefined) list = list.slice(b.only, b.only + 1);
    if (!list.length) return [this.p({ children: [new TextRun({ text: 'The diagram for this question could not be loaded.', italics: true })] }, e, newPage)];
    const MM = 72 / 25.4, big = this.look.figure * (b.scale ?? 1), gap = this.S * 1.2, out: Child[] = [];
    const cap = (p: Picture) => (p.h > p.w * 1.1 ? 112 : p.h > p.w * 0.85 ? 100 : 88) * MM * big;
    const words = (t: string | undefined, keep: boolean) => (t ? [new Paragraph({ style: 'Caption', alignment: AlignmentType.CENTER, keepNext: keep, spacing: { before: 60, after: tw(this.S * 0.8) }, children: [new TextRun({ text: t, bold: true })] })] : []);
    for (let i = 0; i < list.length; i++) {
      const p = list[i], q = list[i + 1], last = i >= list.length - (q ? 2 : 1), first = newPage && !out.length;
      if (q) {
        const h = Math.min(cap(p), cap(q), (e.width - gap) / (p.w / p.h + q.w / q.h));
        if (h > 58 * MM) {
          const ws = [p, q].map((x) => (h * x.w) / x.h), side = (e.width - ws[0] - ws[1]) / 2;
          out.push(...this.lead(first, e), this.table([new TableRow({ cantSplit: true, children: [p, q].map((x, n) => this.bare([new Paragraph({ alignment: AlignmentType.CENTER, keepNext: !e.loose, spacing: { after: 0 }, children: [this.image(x, ws[n] - 2, h)] }), ...words(x.caption, !e.loose && (!last || !!b.keep))], ws[n] + side)) })], ws.map((w) => w + side), e));
          i++; continue;
        }
      }
      const h = Math.min(cap(p), (Math.min(e.width, 168 * MM) * p.h) / p.w, 560);
      out.push(this.p({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 60, after: p.caption ?? b.auto ? 0 : tw(this.S * 0.8) }, children: [this.image(p, (h * p.w) / p.h, h)] }, e, first));
      const c = p.caption ?? (list.length === 1 ? b.auto : undefined);
      if (c) out.push(this.p({ style: 'Caption', alignment: AlignmentType.CENTER, keepNext: !e.loose && (!last || b.keep || e.keep), spacing: { before: 60, after: tw(this.S * 0.8) }, children: [new TextRun({ text: c, bold: true })] }, e));
    }
    return out;
  }
  private gallery(b: Extract<Block, { k: 'row' }>, e: Env, newPage: boolean): Child[] {
    const big = this.look.figure > 1.1 || this.S > 14, per = big || b.figures.length === 4 || b.figures.length < 3 ? Math.min(2, b.figures.length) : 3, cw = e.width / per, rows: TableRow[] = [];
    for (let i = 0; i < b.figures.length; i += per) rows.push(new TableRow({ cantSplit: true, children: b.figures.slice(i, i + per).map((f) => {
      const p = this.pics.get(f.key)?.[0], w = cw - 10, h = p ? Math.min((w * p.h) / p.w, 227) : 0;
      return this.bare([...(p ? [new Paragraph({ keepNext: true, alignment: AlignmentType.CENTER, spacing: { after: 80 }, children: [this.image(p, (h * p.w) / p.h, h)] })] : []),
        new Paragraph({ keepNext: true, spacing: { before: 100, after: 160 }, tabStops: [{ type: TabStopType.RIGHT, position: tw(cw - 12), leader: this.look.lines === 'solid' ? LeaderType.UNDERSCORE : LeaderType.DOT }], children: [new TextRun({ text: f.label + '  ' + (f.words ?? ''), bold: true }), ...(f.answer && !f.words ? [new TextRun({ text: '\t' })] : [])] })], cw);
    }) }));
    return [...this.lead(newPage, e), this.table(rows, Array(per).fill(cw), e), this.thin(e, 0.4)];
  }
  /** Squared paper, as a real table so its size can be changed. */
  private grid(e: Env, mm: number): Table {
    const step = 14.17, cols = Math.min(40, Math.floor(e.width / step)), rows = Math.round(mm / 5), light = { style: BorderStyle.SINGLE, size: 2, color: 'B8B8B8' }, edges = { top: light, bottom: light, left: light, right: light };
    return this.table(Array.from({ length: rows }, () => new TableRow({ cantSplit: true, height: { value: tw(step), rule: HeightRule.EXACT }, children: Array.from({ length: cols }, () => new TableCell({ borders: edges, margins: { top: 0, bottom: 0, left: 0, right: 0 }, children: [new Paragraph({ keepNext: true, spacing: { after: 0, line: 200, lineRule: LineRuleType.EXACT }, children: [] })] })) })), Array(cols).fill(step), e);
  }
  private grid2(b: Extract<Block, { k: 'table' }>, e: Env, newPage: boolean): Child[] {
    const k = e.k * (b.size ?? 1), S = this.S * k, padX = Math.min(5.5, S * 0.5), empty = Math.max(1, this.S / 12) * this.look.answer;
    // Capital and bold letters are wider, so allow for them when keeping words whole.
    const least = b.widths.map(() => 0);
    for (const r of [...(b.head ?? []), ...b.rows]) { let i = 0; for (const c of r) { if (!c.span || c.span === 1) for (const t of c.blocks ? c.blocks.flatMap((x) => (x.k === 'p' ? [x.text] : [])) : [c.text ?? []]) for (const x of t) for (const w of x.t.split(/[\s-]+/)) if (w && w.length < 26) least[i] = Math.max(least[i], [...w].reduce((n, ch) => n + (/[ijlt.,:;'I|]/.test(ch) ? 0.31 : /[mwMW]/.test(ch) ? 0.89 : /[A-Z]/.test(ch) ? 0.72 : 0.58), 0) * S + padX * 2 + 3); i += c.span ?? 1; } }
    const ws = fitWidths(b.widths, least, e.width), long = !!b.split && b.rows.some((r) => r.some((c) => c.blocks));
    const cell = (c: Cell, i: number, keep: boolean): TableCell => {
      const w = ws.slice(i, i + (c.span ?? 1)).reduce((a, z) => a + z, 0), align = { left: AlignmentType.LEFT, center: AlignmentType.CENTER, right: AlignmentType.RIGHT }[c.align ?? 'left'];
      const kids = c.blocks ? this.closed(this.blocks(c.blocks, { width: w - padX * 2, left: 0, k, keep: keep && !long, inCell: true })) : [new Paragraph({ alignment: align, keepNext: keep || undefined, spacing: { before: 0, after: 0, line: Math.round(240 * this.look.line), lineRule: LineRuleType.AUTO }, children: this.runs(c.text ?? [], k) })];
      const tall = (b.min ?? 0) * empty > 14;
      return new TableCell({ children: kids, columnSpan: c.span, width: { size: tw(w), type: WidthType.DXA }, borders: (c.plain ? NO_BORDERS : this.all()) as never, shading: c.head || c.shade ? { type: ShadingType.CLEAR, fill: this.shade, color: 'auto' } : undefined, verticalAlign: !b.mid && (c.blocks || tall || long) ? VerticalAlign.TOP : VerticalAlign.CENTER, margins: { top: tw(S * 0.36), bottom: tw(S * 0.36), left: tw(padX), right: tw(padX) } });
    };
    const row = (r: Cell[], head: boolean, keep: boolean) => { let i = 0; return new TableRow({ tableHeader: head || undefined, cantSplit: head || !long || r.every((c) => sizeOf(c) < 900), height: !head && b.min ? { value: convertMillimetersToTwip(b.min * empty), rule: HeightRule.ATLEAST } : undefined, children: r.map((c) => { const x = cell(c, i, keep); i += c.span ?? 1; return x; }) }); };
    const n = b.rows.length;
    return [...this.lead(newPage, e), this.table([...(b.head ?? []).map((r) => row(r, true, true)), ...b.rows.map((r, i) => row(r, false, i < n - 1 ? !b.split : e.keep || !!b.keep))], ws, e), this.thin(e, 0.85)];
  }
  private item(b: Extract<Block, { k: 'item' }>, e: Env, newPage: boolean): Child[] {
    const S = this.S, numW = S * 2.1, partW = this.doc.parts ? S * 2.1 : 0, subW = b.sub ? S * 1.9 : 0, inset = numW + partW + subW;
    const whole = !!b.whole && !(b.id && this.tall.has(b.id)), inner: Env = { ...e, left: e.left + inset, width: e.width - inset, keep: false, loose: !whole };
    const [first, ...rest] = b.body, tabs = [numW, numW + partW, inset].filter((x, i, l) => x > 0 && l.indexOf(x) === i).map((x) => ({ type: TabStopType.LEFT, position: tw(e.left + x) }));
    const label = [b.num ?? '', ...(this.doc.parts ? [b.part ?? ''] : []), ...(b.sub ? [b.sub] : [])];
    const lead = new TextRun({ text: label.join('\t') + '\t', bold: true }), out: Child[] = [];
    let body = rest;
    const hang = (children: TextRun[], after: number) => new Paragraph({ style: 'Question', keepNext: true, keepLines: true, pageBreakBefore: newPage || undefined, spacing: { ...this.space(after, e), before: tw(S * 0.45) }, indent: { left: tw(e.left + inset), hanging: tw(inset) }, tabStops: tabs, children });
    if (first?.k === 'p' && !first.bullet) out.push(hang([lead, ...this.runs(first.text)], first.after ?? 1));
    else if (label.some(Boolean)) { out.push(hang([lead], 0)); body = b.body; }
    else body = b.body;
    const made: Child[] = [];
    body.forEach((x, i) => {
      const next = body[i + 1];
      const tied = !next ? e.keep || !!b.tie : (whole || ['marks', 'total'].includes(next.k) || x.k === 'box' || x.k === 'p' || x.k === 'bank');
      made.push(...this.block(x, { ...inner, keep: tied }, newPage && !out.length && !made.length));
    });
    return [...out, ...made];
  }
  header(width: number): Header {
    const h = this.doc.header;
    return new Header({ children: [new Paragraph({ spacing: { after: 0 }, tabStops: [{ type: TabStopType.RIGHT, position: tw(width) }], children: h ? [new TextRun({ text: `${h.left}\t${h.right}`, size: Math.min(20, Math.round(this.S * 1.56)), color: this.grey })] : [] })] });
  }
  footer(width: number): Footer {
    const f = this.doc.footer, size = Math.min(20, Math.round(this.S * 1.56));
    return new Footer({ children: [new Paragraph({
      spacing: { before: 0, after: 0 }, border: f ? { top: { style: BorderStyle.SINGLE, size: 4, color: this.grey, space: 4 } } : undefined, tabStops: [{ type: TabStopType.RIGHT, position: tw(width) }],
      children: f ? [new TextRun({ text: f.left + '\t', size, color: this.grey }), ...(f.numbers ? [new TextRun({ children: ['Page ', PageNumber.CURRENT, ' of ', PageNumber.TOTAL_PAGES], size, color: this.grey })] : [])] : [],
    })] });
  }
}
