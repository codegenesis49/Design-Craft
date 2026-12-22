import { useWorkspace } from '../data/workspace';
import { useEffect, useRef, useState } from 'react';
import type { projects } from './workbook';
export type Brief = (typeof projects)[number];
export const stages = [
  'Client brief',
  'Design registration screen',
  'Data validation',
  'Verification',
  'Create database',
  'Connect form to database',
  'Create welcome screen',
  'Technical testing',
  'Retrieve records',
  'User testing and evaluation',
];
export const skills = [
  'Presence checks',
  'Data type checks',
  'Range checks',
  'Length checks',
  'Format checks',
  'Lookup checks',
  'Input masks',
  'Verification',
];
export const rules = [
  'presence',
  'typeCheck',
  'rangeCheck',
  'lengthCheck',
  'formatCheck',
  'lookupCheck',
  'inputMask',
  'verification',
];
export type Action = { kind: string; target?: string };
export type Control = {
  id: string;
  type: string;
  label: string;
  dataType: string;
  verification: string;
  verificationTargetId: string;
  manualVerificationValue?: string;
  validations: Record<string, any>;
  actions?: Action[];
};
export type Screen = {
  id: string;
  name: string;
  fields: Control[];
  device?: unknown;
};
export type Design = {
  screens: Screen[];
  current: string;
  counters: Record<string, number>;
};
export type Mapping = {
  database: string;
  table: string;
  columns: Record<string, string>;
  screen: string;
};
export type TestRow = {
  field: string;
  method: string;
  value: string;
  expected: string;
  actual: string;
  result: string;
  kind: string;
};
export type Work = {
  title: string;
  step: number;
  level: string;
  done: number[];
  form?: Design;
  connection?: Mapping;
  tests?: TestRow[];
  feedback: string[];
  updated?: number;
  submitted?: number;
  database?: string;
  table?: string;
  queries?: string[];
  skillPassed?: boolean;
};
export const initial = (title: string): Work => ({
  title,
  step: 0,
  level: 'Foundation',
  done: [],
  feedback: [],
});
export function useWork(id: string, title: string) {
  const { storage } = useWorkspace();
  const key = 'lab.work.' + id;
  const [error, setError] = useState('');
  const [loaded] = useState(() => {
    try {
      return {
        work: (JSON.parse(storage.getItem(key) || 'null') ??
          initial(title)) as Work,
        invalid: false,
      };
    } catch {
      return { work: initial(title), invalid: true };
    }
  });
  const [work, setWork] = useState(loaded.work);
  const unsaved = !!error;
  useEffect(() => {
    if (!unsaved) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsaved]);
  const ref = useRef(work);
  // `keep` lists finished stages that a form change has not affected.
  function save(patch: Partial<Work>, keep: number[] = []) {
    if (patch.form && ref.current.form) {
      const fields = (d: Design) =>
        JSON.stringify(d.screens.map((s) => s.fields));
      if (fields(patch.form) !== fields(ref.current.form)) {
        patch.skillPassed = false;
        patch.submitted = undefined;
        if (ref.current.tests)
          patch.tests = ref.current.tests.map((row) => ({
            ...row,
            result: 'Not tested',
            actual: '',
          }));
        patch.done = ref.current.done.filter(
          (n) => ![1, 2, 3, 5, 6, 7, 9].includes(n) || keep.includes(n),
        );
      }
    }
    if (!patch.done && (patch.tests || patch.feedback || patch.connection)) {
      patch.done = ref.current.done.filter(
        (n) =>
          n !== 9 &&
          !(n === 7 && patch.tests) &&
          !(n === 5 && patch.connection),
      );
      patch.submitted = undefined;
    }
    const updated = Date.now(),
      next = { ...ref.current, ...patch, updated };
    try {
      if (loaded.invalid) throw Error('Could not read work');
      const index = JSON.parse(storage.getItem('lab.index') || '{}');
      if (!Object.hasOwnProperty.call(index, id) || index[id] !== next.title)
        storage.setItem(
          'lab.index',
          JSON.stringify({ ...index, [id]: next.title }),
        );
      storage.setItem(key, JSON.stringify(next));
      setError('');
    } catch {
      setError(
        'Saving failed. Keep this page open and free up browser storage.',
      );
    }
    setWork(next);
    ref.current = next;
  }
  return { work, save, error };
}
export function useWorkList() {
  const { storage } = useWorkspace();
  try {
    return Object.keys(JSON.parse(storage.getItem('lab.index') || '{}'))
      .map((id) => ({
        id,
        work: JSON.parse(storage.getItem('lab.work.' + id) || 'null') as Work,
      }))
      .filter((x) => x.work)
      .sort((a, b) => (b.work.updated ?? 0) - (a.work.updated ?? 0));
  } catch {
    return [];
  }
}
export const formPath = (id: string) =>
  id.startsWith('skill-')
    ? '/formcraft/challenges/' + id.slice(6)
    : '/formcraft/forms/' + id;
export const normal = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
export function persistable(c: Control) {
  return (
    !['password', 'submit', 'label', 'confirm'].includes(c.type) &&
    c.verification !== 'doubleEntryLinked' &&
    !/pass(word|code)|confirm|repeat|verify|pin/i.test(c.label)
  );
}
