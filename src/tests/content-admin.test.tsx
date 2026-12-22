// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { source as bundled, sourceCsItems as bundledCsItems } from '../../scripts/content/source';

import {
  itemToRow,
  rowToItem,
  usable,
  type QuestionRow,
} from '../examprep/content/map';
import { mark } from '../examprep/marking';
import type { ItemKind } from '../examprep/types';
import {
  isContentAdmin,
  type QuestionSummary,
  type Start,
} from '../content-admin/api';
import { place, remove, renumber, totals } from '../content-admin/builder';
import { filterQuestions, inSpec, NO_FILTERS } from '../content-admin/filters';
import {
  csvTemplate,
  exportJson,
  jsonTemplate,
  readFile,
} from '../content-admin/importer';
import { blankItem, changeKind } from '../content-admin/templates';
import { KindFields } from '../content-admin/kinds';
import ContentAdmin from '../content-admin/ContentAdmin';
import { Learning } from '../learning/session';

const COURSE = 'j836-r050';
const kinds = [
  'choice',
  'multi',
  'match',
  'short',
  'table',
  'label',
  'categorise',
  'hierarchy',
  'written',
  'practical',
] as ItemKind[];
const start: Start = {
  courses: bundled.qualifications,
  units: [
    {
      id: COURSE,
      course: COURSE,
      code: 'R050',
      title: 'IT in the digital world',
      minutes: 90,
      marks: 70,
      structure: { A: 15, B: 55 },
    },
  ],
  topics: bundled.topics
    .filter((t) => t.qualification === COURSE)
    .map((t) => ({ ...t, unit: COURSE, course: COURSE })),
  specs: bundled.specs
    .filter((s) => s.course === COURSE)
    .map((s) => {
      const topic = bundled.topics.find(
        (t) => t.qualification === COURSE && t.code === s.topic,
      )!;
      return {
        unit: COURSE,
        course: COURSE,
        code: s.code,
        topic: topic.id,
        topicCode: topic.code,
        title: s.title,
        elements: s.elements,
        target: 6,
      };
    }),
  types: kinds.map((kind) => ({ kind, label: kind, protectable: true })),
  scenarios: [],
};
const spec = start.specs[0];
const at = {
  qualification: COURSE,
  unit: COURSE,
  topic: spec.topic,
  subtopic: 'x',
  spec: spec.code,
};
afterEach(cleanup);

describe('who can open content management', () => {
  const user = (over: object) =>
    ({
      id: 'u',
      email_confirmed_at: '2026-01-01',
      app_metadata: {},
      user_metadata: {},
      ...over,
    }) as unknown as User;
  it('needs the protected role, not the teacher role or a self-set one', () => {
    expect(
      isContentAdmin(user({ app_metadata: { itcraft_admin: true } })),
    ).toBe(true);
    expect(
      isContentAdmin(user({ app_metadata: { itcraft_role: 'teacher' } })),
    ).toBe(false);
    expect(
      isContentAdmin(user({ user_metadata: { itcraft_admin: true } })),
    ).toBe(false);
    expect(
      isContentAdmin(user({ app_metadata: { itcraft_admin: 'true' } })),
    ).toBe(false);
    expect(
      isContentAdmin(
        user({
          app_metadata: { itcraft_admin: true },
          email_confirmed_at: null,
        }),
      ),
    ).toBe(false);
    expect(
      isContentAdmin(
        user({ app_metadata: { itcraft_admin: true }, is_anonymous: true }),
      ),
    ).toBe(false);
    expect(isContentAdmin(null)).toBe(false);
  });
  it('asks the server for nothing when the role is missing', () => {
    const rpc = vi.fn();
    render(
      <Learning.Provider
        value={{
          client: { rpc } as unknown as SupabaseClient,
          user: user({ app_metadata: { itcraft_role: 'teacher' } }),
          visitor: null,
          start: () => {},
        }}
      >
        <MemoryRouter initialEntries={['/content-admin/questions']}>
          <ContentAdmin />
        </MemoryRouter>
      </Learning.Provider>,
    );
    expect(
      screen.getByRole('heading', { name: 'Administrators only' }),
    ).toBeTruthy();
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe('question forms', () => {
  it('starts every question type in a shape the app can open', () => {
    for (const k of kinds) {
      const row = JSON.parse(
        JSON.stringify({ ...itemToRow(blankItem(k, at)), id: 'new' }),
      ) as QuestionRow;
      expect(usable(row), k).toBe(true);
      expect(() => mark(rowToItem(row), undefined), k).not.toThrow();
    }
  });
  it('keeps the wording and place when the type changes', () => {
    const from = {
      ...blankItem('choice', at),
      id: 'q-1',
      prompt: 'Name a device.',
      marks: 3,
      tags: ['a'],
    };
    for (const k of kinds)
      expect(changeKind(from, k)).toMatchObject({
        kind: k,
        id: 'q-1',
        prompt: 'Name a device.',
        marks: 3,
        tags: ['a'],
        spec: spec.code,
      });
  });
  it('shows a form for every existing question without changing it', () => {
    for (const k of kinds) {
      const item = [...bundled.items, ...bundledCsItems].find(
        (i) => i.kind === k,
      )!;
      const set = vi.fn();
      const { container } = render(<KindFields item={item} set={set} />);
      expect(
        container.querySelectorAll('input, select, textarea').length,
        k,
      ).toBeGreaterThan(1);
      expect(set).not.toHaveBeenCalled();
      cleanup();
    }
  });
  it('keeps the right option marked when an earlier one is removed', () => {
    const item = {
      ...blankItem('choice', at),
      options: ['a', 'b', 'c'],
      answer: 2,
      traps: { 0: 'x', 1: 'y' },
    } as never;
    const set = vi.fn();
    render(<KindFields item={item} set={set} />);
    fireEvent.click(screen.getByRole('button', { name: 'Remove option 1' }));
    expect(set).toHaveBeenCalledWith({
      options: ['b', 'c'],
      answer: 1,
      traps: { 0: 'y' },
    });
  });
  it('reads accepted answers and their variations', () => {
    const set = vi.fn();
    render(<KindFields item={blankItem('short', at)} set={set} />);
    fireEvent.change(screen.getByLabelText('Accepted answers'), {
      target: { value: 'malware\nDoS | denial of service\n' },
    });
    expect(set).toHaveBeenLastCalledWith({
      accept: [['malware'], ['DoS', 'denial of service']],
    });
  });
});

describe('paper builder', () => {
  const s = () => [
    {
      title: 'A',
      letter: 'A',
      items: [{ id: 'q1' }, { id: 'q2' }, { id: 'q3' }],
    },
    { title: 'B', letter: 'B', items: [{ id: 'q4' }] },
  ];
  const ids = (x: ReturnType<typeof s>) =>
    x.map((y) => y.items.map((i) => i.id).join(' '));
  it('moves, inserts and removes without losing or repeating a question', () => {
    expect(ids(place(s(), 'q1', { section: 0, index: 3 }) as never)).toEqual([
      'q2 q3 q1',
      'q4',
    ]);
    expect(ids(place(s(), 'q3', { section: 0, index: 0 }) as never)).toEqual([
      'q3 q1 q2',
      'q4',
    ]);
    expect(ids(place(s(), 'q2', { section: 1, index: 0 }) as never)).toEqual([
      'q1 q3',
      'q2 q4',
    ]);
    expect(ids(place(s(), 'new', { section: 1, index: 1 }) as never)).toEqual([
      'q1 q2 q3',
      'q4 new',
    ]);
    expect(ids(place(s(), 'q2', { section: 0, index: 1 }) as never)).toEqual([
      'q1 q2 q3',
      'q4',
    ]);
    expect(ids(remove(s(), 'q4') as never)).toEqual(['q1 q2 q3', '']);
  });
  it('numbers questions and gives grouped parts one number', () => {
    const group: Record<string, string> = { q2: '7', q3: '7' };
    const out = renumber(s(), (id) => ({ group: group[id] }) as never).flatMap(
      (x) => x.items,
    );
    expect(out).toEqual([
      { id: 'q1', number: '1' },
      { id: 'q2', number: '2', part: '(a)' },
      { id: 'q3', number: '2', part: '(b)' },
      { id: 'q4', number: '3' },
    ]);
  });
  it('adds up the marks', () => {
    expect(totals(s(), (id) => Number(id[1]))).toEqual({
      each: [6, 4],
      letters: { A: 6, B: 4 },
      all: 10,
    });
  });
});

describe('finding questions', () => {
  it('matches a reference and everything below it', () => {
    expect(inSpec('2.1.3', '2.1')).toBe(true);
    expect(inSpec('2.10', '2.1')).toBe(false);
    const q = (o: object) =>
      ({
        id: 'a',
        unit: 'u',
        spec: '2.1',
        kind: 'choice',
        prompt: 'Router',
        source: '',
        tags: [],
        status: 'draft',
        problems: 0,
        papers: [],
        ...o,
      }) as unknown as QuestionSummary;
    const list = [
      q({ id: 'a' }),
      q({ id: 'b', spec: '2.10' }),
      q({ id: 'c', prompt: 'Switch', tags: ['quick-marks'] }),
    ];
    const ids = (f: object) =>
      filterQuestions(list, { ...NO_FILTERS, ...f }).map((x) => x.id);
    expect(ids({ spec: '2.1' })).toEqual(['a', 'c']);
    expect(ids({ text: 'router' })).toEqual(['a', 'b']);
    expect(ids({ show: 'quick' })).toEqual(['c']);
  });
});

describe('import', () => {
  it('accepts its own templates', () => {
    for (const t of [
      csvTemplate(COURSE, spec.code),
      jsonTemplate(COURSE, spec.code),
    ]) {
      const { drafts, error } = readFile(t, start, COURSE);
      expect(error).toBeUndefined();
      expect(drafts.map((d) => d.error).filter(Boolean)).toEqual([]);
      for (const d of drafts) {
        expect(usable({ ...d.row!, id: 'x' })).toBe(true);
        expect(d.row!.topic).toBe(spec.topic);
      }
    }
  });
  it('makes CSV questions that mark correctly', () => {
    const rows = readFile(
      csvTemplate(COURSE, spec.code),
      start,
      COURSE,
    ).drafts.map((d) => rowToItem({ ...d.row!, id: 'x' }));
    expect(mark(rows[0], 1).score).toBe(1);
    expect(mark(rows[1], [0, 2]).score).toBe(2);
    expect(
      mark(rows[2], { answers: ['Malware', 'DDoS', 'hackers'] }).score,
    ).toBe(3);
    expect(mark(rows[3], { 0: 0, 1: 1 }).score).toBe(2);
  });
  it('exports questions that import unchanged', () => {
    const rows = bundled.items.map(
      (i) => JSON.parse(JSON.stringify(itemToRow(i))) as QuestionRow,
    );
    const scenarios = [
      ...new Set(rows.map((r) => r.scenario).filter(Boolean)),
    ].map((id) => ({
      id: id!,
      course: COURSE,
      title: id!,
      paragraphs: [],
      facts: [],
    }));
    const back = readFile(exportJson(rows, scenarios), start, COURSE);
    expect(back.drafts.filter((d) => d.error)).toEqual([]);
    expect(back.drafts.map((d) => d.row)).toEqual(
      rows.map(({ status: _s, version: _v, ...r }) => r),
    );
  });
  it('explains what is wrong with a row and keeps the others', () => {
    const csv = `type,question,spec,options,correct
choice,Good,${spec.code},a;b,A
choice,Bad key,${spec.code},a;b,D
choice,Bad place,99.9,a;b,A
wizard,Bad type,${spec.code},a;b,A
choice,,${spec.code},a;b,A`;
    const d = readFile(csv, start, COURSE).drafts;
    expect(d.map((x) => !!x.row)).toEqual([true, false, false, false, false]);
    expect(d[1].error).toMatch(/not one of the options/);
    expect(d[2].error).toMatch(/99.9/);
    expect(readFile('{"questions":', start, COURSE).error).toMatch(
      /not valid JSON/,
    );
    expect(readFile('a,b\n1,2', start, COURSE).error).toMatch(
      /Missing columns/,
    );
  });
});
