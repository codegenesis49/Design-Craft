// Aims for the chosen topics, and the text that goes to an AI assistant and back.
import { describe, expect, it } from 'vitest';
import { aimsFor, asText, fromText, lines, type AimRow } from '../lessons/aims';
import type { Bank } from '../lessons/api';

const bank = {
  courses: [{ id: 'c', title: 'C' }], units: [{ id: 'u', course: 'c', code: 'U', title: 'Unit' }], topics: [{ id: 'a', unit: 'u', code: '1', title: 'A' }, { id: 'b', unit: 'u', code: '2', title: 'B' }],
  specs: [{ unit: 'u', topic: 'a', code: '1.1', title: 'P1' }, { unit: 'u', topic: 'a', code: '1.2', title: 'P2' }, { unit: 'u', topic: 'b', code: '2.1', title: 'P3' }],
  subtopics: [{ id: 'x', topic: 'b', code: '2.1', title: 'X' }, { id: 'y', topic: 'b', code: '2.1', title: 'Y' }], questions: [], families: [], types: [],
} as unknown as Bank;
const row = (id: string, topic: string, n = 3): AimRow => ({ id, topic, unit: 'u', course: 'c', code: '1', title: 'T ' + id, version: 1, ...(Object.fromEntries(['objectives', 'criteria', 'questions'].map((k) => [k, Array.from({ length: n }, (_, i) => `${id} ${k} ${i + 1}`)])) as Pick<AimRow, 'objectives' | 'criteria' | 'questions'>) });
const rows = [row('t|a', 'a'), row('s|u|1.1', 'a'), row('s|u|1.2', 'a'), row('t|b', 'b'), row('b|x', 'b')];

describe('aims for the chosen places', () => {
  it('uses the point that was chosen', () => expect(aimsFor(['s|u|1.1'], rows, bank).objectives).toEqual(['s|u|1.1 objectives 1', 's|u|1.1 objectives 2', 's|u|1.1 objectives 3']));
  it('uses the topic when all of it is chosen', () => {
    for (const p of [['t|a'], ['s|u|1.1', 's|u|1.2']]) expect(aimsFor(p, rows, bank).questions[0]).toBe('t|a questions 1');
    expect(aimsFor(['b|x', 'b|y'], rows, bank).criteria[0]).toBe('t|b criteria 1');
  });
  it('takes turns between places and stops at six', () => {
    const l = aimsFor(['s|u|1.1', 'b|x'], rows, bank).objectives;
    expect(l.slice(0, 2)).toEqual(['s|u|1.1 objectives 1', 'b|x objectives 1']);
    expect(l).toHaveLength(6);
  });
  it('falls back to the topic, and gives nothing for a unit', () => {
    expect(aimsFor(['b|y'], rows, bank).objectives[0]).toBe('t|b objectives 1');
    expect(aimsFor(['u|u'], rows, bank)).toEqual({ objectives: [], criteria: [], questions: [] });
  });
});

describe('text for an AI assistant', () => {
  it('comes back the same', () => expect(fromText(asText(rows), rows)).toEqual({ changed: [], problems: [] }));
  it('finds what changed, whatever the assistant adds', () => {
    const reply = 'Sure! Here you go:\n```\n**[t|a] 1 T t|a**\n\n### Learning objectives\n* Better one\n1. Better two\n**Success criteria:**\n- I can\nKey questions\n- Why?\n```';
    const { changed, problems } = fromText(reply, rows);
    expect(problems).toEqual([]);
    expect(changed).toMatchObject([{ id: 't|a', objectives: ['Better one', 'Better two'], criteria: ['I can'], questions: ['Why?'], version: 1 }]);
  });
  it('refuses unknown topics, missing lists and other text', () => {
    expect(fromText('[t|zz] Z', rows).problems[0]).toMatch(/no topic called/);
    expect(fromText('[t|a] A\nKey questions\n- Why?', rows).problems).toHaveLength(2);
    expect(fromText('Hello', rows).problems).toHaveLength(1);
  });
  it('keeps numbers that belong to the sentence', () => expect(lines('- 8 bits make a byte\n2. Next\n\n')).toEqual(['8 bits make a byte', 'Next']));
});
