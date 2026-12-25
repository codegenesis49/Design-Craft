// CodeCraft Python challenges for KS3 and OCR J277 2.1–2.3. Each one is a
// registered activity, so teachers can assign it. Pupil code runs in the
// browser sandbox against every test; marking reads the recorded output.
import { register, sumCriteria, type ActivityDefinition, type Criterion } from '../core/activity';
import type { PyResult, RunConfig } from './runtime';

export type IOTest = {
  id: string;
  /** What the test checks, in pupil language. */
  label: string;
  inputs: string[];
  /** Lines that must appear in the output, in this order (case and spacing ignored). */
  expect: string[];
  /** Text that must not appear anywhere in the output. */
  reject?: string[];
};

export type Feature = { needs: 'loop' | 'for' | 'while' | 'selection' | 'function' | 'returns' | 'list'; label: string } | { avoids: string; label: string };

export type Challenge = {
  slug: string;
  level: string;
  title: string;
  /** Short sentences, read aloud. */
  brief: string[];
  starter: string;
  example: { inputs: string[]; output: string[] };
  tests: IOTest[];
  features: Feature[];
  hints: string[];
  objectives: string[];
  minutes: number;
};

export type ChallengeArtefact = {
  code: string;
  runs: Record<string, PyResult>;
  ranCode: string | null;
};

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

/** Printed lines of a run, without input() prompts or the values typed. */
export function outputLines(r: PyResult) {
  return r.events
    .filter((e) => e.kind === 'print' && !e.prompt)
    .map((e) => String(e.text ?? '') + (e.join ? '' : '\n'))
    .join('')
    .replace(/\n$/, '')
    .split('\n')
    .map((l) => l.replace(/\s+$/, ''))
    .filter((l, i, all) => l !== '' || i < all.length - 1);
}

/** Checks one run against a test. Returns null when it passes, otherwise what went wrong. */
export function testProblem(t: IOTest, r: PyResult | undefined): string | null {
  if (!r) return 'This test has not been run.';
  if (r.error) return `${r.error.type}${r.error.line ? ` on line ${r.error.line}` : ''}: ${r.error.message}`;
  if (r.needInput !== undefined && r.needInput !== null) return 'The program asked for more input than this test gives.';
  if (r.stopped) return r.stopped;
  const lines = outputLines(r).map(norm);
  let at = 0;
  for (const want of t.expect) {
    const w = norm(want);
    const i = lines.findIndex((l, j) => j >= at && l.includes(w));
    if (i < 0) return `Expected to see “${want}”${at ? ' after the earlier output' : ''}.`;
    at = i + 1;
  }
  for (const bad of t.reject ?? []) if (lines.some((l) => l.includes(norm(bad)))) return `“${bad}” should not be printed for this input.`;
  return null;
}

export const testConfig = (t: IOTest): RunConfig => ({ world: 'console', stdin: t.inputs, maxLines: 100000, maxOutput: 400 });

export function featureProblem(f: Feature, runs: PyResult[]) {
  const feats = runs.find((r) => r.features)?.features;
  if (!feats) return 'Run your code first.';
  if ('needs' in f) return feats[f.needs] ? null : `Your program does not use ${f.label}.`;
  return feats.calls.includes(f.avoids) ? `Solve it without ${f.label}.` : null;
}

export const CHALLENGES: Challenge[] = [
  {
    slug: 'greeting',
    level: 'Sequence and variables',
    title: 'Say hello',
    brief: ['Ask the user for their name.', 'Then say hello to them by name.'],
    starter: '# Ask for a name, then say hello\n',
    example: { inputs: ['Sam'], output: ['Hello Sam'] },
    tests: [
      { id: 'sam', label: 'Name Sam', inputs: ['Sam'], expect: ['Hello Sam'] },
      { id: 'aisha', label: 'Name Aisha', inputs: ['Aisha'], expect: ['Hello Aisha'] },
    ],
    features: [],
    hints: ['name = input("What is your name? ") stores what the user types.', 'print("Hello", name) prints both, with a space between.'],
    objectives: ['j277-2.2.io', 'ks3.prog.text'],
    minutes: 5,
  },
  {
    slug: 'next-birthday',
    level: 'Sequence and variables',
    title: 'Next birthday',
    brief: ['Ask the user how old they are.', 'Print how old they will be next year.'],
    starter: 'age = input("How old are you? ")\n# Work out next year\'s age\n',
    example: { inputs: ['13'], output: ['Next year you will be 14'] },
    tests: [
      { id: 'thirteen', label: 'Age 13', inputs: ['13'], expect: ['14'] },
      { id: 'fifteen', label: 'Age 15', inputs: ['15'], expect: ['16'] },
    ],
    features: [],
    hints: ['input() always gives text. Text cannot be added to a number.', 'int(age) turns the text "13" into the number 13 (casting).'],
    objectives: ['j277-2.2.data'],
    minutes: 5,
  },
  {
    slug: 'pass-or-fail',
    level: 'Selection',
    title: 'Pass or fail',
    brief: ['Ask for a test mark out of 100.', 'Print Pass if the mark is 50 or more.', 'Otherwise print Fail.'],
    starter: 'mark = int(input("Enter the mark: "))\n',
    example: { inputs: ['72'], output: ['Pass'] },
    tests: [
      { id: 'high', label: 'Mark 80', inputs: ['80'], expect: ['Pass'], reject: ['Fail'] },
      { id: 'boundary', label: 'Mark 50 (boundary)', inputs: ['50'], expect: ['Pass'], reject: ['Fail'] },
      { id: 'low', label: 'Mark 49 (boundary)', inputs: ['49'], expect: ['Fail'], reject: ['Pass'] },
    ],
    features: [{ needs: 'selection', label: 'an if statement' }],
    hints: ['Use if mark >= 50: and an else: branch.', '>= means “greater than or equal to”. Test 50 and 49: they are the boundaries.'],
    objectives: ['j277-2.2.sequence', 'j277-2.3.test'],
    minutes: 8,
  },
  {
    slug: 'medals',
    level: 'Selection',
    title: 'Medal table',
    brief: ['Ask for a score out of 100.', '90 or more wins Gold. 70 or more wins Silver.', '50 or more wins Bronze. Anything else: Try again.'],
    starter: 'score = int(input("Score: "))\n',
    example: { inputs: ['75'], output: ['Silver'] },
    tests: [
      { id: 'gold', label: 'Score 95', inputs: ['95'], expect: ['Gold'], reject: ['Silver', 'Bronze'] },
      { id: 'silver', label: 'Score 70 (boundary)', inputs: ['70'], expect: ['Silver'], reject: ['Gold', 'Bronze'] },
      { id: 'bronze', label: 'Score 50 (boundary)', inputs: ['50'], expect: ['Bronze'], reject: ['Silver', 'Gold'] },
      { id: 'none', label: 'Score 12', inputs: ['12'], expect: ['Try again'], reject: ['Gold', 'Silver', 'Bronze'] },
    ],
    features: [{ needs: 'selection', label: 'if, elif and else' }],
    hints: ['Check the biggest boundary first: if score >= 90.', 'Then elif score >= 70, elif score >= 50, and finally else.'],
    objectives: ['j277-2.2.sequence', 'j277-2.3.test'],
    minutes: 10,
  },
  {
    slug: 'times-table',
    level: 'Iteration',
    title: 'Times table',
    brief: ['Ask for a number.', 'Print its times table from 1 to 10.', 'Each line looks like 3 x 7 = 21.'],
    starter: 'n = int(input("Which times table? "))\n',
    example: { inputs: ['7'], output: ['1 x 7 = 7', '2 x 7 = 14', '…', '10 x 7 = 70'] },
    tests: [
      { id: 'seven', label: 'The 7 times table', inputs: ['7'], expect: ['1 x 7 = 7', '2 x 7 = 14', '5 x 7 = 35', '10 x 7 = 70'] },
      { id: 'three', label: 'The 3 times table', inputs: ['3'], expect: ['1 x 3 = 3', '9 x 3 = 27', '10 x 3 = 30'], reject: ['11 x 3'] },
    ],
    features: [{ needs: 'for', label: 'a for loop' }],
    hints: ['for i in range(1, 11): repeats with i = 1, 2, … 10.', 'print(i, "x", n, "=", i * n)'],
    objectives: ['j277-2.2.sequence', 'ks3.prog.text'],
    minutes: 8,
  },
  {
    slug: 'password',
    level: 'Iteration',
    title: 'Three tries',
    brief: ['The password is letmein.', 'Give the user up to 3 tries.', 'Print Access granted if they get it right.', 'Print Locked out after 3 wrong tries.'],
    starter: 'tries = 0\n',
    example: { inputs: ['hello', 'letmein'], output: ['Wrong password', 'Access granted'] },
    tests: [
      { id: 'first', label: 'Right first time', inputs: ['letmein'], expect: ['Access granted'], reject: ['Locked out'] },
      { id: 'second', label: 'Right on the second try', inputs: ['abc', 'letmein'], expect: ['Access granted'], reject: ['Locked out'] },
      { id: 'locked', label: 'Three wrong tries', inputs: ['a', 'b', 'c'], expect: ['Locked out'], reject: ['Access granted'] },
    ],
    features: [{ needs: 'while', label: 'a while loop' }],
    hints: ['A while loop can keep going while tries < 3 and the password is wrong.', 'Add 1 to tries every time they guess: tries = tries + 1.'],
    objectives: ['j277-2.2.sequence', 'j277-2.3.test'],
    minutes: 12,
  },
  {
    slug: 'running-total',
    level: 'Iteration',
    title: 'Running total',
    brief: ['Keep asking for numbers.', 'Stop when the user types 0.', 'Then print Total: and the sum.'],
    starter: 'total = 0\n',
    example: { inputs: ['5', '3', '0'], output: ['Total: 8'] },
    tests: [
      { id: 'three', label: '5, 3 then 0', inputs: ['5', '3', '0'], expect: ['Total: 8'] },
      { id: 'zero', label: 'Just 0', inputs: ['0'], expect: ['Total: 0'] },
      { id: 'many', label: '10, 20, 30, 40 then 0', inputs: ['10', '20', '30', '40', '0'], expect: ['Total: 100'] },
    ],
    features: [{ needs: 'while', label: 'a while loop' }],
    hints: ['You do not know how many numbers will come, so use a condition-controlled (while) loop.', 'Ask for the first number before the loop, and the next one at the end of the loop.'],
    objectives: ['j277-2.2.sequence', 'j277-2.2.data'],
    minutes: 10,
  },
  {
    slug: 'vowels',
    level: 'Strings and lists',
    title: 'Count the vowels',
    brief: ['Ask for a word.', 'Count the vowels: a, e, i, o and u.', 'Capital letters count too.'],
    starter: 'word = input("Word: ")\ncount = 0\n',
    example: { inputs: ['banana'], output: ['3'] },
    tests: [
      { id: 'banana', label: 'banana', inputs: ['banana'], expect: ['3'] },
      { id: 'python', label: 'Python', inputs: ['Python'], expect: ['1'] },
      { id: 'caps', label: 'AEIOU', inputs: ['AEIOU'], expect: ['5'] },
    ],
    features: [{ needs: 'loop', label: 'a loop' }],
    hints: ['for letter in word: visits each character in turn.', 'letter.lower() in "aeiou" is True for a vowel.'],
    objectives: ['j277-2.2.strings'],
    minutes: 10,
  },
  {
    slug: 'highest-score',
    level: 'Strings and lists',
    title: 'Highest score',
    brief: ['Ask for 5 scores and store them in a list.', 'Print the highest score.', 'Do it without max().'],
    starter: 'scores = []\n',
    example: { inputs: ['4', '9', '2', '7', '5'], output: ['Highest: 9'] },
    tests: [
      { id: 'middle', label: 'Highest in the middle', inputs: ['4', '9', '2', '7', '5'], expect: ['9'] },
      { id: 'last', label: 'Highest at the end', inputs: ['1', '2', '3', '4', '50'], expect: ['50'] },
      { id: 'first', label: 'Highest first', inputs: ['8', '1', '1', '1', '1'], expect: ['8'] },
    ],
    features: [{ needs: 'list', label: 'a list' }, { avoids: 'max', label: 'max()' }],
    hints: ['scores.append(int(input("Score: "))) adds a score to the list.', 'Start with highest = scores[0], then check each score: if it is bigger, keep it.'],
    objectives: ['j277-2.2.arrays'],
    minutes: 12,
  },
  {
    slug: 'linear-search',
    level: 'Strings and lists',
    title: 'Find a name',
    brief: ['The list names is given.', 'Ask for a name and search the list one item at a time.', 'Print Found at index and its position, or Not found.'],
    starter: 'names = ["Ali", "Bea", "Cai", "Dev", "Eve"]\ntarget = input("Name to find: ")\n',
    example: { inputs: ['Cai'], output: ['Found at index 2'] },
    tests: [
      { id: 'found', label: 'Cai is in the list', inputs: ['Cai'], expect: ['Found at index 2'], reject: ['Not found'] },
      { id: 'first', label: 'Ali is first', inputs: ['Ali'], expect: ['Found at index 0'], reject: ['Not found'] },
      { id: 'missing', label: 'Zoe is not in the list', inputs: ['Zoe'], expect: ['Not found'], reject: ['Found at'] },
    ],
    features: [{ needs: 'loop', label: 'a loop' }, { avoids: 'index', label: '.index()' }],
    hints: ['for i in range(len(names)): gives each index in turn.', 'Use a variable found = False and set it to True when names[i] == target.'],
    objectives: ['j277-2.1.search', 'j277-2.2.arrays'],
    minutes: 15,
  },
  {
    slug: 'area-function',
    level: 'Subprograms and robust code',
    title: 'Area function',
    brief: ['Write a function area that takes a width and a height.', 'It returns the area.', 'Ask for both values and print Area: and the answer.'],
    starter: 'def area(width, height):\n    # return the area\n    pass\n\n',
    example: { inputs: ['3', '4'], output: ['Area: 12'] },
    tests: [
      { id: 'small', label: '3 by 4', inputs: ['3', '4'], expect: ['Area: 12'] },
      { id: 'big', label: '10 by 25', inputs: ['10', '25'], expect: ['Area: 250'] },
    ],
    features: [{ needs: 'function', label: 'a function (def)' }, { needs: 'returns', label: 'return' }],
    hints: ['Inside the function write return width * height.', 'Call it like this: print("Area:", area(w, h))'],
    objectives: ['j277-2.2.subprograms'],
    minutes: 10,
  },
  {
    slug: 'validation',
    level: 'Subprograms and robust code',
    title: 'Number between 1 and 10',
    brief: ['Ask for a number from 1 to 10.', 'If it is outside the range, print Try again and ask again.', 'When it is valid, print Thank you.'],
    starter: 'n = int(input("Number from 1 to 10: "))\n',
    example: { inputs: ['12', '7'], output: ['Try again', 'Thank you'] },
    tests: [
      { id: 'valid', label: 'Valid first time (5)', inputs: ['5'], expect: ['Thank you'], reject: ['Try again'] },
      { id: 'twice', label: '0, 11 then 5', inputs: ['0', '11', '5'], expect: ['Try again', 'Try again', 'Thank you'] },
      { id: 'edges', label: 'Boundaries 1 and 10', inputs: ['1'], expect: ['Thank you'], reject: ['Try again'] },
    ],
    features: [{ needs: 'while', label: 'a while loop' }],
    hints: ['while n < 1 or n > 10: keeps asking until the number is in range.', 'This is a range check, a kind of validation.'],
    objectives: ['j277-2.3.validation', 'j277-2.3.test'],
    minutes: 10,
  },
];

function define(c: Challenge): ActivityDefinition<ChallengeArtefact> {
  const criteria: Criterion[] = [
    ...c.tests.map((t) => ({ id: `test-${t.id}`, label: `Test: ${t.label}`, marks: 1, objective: c.objectives[0] })),
    ...c.features.map((f, i) => ({ id: `feature-${i}`, label: 'needs' in f ? `Uses ${f.label}` : `Does not use ${f.label}`, marks: 1, objective: c.objectives[c.objectives.length - 1] })),
  ];
  return register<ChallengeArtefact>({
    id: `code.py.${c.slug}`,
    version: 1,
    lab: 'codecraft',
    title: c.title,
    summary: c.brief.join(' '),
    requirements: c.brief,
    objectives: c.objectives,
    allowed: ['Python'],
    criteria,
    defaultMode: 'guided',
    defaultFeedback: 'full',
    initial: () => ({ code: c.starter, runs: {}, ranCode: null }),
    route: `/codecraft/challenge/${c.slug}`,
    estimatedMinutes: c.minutes,
    mark: (a) => {
      const runs = a.ranCode === a.code ? a.runs : {};
      const results: Record<string, { met: boolean; feedback: string; hint?: string; misconception?: string }> = {};
      for (const t of c.tests) {
        const p = testProblem(t, runs[t.id]);
        results[`test-${t.id}`] = p
          ? { met: false, feedback: p, hint: c.hints[0], misconception: runs[t.id]?.error ? 'runtime-error' : t.label.includes('boundary') ? 'boundary-value' : undefined }
          : { met: true, feedback: `Input ${t.inputs.join(', ')}: correct.` };
      }
      c.features.forEach((f, i) => {
        const p = featureProblem(f, Object.values(runs));
        results[`feature-${i}`] = p ? { met: false, feedback: p, hint: c.hints[c.hints.length - 1] } : { met: true, feedback: 'Yes.' };
      });
      return sumCriteria(criteria, results);
    },
  });
}

export const CHALLENGE_DEFS = CHALLENGES.map((c) => ({ challenge: c, def: define(c) }));
export const challenge = (slug: string) => CHALLENGE_DEFS.find((x) => x.challenge.slug === slug);
