// Runs every code puzzle in Node Pyodide, so no answer can be wrong.
import { beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { markTrace, PUZZLES, type Fix, type Order } from '../labs/code/puzzles';
import { outputLines, testConfig } from '../labs/code/challenges';
import { taskProblem } from '../labs/code/lessons';
import { EXAMPLES } from '../labs/code/examples';
import type { PyResult } from '../labs/code/runtime';

let run: (code: string, cfg: string) => string;
beforeAll(async () => {
  const { loadPyodide } = await import(path.resolve('node_modules/pyodide/pyodide.mjs'));
  const py = await loadPyodide({ indexURL: path.resolve('node_modules/pyodide') + '/' });
  py.runPython(fs.readFileSync('src/labs/code/harness.py', 'utf8'));
  run = py.globals.get('_run');
}, 60000);
const py = (code: string, cfg: object = { world: 'console' }) => JSON.parse(run(code, JSON.stringify(cfg))) as PyResult;
const check = (p: Order | Fix, code: string) => taskProblem(p, p.tests.map((t) => py(code, testConfig(t))));

describe('Code puzzles', () => {
  it('has unique addresses', () => expect(new Set(PUZZLES.map((p) => p.slug)).size).toBe(PUZZLES.length));
  for (const p of PUZZLES)
    it(`${p.kind}: ${p.title}`, () => {
      if (p.kind === 'predict') {
        const r = py(p.code);
        expect(r.error?.type).toBe(p.fails);
        if (!p.fails) expect(outputLines(r).join('\n')).toBe(p.options[p.answer].text);
        expect(new Set(p.options.map((o) => o.text)).size).toBe(p.options.length);
      } else if (p.kind === 'order') {
        expect([...p.start].sort()).toEqual(p.lines.map((_, i) => i));
        expect(check(p, p.lines.join('\n'))).toBeNull();
        expect(check(p, p.start.map((i) => p.lines[i]).join('\n'))).toBeTruthy();
      } else if (p.kind === 'fix') {
        expect(check(p, p.answer)).toBeNull();
        expect(check(p, p.starter)).toBeTruthy();
      } else {
        const r = py(p.code, { world: 'console', stdin: p.inputs ?? [] });
        const rows = r.events.filter((e) => e.kind === 'print').map((e) => p.columns.map((c) => (c === 'Output' ? e.text! : e.vars[c])));
        expect(markTrace(p, rows).flat().every(Boolean), JSON.stringify(rows)).toBe(true);
        expect(rows.length).toBe(p.rows.length);
        expect(markTrace(p, []).flat().some(Boolean)).toBe(false);
      }
    });
});

describe('Example programs', () => {
  for (const e of EXAMPLES)
    it(e.name, () => {
      const r = py(e.code, { world: 'console', stdin: e.inputs });
      expect(r.error).toBeNull();
      expect(r.stopped).toBeNull();
      expect(outputLines(r).length).toBeGreaterThan(1);
    });
});
