// Each question type as it looks on paper. Student papers are built from
// `studentItem`, which has the answers taken out first, so an answer cannot
// reach a student document by accident: there is nothing there to print.
// The revision booklet uses the same layouts with the answers filled in.
import { itemToRow, rowToItem } from '../examprep/content/map';
import { shuffle } from '../examprep/support';
import type { Context, Item } from '../examprep/types';
import { mindMap, startingMap } from './art';
import { run, T, type Block, type Cell, type Run, type Text } from './doc';
import type { Entry, PrintTask } from './source';
import { forPaper, linesFor, NUMBER, proper, rich, tickTable, wording } from './words';

export type AskOptions = { command: boolean; showMarks: boolean; answers: boolean; space: boolean; only?: 'answers' };

/** What the layout needs that is stored with the answers: a word bank, or an unfinished mind map. */
type Given = { bank?: string[]; map?: { root: string; mains: { label: string; subs: string[] }[]; mode: string; subs: number }; tokens?: string[] };
export function given(i: Item): Given {
  if (i.kind === 'short') return { bank: i.bank && sorted(i.bank) };
  if (i.kind !== 'hierarchy') return {};
  const every = [...i.mains.map((m) => m.label), ...i.mains.flatMap((m) => m.subs)];
  if (i.mode === 'repair') return { map: { root: i.root, mode: i.mode, subs: 0, mains: startingMap(i) }, tokens: undefined };
  const blank = i.mains.map((m) => ({ label: i.mode === 'attach' ? m.label : '', subs: m.subs.map(() => '') }));
  return { map: { root: i.mode === 'attach' ? i.root : '', mode: i.mode, subs: 0, mains: blank }, tokens: sorted(i.mode === 'attach' ? i.mains.flatMap((m) => m.subs) : [i.root, ...every]) };
}
/** The question without its key, model answer, mark points, hints or notes. */
export function studentItem(i: Item): Item {
  const row = itemToRow(i);
  const content = { ...row.content };
  const { model: _m, improve: _i, others: _o, provenance: _p, ...open } = row;
  void [_m, _i, _o, _p];
  return rowToItem({ ...open, content, answer: {}, accepted: [], points: [], misconceptions: [], tags: [], hints: [], source: '', extras: undefined });
}
export const sorted = (l: string[]) => [...l].sort((a, b) => a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' }));
/** Reasons to choose from are lettered. The mark scheme uses the same letters. */
export const lettered = (id: string, list: string[]) => { const l = shuffle(list, id + ':paper'); return l.map((t, i) => ({ letter: String.fromCharCode(65 + i), t })); };
/** The right-hand column of a matching question, never in the order of the answers. */
export function rightOrder(id: string, i: Extract<Item, { kind: 'match' }>): number[] {
  const n = i.right.map((_, k) => k);
  for (let s = 0; s < 6; s++) { const o = shuffle(n, id + ':link' + s); if (o.filter((x, k) => x === k).length <= Math.max(1, n.length / 3) || n.length < 3) return o; }
  return [...n.slice(1), 0];
}

const yes = (t: string): Run => run(t, { b: true });
export const cell = (t: string, o: Partial<Cell> = {}): Cell => ({ text: rich(t), ...o });
export const head = (t: string, o: Partial<Cell> = {}): Cell => ({ text: T(t, { b: true }), head: true, ...o });
const p = (t: string | Text, o: Partial<Extract<Block, { k: 'p' }>> = {}): Block => ({ k: 'p', text: typeof t === 'string' ? rich(t) : t, ...o });
const TICK = '✓';

/** A scenario in a grey box, with who and what it is about. */
export function scenarioBox(c: Context, title = true): Block {
  return { k: 'box', tone: 'grey', keep: true, blocks: [
    ...(title && c.title ? [p(T(c.title, { b: true }), { keep: true })] : []),
    ...c.paragraphs.map((t) => p(t)),
    ...(c.facts ?? []).map(([a, b]) => p([yes(a + ': '), ...rich(b)], { after: 0.35 })),
  ] };
}

/** The model answer in plain words: the bank marks scoring phrases with [[phrase|label]]. */
export const plainModel = (m: string) => m.replace(/\[\[([^\]|]+)\|[^\]]+\]\]/g, '$1').trim();
export const testValue = (c: { check: string; min: number; max: number }) =>
  c.check === 'valid' ? `Any whole number from ${c.min} to ${c.max}, e.g. ${Math.round((c.min + c.max) / 2)}`
    : c.check === 'boundary' ? `${c.min} or ${c.max}` : `Any value outside ${c.min} to ${c.max}, or one that is not a whole number, e.g. ${c.max + 1}`;

/** Lines and boxes for one answer, following the teacher's choice when there is one. */
function space(marks: number, usual: number, t: PrintTask | undefined, show: number | undefined, o: AskOptions): Block[] {
  if (!o.space) return show ? [{ k: 'marks', text: `[${show}]` }] : [];
  const kind = t?.space ?? 'auto', extra = t?.extra ?? 0, end: Block[] = show ? [{ k: 'marks', text: `[${show}]` }] : [];
  const mm = t?.mm ?? Math.max(25, marks * 14);
  if (kind === 'none') return end;
  if (kind === 'box' || kind === 'drawing') return [{ k: 'space', mm: kind === 'drawing' ? t?.mm ?? 90 : mm, frame: 'box' }, ...end];
  if (kind === 'working') return [{ k: 'space', mm, frame: 'box', label: 'Working' }, { k: 'lines', n: 1, label: 'Answer', marks: show }];
  if (kind === 'grid') return [{ k: 'space', mm: t?.mm ?? 80, frame: 'grid' }, ...end];
  if (kind === 'code') return [codeBox(t?.lines ?? Math.max(6, marks * 2 + 2) + extra), ...end];
  return [{ k: 'lines', n: Math.max(1, (t?.lines ?? usual) + extra), auto: t?.lines === undefined && !extra, marks: show }];
}
export const codeBox = (n: number): Block => ({ k: 'table', widths: [0.07, 0.93], min: 8, split: n > 12, rows: Array.from({ length: n }, (_, i) => [{ text: T(String(i + 1), { m: true, c: 'grey' }), align: 'center', shade: true }, { text: T('') }]) });

/** Widths that suit what is in each column. */
function widths(columns: string[], rows: { text: string; blank: number }[][]): number[] {
  const want = columns.map((c, i) => {
    const longest = Math.max(...rows.map((r) => (r[i] ? Math.max(r[i].text.length, r[i].blank) : 0)), ...c.split(' ').map((w) => w.length + 2));
    return Math.min(46, Math.max(10, longest));
  });
  const sum = want.reduce((a, b) => a + b, 0), full = Math.min(1, Math.max(0.5, sum / 62));
  return want.map((w) => (w / sum) * full);
}

export function askItem(e: Entry, full: Item, o: AskOptions): Block[] {
  const i = o.answers ? full : studentItem(full);
  const show = o.showMarks ? e.marks : undefined;
  const end: Block[] = show ? [{ k: 'marks', text: `[${show}]` }] : [];
  const g = given(full), t = e.print;
  const stem = wording(forPaper(i.prompt, i), { command: o.command, numbers: i.prompt.split('\n').length > 5 });
  const bank = (w?: string[]): Block[] => (w?.length ? [{ k: 'bank', words: w }] : []);
  const figure = (key: string, svg?: string, alt?: string): Block => ({ k: 'figure', key, svg, alt, keep: true });
  const art: Block[] = [
    ...(i.figure && i.kind !== 'label' ? [figure(i.figure)] : []),
    ...(i.images ?? []).map((x): Block => ({ k: 'figure', key: 'img:' + x.src, src: x.src, alt: x.alt, keep: true })),
  ];
  const model = (text: string): Block => ({ k: 'box', tone: 'grey', blocks: [p(T('Model answer', { b: true }), { keep: true }), ...text.split(/\n+/).map((x) => p(x))] });
  const out: Block[] = [];
  const say = (...b: Block[]) => out.push(...b);
  const has = (w: RegExp) => w.test(i.prompt);

  switch (i.kind) {
    case 'choice':
    case 'multi': {
      const many = i.kind === 'multi' ? i.answers.length : 1;
      if (!has(/tick|select (one|two|three|four)/i)) appendTo(stem, `Tick (${TICK}) ${NUMBER[many]} box${many > 1 ? 'es' : ''}.`);
      const right = o.answers ? (i.kind === 'multi' ? i.answers : [i.answer]) : [];
      say({ k: 'options', items: i.options.map((x, n) => ({ letter: String.fromCharCode(65 + n), text: rich(x), on: right.includes(n) })) }, ...end);
      break;
    }
    case 'match': {
      if (!has(/draw a line/i)) appendTo(stem, 'Draw a line to link each pair.');
      if (i.many && !has(/more than once|more than one/i)) appendTo(stem, 'An answer can be used more than once.');
      const order = rightOrder(e.id, i), rows: Cell[][] = [];
      const dot = (): Cell => ({ text: T('●', { c: 'grey' }), plain: true, align: 'center' }), none = (): Cell => ({ text: T(''), plain: true });
      for (let n = 0; n < Math.max(i.left.length, i.right.length); n++) {
        const l = i.left[n], r = order[n] === undefined ? undefined : i.right[order[n]];
        const link = o.answers && l !== undefined ? T('→ ' + 'ABCDEFGHIJKL'[order.indexOf(i.pairs[n])], { b: true }) : T('');
        rows.push([l === undefined ? none() : cell(l), l === undefined ? none() : dot(), { text: link, plain: true, align: 'center' }, r === undefined ? none() : dot(), r === undefined ? none() : o.answers ? { text: [yes('ABCDEFGHIJKL'[n] + '  '), ...rich(r)] } : cell(r)]);
      }
      const L = Math.max(...i.left.map((x) => x.length)), R = Math.max(...i.right.map((x) => x.length)), share = Math.min(0.46, Math.max(0.24, (L / (L + R)) * 0.72));
      say({ k: 'table', widths: [share, 0.04, 0.2, 0.04, 0.72 - share], rows, min: 10, keep: true }, ...end);
      break;
    }
    case 'short': {
      say(...bank(g.bank));
      if (o.answers) { const l = (full as typeof i).accept.map((a) => proper(a[0])); say(model(l.length > i.marks ? `Any ${NUMBER[i.marks]} from: ${l.slice(0, 10).join('; ')}.` : l.join('; ')), ...end); break; }
      const custom = t?.space && t.space !== 'auto' && t.space !== 'lines';
      if (custom || i.answers < 2) { say(...space(e.marks, t?.lines ?? 1, t, show, o)); break; }
      if (!o.space) { say(...end); break; }
      for (let n = 0; n < i.answers; n++) say({ k: 'lines', n: (t?.lines ?? 1) + (t?.extra ?? 0), label: String(n + 1), marks: n === i.answers - 1 ? show : undefined, more: n < i.answers - 1 });
      break;
    }
    case 'table': {
      const reasons = Object.entries(i.choices ?? {}).map(([c, list]) => [Number(c), lettered(e.id + c, list)] as const);
      const letterOf = (c: number, v: string) => reasons.find(([x]) => x === c)?.[1].find((r) => r.t === v)?.letter;
      const gaps = i.columns.length === 2 && i.columns[0] === 'Gap' && i.rows.every((r, n) => i.prompt.includes(`(${n + 1}) ___`));
      say(...bank(i.bank && sorted(i.bank)));
      if (i.bank?.length && i.reuse && !has(/more than once/i)) say(p(rich('You may use a word more than once, or not at all.', { instruction: true }), { style: 'small', keep: true }));
      for (const [c, list] of reasons) say(p(T(i.columns[c] === 'Justification' ? 'Justifications' : i.columns[c], { b: true }), { keep: true, after: 0.3 }), ...list.map((r, n): Block => p([yes(r.letter + '  '), ...rich(r.t)], { keep: true, indent: 1, after: n === list.length - 1 ? 1 : 0.15 })));
      if (gaps) {
        if (o.answers) say(p(i.rows.flatMap((r, n): Text => [run(`(${n + 1}) `), yes('bank' in r[1] ? r[1].bank[0] : ''), run('    ')])));
        say(...end);
        break;
      }
      const texts = i.rows.flat().filter((c) => 'text' in c).length, banks = i.rows.flat().filter((c) => 'bank' in c || 'check' in c).length;
      const each = texts ? Math.max(1, Math.round((i.marks - banks) / texts)) : 1;
      const blank = (c: (typeof i.rows)[number][number], n: number): Cell => {
        if ('given' in c) return cell(c.given);
        if ('none' in c) return { text: T('—'), shade: true, align: 'center' };
        if (!o.answers) return { text: T('') };
        if ('check' in c) return { text: T(testValue(c), { b: true }) };
        if ('text' in c) return { text: T(c.text, { b: true }) };
        const l = i.choices?.[n] && letterOf(n, c.bank[0]);
        return { text: T((l ? l + '  ' : '') + c.bank[0], { b: true }) };
      };
      const short = i.rows.flat().every((c) => !('given' in c) || c.given.length < 8) && i.columns.every((c) => c.length < 16);
      const w = widths(i.columns, i.rows.map((r) => r.map((c, n) => ({ text: 'given' in c ? c.given : '', blank: 'text' in c ? 40 : i.choices?.[n] ? 14 : 'bank' in c ? Math.max(14, ...(i.bank ?? []).map((x) => x.length)) : 'check' in c ? 20 : 4 }))));
      const cols = short && i.rows.length > 2 ? w.map(() => Math.min(0.24, 0.9 / w.length)) : w;
      say({
        k: 'table', widths: cols, min: texts ? 9 + 8 * each * (cols.length > 3 ? 1.5 : 1) : 9, split: i.rows.length > 5,
        head: [i.columns.map((c, n) => head(c + (i.choices?.[n] && !o.answers ? ' (letter)' : ''), short ? { align: 'center' } : {}))],
        rows: i.rows.map((r) => r.map((c, n) => ({ ...blank(c, n), ...(short ? { align: 'center' as const } : {}) }))),
      }, ...end);
      break;
    }
    case 'label': {
      if (i.gallery) {
        say(...bank(i.bank && sorted(i.bank)), { k: 'row', figures: i.gallery.map((key, n) => ({ key, label: i.labels[n].id, answer: true, words: o.answers ? i.labels[n].answer[0] : undefined })) }, ...end);
        break;
      }
      say(figure(i.figure), ...bank(i.bank && sorted(i.bank)));
      const per = Math.max(...i.labels.map((l) => l.answer[0]?.length ?? 0), 0) > 24 ? 2 : i.labels.length === 5 || i.labels.length > 8 ? 3 : i.labels.length === 6 ? 3 : Math.min(4, i.labels.length);
      const rows: Cell[][] = [];
      for (let n = 0; n < i.labels.length; n += per) {
        const l = Array.from({ length: per }, (_, k) => i.labels[n + k]);
        rows.push(l.map((x) => (x ? head(x.id, { align: 'center' }) : { text: T(''), plain: true })), l.map((x) => (x ? { text: T(o.answers ? x.answer[0] : '', { b: true }), align: 'center' } : { text: T(''), plain: true })));
      }
      say({ k: 'table', widths: Array(per).fill(1 / per), rows, min: 9, keep: true }, ...end);
      break;
    }
    case 'categorise': {
      const full2 = full as typeof i, order = shuffle(i.cards.map((_, n) => n), e.id + ':cards');
      const heads: Cell[][] = [];
      const lead = i.groups ? i.categories.map((c) => c.replace(/^[^:]+:\s*/, (m) => (i.groups!.some((q) => q.label.toLowerCase().startsWith(m.split(':')[0].toLowerCase())) ? '' : m))).map((c) => c[0].toUpperCase() + c.slice(1)) : i.categories;
      const cat = (n: number) => head(lead[n], { align: 'center' });
      const seq = i.groups ? i.groups.flatMap((q) => q.categories) : i.categories.map((_, n) => n);
      if (i.groups?.some((q) => q.categories.length > 1)) heads.push(i.groups.map((q) => head(q.label, { span: q.categories.length, align: 'center' })));
      if (tickTable(full2)) {
        if (!has(/tick/i)) appendTo(stem, `Tick (${TICK}) **one** box in each row.`);
        const w = Math.min(0.2, 0.5 / seq.length);
        say({ k: 'table', widths: [1 - w * seq.length, ...seq.map(() => w)], min: 9, head: [...heads.map((r) => [head(''), ...r]), [head(''), ...seq.map(cat)]], rows: order.map((n) => [cell(i.cards[n].text), ...seq.map((c): Cell => ({ text: T(o.answers && full2.cards[n].category === c ? TICK : '', { b: true }), align: 'center' }))]) }, ...end);
        break;
      }
      say(...bank(sorted(i.cards.map((c) => c.text))));
      const deep = Math.max(2, Math.ceil(i.cards.length / i.categories.length) + 1);
      say({
        k: 'table', widths: seq.map(() => 1 / seq.length), min: 9 * deep, keep: true, head: [...heads, seq.map(cat)],
        rows: [seq.map((c): Cell => (o.answers ? { blocks: full2.cards.filter((x) => x.category === c).map((x) => p(T(x.text, { b: true }), { after: 0.2 })) } : { text: T('') }))],
      }, ...end);
      break;
    }
    case 'hierarchy': {
      const m = g.map!, h = full as typeof i;
      if (o.answers) { say(figure('map:' + e.id + ':done', mindMap(h.root, h.mains, { root: true, mains: true, subs: true }), `Finished mind map for ${h.root}`), ...end); break; }
      say(...bank(g.tokens));
      say(figure('map:' + e.id, mindMap(m.root, m.mains, { root: m.mode !== 'build', mains: m.mode !== 'build', subs: m.mode === 'repair' }), m.mode === 'repair' ? 'Mind map with four details attached to the wrong main node' : 'Mind map with empty boxes to fill in'));
      if (m.mode === 'repair') say({ k: 'table', widths: [0.4, 0.4], min: 9, head: [[head('Misplaced detail'), head('Correct main node')]], rows: Array.from({ length: e.marks }, () => [{ text: T('') }, { text: T('') }]) });
      say(...end);
      break;
    }
    case 'written': {
      if (o.answers) { const f = full as typeof i; say(model(plainModel(f.model) || (f.points ?? []).map((x) => x.text).join('\n')), ...end); break; }
      const starters = (full as typeof i).starters;
      if (starters?.length && o.space) say({ k: 'box', tone: 'plain', keep: true, blocks: [p([yes('Sentence starters you can use:  '), ...rich(starters.map((x) => x.replace(/ …/g, '\u00a0…')).join('   |   '))])] });
      const usual = linesFor(e.marks, i.parts?.length ? undefined : e.marks > 3 ? undefined : i.command);
      const auto = !t?.space || t.space === 'auto' || t.space === 'lines';
      if (i.parts?.length && auto && o.space) {
        const n = Math.max(2, Math.ceil((t?.lines ?? usual) / i.parts.length));
        i.parts.forEach((x, k) => say(p(T(x, { b: true }), { keep: true, after: 0 }), { k: 'lines', n: n + (t?.extra ?? 0), marks: k === i.parts!.length - 1 ? show : undefined }));
      } else {
        if (i.parts?.length) say(p(T(i.parts.join(' / '), { b: true }), { keep: true }));
        say(...space(e.marks, Math.max(usual, e.marks), t, show, o));
      }
      break;
    }
    case 'practical': {
      if (i.brief) say(...wording(i.brief));
      if (i.requirements.length) say(p(T(/^(Include|Show|Add|Start|Use|Label|Give|Draw)\b/.test(i.requirements[0]) ? 'In your answer:' : 'Include:', { b: true }), { keep: true, after: 0.3 }), ...i.requirements.map((x, n) => p(x, { bullet: '•', keep: true, after: n === i.requirements.length - 1 ? 1 : 0.2 })));
      const kit = (full as typeof i).scaffold?.words;
      if (kit?.length && (full as typeof i).scaffold?.start === 'partial') say(...bank(sorted(kit)));
      if (o.answers) { const f = full as typeof i; say(model(plainModel(f.model ?? '') || f.criteria.map((c) => c.text).join('\n')), ...end); break; }
      if (o.space) say({ k: 'space', mm: t?.mm ?? 128, frame: t?.space === 'grid' ? 'grid' : 'box', label: i.tool === 'mindmap' ? 'Draw your mind map in this space.' : i.tool === 'flowchart' ? 'Draw your flowchart in this space.' : i.tool === 'wireframe' ? 'Draw your wireframe in this space. Add your annotations around it.' : 'Draw your design in this space. Add your annotations around it.' });
      say(...end);
      break;
    }
  }
  if (o.only === 'answers') return out.filter((b) => b.k !== 'figure' || !!b.svg);
  return [...(t?.note ? [p([run(t.note, { i: true })], { keep: true })] : []), ...stem, ...art, ...out];
}
/** Adds a direction to the end of the question, before any code or list. */
function appendTo(stem: Block[], s: string) {
  const last = stem[stem.length - 1];
  if (last?.k === 'p' && !last.bullet && !last.text.some((r) => r.gap)) last.text.push(run(' '), ...rich(s, { instruction: true }));
  else stem.push({ k: 'p', text: rich(s, { instruction: true }), keep: true });
}

/** An SQL question needs its tables, fields and records on the page. */
export function askSql(e: Entry, o: AskOptions): Block[] {
  const s = e.sql!, end: Block[] = o.showMarks ? [{ k: 'marks', text: `[${e.marks}]` }] : [];
  const tables = s.tables.flatMap((x): Block[] => [
    p([yes(x.name), ...(x.key ? [run(`   Primary key: ${x.key}`, { c: 'grey' as const })] : [])], { keep: true, after: 0.3 }),
    { k: 'table', widths: fit(x.fields, x.rows), size: 0.88, split: x.rows.length > 14, keep: x.rows.length <= 14, head: [x.fields.map((f) => head(f))], rows: x.rows.map((r) => r.map((v) => ({ text: T(v === null ? 'NULL' : String(v)) }))) },
  ]);
  const ask = wording(s.prompt, { command: o.command });
  const body: Block[] = o.answers ? [{ k: 'box', tone: 'grey', blocks: [p(T('Model answer', { b: true }), { keep: true }), { k: 'code', text: s.solution ?? '' }] }, ...end]
    : e.print?.space && e.print.space !== 'auto' && e.print.space !== 'code' ? space(e.marks, linesFor(e.marks), e.print, o.showMarks ? e.marks : undefined, o)
      : [...(s.start ? [p('Complete this query.', { keep: true }), { k: 'code' as const, text: s.start.replace(/_{3,}/g, '....................') }] : []), ...(o.space ? [codeBox(e.print?.lines ?? Math.max(3, e.marks + 1))] : []), ...end];
  return o.only === 'answers' ? body : [...(e.print?.note ? [p([run(e.print.note, { i: true })], { keep: true })] : []), ...ask, ...tables, ...body];
}
function fit(fields: string[], rows: (string | number | null)[][]): number[] {
  const want = fields.map((f, i) => Math.min(30, Math.max(f.length + 2, ...rows.map((r) => String(r[i] ?? '').length + 1))));
  const sum = want.reduce((a, b) => a + b, 0), full = Math.min(1, Math.max(0.35, sum / 78));
  return want.map((w) => (w / sum) * full);
}
