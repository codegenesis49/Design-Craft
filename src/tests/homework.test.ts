// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { destination, forget, recall, remember } from '../auth/pending';
import { homeworkLink, localInput, timeLeft, type Results } from '../homework/api';
import { autoMark, strip, total, unrecorded } from '../homework/marks';
import type { Item } from '../examprep/types';

afterEach(() => localStorage.clear());

describe('the page kept while a pupil signs up', () => {
  it('accepts only pages of this site that need an account', () => {
    expect(destination({ pathname: '/h/ABCD2345' })).toEqual({ pathname: '/h/ABCD2345', search: '' });
    expect(destination({ pathname: '/dashboard/class', search: '?code=AB12' })?.search).toBe('?code=AB12');
    for (const pathname of ['//evil.test', 'https://evil.test', '/h/../x/y', '/hello', '', undefined])
      expect(destination({ pathname })).toBeNull();
    expect(destination({ pathname: '/dashboard', search: '?a="><script>' })?.search).toBe('');
  });
  it('is read back until it is reached, and for a week at most', () => {
    remember({ pathname: '/h/ABCD2345' });
    expect(recall()).toBe('/h/ABCD2345');
    forget();
    expect(recall()).toBeNull();
    localStorage.setItem('itcraft.pending', JSON.stringify({ pathname: '/h/ABCD2345', at: Date.now() - 8 * 86400_000 }));
    expect(recall()).toBeNull();
    localStorage.setItem('itcraft.pending', '{broken');
    expect(recall()).toBeNull();
  });
});

it('describes the time left and makes a link', () => {
  expect(timeLeft(-1)).toBe('Expired');
  expect(timeLeft(30_000)).toBe('Less than a minute left');
  expect(timeLeft(61 * 60_000)).toBe('1 hour 1 minute left');
  expect(timeLeft(49 * 3600_000)).toBe('2 days 1 hour left');
  expect(homeworkLink('ABCD2345')).toMatch(/#\/h\/ABCD2345$/);
  expect(localInput(new Date(2027, 0, 5, 9, 7))).toBe('2027-01-05T09:07');
});

const base = { topic: 't', qualification: 'q', specRef: '1', marks: 1, difficulty: 1, source: '' };
const choice = { ...base, id: 'a', kind: 'choice', prompt: 'Pick', options: ['x', 'y'], answer: 1, why: '' } as unknown as Item;
const written = { ...base, id: 'b', kind: 'written', marks: 4, prompt: 'Explain', points: [{ id: 'p', text: 'point' }] } as unknown as Item;

describe('automatic marks', () => {
  it('marks what the answer key decides and leaves written answers to the teacher', () => {
    expect(autoMark(choice, 1).marks).toBe(1);
    expect(autoMark(choice, 0).marks).toBe(0);
    expect(autoMark(written, { text: 'An answer' }).marks).toBeNull();
    expect(autoMark(written, undefined).marks).toBe(0);
  });
  it('ignores self-marking a pupil adds to an answer', () => {
    expect(strip({ text: 'x', self: 4, ticks: ['p'], level: 1, confirmed: true, assessed: true })).toEqual({ text: 'x' });
    expect(autoMark(written, { text: 'An answer', self: 4, ticks: ['p'], assessed: true }).marks).toBeNull();
  });
});

it('adds up marks, counts what is waiting, and records only handed-in work', () => {
  const items = [1, 2, 3].map((position) => ({ position, marks: 2, kind: 'activity', body: {} })) as unknown as Results['items'];
  expect(total(items, { 1: { response: {}, auto_marks: 1, teacher_marks: 2 }, 2: { response: {}, auto_marks: null } })).toEqual({ score: 2, waiting: 1 });
  expect(unrecorded({ items: [], pupils: [{ attempt: 'x', submitted_at: null, responses: {} }] } as unknown as Results)).toEqual([]);
});
