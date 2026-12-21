// Runs every CodeCraft Python challenge against a model answer in Node
// Pyodide, and checks interactive input, step-through and the runtime version.
import { beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { CHALLENGE_DEFS, testConfig, outputLines, type ChallengeArtefact } from '../labs/code/challenges';
import { PYODIDE_VERSION, type PyResult } from '../labs/code/runtime';
import { friendlyError } from '../labs/code/PythonIDE';

let run: (code: string, cfg: string) => string;
beforeAll(async () => {
  const { loadPyodide } = await import(path.resolve('node_modules/pyodide/pyodide.mjs'));
  const py = await loadPyodide({ indexURL: path.resolve('node_modules/pyodide') + '/' });
  py.runPython(fs.readFileSync('src/labs/code/harness.py', 'utf8'));
  run = py.globals.get('_run');
}, 60000);

const py = (code: string, cfg: object) => JSON.parse(run(code, JSON.stringify(cfg))) as PyResult;

const ANSWERS: Record<string, string> = {
  greeting: 'name = input("What is your name? ")\nprint("Hello", name)\n',
  'next-birthday': 'age = input("How old are you? ")\nprint("Next year you will be", int(age) + 1)\n',
  'pass-or-fail': 'mark = int(input("Enter the mark to see if you pass: "))\nif mark >= 50:\n    print("Pass")\nelse:\n    print("Fail")\n',
  medals: 'score = int(input("Score: "))\nif score >= 90:\n    print("Gold")\nelif score >= 70:\n    print("Silver")\nelif score >= 50:\n    print("Bronze")\nelse:\n    print("Try again")\n',
  'times-table': 'n = int(input("Which times table? "))\nfor i in range(1, 11):\n    print(i, "x", n, "=", i * n)\n',
  password:
    'tries = 0\nguess = ""\nwhile tries < 3 and guess != "letmein":\n    guess = input("Password: ")\n    tries = tries + 1\n    if guess != "letmein":\n        print("Wrong password")\nif guess == "letmein":\n    print("Access granted")\nelse:\n    print("Locked out")\n',
  'running-total': 'total = 0\nn = int(input("Number: "))\nwhile n != 0:\n    total = total + n\n    n = int(input("Number: "))\nprint("Total:", total)\n',
  vowels: 'word = input("Word: ")\ncount = 0\nfor letter in word:\n    if letter.lower() in "aeiou":\n        count = count + 1\nprint(count)\n',
  'highest-score': 'scores = []\nfor i in range(5):\n    scores.append(int(input("Score: ")))\nhighest = scores[0]\nfor s in scores:\n    if s > highest:\n        highest = s\nprint("Highest:", highest)\n',
  'linear-search':
    'names = ["Ali", "Bea", "Cai", "Dev", "Eve"]\ntarget = input("Name to find: ")\nfound = False\nfor i in range(len(names)):\n    if names[i] == target:\n        print("Found at index", i)\n        found = True\nif not found:\n    print("Not found")\n',
  'area-function': 'def area(width, height):\n    return width * height\n\nw = int(input("Width: "))\nh = int(input("Height: "))\nprint("Area:", area(w, h))\n',
  validation: 'n = int(input("Number from 1 to 10: "))\nwhile n < 1 or n > 10:\n    print("Try again")\n    n = int(input("Number from 1 to 10: "))\nprint("Thank you")\n',
};

const attempt = (slug: string, code: string): ChallengeArtefact => {
  const { challenge } = CHALLENGE_DEFS.find((d) => d.challenge.slug === slug)!;
  return { code, ranCode: code, runs: Object.fromEntries(challenge.tests.map((t) => [t.id, py(code, testConfig(t))])) };
};

describe('CodeCraft Python challenges', () => {
  it('has a model answer for every challenge', () => {
    expect(Object.keys(ANSWERS).sort()).toEqual(CHALLENGE_DEFS.map((d) => d.challenge.slug).sort());
  });
  for (const { challenge, def } of CHALLENGE_DEFS) {
    it(`${challenge.slug}: full marks for the model answer`, () => {
      const r = def.mark(attempt(challenge.slug, ANSWERS[challenge.slug]));
      expect(r.criteria.filter((c) => !c.met).map((c) => [c.id, c.feedback])).toEqual([]);
    });
    it(`${challenge.slug}: the starter code does not pass`, () => {
      expect(def.mark(attempt(challenge.slug, challenge.starter)).score).toBeLessThan(def.mark(attempt(challenge.slug, ANSWERS[challenge.slug])).score);
    });
  }
  it('catches the > instead of >= boundary mistake', () => {
    const { def } = CHALLENGE_DEFS.find((d) => d.challenge.slug === 'pass-or-fail')!;
    const r = def.mark(attempt('pass-or-fail', ANSWERS['pass-or-fail'].replace('>=', '>')));
    const t = r.criteria.find((c) => c.id === 'test-boundary')!;
    expect(t.met).toBe(false);
    expect(t.misconception).toBe('boundary-value');
  });
  it('rejects max() in the highest score challenge', () => {
    const { def } = CHALLENGE_DEFS.find((d) => d.challenge.slug === 'highest-score')!;
    const code = 'scores = []\nfor i in range(5):\n    scores.append(int(input()))\nprint(max(scores))\n';
    expect(def.mark(attempt('highest-score', code)).criteria.find((c) => c.id === 'feature-1')!.met).toBe(false);
  });
  it('ignores results from older code', () => {
    const { def } = CHALLENGE_DEFS.find((d) => d.challenge.slug === 'greeting')!;
    const a = attempt('greeting', ANSWERS.greeting);
    expect(def.mark({ ...a, code: a.code + '\n# changed\n' }).score).toBe(0);
  });
});

describe('Interactive Python', () => {
  it('stops at input() and asks, then continues with the answer', () => {
    const code = 'a = input("First? ")\nb = input("Second? ")\nprint(a + b)\n';
    const first = py(code, { world: 'console', stdin: [], interactive: true });
    expect(first.needInput).toBe('First? ');
    const second = py(code, { world: 'console', stdin: ['x'], interactive: true });
    expect(second.needInput).toBe('Second? ');
    const done = py(code, { world: 'console', stdin: ['x', 'y'], interactive: true });
    expect(done.needInput).toBeNull();
    expect(outputLines(done)).toEqual(['xy']);
  });
  it('replays random the same way each run', () => {
    const code = 'import random\nprint(random.randint(1, 1000000))\n';
    expect(outputLines(py(code, { world: 'console' }))).toEqual(outputLines(py(code, { world: 'console' })));
  });
  it('records each line and the variables for step-through', () => {
    const r = py('x = 1\nx = x + 1\nprint(x)\n', { world: 'console', traceLines: true });
    const lines = r.events.filter((e) => e.kind === 'line');
    expect(lines.map((e) => e.line)).toEqual([1, 2, 3]);
    expect(lines[2].vars).toEqual({ x: '2' });
  });
  it('explains common errors in plain English', () => {
    const r = py('print(nmae)\n', { world: 'console' });
    expect(friendlyError(r.error!)).toContain('does not know “nmae”');
    const t = py('age = "13"\nprint(age + 1)\n', { world: 'console' });
    expect(friendlyError(t.error!)).toContain('mixed text and a number');
  });
  it('still blocks the browser bridge', () => {
    expect(py('import js\n', { world: 'console' }).error?.type).toBe('ImportError');
  });
  it('loads the same Pyodide version from the CDN as the one installed', () => {
    expect(JSON.parse(fs.readFileSync('node_modules/pyodide/package.json', 'utf8')).version).toBe(PYODIDE_VERSION);
  });
});
