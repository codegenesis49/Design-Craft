// @vitest-environment jsdom
// Topics 2 to 5: plain, readable lessons, questions about the names of the
// Acts, and Quick Marks tests without two questions that are nearly the same.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { context, families } from '../../scripts/content/curriculum/question-context';
import { ta2 } from '../../scripts/content/curriculum/ta2';
import { ta3 } from '../../scripts/content/curriculum/ta3';
import { ta4 } from '../../scripts/content/curriculum/ta4';
import { ta5 } from '../../scripts/content/curriculum/ta5';
import { mark, marksItself } from '../examprep/marking';
import { choose } from '../examprep/quick/session';
import type { Item } from '../examprep/types';
import { Learning } from '../learning/session';
import { plain, TopicSections, wordsOf, type Block } from '../lessons/TopicBody';

afterEach(cleanup);
const units = [ta2, ta3, ta4, ta5];
const questions = units.flatMap((u) => u.questions);
const said = (b: Block): string[] => ('text' in b && b.text ? [b.text] : []).concat(b.type === 'summary' ? b.points : [], b.type === 'misconception' ? [b.wrong] : []);

describe('the lessons for Topics 2 to 5', () => {
  it('use short sentences and short paragraphs', () => {
    const long: string[] = [];
    for (const u of units) for (const page of u.pages) for (const s of page.body.sections)
      for (const text of (s.blocks ?? []).filter((b) => b.type !== 'worked_example').flatMap(said).flatMap((t) => plain(t).split(/\n+/))) {
        if (text.split(/\s+/).length > 45) long.push(text);
        for (const sentence of text.split(/(?<=[.?!])\s+/)) if (sentence.split(/\s+/).length > 22) long.push(sentence);
      }
    expect(long).toEqual([]);
  });
  it('show strong words in bold, and never the stars', () => {
    const sections = ta4.pages[0].body.sections;
    render(<Learning.Provider value={{ user: null, client: null } as never}><MemoryRouter><TopicSections sections={sections} /></MemoryRouter></Learning.Provider>);
    expect(document.querySelectorAll('strong').length).toBeGreaterThan(5);
    expect(document.body.textContent).not.toContain('**');
    expect(screen.getAllByRole('heading').length).toBeGreaterThan(5);
    for (const u of units) for (const p of u.pages) for (const s of p.body.sections) expect(wordsOf(s)).not.toContain('**');
  });
});

describe('typing the name of an Act', () => {
  const type = (id: string, ...answers: string[]) => mark(questions.find((q) => q.id === id)!, { answers }).score;
  it('marks itself', () => expect(questions.filter((q) => q.id.startsWith('ta4-type-')).every(marksItself)).toBe(true));
  it.each([
    ['ta4-type-misuse', ['Computer Misuse Act', 'the computer misuse act 1990', 'Computor Missuse Act', 'CMA', 'computer misuse']],
    ['ta4-type-copyright', ['Copyright, Designs and Patents Act', 'copyright designs & patents act 1988', 'Copyright Design and Patent Act', 'Copyright Act', 'copywrite act', 'Copy right designs and patents act', 'Copyright, Desings and Pattents Act', 'CDPA']],
    ['ta4-type-data', ['Data Protection Act', 'Data Protection Act 2018', 'data protecion act', 'DPA', 'GDPR', 'Data Protection']],
    ['ta4-type-freedom', ['Freedom of Information Act', 'freedom of infomation act', 'Freedom of Information', 'FOI Act', 'FOI', 'fredom of imformation act 2000']],
    ['ta4-type-safety', ['Health and Safety at Work Act', 'Health & Safety at Work Act 1974', 'health and saftey at work act', 'Health and Safety Act', 'HASAWA', 'Health and Safety']],
  ])('%s accepts the name and close spellings', (id, answers) => {
    for (const a of answers) expect([a, type(id, a)]).toEqual([a, 1]);
  });
  it('does not accept a different Act, or a description', () => {
    const names = { misuse: 'Computer Misuse Act', copyright: 'Copyright Act', data: 'Data Protection Act', freedom: 'Freedom of Information Act', safety: 'Health and Safety at Work Act' };
    for (const [k] of Object.entries(names)) for (const [other, name] of Object.entries(names)) expect([k, name, type('ta4-type-' + k, name)]).toEqual([k, name, k === other ? 1 : 0]);
    for (const a of ['hacking', 'computer', 'act', 'not the Computer Misuse Act', 'data']) expect(type('ta4-type-misuse', a)).toBe(0);
  });
  it('gives one mark for each different Act', () => {
    expect(type('ta4-type-three', 'data protection act', 'CMA', 'copyright act')).toBe(3);
    expect(type('ta4-type-three', 'data protection act', 'GDPR', 'freedom of information act')).toBe(1);
  });
});

describe('similar questions', () => {
  const family = new Map(families.flatMap((f) => f.questions.map((q) => [q, f.id] as const)));
  it('never puts two from one family in a test while there is something else to ask', () => {
    const pool = questions.filter((q) => q.spec === '4.4' || q.spec === '4.1').map((q) => ({ ...q, status: 'published', family: family.get(q.id) }) as Item);
    const twin = pool.find((q) => q.id === 'ta4-law-match')!;
    pool.push({ ...twin, id: 'se-12a' }, { ...twin, id: 'cn-19a' });
    for (let i = 0; i < 60; i++) {
      const got = choose({ pool, attempts: {}, filters: { source: 'topic', topic: 'r050-ta4', size: 10 }, seed: 's' + i });
      const kinds = got.map((id) => family.get(id)).filter(Boolean);
      expect(new Set(kinds).size).toBe(kinds.length);
      expect(got.length).toBe(10);
    }
  });
  it('introduce the organisation in simple words', () => {
    for (const [id, text] of Object.entries(context)) for (const s of text.split(/(?<=[.?!])\s+/)) expect([id, s.split(' ').length <= 24]).toEqual([id, true]);
  });
});
