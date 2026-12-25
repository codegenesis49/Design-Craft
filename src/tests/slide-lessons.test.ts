// @vitest-environment jsdom
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { align, blank, canvasAt, clicks, copyObjs, labels, newTable, newText, para, renumber, restack, restyle, retheme, textOf, THEMES, type Canvas } from '../lessons/canvas/doc';
import { fromCanvas, fromLines } from '../lessons/canvas/extract';
import { buildPptx } from '../lessons/canvas/ooxml';
import { openDeck } from '../lessons/canvas/fromPptx';
import { LESSONS, lessonBlocks, SLIDES } from '../lessons/canvas/templates';
import { draftProblem, draftToQuestion, totalMinutes } from '../lessons/model';

// A teacher's own lesson, never kept in the repository: DECK=lesson.pptx npm test
const DECK = process.env.DECK ?? '';
const read = (f: string) => { const b = readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };

describe('slide text', () => {
  it('restyles only the chosen letters and joins equal runs again', () => {
    const p = [para('Data redundancy'), para('Second line')];
    const bold = restyle(p, 5, 15, { b: 1 });
    expect(bold[0].r).toEqual([{ t: 'Data ' }, { t: 'redundancy', b: 1 }]);
    expect(restyle(bold, 5, 15, { b: undefined })[0].r).toEqual([{ t: 'Data redundancy' }]);
    expect(textOf(restyle(p, 3, 20, { c: '#ff0000' }))).toBe('Data redundancy\nSecond line');
  });
  it('numbers lists, restarting under a new heading', () => {
    expect(labels([para('a', {}, { bu: '#1.' }), para('b', {}, { bu: '#1.' }), para('Heading'), para('c', {}, { bu: '#1.' }), para('d', {}, { bu: '#a)' })])).toEqual(['1.', '2.', '', '1.', 'b)']);
  });
});
describe('arranging', () => {
  const c = blank([newText(0, 0), newText(100, 50), newText(500, 90)]);
  it('aligns, spreads and restacks', () => {
    const ids = c.o.map((o) => o.id);
    expect(new Set(align(c, ids, 'left').o.map((o) => o.x)).size).toBe(1);
    const xs = align(c, ids, 'across').o.map((o) => o.x);
    expect(xs[1] - xs[0]).toBeCloseTo(xs[2] - xs[1]);
    expect(restack(c, [ids[0]], 'front').o[2].id).toBe(ids[0]);
    expect(restack(c, [ids[0]], 'up').o[1].id).toBe(ids[0]);
  });
  it('gives copies their own group', () => {
    const list = c.o.map((o) => ({ ...o, g: 'one' }));
    const copy = copyObjs(list);
    expect(new Set(copy.map((o) => o.g)).size).toBe(1);
    expect(copy[0].g).not.toBe('one');
  });
});
describe('reveals', () => {
  it('hides what is still to come, in tables and paragraphs too', () => {
    const table = newTable(2, 2);
    table.cells[1][1] = { ...table.cells[1][1], p: [para('Integer')], st: 2 };
    const c = blank([newText(0, 0, 'Question'), { ...newText(0, 90, 'Answer'), st: 1 }, table]);
    expect(clicks(c)).toBe(2);
    expect(JSON.stringify(canvasAt(c, 0))).not.toMatch(/Answer|Integer/);
    expect(JSON.stringify(canvasAt(c, 1))).toMatch(/Answer/);
    expect(JSON.stringify(canvasAt(c, 1))).not.toMatch(/Integer/);
    expect(clicks(renumber({ ...c, o: c.o.filter((o) => o.st !== 1) }))).toBe(1);
  });
});
describe('templates', () => {
  it('every lesson template fits its length and uses real slides', () => {
    for (const l of LESSONS) { const b = lessonBlocks(l); expect(b).toHaveLength(l.slides.length); expect(totalMinutes(b), l.name).toBe(l.minutes); }
    expect(new Set(SLIDES.map((s) => s.id)).size).toBe(SLIDES.length);
  });
  it('keeps text readable in every theme', () => {
    for (const t of THEMES) {
      const lum = (h: string) => { const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
      const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
      for (const [a, b] of [['text', 'bg'], ['text', 'panel'], ['soft', 'bg'], ['on', 'accent'], ['accent', 'bg'], ['accent2', 'bg'], ['bg', 'good']] as const) expect(ratio(t.c[a], t.c[b]), `${t.name}: ${a} on ${b}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});
describe('questions from plain text', () => {
  it('reads numbered questions, options and answers', () => {
    const f = fromLines(['Homework', '1. What does CPU stand for?', 'Answer: Central Processing Unit', '2) Which is an input device?', 'A. Monitor', 'B. Mouse', 'Answer: B', 'Explain why RAM is volatile.']);
    expect(f.map((x) => x.draft.type)).toEqual(['short', 'choice', 'written']);
    expect(f[1].draft.right).toEqual([1]);
    expect(f[2].check).toMatch(/No answer/);
  });
});

describe('saving as PowerPoint', () => {
  it('can be opened again with its words, tables, clicks and notes', () => {
    const table = newTable(2, 3);
    table.cells[1][2] = { ...table.cells[1][2], p: [para('Integer & more')], st: 2 };
    const c = blank([newText(48, 40, 'Data <types>', { b: 1, s: 32 }), { ...newText(48, 300, 'Answer'), st: 1, fill: '@good' }, table, { id: 'l', k: 'line', x: 10, y: 10, w: 100, h: 0, c: '#ff0000', t: 3, tail: 1 }]);
    const file = buildPptx({ title: 'Test', design: { theme: 'white' }, pages: [{ canvas: c, notes: 'Say this.\nThen this.', number: 1 }, { canvas: blank(), notes: '', hidden: true, number: 1 }], pictures: new Map() });
    const { slides } = openDeck(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
    expect(slides).toHaveLength(2);
    expect(slides[1].hidden).toBe(true);
    expect(slides[0].notes).toBe('Say this.\nThen this.');
    expect(clicks(slides[0].canvas)).toBe(2);
    const words = JSON.stringify(slides[0].canvas.o);
    for (const w of ['Data <types>', 'Answer', 'Integer & more']) expect(words).toContain(w);
    const text = slides[0].canvas.o[0];
    expect([text.x, text.y, text.w]).toEqual([48, 40, 420]);
    expect(text.k === 'shape' && text.p![0].r[0]).toMatchObject({ s: 32, b: 1 });
    expect(slides[0].canvas.o.map((o) => o.k)).toEqual(['shape', 'shape', 'table', 'line', 'shape']);
    expect(JSON.stringify(canvasAt(slides[0].canvas, 1))).not.toContain('Integer');
  });
});

(existsSync(DECK) ? describe : describe.skip)('importing a real lesson', () => {
  const slides = existsSync(DECK) ? openDeck(read(DECK)).slides : [];
  if (process.env.SHOW) for (const [i, s] of slides.entries()) console.log(i + 1, s.title, '|', s.minutes, 'min | clicks', clicks(s.canvas), '| objects', s.canvas.o.length, '| bytes', JSON.stringify(s.canvas).length, '| check', s.check.join('; '), '\n' + fromCanvas(s.canvas).map((f) => `   [${f.st ?? '-'}] ${f.draft.type}: ${f.draft.prompt} => ${f.draft.accept || f.draft.model || (f.draft.type === 'table' ? JSON.stringify(f.draft.rows) : 'opt ' + f.draft.right)}`).join('\n'));
  it('keeps every slide, table, note and click', () => {
    expect(slides).toHaveLength(17);
    expect(slides.flatMap((s) => s.canvas.o).filter((o) => o.k === 'table')).toHaveLength(21);
    expect(slides.map((s) => clicks(s.canvas))).toEqual([0, 9, 0, 3, 1, 1, 1, 2, 1, 4, 4, 3, 4, 3, 0, 0, 3]);
    expect(slides.every((s) => s.notes.length > 20)).toBe(true);
    expect(slides[1].minutes).toBe(5);
    expect(slides.flatMap((s) => s.canvas.o).some((o) => o.k === 'missing')).toBe(false);
  });
  it('finds the five Do Now questions with their answers', () => {
    const f = fromCanvas(slides[1].canvas);
    expect(f.map((x) => x.draft.prompt)).toEqual(['What is a database?', 'What is a field in a database table?', 'What is a record in a database table?', 'What is the purpose of a primary key?', 'Identify the data type of each field.']);
    expect(f[0].draft.model).toMatch(/organised collection/);
    expect(f[4].draft.rows.map((r) => r[2])).toEqual(['=Integer', '=String', '=Real/Decimal/Float', '=Integer', '=Text']);
    for (const x of f) { expect(draftProblem(x.draft)).toBe(''); expect(draftToQuestion(x.draft).prompt).toBeTruthy(); }
  });
  it('goes back to PowerPoint with nothing lost', () => {
    const file = buildPptx({ title: 'Deck', design: {}, pages: slides.map((s, i) => ({ canvas: s.canvas, notes: s.notes, number: i + 1 })), pictures: new Map() });
    if (process.env.OUT) writeFileSync(process.env.OUT, file);
    const back = openDeck(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer).slides;
    const words = (c: Canvas) => c.o.map((o) => ('p' in o ? textOf(o.p) : '')).filter((t) => t.trim());
    back.forEach((s, i) => {
      expect(s.notes.replace(/\s+/g, ' ')).toBe(slides[i].notes.replace(/\s+/g, ' '));
      expect(clicks(s.canvas), `slide ${i + 1}`).toBe(clicks(slides[i].canvas));
      expect(words(s.canvas)).toEqual(expect.arrayContaining(words(slides[i].canvas)));
    });
  });
  it('changes to another theme without losing words', () => {
    for (const s of slides) { const c = retheme(s.canvas, { theme: 'dark' }); expect(JSON.stringify(c.o.map((o) => ('p' in o ? textOf(o.p) : '')))).toBe(JSON.stringify(s.canvas.o.map((o) => ('p' in o ? textOf(o.p) : '')))); }
  });
});
