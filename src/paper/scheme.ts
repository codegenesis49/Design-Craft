// The teacher's mark scheme: question number, answer, marks and guidance for
// every part of the student paper, in the same order with the same numbers.
import { mindMap } from './art';
import { lettered, plainModel, testValue } from './ask';
import { run, T, type Block, type Cell, type Text } from './doc';
import { missing, type Entry, type Part } from './source';
import { count, NUMBER, proper, rich, tickTable } from './words';

type Row = { answer: Block[]; guidance: Block[] };
const p = (t: string | Text, o: Partial<Extract<Block, { k: 'p' }>> = {}): Block => ({ k: 'p', text: typeof t === 'string' ? rich(t) : t, after: 0.45, ...o });
const li = (t: string | Text): Block => p(t, { bullet: '•', after: 0.25 });
const bold = (t: string) => p(T(t, { b: true }), { after: 0.3, keep: true });
const mark = (n = 1) => run(` (${n})`, { b: true });
const quote = (m: string) => { const t = plainModel(m); return /^["“‘]/.test(t) || t.includes('\n') ? t : `“${t}”`; };
const notes = (list?: string[]): Block[] => (list?.length ? [bold('Common mistakes'), ...list.map(li)] : []);
const small = (rows: Cell[][], head: string[], widths: number[]): Block => ({ k: 'table', widths, size: 0.9, split: true, head: [head.map((h) => ({ text: T(h, { b: true }), head: true }))], rows });

export function schemeRow(e: Entry): Row {
  if (e.other) return { answer: [p(e.other.note)], guidance: [] };
  if (e.sql) return {
    answer: e.sql.solution ? [{ k: 'code', text: e.sql.solution }] : [p(T('No model answer is stored for this question.', { b: true }))],
    guidance: [p('Award marks for each correct part of the query. Accept any other query that returns the same records and fields. Keywords do not have to be in capital letters.')],
  };
  const i = e.item!, gap = missing(i), a: Block[] = [], g: Block[] = [];
  if (gap && i.kind !== 'written') return { answer: [p(T(gap + ' Write one before marking.', { b: true }))], guidance: [] };
  switch (i.kind) {
    case 'choice':
      a.push(p([run('ABCDEFGHIJ'[i.answer] + '  ', { b: true }), run(i.options[i.answer]), mark(i.marks)]));
      if (i.why) g.push(p(i.why));
      i.whys?.forEach((w, n) => { if (w && n !== i.answer) g.push(p([run('ABCDEFGHIJ'[n] + ': ', { b: true }), ...rich(w)])); });
      break;
    case 'multi':
      for (const n of i.answers) a.push(p([run('ABCDEFGHIJ'[n] + '  ', { b: true }), run(i.options[n]), mark(i.marks / i.answers.length)]));
      if (i.why) g.push(p(i.why));
      i.whys?.forEach((w, n) => { if (w && !i.answers.includes(n)) g.push(p([run('ABCDEFGHIJ'[n] + ': ', { b: true }), ...rich(w)])); });
      g.push(p(`If more than ${NUMBER[i.answers.length]} boxes are ticked, take one mark off for each extra tick.`));
      break;
    case 'match':
      a.push(small(i.left.map((l, n) => [{ text: rich(l) }, { text: [...T(i.right[i.pairs[n]], { b: true }), mark()] }]), ['Item', 'Links to'], [0.5, 0.5]));
      if (i.why) g.push(p(i.why));
      i.whys?.forEach((w, n) => w && g.push(p([run(i.left[n].length < 30 ? i.left[n] + ': ' : `${n + 1}. `, { b: true }), ...rich(w)])));
      g.push(p('No mark for an item with more than one line drawn from it.'));
      break;
    case 'short': {
      const pick = i.accept.length > i.marks;
      if (pick) a.push(p(T(i.marks === 1 ? 'Any one from:' : `Any ${NUMBER[i.marks]} from, one mark each:`, { b: true }), { after: 0.3 }));
      for (const group of i.accept) a.push((pick || i.accept.length > 1 ? li : p)(pick ? proper(group[0]) : [run(proper(group[0])), mark(i.accept.length === 1 ? i.marks : 1)]));
      if (i.why) g.push(p(i.why));
      const also = i.accept.flatMap((x) => alternatives(x)).slice(0, 6);
      if (also.length) g.push(p([run('Also accept: ', { b: true }), run(also.map(proper).join('; '))]));
      if (i.reject?.length) g.push(p([run('Do not accept: ', { b: true }), run(distinct(i.reject).slice(0, 5).map(proper).join('; '))]));
      if (!i.strict) g.push(p('Accept a misspelling when the meaning is clear.'));
      break;
    }
    case 'table': {
      const cells = i.rows.flat(), texts = cells.filter((c) => 'text' in c).length, firm = cells.filter((c) => 'bank' in c || 'check' in c).length;
      const each = texts ? (i.marks - firm) / texts : 1, even = Number.isInteger(each) && each >= 1 && (texts > 0 || firm === i.marks);
      const say = (c: (typeof cells)[number], col: number): Text => {
        if ('given' in c) return rich(c.given);
        if ('none' in c) return T('—');
        if ('check' in c) return [...T(testValue(c), { b: true }), mark()];
        if ('text' in c) return [run(c.text), ...(even ? [mark(each)] : [])];
        const l = i.choices?.[col] && lettered(e.id + col, i.choices[col]).find((r) => r.t === c.bank[0])?.letter;
        return [...T((l ? l + '  ' : '') + c.bank[0], { b: true }), ...(c.bank.length > 1 ? [run(' (or ' + c.bank.slice(1).join(', ') + ')')] : []), ...(even ? [mark()] : [])];
      };
      if (i.columns.length <= 3 && cells.every((c) => !('text' in c) || c.text.length < 90)) a.push(small(i.rows.map((r) => r.map((c, n) => ({ text: say(c, n) }))), i.columns, share(i.rows.map((r) => r.map((c, n) => say(c, n))), i.columns)));
      else for (const r of i.rows) {
        a.push(p(r.filter((c) => 'given' in c).flatMap((c, n): Text => [...(n ? [run(', ')] : []), run((c as { given: string }).given, { b: true })]), { after: 0.2, keep: true }));
        r.forEach((c, n) => { if (!('given' in c) && !('none' in c)) a.push(p([run(i.columns[n].replace(/\s*\(\d+ marks?\)/, '') + ': ', { c: 'grey' }), ...say(c, n)], { indent: 1, after: n === r.length - 1 ? 0.8 : 0.15 })); });
      }
      const whys = distinct(cells.flatMap((c) => ('bank' in c && c.why ? [c.why] : [])));
      whys.slice(0, 8).forEach((w) => g.push(p(w)));
      if (i.choices && Object.keys(i.choices).length) g.push(p('Give the mark for a justification only when the answer before it in the row is right.'));
      else if (texts) g.push(p('Award credit for any other suitable reason that fits the answer beside it.'));
      break;
    }
    case 'label':
      for (const l of i.labels) { a.push(p([run(l.id + '  ', { b: true }), run(l.answer[0]), ...(l.answer.length > 1 ? [run(' (or ' + l.answer.slice(1).join(', ') + ')')] : []), mark()])); if (l.why) g.push(p([run(l.id + ': ', { b: true }), ...rich(l.why)])); }
      break;
    case 'categorise': {
      const per = i.policy === 'per-category', used = i.cards.filter((c) => c.category >= 0), one = used.length === i.marks && !per;
      i.categories.forEach((c, n) => { a.push(p([run(c, { b: true }), ...(per ? [mark()] : [])], { after: 0.2, keep: true })); i.cards.filter((x) => x.category === n).forEach((x) => a.push(li([run(x.text), ...(one ? [mark()] : [])]))); });
      const out = i.cards.filter((c) => c.category < 0);
      if (out.length) a.push(p([run('Not used: ', { b: true }), run(out.map((c) => c.text).join('; '))]));
      if (per) g.push(p(`One mark for each ${tickTable(i) ? 'group with every tick right' : 'column that is complete and has nothing extra in it'}.`));
      else if (!one) g.push(p(`${count(i.marks, 'mark')} shared between ${used.length} answers: work out the share that is right and round to the nearest mark.`));
      distinct(i.cards.map((c) => c.why).filter(Boolean)).slice(0, 8).forEach((w) => g.push(p(w)));
      break;
    }
    case 'hierarchy':
      if (i.mode === 'repair') for (const [t, at] of Object.entries(i.misplaced ?? {})) { const right = i.mains.find((m) => m.subs.includes(t))!; a.push(p([run(t, { b: true }), run(` belongs under ${right.label}, not ${i.mains[at].label}`), mark()])); }
      else {
        a.push({ k: 'figure', key: 'map:' + e.id + ':done', svg: mindMap(i.root, i.mains, { root: true, mains: true, subs: true }), alt: `Finished mind map for ${i.root}` });
        if (i.mode === 'build') a.push(li([run('The central idea'), mark()]), li([run(`Each main node (${i.mains.length} in all)`), mark(1)]));
        a.push(li([run('Each sub-node under the right main node'), mark(1)]));
      }
      i.mains.forEach((m) => g.push(p([run(m.label + ': ', { b: true }), run(m.ask)])));
      break;
    case 'written': {
      if (gap) a.push(p(T(gap, { b: true })));
      if (i.levels?.length) {
        for (const l of [...i.levels].sort((x, y) => y.marks[0] - x.marks[0])) a.push(p([run(`${l.label} (${l.marks[0]} to ${l.marks[1]} marks)  `, { b: true }), ...rich(l.text)]));
        a.push(p([run('0 marks  ', { b: true }), run('Nothing worth a mark.')]));
        if (i.indicative?.length) a.push(bold('Points the answer could include'), ...i.indicative.map(li));
      } else if (i.points?.length) {
        const n = i.points.length, spare = n > i.marks;
        a.push(p(T(spare ? `One mark for each point, up to ${i.marks}:` : n === i.marks ? 'One mark for each point:' : `Up to ${count(i.marks, 'mark')}:`, { b: true }), { after: 0.3 }));
        i.points.forEach((x) => a.push(li([...rich(x.text), ...(n >= i.marks ? [mark()] : [])])));
      }
      if (i.model) a.push(bold('Model answer'), ...quote(i.model).split(/\n+/).map((x) => p(x)));
      if (i.levels?.length) g.push(p('Read the whole answer, choose the level that fits it best, then the mark within that level.'));
      g.push(p('Award credit for any other suitable response.'));
      if (i.improve) g.push(p([run('Advice for students: ', { b: true }), ...rich(i.improve)]));
      break;
    }
    case 'practical':
      a.push(p(T(i.criteria.length > i.marks ? `One mark for each point, up to ${i.marks}:` : 'One mark for each point:', { b: true }), { after: 0.3 }), ...i.criteria.map((c) => li([...rich(c.text), mark()])));
      if (i.model) a.push(bold('Model answer'), p(plainModel(i.model)));
      g.push(p('Designs can look different. Award credit for any clear design that meets the points.'));
      break;
  }
  g.push(...notes(i.misconceptions));
  return { answer: a, guidance: g };
}
const distinct = (l: string[]) => [...new Map(l.map((x) => [x.toLowerCase(), x])).values()];
/** Other answers to accept, without repeats that differ only in case, spaces or an ending. */
function alternatives(list: string[]): string[] {
  const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/(ing|ed|es|s)$/, '');
  const seen = new Set([key(list[0])]);
  return list.slice(1).filter((x) => { const k = key(x); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 3);
}
function share(rows: Text[][], heads: string[]): number[] {
  const len = heads.map((h, i) => Math.min(60, Math.max(h.length + 2, 12, ...rows.map((r) => (r[i] ?? []).reduce((n, x) => n + x.t.length, 0)))));
  const sum = len.reduce((a, b) => a + b, 0);
  return len.map((l) => l / sum);
}

export const schemeCells = (part: Part, o: { spec: boolean }): Cell[] => {
  const r = schemeRow(part.entry), spec = o.spec && (part.entry.spec || part.entry.item?.spec);
  const right = [...r.guidance, ...(spec ? [p(T(`Specification ${spec}`, { c: 'grey' }))] : [])];
  return [{ text: T(part.label, { b: true }) }, { blocks: r.answer }, { text: T(String(part.entry.marks), { b: true }), align: 'center' }, { blocks: right.length ? right : [p('')] }];
};
