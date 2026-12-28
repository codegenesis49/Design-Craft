// CodeCraft Python challenges for KS3 and OCR J277 2.1–2.3. Each one is a
// registered activity, so teachers can assign it. Pupil code runs in the
// browser sandbox against every test; marking reads the recorded output.
import { register, sumCriteria, type ActivityDefinition, type Criterion } from '../core/activity';
import { friendlyError } from './errors';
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
  /** Capital letters count, for tasks about changing case. */
  exactCase?: boolean;
  /** The expected items may share a line, such as a printed list. */
  sameLine?: boolean;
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

/** Capitals, spacing and punctuation do not matter: “Hello, Sam!” is “hello sam”. */
const norm = (s: string, exactCase = false) =>
  (exactCase ? s : s.toLowerCase())
    .replace(/[,;:!?“”"']+/g, ' ')
    .replace(/\.(?!\d)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Where `want` ends in `line`, or -1. A number must match whole: 3 is not in 13, 30 or 3.5, but it is in 3.0. */
export function findText(line: string, want: string, from = 0): number {
  for (let i = line.indexOf(want, from); want && i >= 0; i = line.indexOf(want, i + 1)) {
    const before = line.slice(0, i);
    const after = line.slice(i + want.length);
    if (/^\d/.test(want) && (/\d$|\d\.$|\.$/.test(before) || /(^|\s)-$/.test(before))) continue;
    if (/\d$/.test(want) && (/^\d/.test(after) || /^\.\d*[1-9]/.test(after))) continue;
    return i + want.length;
  }
  return -1;
}

/** What a run printed, short enough for a sentence. */
function printed(r: PyResult) {
  const text = outputLines(r).filter(Boolean).join(' / ');
  if (!text) return 'Your program did not print anything.';
  return `Your program printed “${text.length > 90 ? `${text.slice(0, 90)}…` : text}”.`;
}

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
  if (r.error) return `${r.error.type}${r.error.line ? ` on line ${r.error.line}` : ''}: ${friendlyError(r.error)}`;
  if (r.needInput !== undefined && r.needInput !== null) return 'The program asked for more input than this test gives.';
  if (r.stopped) return r.stopped;
  const lines = outputLines(r).map((l) => norm(l, t.exactCase));
  let at = 0;
  let col = 0;
  for (const want of t.expect) {
    const w = norm(want, t.exactCase);
    let end = -1;
    const i = lines.findIndex((l, j) => j >= at && (end = findText(l, w, j === at ? col : 0)) >= 0);
    if (i < 0) return `Expected to see “${want}”${at || col ? ' after the earlier output' : ''}. ${printed(r)}`;
    [at, col] = t.sameLine ? [i, end] : [i + 1, 0];
  }
  for (const bad of t.reject ?? []) if (lines.some((l) => findText(l, norm(bad, t.exactCase)) >= 0)) return `“${bad}” should not be printed here. ${printed(r)}`;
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
    slug: 'coins',
    level: 'Sequence and variables',
    title: 'Pounds and pence',
    brief: ['Ask for a number of pence.', 'Print how many whole pounds that is.', 'Then print the pence left over.'],
    starter: 'pence = int(input("How many pence? "))\n',
    example: { inputs: ['250'], output: ['Pounds: 2', 'Pence: 50'] },
    tests: [
      { id: 'mixed', label: '250 pence', inputs: ['250'], expect: ['Pounds: 2', 'Pence: 50'] },
      { id: 'exact', label: '300 pence', inputs: ['300'], expect: ['Pounds: 3', 'Pence: 0'] },
      { id: 'small', label: '45 pence', inputs: ['45'], expect: ['Pounds: 0', 'Pence: 45'] },
    ],
    features: [],
    hints: ['There are 100 pence in a pound. pence // 100 gives the whole pounds.', 'pence % 100 gives what is left over (MOD).'],
    objectives: ['j277-2.2.data'],
    minutes: 6,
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
    slug: 'odd-or-even',
    level: 'Selection',
    title: 'Odd or even',
    brief: ['Ask for a whole number.', 'Print Even if it divides by 2 exactly.', 'Otherwise print Odd.'],
    starter: 'number = int(input("Number: "))\n',
    example: { inputs: ['7'], output: ['Odd'] },
    tests: [
      { id: 'odd', label: 'Number 7', inputs: ['7'], expect: ['Odd'], reject: ['Even'] },
      { id: 'even', label: 'Number 12', inputs: ['12'], expect: ['Even'], reject: ['Odd'] },
      { id: 'zero', label: 'Number 0', inputs: ['0'], expect: ['Even'], reject: ['Odd'] },
    ],
    features: [{ needs: 'selection', label: 'an if statement' }],
    hints: ['number % 2 gives the remainder after dividing by 2.', 'The remainder is 0 for every even number: if number % 2 == 0:'],
    objectives: ['j277-2.2.sequence'],
    minutes: 6,
  },
  {
    slug: 'cinema-ticket',
    level: 'Selection',
    title: 'Cinema ticket',
    brief: ['Ask for the customer’s age.', 'Under 5 is free: print 0.', 'Ages 5 to 15, and 65 or over, pay 6. Everyone else pays 9.'],
    starter: 'age = int(input("Age: "))\n',
    example: { inputs: ['12'], output: ['Price: 6'] },
    tests: [
      { id: 'free', label: 'Age 4 (boundary)', inputs: ['4'], expect: ['0'], reject: ['6', '9'] },
      { id: 'child', label: 'Age 5 (boundary)', inputs: ['5'], expect: ['6'], reject: ['9'] },
      { id: 'teen', label: 'Age 15 (boundary)', inputs: ['15'], expect: ['6'], reject: ['9'] },
      { id: 'adult', label: 'Age 16 (boundary)', inputs: ['16'], expect: ['9'] },
      { id: 'senior', label: 'Age 65 (boundary)', inputs: ['65'], expect: ['6'], reject: ['9'] },
    ],
    features: [{ needs: 'selection', label: 'if, elif and else' }],
    hints: ['Deal with the youngest first: if age < 5.', 'Two groups pay 6, so join them with or: elif age <= 15 or age >= 65.'],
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
    slug: 'fizzbuzz',
    level: 'Iteration',
    title: 'FizzBuzz',
    brief: ['Count from 1 to 15, one number on each line.', 'For numbers that divide by 3, print Fizz instead.', 'For numbers that divide by 5, print Buzz. For both, print FizzBuzz.'],
    starter: 'for i in range(1, 16):\n    print(i)\n',
    example: { inputs: [], output: ['1', '2', 'Fizz', '4', 'Buzz', '…', '14', 'FizzBuzz'] },
    tests: [
      { id: 'start', label: 'The first five lines', inputs: [], expect: ['1', '2', 'Fizz', '4', 'Buzz'], reject: ['3', '5'] },
      { id: 'all', label: 'All 15 lines', inputs: [], expect: ['1', '2', 'Fizz', '4', 'Buzz', 'Fizz', '7', '8', 'Fizz', 'Buzz', '11', 'Fizz', '13', '14', 'FizzBuzz'], reject: ['15'] },
    ],
    features: [{ needs: 'loop', label: 'a loop' }, { needs: 'selection', label: 'if, elif and else' }],
    hints: ['i % 3 == 0 is True when i divides by 3.', 'Check for both first: if i % 3 == 0 and i % 5 == 0.'],
    objectives: ['j277-2.2.sequence', 'ks3.prog.text'],
    minutes: 12,
  },
  {
    slug: 'guess-the-number',
    level: 'Iteration',
    title: 'Guess the number',
    brief: ['The secret number is 37.', 'Keep asking for a guess until it is right.', 'After each wrong guess, print Too high or Too low.', 'At the end, print Guesses: and how many it took.'],
    starter: 'secret = 37\nguesses = 0\n',
    example: { inputs: ['50', '20', '37'], output: ['Too high', 'Too low', 'Guesses: 3'] },
    tests: [
      { id: 'first', label: 'Right first time', inputs: ['37'], expect: ['Guesses: 1'], reject: ['Too high', 'Too low'] },
      { id: 'three', label: '50, 20 then 37', inputs: ['50', '20', '37'], expect: ['Too high', 'Too low', 'Guesses: 3'] },
      { id: 'close', label: '36, 38 then 37', inputs: ['36', '38', '37'], expect: ['Too low', 'Too high', 'Guesses: 3'] },
    ],
    features: [{ needs: 'while', label: 'a while loop' }],
    hints: ['Set guess = 0 before the loop, then use while guess != secret.', 'Inside the loop: ask for the guess, add 1 to guesses, then compare it with secret.'],
    objectives: ['j277-2.2.sequence', 'j277-2.2.data'],
    minutes: 12,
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
    slug: 'username',
    level: 'Strings and lists',
    title: 'Make a username',
    brief: ['Ask for a first name, then a surname, then a year.', 'The username is the first letter of the first name, the first 4 letters of the surname, and the last 2 digits of the year.', 'Print it in lower case.'],
    starter: 'first = input("First name: ")\nsurname = input("Surname: ")\nyear = input("Year: ")\n',
    example: { inputs: ['Maya', 'Johnson', '2026'], output: ['mjohn26'] },
    tests: [
      { id: 'maya', label: 'Maya Johnson, 2026', inputs: ['Maya', 'Johnson', '2026'], expect: ['mjohn26'], exactCase: true },
      { id: 'omar', label: 'Omar Siddiqui, 2019', inputs: ['Omar', 'Siddiqui', '2019'], expect: ['osidd19'], exactCase: true },
      { id: 'short', label: 'Short surname: Li', inputs: ['Wei', 'Li', '2024'], expect: ['wli24'], exactCase: true },
    ],
    features: [],
    hints: ['first[0] is the first letter. surname[0:4] is the first four letters.', 'Keep the year as text, so that year[2:4] works. Join the parts with + and finish with .lower().'],
    objectives: ['j277-2.2.strings'],
    minutes: 10,
  },
  {
    slug: 'palindrome',
    level: 'Strings and lists',
    title: 'Palindrome checker',
    brief: ['Ask for a word.', 'Print Palindrome if it reads the same backwards.', 'Otherwise print Different. Capital letters do not matter.'],
    starter: 'word = input("Word: ")\n',
    example: { inputs: ['level'], output: ['Palindrome'] },
    tests: [
      { id: 'level', label: 'level', inputs: ['level'], expect: ['Palindrome'], reject: ['Different'] },
      { id: 'python', label: 'python', inputs: ['python'], expect: ['Different'], reject: ['Palindrome'] },
      { id: 'hannah', label: 'Hannah', inputs: ['Hannah'], expect: ['Palindrome'], reject: ['Different'] },
    ],
    features: [{ needs: 'loop', label: 'a loop' }],
    hints: ['Build the word backwards: start with backwards = "" and loop through the letters.', 'Put each new letter in front: backwards = letter + backwards. Then compare the two words.'],
    objectives: ['j277-2.2.strings', 'j277-2.2.sequence'],
    minutes: 12,
  },
  {
    slug: 'caesar-cipher',
    level: 'Strings and lists',
    title: 'Secret message',
    brief: ['Ask for a word in lower case, then a shift number.', 'Move each letter forward by the shift. With a shift of 2, a becomes c.', 'After z, go back to a. Print the coded word.'],
    starter: 'word = input("Word: ")\nshift = int(input("Shift: "))\ncoded = ""\n',
    example: { inputs: ['cat', '2'], output: ['ecv'] },
    tests: [
      { id: 'cat', label: 'cat, shift 2', inputs: ['cat', '2'], expect: ['ecv'] },
      { id: 'wrap', label: 'xyz, shift 3', inputs: ['xyz', '3'], expect: ['abc'] },
      { id: 'none', label: 'hello, shift 0', inputs: ['hello', '0'], expect: ['hello'] },
    ],
    features: [{ needs: 'loop', label: 'a loop' }],
    hints: ['ord("a") is 97, and chr(97) is "a". So ord(letter) - 97 gives a number from 0 to 25.', 'Add the shift, use % 26 to wrap round, then turn it back: chr((ord(letter) - 97 + shift) % 26 + 97).'],
    objectives: ['j277-2.2.strings'],
    minutes: 15,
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
    slug: 'class-results',
    level: 'Strings and lists',
    title: 'Class results',
    brief: ['The 2D list results holds a name and a mark on each row.', 'Print the name of everyone with 60 or more.', 'Then print Average: and the average mark.'],
    starter: 'results = [["Ali", 72], ["Bea", 48], ["Cai", 60], ["Dev", 20]]\n',
    example: { inputs: [], output: ['Ali', 'Cai', 'Average: 50.0'] },
    tests: [
      { id: 'names', label: 'Ali and Cai are printed', inputs: [], expect: ['Ali', 'Cai'], reject: ['Bea', 'Dev'] },
      { id: 'average', label: 'The average', inputs: [], expect: ['Average: 50'] },
    ],
    features: [{ needs: 'loop', label: 'a loop' }],
    hints: ['for row in results: gives one row each time. row[0] is the name and row[1] is the mark.', 'Add every mark to a total, even the low ones. After the loop, divide by len(results).'],
    objectives: ['j277-2.2.arrays'],
    minutes: 12,
  },
  {
    slug: 'sort-the-list',
    level: 'Strings and lists',
    title: 'Sort it yourself',
    brief: ['Ask for 5 numbers and store them in a list.', 'Sort the list from smallest to largest with a bubble sort.', 'Print the numbers in order. Do it without sort() or sorted().'],
    starter: 'numbers = []\nfor i in range(5):\n    numbers.append(int(input("Number: ")))\n\n# Sort the list here\n\nfor number in numbers:\n    print(number)\n',
    example: { inputs: ['5', '2', '9', '1', '7'], output: ['1', '2', '5', '7', '9'] },
    tests: [
      { id: 'mixed', label: '5, 2, 9, 1, 7', inputs: ['5', '2', '9', '1', '7'], expect: ['1', '2', '5', '7', '9'], sameLine: true },
      { id: 'reverse', label: 'Largest first', inputs: ['50', '40', '30', '20', '10'], expect: ['10', '20', '30', '40', '50'], sameLine: true },
      { id: 'same', label: 'Two the same', inputs: ['3', '1', '3', '2', '1'], expect: ['1', '1', '2', '3', '3'], sameLine: true },
    ],
    features: [{ needs: 'loop', label: 'a loop' }, { avoids: 'sort', label: '.sort()' }, { avoids: 'sorted', label: 'sorted()' }],
    hints: ['Compare each number with the one after it: if numbers[i] > numbers[i + 1].', 'Swap them with a temporary variable. Go through the whole list 4 times, using one loop inside another.'],
    objectives: ['j277-2.2.arrays', 'j277-2.2.sequence'],
    minutes: 20,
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
    slug: 'login',
    level: 'Subprograms and robust code',
    title: 'Check a login',
    brief: ['The dictionary users is given.', 'Write a function login that takes a username and a password. It returns True only when both are right.', 'Ask for both, then print Welcome or Login failed.'],
    starter: 'users = {"amy": "sunset", "ben": "rocket"}\n\ndef login(username, password):\n    # return True or False\n    pass\n\n',
    example: { inputs: ['amy', 'sunset'], output: ['Welcome'] },
    tests: [
      { id: 'right', label: 'amy and sunset', inputs: ['amy', 'sunset'], expect: ['Welcome'], reject: ['Login failed'] },
      { id: 'wrong', label: 'amy and rocket', inputs: ['amy', 'rocket'], expect: ['Login failed'], reject: ['Welcome'] },
      { id: 'unknown', label: 'zoe is not a user', inputs: ['zoe', 'sunset'], expect: ['Login failed'], reject: ['Welcome'] },
    ],
    features: [{ needs: 'function', label: 'a function (def)' }, { needs: 'returns', label: 'return' }],
    hints: ['Check that the user exists first: if username in users.', 'users[username] is the right password. return username in users and users[username] == password'],
    objectives: ['j277-2.2.subprograms', 'j277-2.3.validation'],
    minutes: 12,
  },
  {
    slug: 'temperature',
    level: 'Subprograms and robust code',
    title: 'Temperature converter',
    brief: ['Write a function to_fahrenheit that takes a temperature in Celsius.', 'It multiplies by 1.8, adds 32 and returns the answer.', 'Ask for a temperature and print the result.'],
    starter: 'def to_fahrenheit(celsius):\n    # return the answer\n    pass\n\n',
    example: { inputs: ['20'], output: ['68.0'] },
    tests: [
      { id: 'warm', label: '20 degrees', inputs: ['20'], expect: ['68'] },
      { id: 'freezing', label: '0 degrees', inputs: ['0'], expect: ['32'] },
      { id: 'cold', label: '-10 degrees', inputs: ['-10'], expect: ['14'] },
    ],
    features: [{ needs: 'function', label: 'a function (def)' }, { needs: 'returns', label: 'return' }],
    hints: ['Inside the function write return celsius * 1.8 + 32.', 'Temperatures can be decimals, so use float(input("Celsius? ")). Then print to_fahrenheit(c).'],
    objectives: ['j277-2.2.subprograms', 'j277-2.2.data'],
    minutes: 8,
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
      { id: 'twice', label: '0, 11 then 10 (boundaries)', inputs: ['0', '11', '10'], expect: ['Try again', 'Try again', 'Thank you'] },
      { id: 'edges', label: '1 (boundary)', inputs: ['1'], expect: ['Thank you'], reject: ['Try again'] },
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
      // The hint is the same for every test, so it is shown once.
      let hinted = false;
      for (const t of c.tests) {
        const p = testProblem(t, runs[t.id]);
        const hint = p && !hinted ? c.hints[0] : undefined;
        if (p) hinted = true;
        results[`test-${t.id}`] = p
          ? { met: false, feedback: `${t.inputs.length ? `When the user types ${t.inputs.join(', then ')}: ` : ''}${p}`, hint, misconception: runs[t.id]?.error ? 'runtime-error' : /boundary/i.test(t.label) ? 'boundary-value' : undefined }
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
