// Turning bank questions into Whiteboard questions.
import { describe, expect, it } from 'vitest';
import type { Bank, Body, Brief } from '../lessons/api';
import { fromBank, search, type NewQuestion } from '../whiteboard/bank';

const body = (over: Partial<Body>): Body => ({
  unit: 'u', topic: 't', subtopic: 's', spec: '1.1', kind: 'written', style: 'independent', prompt: 'Why?', difficulty: 1, marks: 2,
  assets: [], points: [], accepted: [], misconceptions: [], tags: [], hints: [], source: 'test', content: {}, answer: {}, ...over,
});
const ok = (q: Body) => {
  const r = fromBank(q);
  if (typeof r === 'string') throw new Error(r);
  return r as NewQuestion;
};

describe('bank questions on the whiteboard', () => {
  it('turns a choice into tiles with the right one ticked', () => {
    const q = ok(body({ kind: 'choice', content: { options: ['a', 'b', 'c'] }, answer: { answer: 1, why: 'Because.' } }));
    expect(q).toMatchObject({ text: 'Why?', type: 'multiple_choice', explanation: 'Because.', model_answer: '' });
    expect(q.options.map((o) => o.correct)).toEqual([false, true, false]);
  });
  it('asks for letters when more than one option is right', () => {
    const q = ok(body({ kind: 'multi', content: { options: ['a', 'b', 'c'] }, answer: { answers: [2, 0] } }));
    expect(q).toMatchObject({ type: 'free_text', options: [], text: 'Why?\nA. a\nB. b\nC. c', model_answer: 'A. a\nC. c' });
  });
  it('writes a choice out when an option is too long for a tile', () => {
    const q = ok(body({ kind: 'choice', content: { options: ['a', 'b'.repeat(301)] }, answer: { answer: 0 } }));
    expect(q).toMatchObject({ type: 'free_text', model_answer: 'A. a' });
  });
  it('shows the first accepted wording of a short answer', () => {
    expect(ok(body({ kind: 'short', accepted: [['RAM', 'memory'], ['ROM']] })).model_answer).toBe('RAM\nROM');
  });
  it('drops the labels inside a model answer and lists the marking points', () => {
    const q = ok(body({ model: 'It is [[fast|point]] and [[cheap|reason]].', points: [{ id: '1', text: 'speed' }] as Body['points'] }));
    expect(q.model_answer).toBe('It is fast and cheap.');
    expect(q.explanation).toBe('Marking points:\n• speed');
  });
  it('puts the scenario in front', () => {
    const q = ok(body({ context: { id: 'x', course: 'c', title: 'Shop', paragraphs: ['A shop.', 'It sells.'], facts: [['People', 'Staff']] } as Body['context'] }));
    expect(q.text).toBe('A shop.\nIt sells.\nPeople: Staff\n\nWhy?');
  });
  it('says why a question cannot be used', () => {
    expect(fromBank(body({ kind: 'match' }))).toMatch(/type/);
    expect(fromBank(body({ assets: [{ type: 'figure', name: 'x' }] }))).toMatch(/picture/);
    expect(fromBank(body({ prompt: 'x'.repeat(2001) }))).toMatch(/too long/);
  });
  it('filters by unit, topic and type, and searches everywhere', () => {
    const b = (id: string, unit: string, spec: string, kind: string, prompt: string) => ({ id, unit, spec, kind, prompt, label: kind }) as Brief;
    const bank = { questions: [b('1', 'u', '1.1', 'short', 'Name a CPU part'), b('2', 'u', '1.2', 'choice', 'Pick RAM'), b('3', 'v', '1.1', 'written', 'Explain the CPU'), b('4', 'u', '1.1', 'match', 'Match the CPU')] } as Bank;
    const at = { unit: 'u', spec: '', kind: '', find: '' };
    const ids = (x: object) => search(bank, { ...at, ...x }).map((q) => q.id);
    expect(ids({})).toEqual(['1', '2']);
    expect(ids({ spec: '1.1' })).toEqual(['1']);
    expect(ids({ kind: 'choice' })).toEqual(['2']);
    expect(ids({ find: 'cpu', spec: '1.2' })).toEqual(['1', '3']);
  });
});
