// Finds the questions already on a slide, with the answers a click reveals, so
// a teacher can turn them into an activity without typing them again. It uses
// plain rules about wording and position. The teacher checks every one.
import { emptyDraft, type Draft } from '../model';
import { bounds, objText, textOf, type Box, type Canvas, type Obj, type TableObj } from './doc';

export type Found = { draft: Draft; /** The click that shows its answer. */ st?: number; /** Why it may need a closer look. */ check: string };
type Piece = { text: string; box: Box; st: number; size: number };

const ORDER = /^(identify|explain|state|describe|name|list|give|complete|write|calculate|define|convert|find|draw|label|compare|discuss|evaluate|outline|suggest|show|match|circle|tick|fill|add|sort|spot|predict|work out|decide|choose|underline|correct|create|design|which|what|why|how|who|when|where|is|are|does|do|can|could|would|should|true or false)\b/i;
const NUMBER = /^\s*(?:q(?:uestion)?\s*)?(\d{1,2})\s*[.):]\s+/i;
const OPTION = /^\s*\(?([A-F])[.):]\s+(.+)$/;
const LEAD = /^(whiteboards?|on your whiteboards?|do now|challenge|ext(ension)?|activity \d+)\s*[:.]\s*/i;
export const isQuestion = (s: string) => { const t = s.replace(NUMBER, '').replace(LEAD, '').trim(); return t.length > 5 && t.length < 600 && (/\?\s*$/.test(t) || /\?/.test(t) || (ORDER.test(t) && t.split(/\s+/).length > 2)); };
const tidyText = (s: string) => s.replace(/\s+/g, ' ').trim();
const near = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** A first guess at the kind of question from its answer. */
export function draftFor(prompt: string, answer = '', options: string[] = []): Draft {
  const q = tidyText(prompt.replace(NUMBER, '').replace(LEAD, ''));
  const a = tidyText(answer);
  if (options.length > 1) {
    const right = options.findIndex((o, i) => near(o, a) || near('ABCDEF'[i], a.replace(/[^A-F]/gi, '').slice(0, 1)) && a.length < 4);
    return { ...emptyDraft('choice'), prompt: q, options: [...options, '', '', '', ''].slice(0, Math.max(4, options.length)), right: [Math.max(0, right)] };
  }
  const tf = /^(true|false)\b[:.,]?\s*(.*)$/i.exec(a);
  if (/true or false/i.test(q) && (tf || !a)) return { ...emptyDraft('truefalse'), prompt: q.replace(/^true or false\??\s*:?\s*/i, 'True or false? '), right: [tf && /false/i.test(tf[1]) ? 1 : 0], why: tf?.[2] ?? '' };
  // Short answers mark themselves. Anything a pupil could word many ways is written.
  if (a && a.split(' ').length <= 3 && !/^(explain|describe|discuss|why|how (?!many|much))/i.test(q)) return { ...emptyDraft('short'), prompt: q, accept: a.replace(/\s*\(.*?\)\s*$/, '').split(/\s*\/\s*/).join(' / ') };
  return { ...emptyDraft('written'), prompt: q, model: a, points: a, marks: /^(explain|describe|discuss|compare|evaluate)/i.test(q) ? 2 : 1 };
}
const check = (d: Draft, answer: string) => (!answer ? 'No answer was found on the slide. Add one.' : d.type === 'written' ? 'You mark this one, with the model answer beside it.' : d.type === 'short' ? 'Marked automatically. Add other answers you would accept.' : '');

/** From lines of text: a Word file, a PDF page or a slide kept as a picture. */
export function fromLines(lines: string[]): Found[] {
  const out: Found[] = [];
  const list = lines.map((l) => l.replace(/\t+/g, '  ').trim()).filter(Boolean);
  for (let i = 0; i < list.length; i++) {
    let q = list[i];
    if (!isQuestion(q) || OPTION.test(q)) continue;
    // A long question can run over several lines.
    while (!/[?.]\s*$/.test(q) && list[i + 1] && !NUMBER.test(list[i + 1]) && !OPTION.test(list[i + 1]) && !/^answers?\s*:/i.test(list[i + 1]) && !isQuestion(list[i + 1]) && q.length < 300) q += ' ' + list[++i];
    const options: string[] = [];
    while (list[i + 1] && OPTION.test(list[i + 1])) options.push(OPTION.exec(list[++i])![2].trim());
    const said = /^(?:model\s+)?answers?\s*:\s*(.*)$/i.exec(list[i + 1] ?? '');
    if (said) i += 1;
    const d = draftFor(q, said?.[1] ?? '', options);
    out.push({ draft: d, check: check(d, said?.[1] ?? '') });
  }
  return out;
}

const mid = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
const within = (p: { x: number; y: number }, b: Box) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
function cellsOf(t: TableObj): { r: number; c: number; box: Box; text: string; st: number }[] {
  const x = t.cols.reduce((a, w) => [...a, a[a.length - 1] + w], [t.x]), y = t.rows.reduce((a, h) => [...a, a[a.length - 1] + h], [t.y]);
  return t.cells.flatMap((row, r) => row.flatMap((cell, c) => (cell.off ? [] : [{ r, c, text: tidyText(textOf(cell.p)), st: cell.st ?? 0, box: { x: x[c], y: y[r], w: x[c + (cell.cs ?? 1)] - x[c], h: y[r + (cell.rs ?? 1)] - y[r] } }])));
}

export function fromCanvas(c: Canvas): Found[] {
  const found: (Found & { box: Box })[] = [];
  const texts = c.o.filter((o): o is Obj & { k: 'shape' } => o.k === 'shape' && !!objText(o).trim() && o.role !== 'footer');
  const waiting = texts.filter((o) => o.st).map((o): Piece => ({ text: tidyText(objText(o)), box: bounds(o), st: o.st!, size: 0 }));
  const used = new Set<Piece>();

  // Tables: answers sit on top of cells, or in cells that appear on a click.
  for (const t of c.o.filter((o): o is TableObj => o.k === 'table')) {
    const cells = cellsOf(t);
    const hidden = new Map<string, { text: string; st: number; piece?: Piece }>();
    for (const cell of cells) {
      const cover = waiting.find((w) => !used.has(w) && within(mid(w.box), cell.box));
      if (cover && !cell.text) hidden.set(`${cell.r},${cell.c}`, { text: cover.text, st: cover.st, piece: cover });
      else if (cell.st && cell.text) hidden.set(`${cell.r},${cell.c}`, { text: cell.text, st: cell.st });
    }
    if (!hidden.size) continue;
    hidden.forEach((h) => h.piece && used.add(h.piece));
    const byRow = t.cells.map((_, r) => cells.filter((x) => x.r === r));
    const asks = byRow.map((row) => row.find((x) => x.text && isQuestion(x.text)));
    if (asks.filter(Boolean).length > 1) {
      byRow.forEach((row, r) => {
        const q = asks[r], a = row.map((x) => hidden.get(`${r},${x.c}`)).find(Boolean);
        if (!q || !a) return;
        const d = draftFor(q.text, a.text);
        found.push({ draft: d, st: a.st, check: check(d, a.text), box: q.box });
      });
      continue;
    }
    // Otherwise the whole table is one "complete the table" question.
    const above = texts.filter((o) => !o.st && isQuestion(objText(o)) && o.y < t.y + 10 && o.x < t.x + t.w && o.x + o.w > t.x).sort((a, b) => b.y - a.y)[0]
      ?? texts.find((o) => !o.st && /\b(write|complete|identify|label)\b/i.test(objText(o)));
    const heads = byRow[0].map((x) => x.text);
    const first = heads.every(Boolean) ? 1 : 0;
    const d: Draft = {
      ...emptyDraft('table'), prompt: above ? tidyText(objText(above).replace(NUMBER, '')) : 'Complete the table.',
      columns: t.cols.map((_, i) => (first ? heads[i] : '') || `Column ${i + 1}`),
      rows: byRow.slice(first).map((row) => t.cols.map((_, i) => { const x = row.find((y) => y.c === i); const h = x && hidden.get(`${x.r},${x.c}`); return h ? '=' + h.text : x?.text ?? ''; })), marks: hidden.size,
    };
    found.push({ draft: d, st: Math.min(...[...hidden.values()].map((h) => h.st)), check: 'Marked automatically. Pupils choose from the answers on the slide.', box: { x: t.x, y: above?.y ?? t.y, w: t.w, h: t.h } });
    if (above) texts.splice(texts.indexOf(above), 1);
  }

  // Questions in text boxes. Several can share one box.
  const asks: { text: string; box: Box; options: string[]; own?: { text: string; st: number } }[] = [];
  for (const o of texts.filter((x) => !x.st && x.role !== 'title')) {
    const lines = o.p!.map((p) => ({ text: tidyText(p.r.map((r) => r.t).join('')), st: p.st ?? 0 })).filter((l) => l.text);
    const plain = lines.filter((l) => !l.st);
    const whole = plain.map((l) => l.text).join(' ');
    const each = plain.filter((l) => isQuestion(l.text));
    const step = o.h / Math.max(1, lines.length);
    if (each.length > 1 || lines.some((l) => l.st)) {
      each.forEach((l) => { const i = lines.indexOf(l); const a = lines.slice(i + 1).find((x) => x.st); asks.push({ text: l.text, options: [], own: a, box: { x: o.x, y: o.y + i * step, w: o.w, h: step } }); });
      continue;
    }
    if (!isQuestion(whole)) continue;
    const options = plain.flatMap((l) => (OPTION.exec(l.text) ? [OPTION.exec(l.text)![2]] : []));
    asks.push({ text: options.length > 1 ? plain.filter((l) => !OPTION.test(l.text)).map((l) => l.text).join(' ') : whole, options, box: bounds(o) });
  }
  // Each answer goes to the nearest question it sits below or beside.
  const pairs = asks.flatMap((q, i) => waiting.filter((w) => !used.has(w)).map((w) => {
    const right = Math.max(0, w.box.x - (q.box.x + q.box.w)), down = Math.max(0, w.box.y - (q.box.y + q.box.h));
    const before = w.box.y + w.box.h < q.box.y || w.box.x + w.box.w < q.box.x;
    return { i, w, d: before ? Infinity : right * 1.5 + down + Math.abs(mid(w.box).x - mid(q.box).x) * 0.05 };
  })).filter((p) => p.d < 260).sort((a, b) => a.d - b.d);
  const taken = new Map<number, Piece[]>();
  for (const p of pairs) if (!used.has(p.w) && !taken.has(p.i)) { taken.set(p.i, [p.w]); used.add(p.w); }
  // A second reveal beside a question adds to its answer.
  for (const p of pairs) if (!used.has(p.w) && p.d < 160) { taken.get(p.i)?.push(p.w); used.add(p.w); }
  asks.forEach((q, i) => {
    const list = q.own ? [{ text: q.own.text, st: q.own.st }] : (taken.get(i) ?? []).sort((a, b) => a.st - b.st);
    const a = list.map((x) => x.text).join(' ');
    const d = draftFor(q.text, a, q.options);
    found.push({ draft: d, st: list[0]?.st, check: check(d, a), box: q.box });
  });
  // Reading order: down each column, unless the numbers on the slide say otherwise.
  return found.sort((a, b) => (a.st ?? 99) - (b.st ?? 99) || a.box.y - b.box.y || a.box.x - b.box.x).map(({ box: _, ...f }) => f);
}
