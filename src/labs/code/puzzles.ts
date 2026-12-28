// Code puzzles: short practice at reading code before writing it. Four kinds:
// predict the output, put the lines in order, fix a program, and complete a
// trace table. src/tests/labs-puzzles.test.ts runs every one in real Python.
import type { Feature, IOTest } from './challenges';

type Base = { slug: string; topic: string; title: string };
export type Predict = Base & {
  kind: 'predict';
  code: string;
  /** What the program shows, or an error. `why` explains a wrong choice. */
  options: { text: string; why: string }[];
  answer: number;
  /** The right answer is this error, not output. */
  fails?: string;
};
export type Order = Base & { kind: 'order'; text: string; lines: string[]; start: number[]; tests: IOTest[]; features?: Feature[] };
export type Fix = Base & { kind: 'fix'; text: string; starter: string; answer: string; hint: string; tests: IOTest[]; features?: Feature[] };
export type Trace = Base & {
  kind: 'trace';
  text: string;
  code: string;
  inputs?: string[];
  /** Variable names, then Output. One row for each line the program prints. */
  columns: string[];
  rows: string[][];
};
export type Puzzle = Predict | Order | Fix | Trace;

const run = (expect: string[], reject?: string[]): IOTest[] => [{ id: 'run', label: 'Run it', inputs: [], expect, reject }];
const typed = (inputs: string[], expect: string[], reject?: string[]): IOTest => ({ id: inputs.join('-'), label: inputs.join(', '), inputs, expect, reject });

export const KINDS: { id: Puzzle['kind']; title: string; text: string }[] = [
  { id: 'predict', title: 'What will it print?', text: 'Read the code and choose the output.' },
  { id: 'order', title: 'Put the lines in order', text: 'All the lines are there, but they are mixed up.' },
  { id: 'fix', title: 'Fix the program', text: 'Find the mistake and put it right.' },
  { id: 'trace', title: 'Complete the trace table', text: 'Be the computer. Write down each value as it changes.' },
];

export const PUZZLES: Puzzle[] = [
  {
    kind: 'predict', slug: 'changing-score', topic: 'Variables', title: 'Changing score',
    code: 'score = 10\nscore = score + 5\nprint(score)\n',
    answer: 1,
    options: [
      { text: '10', why: 'Line 2 stores a new value in score before it is printed.' },
      { text: '15', why: 'Line 2 works out 10 + 5, then stores 15 in score.' },
      { text: 'score + 5', why: 'There are no quote marks, so Python works out the sum.' },
      { text: '5', why: '5 is added to the old value. It does not replace it.' },
    ],
  },
  {
    kind: 'predict', slug: 'text-or-number', topic: 'Data types', title: 'Text or number?',
    code: 'a = "4"\nb = "2"\nprint(a + b)\n',
    answer: 2,
    options: [
      { text: '6', why: 'The quote marks make these strings, so they are not added as numbers.' },
      { text: '4 2', why: 'Joining with + does not add a space.' },
      { text: '42', why: 'With strings, + joins them together. This is concatenation.' },
      { text: 'An error', why: 'Both values are strings, so Python can join them.' },
    ],
  },
  {
    kind: 'predict', slug: 'left-over', topic: 'Maths', title: 'What is left over?',
    code: 'print(17 // 5)\nprint(17 % 5)\n',
    answer: 0,
    options: [
      { text: '3\n2', why: '5 goes into 17 three whole times (DIV), with 2 left over (MOD).' },
      { text: '3.4\n2', why: '// keeps only the whole part. A single / would give 3.4.' },
      { text: '2\n3', why: 'These are the wrong way round. // is DIV and % is MOD.' },
      { text: '3\n5', why: '% gives the remainder, not the number you divide by.' },
    ],
  },
  {
    kind: 'predict', slug: 'first-match', topic: 'Selection', title: 'Which one wins?',
    code: 'mark = 85\nif mark >= 50:\n    print("Pass")\nelif mark >= 80:\n    print("Merit")\nelse:\n    print("Fail")\n',
    answer: 0,
    options: [
      { text: 'Pass', why: '85 is 50 or more, so the first condition is True. Python skips the rest.' },
      { text: 'Merit', why: 'Python never reaches that line. The first condition was already True.' },
      { text: 'Pass\nMerit', why: 'Only one branch of an if, elif, else can run.' },
      { text: 'Fail', why: 'else only runs when every condition is False.' },
    ],
  },
  {
    kind: 'predict', slug: 'where-range-stops', topic: 'Loops', title: 'Where does it stop?',
    code: 'for i in range(1, 4):\n    print(i)\n',
    answer: 1,
    options: [
      { text: '1\n2\n3\n4', why: 'range stops before the second number.' },
      { text: '1\n2\n3', why: 'range(1, 4) starts at 1 and stops before 4.' },
      { text: '0\n1\n2\n3', why: 'This range starts at 1, not 0.' },
      { text: '1\n4', why: 'The loop goes through every whole number in between.' },
    ],
  },
  {
    kind: 'predict', slug: 'inside-or-outside', topic: 'Loops', title: 'Inside or outside?',
    code: 'total = 0\nfor n in [2, 3, 4]:\n    total = total + n\nprint(total)\n',
    answer: 3,
    options: [
      { text: '2\n5\n9', why: 'The print line is not indented, so it is outside the loop and runs once.' },
      { text: '4', why: 'total adds up every number. It does not keep only the last one.' },
      { text: '0', why: 'total changes each time round the loop.' },
      { text: '9', why: '2 + 3 + 4 is 9. It is printed once, after the loop.' },
    ],
  },
  {
    kind: 'predict', slug: 'counting-from-zero', topic: 'Lists', title: 'Counting from zero',
    code: 'pets = ["cat", "dog", "fish"]\nprint(pets[1])\nprint(len(pets))\n',
    answer: 2,
    options: [
      { text: 'cat\n3', why: 'Positions start at 0, so cat is pets[0].' },
      { text: 'dog\n2', why: 'len counts the items. There are 3, even though the last position is 2.' },
      { text: 'dog\n3', why: 'Position 1 is the second item, and the list has 3 items.' },
      { text: 'cat\n2', why: 'Positions start at 0, and len counts all the items.' },
    ],
  },
  {
    kind: 'predict', slug: 'print-or-return', topic: 'Functions', title: 'Is it called?',
    code: 'def double(n):\n    return n * 2\n\ndouble(5)\nprint(double(3))\n',
    answer: 1,
    options: [
      { text: '10\n6', why: 'double(5) returns 10, but nothing prints it.' },
      { text: '6', why: 'Only double(3) is inside print(). The 10 is returned but never used.' },
      { text: '10', why: 'double(5) returns 10, but nothing prints it.' },
      { text: '3', why: 'The function returns n * 2, so double(3) is 6.' },
    ],
  },

  {
    kind: 'order', slug: 'greet-in-order', topic: 'Sequence', title: 'Say hello',
    text: 'Ask for a name, join it to a greeting, then print the greeting.',
    lines: ['name = input("Name? ")', 'greeting = "Hello " + name', 'print(greeting)'],
    start: [2, 0, 1],
    tests: [typed(['Sam'], ['Hello Sam'])],
  },
  {
    kind: 'order', slug: 'swap-two', topic: 'Variables', title: 'Swap two values',
    text: 'Swap the values in a and b using a temporary variable. Print 9, then 4.',
    lines: ['a = 4', 'b = 9', 'temp = a', 'a = b', 'b = temp', 'print(a)', 'print(b)'],
    start: [3, 0, 5, 2, 1, 6, 4],
    tests: run(['9', '4']),
  },
  {
    kind: 'order', slug: 'hot-or-cold', topic: 'Selection', title: 'Hot or cold',
    text: 'Print Hot for 25 or more. Otherwise print Cold.',
    lines: ['temp = int(input("Temperature? "))', 'if temp >= 25:', '    print("Hot")', 'else:', '    print("Cold")'],
    start: [4, 1, 3, 0, 2],
    tests: [typed(['30'], ['Hot'], ['Cold']), typed(['10'], ['Cold'], ['Hot'])],
  },
  {
    kind: 'order', slug: 'countdown', topic: 'Loops', title: 'Countdown',
    text: 'Count down 3, 2, 1, then print Go!',
    lines: ['n = 3', 'while n > 0:', '    print(n)', '    n = n - 1', 'print("Go!")'],
    start: [1, 3, 4, 0, 2],
    tests: run(['3', '2', '1', 'Go'], ['0']),
  },
  {
    kind: 'order', slug: 'count-the-passes', topic: 'Lists', title: 'Count the passes',
    text: 'Count how many marks are 50 or more, then print the answer.',
    lines: ['marks = [70, 45, 50, 30]', 'passes = 0', 'for mark in marks:', '    if mark >= 50:', '        passes = passes + 1', 'print(passes)'],
    start: [4, 2, 5, 1, 3, 0],
    tests: run(['2'], ['0', '1']),
  },

  {
    kind: 'fix', slug: 'broken-brackets', topic: 'Syntax errors', title: 'It will not run',
    text: 'This program has two syntax errors. Fix them so that it prints the answer to 6 + 7.',
    starter: 'a = 6\nb = 7\nprint("The answer is, a + b\n',
    answer: 'a = 6\nb = 7\nprint("The answer is", a + b)\n',
    hint: 'Count the quote marks. Then count the brackets.',
    tests: run(['The answer is 13']),
  },
  {
    kind: 'fix', slug: 'joined-numbers', topic: 'Data types', title: 'Two plus two is 22?',
    text: 'This should add the two numbers. It joins them together instead. Fix it.',
    starter: 'a = input("First number? ")\nb = input("Second number? ")\nprint(a + b)\n',
    answer: 'a = int(input("First number? "))\nb = int(input("Second number? "))\nprint(a + b)\n',
    hint: 'input() always gives text. Cast both values to whole numbers with int().',
    tests: [typed(['2', '2'], ['4']), typed(['10', '5'], ['15'])],
  },
  {
    kind: 'fix', slug: 'nearly-old-enough', topic: 'Selection', title: 'Nearly old enough',
    text: 'You can vote if you are 18 or over. The program gets it wrong for one age. Fix it.',
    starter: 'age = int(input("Age? "))\nif age > 18:\n    print("You can vote")\nelse:\n    print("Too young")\n',
    answer: 'age = int(input("Age? "))\nif age >= 18:\n    print("You can vote")\nelse:\n    print("Too young")\n',
    hint: 'Test the boundary. What happens at exactly 18?',
    tests: [typed(['18'], ['You can vote'], ['Too young']), typed(['17'], ['Too young'], ['You can vote']), typed(['40'], ['You can vote'], ['Too young'])],
  },
  {
    kind: 'fix', slug: 'one-short', topic: 'Loops', title: 'One short',
    text: 'This should print 1, 2, 3, 4 and 5. Fix the loop.',
    starter: 'for i in range(5):\n    print(i)\n',
    answer: 'for i in range(1, 6):\n    print(i)\n',
    hint: 'range(5) starts at 0 and stops before 5. Give it a start and a stop.',
    tests: run(['1', '2', '3', '4', '5'], ['0', '6']),
    features: [{ needs: 'for', label: 'a for loop' }],
  },
  {
    kind: 'fix', slug: 'never-ends', topic: 'Loops', title: 'It never ends',
    text: 'This loop never stops. Fix it so that it prints 10, 20 and 30.',
    starter: 'n = 10\nwhile n <= 30:\n    print(n)\n',
    answer: 'n = 10\nwhile n <= 30:\n    print(n)\n    n = n + 10\n',
    hint: 'Something inside the loop must change n.',
    tests: run(['10', '20', '30'], ['40']),
    features: [{ needs: 'while', label: 'a while loop' }],
  },
  {
    kind: 'fix', slug: 'wrong-average', topic: 'Logic errors', title: 'The wrong average',
    text: 'The program runs, but the average is wrong. It should print 6.0. Fix it without typing the answer in.',
    starter: 'numbers = [4, 6, 8]\ntotal = 0\nfor n in numbers:\n    total = n\nprint(total / len(numbers))\n',
    answer: 'numbers = [4, 6, 8]\ntotal = 0\nfor n in numbers:\n    total = total + n\nprint(total / len(numbers))\n',
    hint: 'Step through it and watch total. Is it adding up, or being replaced?',
    tests: run(['6']),
    features: [{ needs: 'loop', label: 'a loop' }],
  },

  {
    kind: 'trace', slug: 'trace-doubling', topic: 'Loops', title: 'Doubling',
    text: 'Fill in one row each time the program prints.',
    code: 'x = 3\nfor i in range(3):\n    x = x * 2\n    print(x)\n',
    columns: ['i', 'x', 'Output'],
    rows: [['0', '6', '6'], ['1', '12', '12'], ['2', '24', '24']],
  },
  {
    kind: 'trace', slug: 'trace-total', topic: 'Loops', title: 'Running total',
    text: 'Fill in one row each time the program prints.',
    code: 'total = 0\nfor n in [5, 2, 4]:\n    total = total + n\n    print("Total", total)\n',
    columns: ['n', 'total', 'Output'],
    rows: [['5', '5', 'Total 5'], ['2', '7', 'Total 7'], ['4', '11', 'Total 11']],
  },
  {
    kind: 'trace', slug: 'trace-while', topic: 'Loops', title: 'Two at once',
    text: 'Both variables change. Fill in one row each time the program prints.',
    code: 'a = 1\nb = 10\nwhile a < b:\n    a = a + 3\n    b = b - 1\n    print(b - a)\n',
    columns: ['a', 'b', 'Output'],
    rows: [['4', '9', '5'], ['7', '8', '1'], ['10', '7', '-3']],
  },
  {
    kind: 'trace', slug: 'trace-biggest', topic: 'Lists', title: 'Find the biggest',
    text: 'biggest only changes sometimes. Fill in one row each time the program prints.',
    code: 'biggest = 0\nfor n in [4, 9, 2, 11]:\n    if n > biggest:\n        biggest = n\n    print(biggest)\n',
    columns: ['n', 'biggest', 'Output'],
    rows: [['4', '4', '4'], ['9', '9', '9'], ['2', '9', '9'], ['11', '11', '11']],
  },
  {
    kind: 'trace', slug: 'trace-string', topic: 'Strings', title: 'Building a word',
    text: 'Fill in one row each time the program prints. You do not need quote marks.',
    code: 'word = ""\nfor letter in "cat":\n    word = letter + word\n    print(word)\n',
    columns: ['letter', 'word', 'Output'],
    rows: [['c', 'c', 'c'], ['a', 'ac', 'ac'], ['t', 'tac', 'tac']],
  },
];

export const puzzle = (slug: string) => PUZZLES.find((p) => p.slug === slug);
export const puzzleProgressId = (p: Puzzle) => `code.puzzle.${p.slug}`;

const cell = (s: string) => s.trim().replace(/^["']|["']$/g, '').replace(/\s+/g, ' ').toLowerCase();
/** Which cells of a trace table are right. */
export const markTrace = (p: Trace, typedIn: string[][]) => p.rows.map((r, i) => r.map((want, j) => cell(typedIn[i]?.[j] ?? '') === cell(want)));
