import { describe, expect, it } from 'vitest';
import { addIdea, artAt, boundsOf, countArt, EMPTY, highlight, mindMap, stagesOf, tidy } from '../lessons/design/doc';
import { assemble, matches, minutesOf, NO_FILTERS, readQuestions, UPLOAD_SAMPLE } from '../lessons/questions';
import { draftFrom, draftToQuestion, emptyDraft, mergeDraft, type Draft } from '../lessons/model';
import type { Brief } from '../lessons/api';

const club = mindMap('Youth club app', [['What’s on', ['Craft club', 'Film night']], ['Trips', ['Dates', 'Prices']]]);

describe('modelling a mind map', () => {
  it('builds up from the central idea, one step at a time', () => {
    const steps = stagesOf(club);
    expect(steps.map((s) => s.say)).toEqual(['Central idea: Youth club app', 'Main node: What’s on', 'Main node: Trips', 'Sub-nodes of What’s on', 'Sub-nodes of Trips']);
    expect(artAt(club, 1).nodes).toHaveLength(1);
    expect(artAt(club, 1).edges).toHaveLength(0);
    expect(artAt(club, steps.length)).toEqual({ nodes: club.nodes, edges: club.edges });
  });
  it('turns highlighted words into joined ideas', () => {
    let art = addIdea(EMPTY, 'Food festival', 'central');
    art = addIdea(art, 'Music', 'main');
    const music = art.nodes.find((n) => n.data.label === 'Music')!.id;
    art = addIdea(art, 'Bands', 'sub', music);
    expect(art.nodes).toHaveLength(3);
    expect(art.edges.map((e) => e.source)).toContain(music);
    expect(countArt(art)).toBe('1 main, 1 sub');
    const box = boundsOf(art);
    for (const n of art.nodes) expect(n.position.x).toBeGreaterThanOrEqual(box.x);
  });
  it('keeps longer phrases whole when it highlights a scenario', () => {
    const cut = highlight('Show ticket prices and prices.', [{ text: 'prices', kind: 'sub' }, { text: 'ticket prices', kind: 'main' }]);
    expect(cut.filter((x) => x.kind).map((x) => [x.text, x.kind])).toEqual([['ticket prices', 'main'], ['prices', 'sub']]);
    expect(cut.map((x) => x.text).join('')).toBe('Show ticket prices and prices.');
  });
  it('keeps nothing of the editor in a saved design', () => {
    const messy = { nodes: club.nodes.map((n) => ({ ...n, selected: true, measured: { width: 1 } })), edges: club.edges } as unknown as typeof club;
    expect(JSON.stringify(tidy(messy))).not.toMatch(/selected|measured/);
  });
});

const brief = (n: number, more: Partial<Brief> = {}) => ({ id: 'q' + n, unit: 'u', topic: n % 2 ? 'a' : 'b', subtopic: null, spec: n % 2 ? '1.1' : '1.2', kind: 'choice', label: 'Multiple choice', marks: 1 + (n % 3), difficulty: 1 + (n % 3), prompt: 'Question ' + n, command: 'Identify', family: null, ...more }) as unknown as Brief;

describe('putting an assessment together from the bank', () => {
  const pool = Array.from({ length: 30 }, (_, n) => brief(n));
  it('covers each topic, never goes over, and repeats with the same seed', () => {
    const set = assemble(pool, { by: 'marks', amount: 20, mix: 'even' }, 3);
    expect(set.reduce((n, q) => n + q.marks, 0)).toBeLessThanOrEqual(20);
    expect(new Set(set.map((q) => q.spec))).toEqual(new Set(['1.1', '1.2']));
    expect(assemble(pool, { by: 'marks', amount: 20, mix: 'even' }, 3)).toEqual(set);
    expect(assemble(pool, { by: 'minutes', amount: 10, mix: 'even' }, 3).length).toBeGreaterThan(0);
  });
  it('never uses two versions of one question', () => {
    const same = pool.map((q, n) => ({ ...q, family: 'f' + (n % 4) }));
    expect(assemble(same, { by: 'questions', amount: 20, mix: 'even' })).toHaveLength(4);
  });
  it('filters by topic, type, marks and words together', () => {
    const hits = pool.filter((q) => matches(q, { ...NO_FILTERS, places: ['t|a'], marks: '2', find: 'question' }));
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((q) => q.topic === 'a' && q.marks === 2)).toBe(true);
    expect(minutesOf(pool)).toBeGreaterThan(0);
  });
});

describe('uploading questions', () => {
  it('reads its own sample', () => {
    const rows = readQuestions(UPLOAD_SAMPLE, { unit: 'j836-r050', topic: 'r050-ta1', spec: '1.1' });
    expect(rows.map((r) => r.problem)).toEqual([undefined, undefined, undefined, undefined]);
    const first = rows[0].q!;
    expect((first.content as { options: string[] }).options[(first.answer as { answer: number }).answer]).toBe('Main node');
  });
  it('says which row is wrong', () => {
    const [bad] = readQuestions('Type,Question,Marks,Correct answer\npuzzle,What?,1,Yes');
    expect(bad.row).toBe(2);
    expect(bad.problem).toMatch(/not a type/);
  });
});

describe('changing a question in My Question Bank', () => {
  const drafts: Draft[] = [
    { ...emptyDraft('choice'), prompt: 'Pick one', options: ['A', 'B', 'C'], right: [1], why: 'Because.' },
    { ...emptyDraft('truefalse'), prompt: 'True?', right: [1], why: 'It is false.' },
    { ...emptyDraft('short'), prompt: 'Name one', accept: 'RAM/memory', why: 'Yes.' },
    { ...emptyDraft('written'), prompt: 'Explain', marks: 2, model: 'A good answer.', points: 'One\nTwo' },
  ];
  it.each(drafts.map((d) => [d.type, d] as const))('%s comes back as it was written', (_, d) => {
    const q = draftToQuestion(d);
    const { draft: _kept, ...plain } = q as typeof q & { draft?: Draft };
    const again = draftFrom(plain as typeof q);
    expect(again?.prompt).toBe(d.prompt);
    const merged = mergeDraft(plain as typeof q, again!);
    expect([merged.kind, merged.content, merged.answer, merged.marks]).toEqual([q.kind, q.content, q.answer, q.marks]);
  });
});
