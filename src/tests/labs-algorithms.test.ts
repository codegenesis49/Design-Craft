// Checks the animated searches and sorts against the Python shown beside them.
import { beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { ALGORITHMS, codeText, randomNumbers, readNumbers } from '../labs/code/algorithms';
import { outputLines } from '../labs/code/challenges';
import type { PyResult } from '../labs/code/runtime';

let run: (code: string, cfg: string) => string;
beforeAll(async () => {
  const { loadPyodide } = await import(path.resolve('node_modules/pyodide/pyodide.mjs'));
  const py = await loadPyodide({ indexURL: path.resolve('node_modules/pyodide') + '/' });
  py.runPython(fs.readFileSync('src/labs/code/harness.py', 'utf8'));
  run = py.globals.get('_run');
}, 60000);
const output = (code: string) => {
  const r = JSON.parse(run(code, JSON.stringify({ world: 'console' }))) as PyResult;
  expect(r.error, code).toBeNull();
  return outputLines(r).join('\n');
};

// A small repeatable random number generator.
function seeded(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
}

for (const a of ALGORITHMS)
  describe(a.title, () => {
    const cases: [number[], number][] = [[a.numbers, a.target ?? 0], [[1, 2], 2], [[4, 4, 4], 4], [[9, 8, 7, 6, 5, 4, 3, 2], 1], [[1, 2, 3, 4, 5], 6]];
    const random = seeded(7);
    for (let i = 0; i < 30; i++) {
      const r = randomNumbers(a, random);
      cases.push([r.numbers, r.target]);
    }
    if (a.slug === 'binary-search') for (const c of cases) c[0] = [...c[0]].sort((x, y) => x - y);

    it('ends with the same answer as the Python code', () => {
      for (const [numbers, target] of cases) {
        const steps = a.steps(numbers, target);
        const last = steps[steps.length - 1];
        const out = output(codeText(a.python(numbers, target)));
        if (a.kind === 'sort') {
          const order = [...last.cards].sort((x, y) => x.x - y.x).map((c) => c.value);
          expect(out).toBe(`[${order.join(', ')}]`);
          expect(order).toEqual([...numbers].sort((x, y) => x - y));
          expect(last.cards.every((c) => c.mark === 'done' && c.row === 0)).toBe(true);
        } else {
          const found = last.cards.find((c) => c.mark === 'found');
          expect(out).toBe(found ? `Found at ${found.id}` : 'Not in the list');
          expect(!!found).toBe(numbers.includes(target));
        }
      }
    });
    it('never loses or overlaps a card, and points at a real line', () => {
      for (const [numbers, target] of cases) {
        const tags = new Set(a.python(numbers, target).map((l) => l[1]));
        const exam = a.exam && new Set(a.exam(numbers, target).map((l) => l[1]));
        for (const s of a.steps(numbers, target)) {
          expect(s.cards.map((c) => c.id)).toEqual(numbers.map((_, i) => i));
          expect(tags.has(s.tag), s.tag).toBe(true);
          if (exam) expect(exam.has(s.tag), s.tag).toBe(true);
          for (const c of s.cards) for (const d of s.cards) if (c.id < d.id && c.row === d.row) expect(Math.abs(c.x - d.x), s.text).toBeGreaterThan(0.99);
        }
      }
    });
    it('asks questions with one right answer', () => {
      const asks = a.steps(a.numbers, a.target ?? 0).flatMap((s) => s.ask ?? []);
      expect(asks.length).toBeGreaterThan(3);
      for (const q of asks) {
        expect(q.options[q.answer]).toBeTruthy();
        expect(new Set(q.options).size).toBe(q.options.length);
      }
    });
  });

describe('Your own numbers', () => {
  it('reads a list and explains mistakes', () => {
    expect(readNumbers('5, 2 9', false)).toEqual([5, 2, 9]);
    expect(readNumbers('5, 2, 9', true)).toEqual([2, 5, 9]);
    expect(readNumbers('5, cat', false)).toMatch(/whole numbers/);
    expect(readNumbers('5', false)).toMatch(/between 2 and 8/);
  });
});
