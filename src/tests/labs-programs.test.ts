import { describe, expect, it } from 'vitest';
import { addProgram, fileName, removeProgram, type Programs } from '../labs/code/programs';
import { craftPicks, craftProgress } from '../lessons/crafts';

const one: Programs = { open: '1', list: [{ id: '1', name: 'Quiz', code: 'a' }] };
describe('Python Editor programs', () => {
  it('opens a new program and keeps names different', () => {
    const two = addProgram(one, 'Quiz', 'b');
    expect(two.list.map((p) => p.name)).toEqual(['Quiz', 'Quiz 2']);
    expect(two.open).toBe('2');
  });
  it('moves to a neighbour after a delete, and never runs out', () => {
    const two = addProgram(one, 'Game', 'b');
    expect(removeProgram(two, '2')).toEqual(one);
    expect(removeProgram(one, '1').list).toHaveLength(1);
    expect(removeProgram(one, '1').list[0].code).toBe('');
  });
  it('makes safe file names', () => {
    expect(fileName('Rock, paper, scissors!')).toBe('rock_paper_scissors.py');
    expect(fileName('  ')).toBe('program.py');
  });
});

describe('CodeCraft in the lesson builder', () => {
  const picks = craftPicks('codecraft');
  it('offers lessons, puzzles, challenges and algorithms, each once', () => {
    expect(new Set(picks.map((p) => p.ref)).size).toBe(picks.length);
    for (const start of ['code.py.', 'code.learn.', 'code.puzzle.', 'code.algo.']) expect(picks.some((p) => p.ref.startsWith(start)), start).toBe(true);
  });
  it('reads whether the pupil finished', () => {
    const store = { getItem: () => JSON.stringify({ 'code.algo.bubble-sort': { best: 1, max: 1, attempts: 2, passed: true, at: '' } }) };
    expect(craftProgress(store, 'codecraft', 'code.algo.bubble-sort')?.done).toBe(true);
    expect(craftProgress(store, 'codecraft', 'code.puzzle.one-short')?.done).toBe(false);
  });
});
