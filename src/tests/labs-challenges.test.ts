// Runs every CodeCraft Python challenge against a model answer in Node
// Pyodide, and checks interactive input, step-through and the runtime version.
import { beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { CHALLENGE_DEFS, testConfig, outputLines, testProblem, type ChallengeArtefact } from '../labs/code/challenges';
import { PYODIDE_VERSION, type PyResult } from '../labs/code/runtime';
import { friendlyError } from '../labs/code/errors';

let run: (code: string, cfg: string) => string;
beforeAll(async () => {
  const { loadPyodide } = await import(path.resolve('node_modules/pyodide/pyodide.mjs'));
  const py = await loadPyodide({ indexURL: path.resolve('node_modules/pyodide') + '/' });
  py.runPython(fs.readFileSync('src/labs/code/harness.py', 'utf8'));
  run = py.globals.get('_run');
}, 60000);

const py = (code: string, cfg: object) => JSON.parse(run(code, JSON.stringify(cfg))) as PyResult;

const ANSWERS: Record<string, string> = {
  temperature: 'def to_fahrenheit(celsius):\n    return celsius * 1.8 + 32\n\nc = float(input("Celsius? "))\nprint(to_fahrenheit(c))\n',
  coins: 'pence = int(input("How many pence? "))\nprint("Pounds:", pence // 100)\nprint("Pence:", pence % 100)\n',
  'odd-or-even': 'number = int(input("Number: "))\nif number % 2 == 0:\n    print("Even")\nelse:\n    print("Odd")\n',
  'cinema-ticket': 'age = int(input("Age: "))\nif age < 5:\n    price = 0\nelif age <= 15 or age >= 65:\n    price = 6\nelse:\n    price = 9\nprint("Price:", price)\n',
  fizzbuzz: 'for i in range(1, 16):\n    if i % 3 == 0 and i % 5 == 0:\n        print("FizzBuzz")\n    elif i % 3 == 0:\n        print("Fizz")\n    elif i % 5 == 0:\n        print("Buzz")\n    else:\n        print(i)\n',
  'guess-the-number':
    'secret = 37\nguesses = 0\nguess = 0\nwhile guess != secret:\n    guess = int(input("Guess: "))\n    guesses = guesses + 1\n    if guess > secret:\n        print("Too high")\n    elif guess < secret:\n        print("Too low")\nprint("Guesses:", guesses)\n',
  username: 'first = input("First name: ")\nsurname = input("Surname: ")\nyear = input("Year: ")\nprint((first[0] + surname[0:4] + year[2:4]).lower())\n',
  palindrome: 'word = input("Word: ").lower()\nbackwards = ""\nfor letter in word:\n    backwards = letter + backwards\nif word == backwards:\n    print("Palindrome")\nelse:\n    print("Different")\n',
  'caesar-cipher': 'word = input("Word: ")\nshift = int(input("Shift: "))\ncoded = ""\nfor letter in word:\n    coded = coded + chr((ord(letter) - 97 + shift) % 26 + 97)\nprint(coded)\n',
  'class-results':
    'results = [["Ali", 72], ["Bea", 48], ["Cai", 60], ["Dev", 20]]\ntotal = 0\nfor row in results:\n    total = total + row[1]\n    if row[1] >= 60:\n        print(row[0])\nprint("Average:", total / len(results))\n',
  'sort-the-list':
    'numbers = []\nfor i in range(5):\n    numbers.append(int(input("Number: ")))\nfor turn in range(4):\n    for i in range(4):\n        if numbers[i] > numbers[i + 1]:\n            temp = numbers[i]\n            numbers[i] = numbers[i + 1]\n            numbers[i + 1] = temp\nprint(numbers)\n',
  login: 'users = {"amy": "sunset", "ben": "rocket"}\n\ndef login(username, password):\n    return username in users and users[username] == password\n\nname = input("Username: ")\npw = input("Password: ")\nif login(name, pw):\n    print("Welcome")\nelse:\n    print("Login failed")\n',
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

describe('Marking', () => {
  const task = (expect: string[], more = {}) => ({ id: 't', label: '', inputs: [], expect, ...more });
  const mark = (code: string, expect: string[], more = {}) => testProblem(task(expect, more), py(code, { world: 'console' }));
  it('matches whole numbers only', () => {
    expect(mark('print(13)', ['3'])).toMatch(/printed “13”/);
    expect(mark('print(120)', ['12'])).toBeTruthy();
    expect(mark('print(-3)', ['3'])).toBeTruthy();
    expect(mark('print(3.5)', ['3'])).toBeTruthy();
    expect(mark('print("Total:", 3.0)', ['Total: 3'])).toBeNull();
    expect(mark('print("£3")', ['3'])).toBeNull();
  });
  it('does not mind capitals, spacing or punctuation', () => {
    expect(mark('print("hello, Sam!")', ['Hello Sam'])).toBeNull();
    expect(mark('print(f"Total:{8}")', ['Total: 8'])).toBeNull();
  });
  it('minds capitals when the task is about them', () => {
    expect(mark('print("cat")', ['CAT'], { exactCase: true })).toBeTruthy();
  });
  it('accepts a printed list only where the task allows it', () => {
    expect(mark('print([1, 2, 3])', ['1', '2', '3'])).toBeTruthy();
    expect(mark('print([1, 2, 3])', ['1', '2', '3'], { sameLine: true })).toBeNull();
    expect(mark('print([3, 2, 1])', ['1', '2', '3'], { sameLine: true })).toBeTruthy();
  });
  it('says what the program printed instead', () => {
    expect(mark('print("Fail")', ['Pass'])).toBe('Expected to see “Pass”. Your program printed “Fail”.');
    expect(mark('x = 1', ['Pass'])).toMatch(/did not print anything/);
  });
});

describe('Error messages', () => {
  const says = (code: string) => friendlyError(py(code, { world: 'console' }).error!, code);
  it.each([
    ['total = 5\nprint(totl)', /Did you mean “total”/],
    ['Print("hi")', /Did you mean “print”/],
    ['prnit("hi")', /Did you mean “print”/],
    ['print(hello)', /quote marks/],
    ['print("hi"', /not closed/],
    ['print("hi)', /quote mark is missing/],
    ['x = 5\nif x = 5:\n    print(x)', /two equals/],
    ['for i in range(3)\n    print(i)', /colon/],
    ['for i in range(3):\nprint(i)', /move in by 4 spaces/],
    ['a = [1]\nprint(a[4])', /list position/],
    ['d = {"a": 1}\nprint(d["b"])', /no key 'b'/],
    ['a = "cat"\na.append("s")', /A string does not have “.append”/],
    ['print = 3\nprint(4)', /not a function/],
    ['def f(a):\n    print(a)\nf()', /without giving it all the values/],
    ['x = 1\ndef f():\n    x = x + 1\nf()', /inside your function/],
    ['for i in range(9 / 3):\n    print(i)', /Use \/\//],
  ])('%s', (code, message) => expect(says(code)).toMatch(message));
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
