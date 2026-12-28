// Learn Python: short lessons for KS3 and OCR J277 2.2. Each lesson has a few
// examples the pupil can edit and run, then one small task that is checked in
// the browser. Text between `backticks` is shown as code.
// src/tests/labs-lessons.test.ts runs every example and every answer.
import { featureProblem, testConfig, testProblem, type Feature, type IOTest } from './challenges';
import { friendlyError } from './errors';
import type { PyResult } from './runtime';

export type Part = {
  heading?: string;
  text: string[];
  code?: string;
  /** What the automatic test types when the example uses input(). */
  inputs?: string[];
  /** The example shows this error on purpose. */
  fails?: string;
  table?: { head: string[]; rows: string[][] };
  note?: string;
};

export type Task = {
  text: string;
  starter: string;
  answer: string;
  hint: string;
  tests: IOTest[];
  features?: Feature[];
};

export type Lesson = {
  slug: string;
  title: string;
  /** One sentence: what you will be able to do. */
  goal: string;
  parts: Part[];
  task: Task;
  /** A CodeCraft challenge that uses this lesson. */
  challenge?: string;
};

/** A test that types nothing in. */
const prints = (...expect: string[]): IOTest[] => [{ id: 'run', label: 'Run it', inputs: [], expect }];
const typed = (id: string, inputs: string[], expect: string[], reject?: string[]): IOTest => ({ id, label: inputs.join(', '), inputs, expect, reject });
/** Capital letters count. */
const exact = (tests: IOTest[]) => tests.map((t) => ({ ...t, exactCase: true }));

export const CHAPTERS: { title: string; lessons: Lesson[] }[] = [
  {
    title: 'First steps',
    lessons: [
      {
        slug: 'print',
        title: 'Your first program',
        goal: 'Make Python show a message on the screen.',
        parts: [
          {
            text: ['A program is a list of instructions. Python follows them one at a time, from top to bottom.', '`print()` shows something on the screen. Press Run to try it.'],
            code: 'print("Hello, world!")\n',
          },
          {
            heading: 'Text needs quote marks',
            text: ['Text in a program is called a string. Put quote marks around it. Numbers do not need them.', 'Change the message to your own words, then run it again.'],
            code: 'print("I am learning Python")\nprint(2026)\n',
          },
        ],
        task: {
          text: 'Print `Good morning` on one line, then `Good night` on the next line.',
          starter: '',
          answer: 'print("Good morning")\nprint("Good night")\n',
          hint: 'You need two print() lines. Put quote marks around each message.',
          tests: prints('Good morning', 'Good night'),
        },
      },
      {
        slug: 'comments',
        title: 'Comments',
        goal: 'Leave notes in your code for people to read.',
        parts: [
          {
            text: ['A comment starts with `#`. Python ignores it. Comments help people understand your code.'],
            code: '# This program greets the user\nprint("Hello")\nprint("Bye")  # This is a comment too\n',
          },
          {
            heading: 'Switch a line off',
            text: ['Put `#` in front of a line to stop it running. This is useful when you are testing.', 'Remove the `#` below and run it again.'],
            code: 'print("One")\n# print("Two")\nprint("Three")\n',
          },
        ],
        task: {
          text: 'Use a comment to switch off the line that prints `Broken`. Leave the other lines working.',
          starter: 'print("Start")\nprint("Broken")\nprint("End")\n',
          answer: 'print("Start")\n# print("Broken")\nprint("End")\n',
          hint: 'Type # at the very start of line 2.',
          tests: [{ ...prints('Start', 'End')[0], reject: ['Broken'] }],
        },
      },
      {
        slug: 'variables',
        title: 'Variables',
        goal: 'Store a value and use it again later.',
        parts: [
          {
            text: ['A variable is a named place to store a value. Use `=` to put a value in it. This is called assignment.'],
            code: 'name = "Maya"\nscore = 12\nprint(name)\nprint(score)\n',
          },
          {
            heading: 'Variables can change',
            text: ['The right-hand side is worked out first. Then the answer is stored.', 'After it runs, press Step through to watch the value change.'],
            code: 'score = 10\nscore = score + 5\nprint(score)\n',
          },
          {
            heading: 'Choosing a name',
            text: ['Names cannot have spaces or start with a number. Use an underscore between words.'],
            table: { head: ['Good names', 'Not allowed'], rows: [['`high_score`', '`high score`'], ['`player2`', '`2player`']] },
            note: 'Capital letters matter. `Score` and `score` are two different variables.',
          },
        ],
        task: {
          text: 'Make a variable called `lives` with the value 3. Take 1 away from it, then print it.',
          starter: 'lives = \n',
          answer: 'lives = 3\nlives = lives - 1\nprint(lives)\n',
          hint: 'lives = lives - 1 takes one away and stores the new value.',
          tests: prints('2'),
        },
      },
      {
        slug: 'input',
        title: 'Asking questions',
        goal: 'Let the user type something into your program.',
        parts: [
          {
            text: ['`input()` shows a question and waits. Whatever the user types is stored in the variable.'],
            code: 'name = input("What is your name? ")\nprint("Hello", name)\n',
            inputs: ['Sam'],
          },
          {
            heading: 'Printing more than one thing',
            text: ['Put a comma between items in `print()`. Python adds a space for you.'],
            code: 'food = input("Favourite food? ")\nprint("I like", food, "as well")\n',
            inputs: ['pizza'],
          },
        ],
        task: {
          text: 'Ask the user for their favourite colour. Then print the colour followed by `is a great colour`.',
          starter: 'colour = input("Favourite colour? ")\n',
          answer: 'colour = input("Favourite colour? ")\nprint(colour, "is a great colour")\n',
          hint: 'print(colour, "is a great colour") uses the variable first, then the message.',
          tests: [typed('blue', ['blue'], ['blue is a great colour']), typed('green', ['green'], ['green is a great colour'])],
        },
        challenge: 'greeting',
      },
    ],
  },
  {
    title: 'Numbers',
    lessons: [
      {
        slug: 'data-types',
        title: 'Data types and casting',
        goal: 'Turn typed text into a number you can use.',
        parts: [
          {
            text: ['Every value has a data type. The type decides what you can do with it.'],
            table: {
              head: ['Type', 'In Python', 'Example'],
              rows: [['String (text)', '`str`', '`"cat"`'], ['Integer (whole number)', '`int`', '`42`'], ['Real (decimal number)', '`float`', '`3.5`'], ['Boolean', '`bool`', '`True` or `False`']],
            },
          },
          {
            heading: 'input() always gives a string',
            text: ['You cannot add a number to a string, so this program stops with an error. Run it and type `13`.'],
            code: 'age = input("Your age? ")\nprint(age + 1)\n',
            inputs: ['13'],
            fails: 'TypeError',
          },
          {
            heading: 'Casting fixes it',
            text: ['Changing a value from one type to another is called casting. `int()` makes an integer and `float()` makes a decimal number.'],
            code: 'age = int(input("Your age? "))\nprint("Next year you will be", age + 1)\n',
            inputs: ['13'],
          },
        ],
        task: {
          text: 'Ask for a whole number, then print double that number.',
          starter: 'number = input("Number? ")\n',
          answer: 'number = int(input("Number? "))\nprint(number * 2)\n',
          hint: 'Wrap the input in int() like this: int(input("Number? ")). Then print number * 2.',
          tests: [typed('six', ['6'], ['12'], ['66']), typed('fifty', ['50'], ['100'])],
        },
        challenge: 'next-birthday',
      },
      {
        slug: 'maths',
        title: 'Maths in Python',
        goal: 'Use all seven arithmetic operators.',
        parts: [
          {
            text: ['Python uses these symbols for maths. They are called arithmetic operators.'],
            table: {
              head: ['Symbol', 'Meaning', 'Example', 'Answer'],
              rows: [
                ['`+`', 'Add', '`7 + 2`', '9'],
                ['`-`', 'Subtract', '`7 - 2`', '5'],
                ['`*`', 'Multiply', '`7 * 2`', '14'],
                ['`/`', 'Divide', '`7 / 2`', '3.5'],
                ['`//`', 'Whole number division (DIV)', '`7 // 2`', '3'],
                ['`%`', 'Remainder (MOD)', '`7 % 2`', '1'],
                ['`**`', 'Power', '`7 ** 2`', '49'],
              ],
            },
          },
          {
            heading: 'Whole parts and remainders',
            text: ['`//` tells you how many whole times one number fits into another. `%` tells you what is left over.'],
            code: 'sweets = 17\nfriends = 5\nprint("Each friend gets", sweets // friends)\nprint("Left over:", sweets % friends)\n',
          },
          {
            heading: 'Brackets first',
            text: ['Python follows the usual order of operations. Brackets are worked out first.'],
            code: 'print(2 + 3 * 4)\nprint((2 + 3) * 4)\n',
          },
        ],
        task: {
          text: 'A film lasts 135 minutes. Use `//` and `%` to print the hours on one line and the minutes left over on the next line.',
          starter: 'length = 135\n',
          answer: 'length = 135\nprint(length // 60)\nprint(length % 60)\n',
          hint: 'There are 60 minutes in an hour. length // 60 gives the whole hours.',
          tests: prints('2', '15'),
        },
      },
      {
        slug: 'random',
        title: 'Random numbers',
        goal: 'Make a program that is different every time.',
        parts: [
          {
            text: ['`import random` gives you extra tools. `random.randint(1, 6)` picks a whole number from 1 to 6.', 'Run it a few times.'],
            code: 'import random\n\ndice = random.randint(1, 6)\nprint("You rolled", dice)\n',
          },
          {
            heading: 'Pick from a list',
            text: ['`random.choice()` picks one item from a list.'],
            code: 'import random\n\nanimals = ["cat", "dog", "owl"]\nprint(random.choice(animals))\n',
          },
        ],
        task: {
          text: 'Roll two dice. Store them in `a` and `b`, print both, then print `Total:` and the two added together.',
          starter: 'import random\n\na = random.randint(1, 6)\n',
          answer: 'import random\n\na = random.randint(1, 6)\nb = random.randint(1, 6)\nprint(a, b)\nprint("Total:", a + b)\n',
          hint: 'Copy line 3 for b. Then use print("Total:", a + b).',
          tests: prints('Total:'),
        },
      },
    ],
  },
  {
    title: 'Making decisions',
    lessons: [
      {
        slug: 'comparing',
        title: 'True or False',
        goal: 'Compare two values.',
        parts: [
          {
            text: ['A comparison is either `True` or `False`. These are called Boolean values.'],
            table: {
              head: ['Symbol', 'Meaning'],
              rows: [['`==`', 'Equal to'], ['`!=`', 'Not equal to'], ['`>`', 'Greater than'], ['`<`', 'Less than'], ['`>=`', 'Greater than or equal to'], ['`<=`', 'Less than or equal to']],
            },
            code: 'print(5 > 3)\nprint(5 == 3)\nprint(5 >= 5)\n',
          },
          {
            heading: 'One equals or two?',
            text: ['One `=` stores a value. Two `==` asks a question: are these the same?'],
            code: 'password = "tiger"\nprint(password == "tiger")\nprint(password == "Tiger")\n',
            note: 'Capital letters count, so `"tiger"` and `"Tiger"` are not equal.',
          },
        ],
        task: {
          text: 'Print whether `temperature` is less than 0. Use a comparison inside `print()`.',
          starter: 'temperature = -4\n',
          answer: 'temperature = -4\nprint(temperature < 0)\n',
          hint: 'print(temperature < 0) shows True or False.',
          tests: prints('True'),
        },
      },
      {
        slug: 'if-else',
        title: 'If and else',
        goal: 'Choose which code runs.',
        parts: [
          {
            text: ['`if` runs some code only when a condition is True. `else` runs when it is not. This is called selection.', 'Try different ages.'],
            code: 'age = int(input("Your age? "))\nif age >= 13:\n    print("You are a teenager or older")\nelse:\n    print("You are not a teenager yet")\n',
            inputs: ['14'],
          },
          {
            heading: 'Colons and spaces',
            text: ['End the `if` and `else` lines with a colon. Move the lines inside them in by 4 spaces. This is called indentation.', 'The last line here is not indented, so it always runs.'],
            code: 'coins = 3\nif coins > 10:\n    print("You are rich!")\nprint("Game over")\n',
          },
        ],
        task: {
          text: 'Ask for a number of points. Print `Level up` if it is 100 or more. Otherwise print `Keep going`.',
          starter: 'points = int(input("Points? "))\n',
          answer: 'points = int(input("Points? "))\nif points >= 100:\n    print("Level up")\nelse:\n    print("Keep going")\n',
          hint: 'Use >= so that exactly 100 counts. Remember the colon.',
          tests: [typed('high', ['150'], ['Level up'], ['Keep going']), typed('edge', ['100'], ['Level up'], ['Keep going']), typed('low', ['99'], ['Keep going'], ['Level up'])],
          features: [{ needs: 'selection', label: 'an if statement' }],
        },
        challenge: 'pass-or-fail',
      },
      {
        slug: 'elif',
        title: 'More than two choices',
        goal: 'Use elif to check several conditions in order.',
        parts: [
          {
            text: ['`elif` means “else if”. Python checks each condition in turn and runs the first one that is True. It skips the rest.'],
            code: 'light = input("red, amber or green? ")\nif light == "green":\n    print("Go")\nelif light == "amber":\n    print("Get ready to stop")\nelif light == "red":\n    print("Stop")\nelse:\n    print("That is not a traffic light colour")\n',
            inputs: ['amber'],
          },
          {
            heading: 'Order matters',
            text: ['Start with the biggest number when you use `>=`. If you swap these around, a score of 95 would only win Bronze.'],
            code: 'score = 95\nif score >= 90:\n    print("Gold")\nelif score >= 50:\n    print("Bronze")\nelse:\n    print("Try again")\n',
          },
        ],
        task: {
          text: 'Ask for a temperature. Print `Hot` for 25 or more, `Warm` for 15 or more, and `Cold` for anything else.',
          starter: 'temp = int(input("Temperature? "))\n',
          answer: 'temp = int(input("Temperature? "))\nif temp >= 25:\n    print("Hot")\nelif temp >= 15:\n    print("Warm")\nelse:\n    print("Cold")\n',
          hint: 'Check 25 first with if, then 15 with elif, then else.',
          tests: [typed('hot', ['30'], ['Hot'], ['Warm', 'Cold']), typed('edge', ['25'], ['Hot'], ['Warm', 'Cold']), typed('warm', ['15'], ['Warm'], ['Hot', 'Cold']), typed('cold', ['3'], ['Cold'], ['Hot', 'Warm'])],
          features: [{ needs: 'selection', label: 'an if statement' }],
        },
        challenge: 'medals',
      },
      {
        slug: 'and-or-not',
        title: 'And, or, not',
        goal: 'Join conditions together.',
        parts: [
          {
            text: ['These words are Boolean operators. They work like the gates in LogicCraft.'],
            table: { head: ['Word', 'True when'], rows: [['`and`', 'both sides are True'], ['`or`', 'at least one side is True'], ['`not`', 'the condition is False']] },
            code: 'dark = True\nmovement = True\nif dark and movement:\n    print("Light on")\nelse:\n    print("Light off")\n',
          },
          {
            heading: 'Write both sides in full',
            text: ['Each side of `and` or `or` needs its own comparison.'],
            code: 'day = "Sunday"\nif day == "Saturday" or day == "Sunday":\n    print("It is the weekend")\n',
            note: '`day == "Saturday" or "Sunday"` looks right but is always True.',
          },
        ],
        task: {
          text: 'You can go on the ride if you are at least 140 cm tall and have a ticket. Ask both questions, then print `Enjoy the ride` or `Sorry`.',
          starter: 'height = int(input("Height in cm? "))\nticket = input("Ticket, yes or no? ")\n',
          answer: 'height = int(input("Height in cm? "))\nticket = input("Ticket, yes or no? ")\nif height >= 140 and ticket == "yes":\n    print("Enjoy the ride")\nelse:\n    print("Sorry")\n',
          hint: 'if height >= 140 and ticket == "yes":',
          tests: [typed('both', ['150', 'yes'], ['Enjoy the ride'], ['Sorry']), typed('edge', ['140', 'yes'], ['Enjoy the ride'], ['Sorry']), typed('short', ['120', 'yes'], ['Sorry'], ['Enjoy']), typed('noticket', ['150', 'no'], ['Sorry'], ['Enjoy'])],
          features: [{ needs: 'selection', label: 'an if statement' }],
        },
      },
    ],
  },
  {
    title: 'Loops',
    lessons: [
      {
        slug: 'for-loops',
        title: 'For loops',
        goal: 'Repeat code a set number of times.',
        parts: [
          {
            text: ['A loop repeats code. A `for` loop repeats a set number of times, so it is called a count-controlled loop.', '`range(5)` counts 0, 1, 2, 3, 4. It starts at 0 and stops before 5.'],
            code: 'for i in range(5):\n    print(i)\n',
          },
          {
            heading: 'Choose where to start',
            text: ['`range(1, 6)` starts at 1 and stops before 6. Press Step through to watch `i` change.'],
            code: 'for i in range(1, 6):\n    print(i, "squared is", i * i)\n',
          },
          {
            heading: 'Count in steps',
            text: ['A third number sets the step. Use a negative step to count down.'],
            code: 'for i in range(10, 0, -2):\n    print(i)\nprint("Lift off!")\n',
          },
        ],
        task: {
          text: 'Use a for loop to print the even numbers from 2 to 10.',
          starter: 'for i in range():\n',
          answer: 'for i in range(2, 11, 2):\n    print(i)\n',
          hint: 'range(start, stop, step) stops before the second number, so use 11.',
          tests: [{ ...prints('2', '4', '6', '8', '10')[0], reject: ['12'] }],
          features: [{ needs: 'for', label: 'a for loop' }],
        },
        challenge: 'times-table',
      },
      {
        slug: 'while-loops',
        title: 'While loops',
        goal: 'Repeat code until something changes.',
        parts: [
          {
            text: ['A `while` loop repeats as long as its condition is True. It is called a condition-controlled loop.', 'Use it when you do not know how many repeats you need.'],
            code: 'answer = ""\nwhile answer != "yes":\n    answer = input("Are we there yet? ")\nprint("Hooray!")\n',
            inputs: ['no', 'yes'],
          },
          {
            heading: 'Something must change',
            text: ['The code inside the loop has to change the condition, or the loop never ends.'],
            code: 'fuel = 3\nwhile fuel > 0:\n    print("Fuel:", fuel)\n    fuel = fuel - 1\nprint("Empty")\n',
            note: 'If you make a loop that never ends, CodeCraft stops it for you.',
          },
        ],
        task: {
          text: 'Start with 1. Keep doubling it while it is less than 100, printing each value. The first line is 1 and the last is 64.',
          starter: 'number = 1\n',
          answer: 'number = 1\nwhile number < 100:\n    print(number)\n    number = number * 2\n',
          hint: 'Inside the loop, print first and then use number = number * 2.',
          tests: [{ ...prints('1', '2', '4', '8', '16', '32', '64')[0], reject: ['128'] }],
          features: [{ needs: 'while', label: 'a while loop' }],
        },
        challenge: 'password',
      },
      {
        slug: 'totals',
        title: 'Counting and totals',
        goal: 'Add things up inside a loop.',
        parts: [
          {
            text: ['Set the total to 0 before the loop. Add to it each time round. Print it after the loop.'],
            code: 'total = 0\nfor i in range(3):\n    price = float(input("Price? "))\n    total = total + price\nprint("Total:", total)\n',
            inputs: ['2', '3.5', '1'],
          },
          {
            heading: 'Counting',
            text: ['A counter goes up by 1 each time something happens.'],
            code: 'count = 0\nfor number in range(1, 21):\n    if number % 3 == 0:\n        count = count + 1\nprint(count, "numbers divide by 3")\n',
          },
        ],
        task: {
          text: 'Add up all the numbers from 1 to 100 with a loop, then print the total.',
          starter: 'total = 0\n',
          answer: 'total = 0\nfor i in range(1, 101):\n    total = total + i\nprint(total)\n',
          hint: 'range(1, 101) includes 100. Print after the loop, with no indentation.',
          tests: prints('5050'),
          features: [{ needs: 'loop', label: 'a loop' }],
        },
        challenge: 'running-total',
      },
    ],
  },
  {
    title: 'Text',
    lessons: [
      {
        slug: 'strings',
        title: 'Working with strings',
        goal: 'Join text, measure it and change its case.',
        parts: [
          {
            heading: 'Joining',
            text: ['`+` joins strings together. This is called concatenation. It does not add a space, so include your own.'],
            code: 'first = "Ada"\nlast = "Lovelace"\nprint(first + " " + last)\n',
          },
          {
            heading: 'Length and case',
            text: ['`len()` counts the characters. `.upper()` and `.lower()` change the case.'],
            code: 'word = "Python"\nprint(len(word))\nprint(word.upper())\nprint(word.lower())\n',
          },
          {
            heading: 'Values inside text',
            text: ['Put `f` before the quote marks. Then you can put variables inside curly brackets.'],
            code: 'name = "Zara"\nscore = 9\nprint(f"{name} scored {score} points")\n',
          },
        ],
        task: {
          text: 'Ask for a word. Print it in capital letters, then print how many characters it has.',
          starter: 'word = input("Word? ")\n',
          answer: 'word = input("Word? ")\nprint(word.upper())\nprint(len(word))\n',
          hint: 'Use word.upper() and len(word).',
          tests: exact([typed('cat', ['cat'], ['CAT', '3']), typed('robot', ['robot'], ['ROBOT', '5'])]),
        },
      },
      {
        slug: 'letters',
        title: 'Letters and slices',
        goal: 'Pick out parts of a string.',
        parts: [
          {
            text: ['Each character has a position called an index. The first index is 0.'],
            table: { head: ['P', 'y', 't', 'h', 'o', 'n'], rows: [['0', '1', '2', '3', '4', '5']] },
            code: 'word = "Python"\nprint(word[0])\nprint(word[5])\n',
          },
          {
            heading: 'Slices',
            text: ['A slice takes several characters. `word[0:3]` starts at index 0 and stops before index 3.'],
            code: 'word = "Python"\nprint(word[0:3])\nprint(word[2:6])\n',
          },
          {
            heading: 'One letter at a time',
            text: ['A `for` loop can go through a string.'],
            code: 'for letter in "cat":\n    print(letter)\n',
          },
        ],
        task: {
          text: 'Ask for a name. Print the first 3 letters in capitals.',
          starter: 'name = input("Name? ")\n',
          answer: 'name = input("Name? ")\nprint(name[0:3].upper())\n',
          hint: 'Take the slice name[0:3], then add .upper() to the end.',
          tests: exact([typed('sophie', ['Sophie'], ['SOP'], ['SOPH']), typed('daniel', ['Daniel'], ['DAN'], ['DANI'])]),
        },
        challenge: 'vowels',
      },
    ],
  },
  {
    title: 'Lists',
    lessons: [
      {
        slug: 'lists',
        title: 'Lists',
        goal: 'Store many values under one name.',
        parts: [
          {
            text: ['A list holds several values in order. Use square brackets, with commas between the items.', 'Indexes start at 0, just like strings.'],
            code: 'fruit = ["apple", "banana", "cherry"]\nprint(fruit[0])\nprint(fruit[2])\nprint(len(fruit))\n',
          },
          {
            heading: 'Change a list',
            text: ['`.append()` adds to the end. `.remove()` takes an item out. You can also replace an item using its index.'],
            code: 'bag = ["map", "torch"]\nbag.append("rope")\nbag.remove("map")\nbag[0] = "lamp"\nprint(bag)\n',
          },
        ],
        task: {
          text: 'Add `"Mars"` to the end of the list. Then print the length of the list.',
          starter: 'planets = ["Mercury", "Venus", "Earth"]\n',
          answer: 'planets = ["Mercury", "Venus", "Earth"]\nplanets.append("Mars")\nprint(len(planets))\n',
          hint: 'planets.append("Mars") adds it. len(planets) counts the items.',
          tests: prints('4'),
          features: [{ needs: 'list', label: 'a list' }],
        },
      },
      {
        slug: 'list-loops',
        title: 'Loop through a list',
        goal: 'Do something with every item.',
        parts: [
          {
            text: ['`for item in list` gives you one item each time round.'],
            code: 'names = ["Ali", "Bea", "Cai"]\nfor name in names:\n    print("Hello", name)\n',
          },
          {
            heading: 'When you need the position',
            text: ['Use `range(len(names))` to go through the indexes instead.'],
            code: 'names = ["Ali", "Bea", "Cai"]\nfor i in range(len(names)):\n    print(i, names[i])\n',
          },
          {
            heading: 'Is it in the list?',
            text: ['`in` checks for you.'],
            code: 'names = ["Ali", "Bea", "Cai"]\nif "Bea" in names:\n    print("Bea is here")\n',
          },
        ],
        task: {
          text: 'Print only the scores that are 50 or more. Use a loop.',
          starter: 'scores = [35, 72, 50, 18, 91]\n',
          answer: 'scores = [35, 72, 50, 18, 91]\nfor score in scores:\n    if score >= 50:\n        print(score)\n',
          hint: 'Put an if inside the for loop. The print line is indented twice.',
          tests: [{ ...prints('72', '50', '91')[0], reject: ['35', '18'] }],
          features: [{ needs: 'loop', label: 'a loop' }],
        },
        challenge: 'highest-score',
      },
      {
        slug: '2d-lists',
        title: '2D lists',
        goal: 'Store a grid or a table.',
        parts: [
          {
            text: ['A 2D list is a list of lists. Give the row first, then the column. Both start at 0.'],
            code: 'grid = [\n    ["X", "O", "X"],\n    ["O", "X", "O"],\n    ["X", "X", "O"],\n]\nprint(grid[0][1])\nprint(grid[2][0])\n',
          },
          {
            heading: 'A table of results',
            text: ['Each inner list is one row, a bit like a row in a database table.'],
            code: 'results = [["Ali", 8], ["Bea", 10], ["Cai", 7]]\nfor row in results:\n    print(row[0], "scored", row[1])\n',
          },
        ],
        task: {
          text: 'Print the seat in row index 1, column index 2. Then use a loop to print the first seat of every row.',
          starter: 'seats = [["A1", "A2", "A3"], ["B1", "B2", "B3"], ["C1", "C2", "C3"]]\n',
          answer: 'seats = [["A1", "A2", "A3"], ["B1", "B2", "B3"], ["C1", "C2", "C3"]]\nprint(seats[1][2])\nfor row in seats:\n    print(row[0])\n',
          hint: 'print(seats[1][2]) gives the first answer. In the loop, row[0] is the first seat.',
          tests: prints('B3', 'A1', 'B1', 'C1'),
          features: [{ needs: 'loop', label: 'a loop' }],
        },
      },
      {
        slug: 'dictionaries',
        title: 'Dictionaries',
        goal: 'Look values up by name.',
        parts: [
          {
            text: ['A dictionary stores pairs: a key and its value. You look a value up with its key instead of a number.', 'It is a good way to store a record, such as one pupil or one player.'],
            code: 'player = {"name": "Kai", "level": 4, "coins": 120}\nprint(player["name"])\nprint(player["coins"])\n',
          },
          {
            heading: 'Add or change a value',
            text: ['Use the key in square brackets on the left of the `=`.'],
            code: 'player = {"name": "Kai", "level": 4}\nplayer["level"] = 5\nplayer["team"] = "Red"\nfor key in player:\n    print(key, "is", player[key])\n',
          },
        ],
        task: {
          text: 'Change the price to 3, then print the name and the price on one line.',
          starter: 'item = {"name": "Sandwich", "price": 2}\n',
          answer: 'item = {"name": "Sandwich", "price": 2}\nitem["price"] = 3\nprint(item["name"], item["price"])\n',
          hint: 'item["price"] = 3 changes it. Then print item["name"] and item["price"].',
          tests: prints('Sandwich 3'),
        },
      },
    ],
  },
  {
    title: 'Functions',
    lessons: [
      {
        slug: 'functions',
        title: 'Make your own functions',
        goal: 'Name a block of code and use it many times.',
        parts: [
          {
            text: ['`def` makes a function. Nothing happens until you call it by writing its name with brackets.'],
            code: 'def cheer():\n    print("Hip hip")\n    print("Hooray!")\n\ncheer()\ncheer()\n',
          },
          {
            heading: 'Parameters',
            text: ['A parameter lets you give the function a value to work with.'],
            code: 'def greet(name):\n    print("Welcome,", name)\n\ngreet("Aisha")\ngreet("Tom")\n',
          },
        ],
        task: {
          text: 'Write a function called `shout` that takes a word and prints it in capital letters. Call it with `"hello"` and then `"python"`.',
          starter: 'def shout(word):\n',
          answer: 'def shout(word):\n    print(word.upper())\n\nshout("hello")\nshout("python")\n',
          hint: 'The line inside the function is print(word.upper()). The calls are not indented.',
          tests: exact(prints('HELLO', 'PYTHON')),
          features: [{ needs: 'function', label: 'a function (def)' }],
        },
      },
      {
        slug: 'return',
        title: 'Returning a value',
        goal: 'Get an answer back from a function.',
        parts: [
          {
            text: ['`return` sends a value back to the place where the function was called. You can store it or use it straight away.', 'In OCR exams, a function returns a value. A procedure does not.'],
            code: 'def add(a, b):\n    return a + b\n\nanswer = add(3, 4)\nprint(answer)\nprint(add(10, 20))\n',
          },
          {
            heading: 'Local variables',
            text: ['A variable made inside a function only exists in there. It is a local variable. Run this to see the error.'],
            code: 'def area(width, height):\n    result = width * height\n    return result\n\nprint(area(5, 2))\nprint(result)\n',
            fails: 'NameError',
          },
        ],
        task: {
          text: 'Write a function called `biggest` that takes two numbers and returns the larger one. Print `biggest(4, 9)` and then `biggest(12, 7)`.',
          starter: 'def biggest(a, b):\n',
          answer: 'def biggest(a, b):\n    if a > b:\n        return a\n    else:\n        return b\n\nprint(biggest(4, 9))\nprint(biggest(12, 7))\n',
          hint: 'Use if a > b: return a, otherwise return b.',
          tests: prints('9', '12'),
          features: [{ needs: 'function', label: 'a function (def)' }, { needs: 'returns', label: 'return' }],
        },
        challenge: 'area-function',
      },
    ],
  },
  {
    title: 'Better programs',
    lessons: [
      {
        slug: 'errors',
        title: 'Finding errors',
        goal: 'Spot and fix the two kinds of error.',
        parts: [
          {
            heading: 'Syntax errors',
            text: ['A syntax error breaks the rules of Python, so the program will not run. Run this, then add the missing colon.'],
            code: 'score = 60\nif score > 50\n    print("Pass")\n',
            fails: 'SyntaxError',
          },
          {
            heading: 'Logic errors',
            text: ['With a logic error, the program runs but gives the wrong answer. Python cannot spot it for you.', 'This should print the average, which is 6. Can you fix it?'],
            code: 'a = 4\nb = 8\naverage = a + b / 2\nprint(average)\n',
            note: 'Work out the answer yourself first. Then check that your program agrees.',
          },
        ],
        task: {
          text: 'This program has one syntax error and one logic error. Fix it so that it prints `Area: 20`.',
          starter: 'width = 4\nheight = 5\narea = width + height\nprint("Area:", area\n',
          answer: 'width = 4\nheight = 5\narea = width * height\nprint("Area:", area)\n',
          hint: 'Check that every bracket is closed. Then check the maths on line 3.',
          tests: prints('Area: 20'),
        },
      },
      {
        slug: 'validation',
        title: 'Checking what people type',
        goal: 'Keep asking until the answer makes sense.',
        parts: [
          {
            text: ['Validation checks that data is sensible before you use it. A range check makes sure a number is not too big or too small.', 'Type `15` first, then `5`.'],
            code: 'number = int(input("Pick 1 to 10: "))\nwhile number < 1 or number > 10:\n    print("That is out of range")\n    number = int(input("Pick 1 to 10: "))\nprint("You picked", number)\n',
            inputs: ['15', '5'],
          },
          {
            heading: 'Other checks',
            text: ['A presence check makes sure something was typed. A length check counts the characters.'],
            code: 'pin = input("Choose a 4 digit PIN: ")\nwhile len(pin) != 4:\n    pin = input("It must have 4 digits: ")\nprint("PIN saved")\n',
            inputs: ['12', '1234'],
          },
        ],
        task: {
          text: 'Ask for a username. While it has fewer than 3 characters, print `Too short` and ask again. Then print `Welcome` and the username.',
          starter: 'username = input("Username? ")\n',
          answer: 'username = input("Username? ")\nwhile len(username) < 3:\n    print("Too short")\n    username = input("Username? ")\nprint("Welcome", username)\n',
          hint: 'while len(username) < 3: then print the message and ask again inside the loop.',
          tests: [typed('good', ['sam'], ['Welcome sam'], ['Too short']), typed('retry', ['a', 'bo', 'priya'], ['Too short', 'Too short', 'Welcome priya'])],
          features: [{ needs: 'while', label: 'a while loop' }],
        },
        challenge: 'validation',
      },
      {
        slug: 'files',
        title: 'Text files',
        goal: 'Save data and read it back.',
        parts: [
          {
            text: ['Variables are lost when a program ends. A file keeps data. Open a file with `"w"` to write to it, and close it when you finish.', '`\\n` starts a new line.'],
            code: 'file = open("scores.txt", "w")\nfile.write("Ali 8\\n")\nfile.write("Bea 10\\n")\nfile.close()\n\nfile = open("scores.txt", "r")\nprint(file.read())\nfile.close()\n',
          },
          {
            heading: 'Read one line at a time',
            text: ['A `for` loop can go through the lines. `.strip()` removes the new line at the end.', 'Opening with `"a"` adds to the end of the file and keeps what is already there.'],
            code: 'file = open("log.txt", "w")\nfile.write("Monday\\n")\nfile.close()\n\nfile = open("log.txt", "a")\nfile.write("Tuesday\\n")\nfile.close()\n\nfile = open("log.txt", "r")\nfor line in file:\n    print(line.strip())\nfile.close()\n',
            note: 'These are practice files inside CodeCraft. They are not saved on your computer.',
          },
        ],
        task: {
          text: 'Write `milk` and `bread` to a file called `shopping.txt`, on separate lines. Then open it again and print each line.',
          starter: 'file = open("shopping.txt", "w")\n',
          answer: 'file = open("shopping.txt", "w")\nfile.write("milk\\n")\nfile.write("bread\\n")\nfile.close()\n\nfile = open("shopping.txt", "r")\nfor line in file:\n    print(line.strip())\nfile.close()\n',
          hint: 'Close the file after writing. Then open it with "r" and loop through the lines.',
          tests: prints('milk', 'bread'),
          features: [],
        },
      },
    ],
  },
];

export const LESSONS = CHAPTERS.flatMap((c) => c.lessons);
export const lessonById = (slug: string) => LESSONS.find((l) => l.slug === slug);
export const progressId = (l: Lesson) => `code.learn.${l.slug}`;

/** Marks the task from one run per test. Null when it is right, otherwise what to fix. */
export function taskProblem(task: Pick<Task, 'tests' | 'features'>, runs: PyResult[], code = ''): string | null {
  for (const [i, t] of task.tests.entries()) {
    const r = runs[i];
    // The first test usually needs no introduction; typed input does.
    const when = t.inputs.length ? `When the user types ${t.inputs.join(', then ')}: ` : '';
    if (r?.error) return `${when}${r.error.line ? `line ${r.error.line}. ` : ''}${friendlyError(r.error, code)}`;
    const p = testProblem(t, r);
    if (p) return when + p;
  }
  for (const f of task.features ?? []) {
    const p = featureProblem(f, runs);
    if (p) return p;
  }
  return null;
}

export const taskConfig = testConfig;
