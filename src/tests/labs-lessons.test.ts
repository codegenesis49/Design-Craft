// Runs every Learn Python example and every model answer in Node Pyodide.
import { beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { LESSONS, taskConfig, taskProblem, type Task } from '../labs/code/lessons';
import { challenge, outputLines } from '../labs/code/challenges';
import { consoleLines } from '../labs/code/PythonIDE';
import type { PyResult } from '../labs/code/runtime';

let run: (code: string, cfg: string) => string;
beforeAll(async () => {
  const { loadPyodide } = await import(path.resolve('node_modules/pyodide/pyodide.mjs'));
  const py = await loadPyodide({ indexURL: path.resolve('node_modules/pyodide') + '/' });
  py.runPython(fs.readFileSync('src/labs/code/harness.py', 'utf8'));
  run = py.globals.get('_run');
}, 60000);

const py = (code: string, cfg: object = { world: 'console' }) => JSON.parse(run(code, JSON.stringify(cfg))) as PyResult;
const check = (task: Task, code: string) => taskProblem(task, task.tests.map((t) => py(code, taskConfig(t))));

describe('Learn Python lessons', () => {
  it('has unique addresses and real challenges', () => {
    expect(new Set(LESSONS.map((l) => l.slug)).size).toBe(LESSONS.length);
    for (const l of LESSONS) if (l.challenge) expect(challenge(l.challenge), l.slug).toBeTruthy();
  });
  for (const l of LESSONS) {
    it(`${l.slug}: every example does what the lesson says`, () => {
      for (const p of l.parts) {
        for (const s of [...p.text, p.note ?? '', ...(p.table?.rows.flat() ?? [])]) expect(s.split('`').length % 2, s).toBe(1);
        if (!p.code) continue;
        const r = py(p.code, { world: 'console', stdin: p.inputs ?? [] });
        expect(r.error?.type ?? null, p.code).toBe(p.fails ?? null);
        expect(r.stopped, p.code).toBeNull();
        if (!p.fails) expect(outputLines(r).length, p.code).toBeGreaterThan(0);
      }
    });
    it(`${l.slug}: the answer passes and the starter does not`, () => {
      expect(check(l.task, l.task.answer)).toBeNull();
      expect(check(l.task, l.task.starter)).toBeTruthy();
    });
  }
  it('explains a mistake in plain English', () => {
    const { task } = LESSONS.find((l) => l.slug === 'data-types')!;
    expect(check(task, 'number = input("Number? ")\nprint(number + 1)\n')).toMatch(/When the user types 6: line 2\. You mixed text and a number/);
  });
});

describe('print() with end', () => {
  it('keeps text on one line in the output and in marking', () => {
    const r = py('for i in range(3):\n    print(i, end=" ")\nprint("go")\nprint("next")\n');
    expect(outputLines(r)).toEqual(['0 1 2 go', 'next']);
    expect(consoleLines(r.events).map((l) => l.text + (l.join ? '' : '\n')).join('')).toBe('0 1 2 go\nnext\n');
  });
  it('gives new random numbers for a new seed', () => {
    const code = 'import random\nprint(random.randint(1, 1000000))\n';
    expect(outputLines(py(code, { seed: 5 }))).not.toEqual(outputLines(py(code, { seed: 6 })));
  });
});
