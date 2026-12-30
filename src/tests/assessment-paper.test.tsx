// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { splitPrompt } from '../examprep/ui/Asked';
import { MarkCard } from '../examprep/ui/MarkCard';
import type { Item } from '../examprep/types';
import type { PupilBlock, PupilItem } from '../lessons/api';
import { lastPlace, marksFor, paperOf, similar, tidy } from '../lessons/paper';

afterEach(cleanup);
const base = { qualification: 'j836-r050', topic: 'r050-ta4', style: 'exam', difficulty: 1, spec: '4.1' };
const short = { ...base, id: 's', kind: 'short', prompt: 'Name one.', marks: 1, answers: 1, accept: [['worm'], ['trojan']] } as unknown as Item;
const written = { ...base, id: 'w', kind: 'written', prompt: 'Explain.', marks: 2, lines: 4, model: 'The model.', points: [{ id: 'a', text: 'Point one' }, { id: 'b', text: 'Point two' }, { id: 'c', text: 'Point three' }] } as unknown as Item;

describe('the words of a question', () => {
  it.each([
    ['A virus is one type of malware. Identify one other type of malware.', 'A virus is one type of malware.', 'Identify one other type of malware.'],
    ['A hacker gets in. They tell the school. Which type of hacker is this?', 'A hacker gets in. They tell the school.', 'Which type of hacker is this?'],
    ['Identify the tool. Each tool is used once.', '', 'Identify the tool. Each tool is used once.'],
    ['The four stages in order.', '', 'The four stages in order.'],
  ])('%s', (text, lead, ask) => expect(splitPrompt(text)).toMatchObject({ lead, ask }));
  it('keeps every word, and paragraphs before the question are facts', () => {
    const text = 'StudentWell is a company.\n\nIt stores data. Complete the table.';
    const s = splitPrompt(text);
    expect(s).toEqual({ facts: ['StudentWell is a company.'], lead: 'It stores data.', ask: 'Complete the table.' });
  });
});

const task = (id: string, plus: Partial<PupilItem> = {}, body = {}): PupilItem => ({ id: 'item-' + id, kind: 'question', marks: 1, role: 'main', parent: null, round: 1, extra: {} as PupilItem['extra'], closed: false, shown: false, explained: false, answers: [], body: { ...base, unit: 'j836-r050', id, kind: 'choice', prompt: 'Which?', marks: 1, content: { options: ['a', 'b'] }, answer: { answer: 1, why: '' }, ...body }, ...plus });
const block = (title: string, items: PupilItem[]) => ({ id: title, type: 'workbook', title, instructions: '', content: {}, items } as unknown as PupilBlock);

describe('an assessment as a paper', () => {
  it('says each section once and numbers parts as the printed paper does', () => {
    expect(tidy('Section A: Section A')).toBe('Section A');
    expect(tidy('Section A: Security')).toBe('Section A: Security');
    const p = paperOf([block('Section A: Section A', [task('x-1a', {}, { group: '1', part: '(a)' }), task('x-1b', {}, { group: '1', part: '(b)' })]), block('Section B', [task('x-2')])]);
    expect(p.questions.map((q) => q.label)).toEqual(['1(a)', '1(b)', '2']);
    expect(p.sections.map((s) => [s.title, s.ids.length])).toEqual([['Section A', 2], ['Section B', 1]]);
  });
  it('takes tasks that are not questions, such as a design', () => {
    const [q] = paperOf([block('A', [task('d', { kind: 'design', body: { id: 'd', title: 'Draw a mind map', prompt: 'A café needs an app.' } })])]).questions;
    expect([q.item.prompt, q.label]).toEqual(['Draw a mind map', '1']);
  });
  it('tells two copies of one question apart', () => expect(new Set(paperOf([block('A', [task('x'), { ...task('x'), id: 'again' }])]).questions.map((q) => q.id)).size).toBe(2));
  it('never shows a mark before the server releases the answer', () => {
    const [q] = paperOf([block('A', [task('x')])]).questions;
    expect(marksFor(q, { value: 1 })).toBeUndefined();
    const [out] = paperOf([block('A', [task('x', { shown: true })])]).questions;
    expect([marksFor(out, { value: 1 }), marksFor(out, { value: 0 }), marksFor(out, null)]).toEqual([1, 0, 0]);
  });
  it('returns to the last question worked on', () => {
    const { questions } = paperOf([block('A', [task('x'), task('y'), task('z')])]);
    expect(lastPlace(questions, (q) => ({ at: { x: 5, y: 9, z: 0 }[q.id] }))).toBe(1);
  });
  it('swaps like for like, and repeats a question that has no match', () => {
    const q = (id: string, kind: string, spec: string) => ({ ...base, id, kind, spec }) as unknown as Item;
    const bank = [q('n1', 'short', '4.1'), q('n2', 'choice', '4.1'), q('n3', 'short', '9.9')];
    expect(similar([q('m1', 'short', '4.1'), q('m2', 'short', '4.1'), q('m3', 'choice', '4.1')], bank, ['m1', 'm2', 'm3'])).toEqual([{ id: 'n1', repeat: false }, { id: 'm2', repeat: true }, { id: 'n2', repeat: false }]);
  });
});

describe('the mark for one answer', () => {
  it('says Correct once, with nothing else in the way', () => {
    render(<MarkCard item={short} value={{ answers: ['Worm'] }} />);
    expect(screen.getByLabelText('Mark').textContent).toBe('Correct · 1/1');
  });
  it('asks for a review when an answer is not recognised, and leaves it to the teacher', () => {
    render(<MarkCard item={short} value={{ answers: ['something else'] }} />);
    expect(screen.getByText('Review your answer · 1 mark')).toBeTruthy();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });
  it('offers one decision, or one tick for each point, only where marking your own work is allowed', () => {
    const decide = vi.fn();
    const { unmount } = render(<MarkCard item={short} value={{ answers: ['something else'] }} onDecide={decide} />);
    fireEvent.click(screen.getByText('My answer means the same'));
    expect(decide).toHaveBeenCalledWith({ marks: 1 });
    unmount();
    render(<MarkCard item={written} value={{ text: 'Because.' }} onDecide={decide} />);
    const ticks = screen.getAllByRole('checkbox') as HTMLInputElement[];
    expect(ticks).toHaveLength(3);
    fireEvent.click(ticks[0]); fireEvent.click(ticks[1]);
    expect(ticks[2].disabled).toBe(true);
    fireEvent.click(screen.getByText('Save my mark'));
    expect(decide).toHaveBeenLastCalledWith({ marks: 2, ticks: ['a', 'b'] });
    expect(screen.getByText('Model answer').closest('details')!.open).toBe(false);
  });
});
