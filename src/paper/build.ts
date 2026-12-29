// Puts a paper together: cover, sections, questions, mark scheme, revision
// booklet and answer booklet, each as one document (doc.ts).
import type { Context } from '../examprep/types';
import { askItem, askSql, scenarioBox, type AskOptions } from './ask';
import { LOOK, run, T, walk, type Block, type Cell, type Doc, type Look } from './doc';
import { missing, numbered, supported, type Entry, type Numbered, type Source } from './source';
import { schemeCells } from './scheme';
import { count, rich } from './words';

export type Setup = Look & {
  title: string;
  subtitle: string;
  subject: string;
  qualification: string;
  paperNumber: string;
  school: string;
  /** A picture as a data address, or empty. */
  logo: string;
  teacher: string;
  className: string;
  date: string;
  minutes: number;
  equipment: string;
  instructions: string[];
  /** page: a front cover. top: the title and name boxes above the questions. */
  cover: 'page' | 'top' | 'none';
  candidate: boolean;
  scores: boolean;
  tag: string;
  headerTitle: boolean;
  footerText: string;
  numbers: boolean;
  showMarks: boolean;
  showSpec: boolean;
  command: boolean;
  /** Where students write: on the paper, in a separate booklet, or nowhere. */
  answers: 'space' | 'booklet' | 'none';
  banks: 'paper' | 'always' | 'never';
  extraPages: number;
};
export const SETUP: Setup = {
  ...LOOK, title: '', subtitle: '', subject: '', qualification: '', paperNumber: '', school: '', logo: '', teacher: '', className: '', date: '',
  minutes: 0, equipment: 'A black or blue pen', instructions: ['Answer **all** the questions.', 'Write your answers in the spaces provided.'],
  cover: 'page', candidate: false, scores: true, tag: 'PRACTICE MATERIAL', headerTitle: true, footerText: '', numbers: true,
  showMarks: true, showSpec: false, command: false, answers: 'space', banks: 'paper', extraPages: 0,
};
export type Which = 'student' | 'scheme' | 'answers' | 'booklet' | 'both';
export const WHICH: Record<Which, string> = { student: 'Student paper', scheme: 'Mark scheme', answers: 'Questions with model answers', booklet: 'Answer booklet', both: 'Questions, then answers' };

export const time = (m: number) => {
  const h = Math.floor(m / 60), r = Math.round(m % 60);
  return [h && count(h, 'hour'), r && count(r, 'minute')].filter(Boolean).join(' ');
};
const p = (t: string | ReturnType<typeof T>, o: Partial<Extract<Block, { k: 'p' }>> = {}): Block => ({ k: 'p', text: typeof t === 'string' ? rich(t) : t, ...o });
const label = (t: string): Cell => ({ text: T(t, { b: true }), shade: true });
const fill = (t = ''): Cell => ({ text: T(t) });

function names(s: Setup, small = false): Block {
  const rows: Cell[][] = small ? [[label('Name'), fill(), label('Class'), fill(s.className), label('Date'), fill(s.date)]]
    : [[label('Name'), { ...fill(), span: 3 }], [label('Class'), fill(s.className), label('Date'), fill(s.date)], ...(s.candidate ? [[label('Candidate number'), fill(), label('Centre number'), fill()]] : [])];
  return { k: 'table', widths: small ? [0.09, 0.41, 0.09, 0.15, 0.08, 0.18] : [0.2, 0.38, 0.17, 0.25], rows, min: small ? 8 : 10.5, keep: true };
}
function front(s: Setup, sections: Numbered[], total: number, which: Which): Block[] {
  const sub = [s.subject, s.qualification, s.paperNumber].filter(Boolean).join('  ·  ');
  const out: Block[] = [];
  if (s.logo) out.push({ k: 'logo' });
  if (s.school) out.push(p(T(s.school, { b: true }), { style: 'subtitle' }));
  if (s.tag) out.push(p(T(s.tag, { b: true }), { style: 'tag' }));
  out.push(p(T(s.title, { b: true }), { style: 'title' }));
  if (which !== 'student') out.push(p(T(WHICH[which], { b: true }), { style: 'subtitle' }));
  if (s.subtitle) out.push(p(T(s.subtitle, { b: which === 'student' }), { style: which === 'student' ? 'subtitle' : 'body' }));
  if (sub) out.push(p(sub));
  if (s.cover === 'page') {
    const facts: Cell[][] = [];
    if (s.minutes) facts.push([label('Time allowed'), fill(time(s.minutes)), label('Total marks'), fill(String(total))]);
    else if (s.showMarks) facts.push([label('Total marks'), { ...fill(String(total)), span: 3 }]);
    if (s.equipment) facts.push([label('You will need'), { ...fill(s.equipment), span: 3 }]);
    if (s.teacher) facts.push([label('Teacher'), { ...fill(s.teacher), span: 3 }]);
    out.push({ k: 'gap', mm: 3 }, names(s), { k: 'gap', mm: 5 });
    if (facts.length) out.push({ k: 'table', widths: [0.2, 0.38, 0.17, 0.25], rows: facts, min: 8, keep: true }, { k: 'gap', mm: 5 });
    const info = [
      ...(s.showMarks ? [`The total mark for this paper is **${total}**${sections.length > 1 ? ': ' + sections.map((x) => `${name(x)} (${x.marks})`).join(', ') : ''}.`, 'The marks for each question are shown in brackets **[ ]**.'] : []),
      ...(s.answers === 'booklet' ? ['Write your answers in the separate answer booklet.'] : []),
    ];
    const steps = s.answers === 'space' ? s.instructions : s.instructions.filter((x) => !/spaces? provided/i.test(x));
    if (steps.length || info.length) out.push({ k: 'box', tone: 'grey', keep: true, blocks: [
      ...(steps.length ? [p(T('Instructions', { b: true }), { style: 'heading', keep: true }), ...steps.map((x) => p(x, { bullet: '•', after: 0.35 }))] : []),
      ...(info.length ? [...(steps.length ? [{ k: 'gap', mm: 1.5 } as Block] : []), p(T('Information', { b: true }), { style: 'heading', keep: true }), ...info.map((x) => p(x, { bullet: '•', after: 0.35 }))] : []),
    ] });
    if (s.scores && s.showMarks && sections.length) out.push({ k: 'gap', mm: 6 }, {
      k: 'table', widths: [0.4, 0.2, 0.2], min: 8, keep: true, head: [[{ text: T('For the marker', { b: true }), head: true }, { text: T('Marks available', { b: true }), head: true, align: 'center' }, { text: T('Marks awarded', { b: true }), head: true, align: 'center' }]],
      rows: [...(sections.length > 1 ? sections.map((x) => [fill(name(x)), { ...fill(String(x.marks)), align: 'center' as const }, fill()]) : []), [{ text: T('Total', { b: true }) }, { text: T(String(total), { b: true }), align: 'center' }, fill()]],
    });
    out.push({ k: 'break' });
  } else {
    const line = [s.minutes && time(s.minutes), s.showMarks && count(total, 'mark'), s.teacher].filter(Boolean).join('  ·  ');
    if (line) out.push(p(line));
    out.push(names(s, true), { k: 'gap', mm: 3 });
    if (s.instructions.length && s.cover === 'top') { const i = s.answers === 'space' ? s.instructions : s.instructions.filter((x) => !/spaces? provided/i.test(x)); if (i.length) out.push(p(i.join(' '), { after: 1.4 })); }
  }
  return out;
}
/** A section's own title, without "Section B" in front of it. */
const topic = (x: { letter?: string; title: string }) => x.title.replace(/^section [a-z]\b\s*[·:–-]?\s*/i, '');
const name = (x: { letter?: string; title: string }) => { const l = x.letter ?? /^section ([a-z])\b/i.exec(x.title)?.[1].toUpperCase(), t = topic(x); return l ? `Section ${l}${t ? ': ' + t : ''}` : t || 'Questions'; };
function bar(x: Numbered, many: boolean, marks: boolean): Block[] {
  if (!many && (!x.title || /^(questions|section a)$/i.test(x.title))) return [];
  const l = /^Section ([A-Z])/.exec(name(x))?.[1];
  return [{ k: 'bar', left: l ? `SECTION ${l}` : '', title: topic(x), right: marks ? count(x.marks, 'mark') : undefined }];
}
/** Bank items are asked at the paper's level of help, and keep their paper marks. */
function ready(src: Source, s: Setup): Source {
  return { ...src, sections: src.sections.map((x) => ({ ...x, entries: x.entries.map((e) => (e.item ? { ...e, item: supported(e.item, src.support, s.banks) } : e)) })) };
}
/** Bank wording often starts by saying who an organisation is. Beside its scenario box that is said twice. */
function introduced(e: Entry, c: Context | undefined): Entry {
  if (!e.item || !c) return e;
  const m = /^(?:The )?([A-Z][\w’'&-]*(?: [A-Z][\w’'&-]*){0,3}) is an? [^.]*\.\s*/.exec(e.item.prompt);
  if (!m || !c.paragraphs.join(' ').includes(m[1]) || e.item.prompt.length - m[0].length < 25) return e;
  const rest = e.item.prompt.slice(m[0].length);
  if (/^(They|Their|He|She|His|Her|This|These)\b/.test(rest)) return e;
  return { ...e, item: { ...e.item, prompt: rest.replace(/^Its\b/, m[1] + '’s').replace(/^It\b/, m[1]) } };
}
/** True when the question already tells the whole scenario in its own words. */
function told(e: Entry, c: Context): boolean {
  const words = (s: string) => new Set(s.toLowerCase().match(/[a-z]{4,}/g) ?? []);
  const has = words(e.item?.prompt ?? ''), want = [...words(c.paragraphs.join(' '))];
  return want.length > 0 && want.length < 60 && want.filter((w) => has.has(w)).length / want.length > 0.72;
}
/** Figures some drawings already hold, so a later part does not print them again. */
const HOLDS: Record<string, string[]> = { 'riverside-wireframe': ['riverside-mindmap', 'riverside-flowchart'] };
const CAPTION = /\bFig(?:ure|\.)\s*([A-Z]|\d+)\b/g;

function questions(sections: Numbered[], s: Setup, which: Which): Block[] {
  const out: Block[] = [], o: AskOptions = { command: s.command, showMarks: s.showMarks, answers: which === 'answers', space: which === 'booklet' || s.answers === 'space', only: which === 'booklet' ? 'answers' : undefined };
  const many = sections.length > 1;
  // Numbers a drawing without its own caption, avoiding numbers the wording uses.
  const said = new Set([...JSON.stringify(sections).matchAll(CAPTION)].map((m) => m[1]));
  let fig = 0, first = true;
  const caption = () => { do fig++; while (said.has(String(fig))); return `Figure ${fig}`; };
  sections.forEach((x, n) => {
    out.push(...bar(x, many, s.showMarks));
    if (x.intro) out.push(p(x.intro, { keep: true }));
    let shown: Context | undefined = x.context;
    if (x.context && which !== 'booklet') out.push(scenarioBox(x.context), { k: 'gap', mm: 1.5 });
    for (const q of x.questions) {
      if (s.onePer && !first) out.push({ k: 'break' });
      else if (q.parts[0].entry.print?.page && !first) out.push({ k: 'break' });
      first = false;
      const drawn = new Set<string>(), lead = q.parts[0].entry.context;
      const common = lead && !(q.parts.length === 1 && told(q.parts[0].entry, lead)) && lead.id !== shown?.id && q.parts.every((y) => y.entry.context?.id === lead.id || !y.entry.context);
      if (common && which !== 'booklet') out.push({ k: 'item', num: q.num, body: [scenarioBox(lead!)], whole: true, tie: true, id: q.parts[0].entry.key });
      if (common) shown = lead;
      q.parts.forEach((y, k) => {
        const e = introduced(y.entry, shown && (!y.entry.context || y.entry.context.id === shown.id) ? shown : common ? lead : undefined);
        let body = e.sql ? askSql(e, o) : e.other ? [p(e.other.prompt, { keep: true }), p(e.other.note, { style: 'note' })] : e.item ? askItem(e, e.item, o) : [p('This question could not be loaded.')];
        if (e.context && e.context.id !== shown?.id && which !== 'booklet' && !told(e, e.context)) { body = [scenarioBox(e.context), ...body]; shown = e.context; }
        // The same figure is printed once for a question, not once for each part.
        body = body.filter((b) => { if (b.k !== 'figure' || b.svg) return true; if (drawn.has(b.key)) return false; drawn.add(b.key); HOLDS[b.key]?.forEach((x) => drawn.add(x)); return true; });
        for (const b of body) if (b.k === 'figure' && !b.svg) b.auto = caption();
        out.push({ k: 'item', num: k === 0 && !(common && which !== 'booklet') ? q.num : undefined, part: y.part && (!y.sub || y.sub === '(i)') ? y.part : undefined, sub: y.sub, body, id: e.key ?? e.id, whole: true });
        if (k > 0 && e.print?.page && !s.onePer) out.splice(out.length - 1, 0, { k: 'break' });
      });
      if (q.parts.length > 1 && s.showMarks) out.push({ k: 'total', text: `Total for Question ${q.num}: [${q.marks}]` });
    }
    if (many && s.showMarks) out.push({ k: 'total', left: `End of ${name(x)}`, text: `Total: [${x.marks}]` });
    if (many && n < sections.length - 1 && s.cover === 'page' && !s.onePer && x.letter !== sections[n + 1].letter) out.push({ k: 'break' });
  });
  return out;
}

export function buildDoc(source: Source, setup: Setup, which: Which): Doc {
  const src = ready(source, setup), sections = numbered(src.sections), total = sections.reduce((t, x) => t + x.marks, 0);
  const file = [setup.title || source.name, which === 'student' ? '' : WHICH[which]].filter(Boolean).join(' - ').replace(/[^\p{L}\p{N} ()&,.-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
  const s = { ...setup, title: setup.title || source.name };
  const foot = s.footerText || [s.school, s.title].filter(Boolean).join('  ·  ');
  const parts = sections.some((x) => x.questions.some((q) => q.parts.some((y) => y.part)));
  const doc: Doc = {
    file, title: which === 'student' ? s.title : `${s.title}: ${WHICH[which].toLowerCase()}`, subject: [s.subject, s.qualification].filter(Boolean).join(', '), parts,
    header: s.headerTitle ? { left: which === 'student' ? s.title : `${s.title}  ·  ${WHICH[which]}`, right: which === 'scheme' ? 'Teacher copy' : s.tag ? sentence(s.tag) : '' } : undefined,
    footer: { left: foot, numbers: s.numbers, turn: which === 'student' && s.duplex && s.cover === 'page' }, cover: s.cover === 'page', blocks: [],
  };
  // Short work: the students' page first, then the answers on a page of their own.
  if (which === 'both') { const q = buildDoc(source, setup, 'student'); return { ...q, file, blocks: [...q.blocks, { k: 'break' }, ...scheme({ ...s, logo: '', school: '' }, sections, total)] }; }
  if (which === 'scheme') { doc.blocks = scheme(s, sections, total); doc.cover = false; return doc; }
  const cover = s.cover === 'none' ? [] : front(which === 'answers' ? { ...s, scores: false } : s, sections, total, which);
  doc.blocks = [...cover, ...questions(sections, s, which)];
  if (which !== 'answers' && which !== 'booklet' && s.cover === 'page') doc.blocks.push(p(T('END OF QUESTION PAPER', { b: true }), { style: 'end' }));
  const more = which === 'booklet' ? Math.max(1, s.extraPages) : which === 'student' && s.answers === 'space' ? s.extraPages : 0;
  for (let n = 0; n < more; n++) doc.blocks.push({ k: 'break' }, p(T('Additional answer space', { b: true }), { style: 'heading' }), p('If you use this space, write the question number clearly beside your answer.'), { k: 'lines', n: Math.floor(26 / Math.max(1, s.answer * Math.max(1, s.size / 12))) });
  return doc;
}
const sentence = (t: string) => t[0] + t.slice(1).toLowerCase();

function scheme(s: Setup, sections: Numbered[], total: number): Block[] {
  const head = (t: string, align?: 'center'): Cell => ({ text: T(t, { b: true }), head: true, align });
  const lacking = sections.flatMap((x) => x.questions.flatMap((q) => q.parts.filter((y) => (y.entry.item && missing(y.entry.item)) || (y.entry.sql && !y.entry.sql.solution)).map((y) => y.label)));
  const out: Block[] = [
    ...(s.logo ? [{ k: 'logo' } as Block] : []), ...(s.school ? [p(T(s.school, { b: true }), { style: 'subtitle' })] : []),
    p(T('MARK SCHEME', { b: true }), { style: 'tag' }), p(T(s.title, { b: true }), { style: 'title' }), ...(s.subtitle ? [p(T(s.subtitle, { b: true }), { style: 'subtitle' })] : []),
    p([run(`Total: ${count(total, 'mark')}.`, { b: true }), run(` ${sections.length > 1 ? sections.map((x) => `${name(x)} (${x.marks})`).join(', ') + '. ' : ''}Each mark is shown as (1). Award credit for any other suitable response. This is a teaching mark scheme written for ITCraft Lab. It is not an official OCR mark scheme.`)], { after: 1.2 }),
  ];
  if (lacking.length) out.push({ k: 'box', tone: 'dashed', keep: true, blocks: [p([run('Check before marking: ', { b: true }), run(`the mark scheme is missing or incomplete for question${lacking.length > 1 ? 's' : ''} ${lacking.join(', ')}.`)])] }, { k: 'gap', mm: 2 });
  for (const x of sections) {
    out.push(...bar(x, sections.length > 1, true));
    const rows: Cell[][] = [];
    for (const q of x.questions) {
      for (const y of q.parts) rows.push(schemeCells(y, { spec: true }));
      if (q.parts.length > 1) rows.push([{ text: T(`Total for Question ${q.num}`, { b: true }), shade: true, span: 2, align: 'right' }, { text: T(String(q.marks), { b: true }), shade: true, align: 'center' }, { text: T(''), shade: true }]);
    }
    out.push({ k: 'table', widths: [0.085, 0.515, 0.08, 0.32], split: true, size: 0.92, head: [[head('Q'), head('Answer'), head('Mark', 'center'), head('Guidance')]], rows }, { k: 'gap', mm: 3 });
  }
  out.push({ k: 'total', text: `Total: [${total}]` });
  return out;
}
/** Every picture the document needs. */
export const wanted = (d: Doc) => [...walk(d.blocks)].flatMap((b) => (b.k === 'figure' ? [{ key: b.key, svg: b.svg, src: b.src, alt: b.alt }] : b.k === 'row' ? b.figures.map((f) => ({ key: f.key })) : []));
