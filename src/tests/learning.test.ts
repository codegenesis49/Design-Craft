import { it, expect } from 'vitest';
import type { User } from '@supabase/supabase-js';
import { validateMapping } from '../learning/Connection';
import { initial, type Control, persistable } from '../learning/model';
import { plan, required, testPlan, verify } from '../learning/require';
import { projects, questions } from '../learning/workbook';
import { matches } from '../learning/Testing';
import { identify, marks, workbook } from '../sqlcraft/year11';
import { teacher } from '../learning/session';
import type { Reply } from '../sqlcraft/engine';
const name: Control = {
  id: 'txt_1',
  type: 'text',
  label: 'First Name',
  dataType: 'String',
  verification: 'none',
  verificationTargetId: '',
  validations: { presence: true },
};
const table: Reply['schema'][number] = {
  name: 'Visitors',
  records: 0,
  foreignKeys: [],
  columns: [
    [0, 'ID', 'INTEGER', 1, null, 1],
    [1, 'FirstName', 'TEXT', 1, null, 0],
    [2, 'Age', 'INTEGER', 0, null, 0],
  ],
};
it('uses the eight database questions and separates the two written marks', () => {
  expect(marks.reduce((a, b) => a + b)).toBe(24);
  expect(workbook).toHaveLength(8);
  expect(JSON.stringify(workbook)).not.toMatch(/cataloguecode|RnB|python/i);
  expect(identify(['tblMusic', '7', 'TrackID, Title, Grammy', '20'])).toBe(2);
  expect(identify(['tblMusic', '7', 'Title,Title,Title', '20'])).toBe(1);
  expect(identify(['tblMusic', '6', 'Title, Artist, CatalogueCode', '6'])).toBe(
    0,
  );
});
it('requires a verified account and administrator metadata', () => {
  const user = {
    email_confirmed_at: 'verified',
    user_metadata: { account_type: 'teacher', itcraft_role: 'teacher' },
  } as unknown as User;
  expect(teacher(user)).toBe(false);
  expect(teacher({ ...user, app_metadata: { itcraft_role: 'teacher' } })).toBe(
    true,
  );
  expect(
    teacher({
      ...user,
      email_confirmed_at: undefined,
      app_metadata: { itcraft_role: 'teacher' },
    }),
  ).toBe(false);
});
it('checks database-generated keys, types, required columns and duplicate mappings', () => {
  expect(validateMapping([name], table, { txt_1: 'FirstName' })).toEqual([
    ['txt_1', 'FirstName'],
  ]);
  for (const target of ['Age', 'ID', 'Deleted', ''])
    expect(() => validateMapping([name], table, { txt_1: target })).toThrow();
  expect(() =>
    validateMapping([name, { ...name, id: 'two' }], table, {
      txt_1: 'FirstName',
      two: 'FirstName',
    }),
  ).toThrow(/once/);
  expect(() =>
    validateMapping([{ ...name, dataType: 'Integer' }], table, {
      txt_1: 'Age',
    }),
  ).toThrow(/required/);
});
it('keeps credentials and confirmation values out of inserts even with stale mapping IDs', () => {
  for (const f of [
    { ...name, type: 'password' },
    { ...name, label: 'Confirm Email' },
    { ...name, verification: 'doubleEntryLinked' },
    { ...name, label: 'Password' },
  ]) {
    expect(persistable(f)).toBe(false);
    expect(() => validateMapping([f], table, { txt_1: 'FirstName' })).toThrow();
  }
});
it('distinguishes workbook pathways and never fills in learner results', () => {
  const w = initial('NovaFest'),
    advanced = { ...w, level: 'Advanced' };
  expect(plan(projects[0], w)).toHaveLength(5);
  expect(plan(projects[0], advanced)).toHaveLength(8);
  expect(plan(projects[1], { ...w, level: 'Intermediate' })).toHaveLength(7);
  expect(testPlan(projects[0], advanced)).toHaveLength(12);
  expect(testPlan(projects[1], advanced)).toHaveLength(13);
  expect(
    testPlan(projects[1], advanced).every(
      (t) => !t.actual && t.result === 'Not tested',
    ),
  ).toBe(true);
  expect(questions).toHaveLength(13);
});
it('only accepts matching validation errors', () => {
  const t = testPlan(projects[0], initial('Registration'))[0];
  expect(matches(t, 'This field cannot be left blank.')).toBe(true);
  expect(matches(t, 'This must be a whole number.')).toBe(false);
  expect(matches(t, 'Accepted')).toBe(false);
});
it('checks designs, feedback and navigation using the actual work', async () => {
  const p = projects[0],
    w = initial(p.title);
  for (const step of [1, 2, 3, 4, 5, 6, 7, 8, 9])
    expect(await verify('test', p, w, step)).toBeTruthy();
  const button = {
    ...name,
    type: 'submit',
    actions: [
      { kind: 'Validate form' },
      { kind: 'Insert database record' },
      { kind: 'Navigate to screen', target: 'welcome' },
    ],
  };
  w.form = {
    current: 'main',
    counters: {},
    screens: [
      { id: 'main', name: 'Registration', fields: [name, button] },
      {
        id: 'welcome',
        name: 'Welcome',
        fields: [{ ...name, type: 'label', label: 'Hello' }],
      },
    ],
  };
  expect(required(p, w, 1)[0].ok).toBe(true);
  expect(await verify('test', p, w, 6)).toBe('');
  button.actions.reverse();
  expect(await verify('test', p, w, 6)).toBeTruthy();
  // Events written in the Backend code editor count too.
  const coded = {
    ...button,
    actions: undefined,
    events: {
      on_click: {
        mode: 'code',
        actions: [],
        code: 'if not form.validate():\n    fail("Check the form.")\nrecord_id = db.insert("tblVisitors")\nnavigate("Welcome")\n',
      },
    },
  };
  w.form.screens[0].fields = [name, coded];
  expect(await verify('test', p, w, 6)).toBe('');
});
