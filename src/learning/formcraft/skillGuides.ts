// Step-by-step guidance for the eight FormCraft validation challenges.
// Each guide tells learners what to build, which test data to try in the
// Preview tab, and ends with a short quiz to check their understanding.
// The order matches `skills` in ../model.ts.

export type TestKind = 'Normal' | 'Boundary' | 'Erroneous' | 'Blank';
export type GuideTest = { data: string; kind: TestKind; expected: string };
export type QuizItem = {
  question: string;
  options: string[];
  answer: number;
  explain: string;
};
export type SkillGuide = {
  goal: string;
  why: string;
  steps: string[];
  tests: GuideTest[];
  quiz: QuizItem[];
};

const accept = 'Accepted. No error message appears.';
const reject = (message: string) => `Rejected with the message “${message}”`;

const testing =
  'Open the Preview tab at the top of the studio. Type each value, press Submit and compare what happens with the expected result. Tick the test when it behaves as expected.';
export const testingHelp = testing;

export const skillGuides: SkillGuide[] = [
  {
    goal: 'Make the Name box required, so a blank form cannot be submitted.',
    why: 'A presence check stops important data being left out.',
    steps: [
      'Drag a Text / number box from Components onto the phone screen.',
      'Select it. In Settings, change the Field label to Name.',
      'Open Validation Settings and tick Presence check.',
      'Drag a Submit button onto the screen under the box.',
      'Press Check requirements below.',
    ],
    tests: [
      {
        data: '(leave the box blank)',
        kind: 'Blank',
        expected: reject('This field cannot be left blank.'),
      },
      { data: 'Ada', kind: 'Normal', expected: accept },
      { data: 'A', kind: 'Normal', expected: accept },
    ],
    quiz: [
      {
        question: 'What does a presence check test?',
        options: [
          'That something has been entered',
          'That the data is correct',
          'That the data is a whole number',
          'That the data is the right length',
        ],
        answer: 0,
        explain:
          'A presence check only makes sure the field is not empty. It cannot tell whether the data is true.',
      },
      {
        question:
          'A user types “zzzz” as their name. Will the presence check stop it?',
        options: ['Yes', 'No'],
        answer: 1,
        explain:
          'Something has been entered, so it passes. Validation checks data is sensible, not that it is correct.',
      },
      {
        question:
          'Which field most needs a presence check on a club sign-up form?',
        options: ['Surname', 'Favourite colour', 'Middle name', 'Nickname'],
        answer: 0,
        explain:
          'The club needs a surname to identify the member. The others are optional.',
      },
    ],
  },
  {
    goal: 'Make an Age box that only accepts whole numbers.',
    why: 'A data type check stops letters or decimals being stored in a number field.',
    steps: [
      'Drag a Text / number box onto the phone screen.',
      'In Settings, set the Field label to Age.',
      'Set Data type to Integer.',
      'In Validation Settings, tick Data type check.',
      'Add a Submit button, then press Check requirements.',
    ],
    tests: [
      { data: '14', kind: 'Normal', expected: accept },
      {
        data: 'fourteen',
        kind: 'Erroneous',
        expected: reject('This must be a whole number.'),
      },
      {
        data: '14.5',
        kind: 'Erroneous',
        expected: reject('This must be a whole number.'),
      },
    ],
    quiz: [
      {
        question: 'Which data type stores whole numbers only?',
        options: ['Integer', 'Real', 'String', 'Boolean'],
        answer: 0,
        explain:
          'Integers are whole numbers. Real numbers can have a decimal part.',
      },
      {
        question: 'Why is 14.5 rejected by your Age box?',
        options: [
          'It is not a whole number',
          'It is too large',
          'It is blank',
          'It contains a letter',
        ],
        answer: 0,
        explain:
          'The data type check expects an Integer, and 14.5 has a decimal part.',
      },
      {
        question: 'What type of test data is “fourteen” for an Integer field?',
        options: ['Erroneous', 'Normal', 'Boundary'],
        answer: 0,
        explain: 'Erroneous data is the wrong type and should be rejected.',
      },
    ],
  },
  {
    goal: 'Make a Year Group box that accepts only 7, 8, 9, 10 or 11.',
    why: 'A range check makes sure a number falls between a lowest and highest value.',
    steps: [
      'Drag a Text / number box onto the phone screen.',
      'In Settings, set the Field label to Year Group and the Data type to Integer.',
      'In Validation Settings, tick Range check.',
      'Set Minimum value to 7 and Maximum value to 11.',
      'Add a Submit button, then press Check requirements.',
    ],
    tests: [
      { data: '9', kind: 'Normal', expected: accept },
      { data: '7', kind: 'Boundary', expected: accept },
      { data: '11', kind: 'Boundary', expected: accept },
      {
        data: '6',
        kind: 'Erroneous',
        expected: reject(
          'This value must be between the minimum and maximum values.',
        ),
      },
      {
        data: '12',
        kind: 'Erroneous',
        expected: reject(
          'This value must be between the minimum and maximum values.',
        ),
      },
    ],
    quiz: [
      {
        question: 'Which values are boundary data for a range of 7 to 11?',
        options: ['7 and 11', '6 and 12', '9 only', '0 and 100'],
        answer: 0,
        explain:
          'Boundary data sits at the edges of the range. It should be accepted. 6 and 12 are just outside and should be rejected.',
      },
      {
        question: 'Why test 7 and 11 as well as 9?',
        options: [
          'To check that < and <= were set up correctly',
          'Because 9 is erroneous',
          'To test the presence check',
          'There is no reason',
        ],
        answer: 0,
        explain:
          'Mistakes often happen at the edges, such as using “greater than 7” instead of “7 or more”.',
      },
      {
        question: 'Is a range check the right check for a postcode?',
        options: ['No', 'Yes'],
        answer: 0,
        explain:
          'A postcode is a pattern of letters and digits, so it needs a format check.',
      },
    ],
  },
  {
    goal: 'Make a password box that needs at least 8 characters.',
    why: 'A length check controls how many characters can be entered.',
    steps: [
      'Drag a Password input onto the phone screen.',
      'In Settings, set the Field label to Password.',
      'In Validation Settings, tick Length check.',
      'Set Min characters to 8. Leave Max characters blank or set it to 20.',
      'Add a Submit button, then press Check requirements.',
    ],
    tests: [
      { data: 'sunflower12', kind: 'Normal', expected: accept },
      { data: 'abcd1234 (8 characters)', kind: 'Boundary', expected: accept },
      {
        data: 'abc1234 (7 characters)',
        kind: 'Erroneous',
        expected: reject(
          'This does not meet the required number of characters.',
        ),
      },
    ],
    quiz: [
      {
        question:
          'A length check with a minimum of 8 would accept which password?',
        options: ['password', 'pass', 'pa55', 'abc1234'],
        answer: 0,
        explain:
          '“password” has exactly 8 characters. Note it is long enough but still weak.',
      },
      {
        question: 'Does a length check make a password secure?',
        options: ['No', 'Yes'],
        answer: 0,
        explain:
          'It only counts characters. It cannot stop a common word such as “password”.',
      },
      {
        question: 'What is the boundary test for a minimum length of 8?',
        options: [
          'A value with exactly 8 characters',
          'A blank value',
          'A value with 20 characters',
          'A number',
        ],
        answer: 0,
        explain:
          'The boundary is the smallest value that should still be accepted.',
      },
    ],
  },
  {
    goal: 'Make an Email box that only accepts text written like an email address.',
    why: 'A format check makes sure data follows a pattern.',
    steps: [
      'Drag a Text / number box onto the phone screen and label it Email.',
      'In Validation Settings, tick Format check.',
      'Choose Email address from the format list.',
      'Add a Submit button, then press Check requirements.',
    ],
    tests: [
      { data: 'sam@school.org', kind: 'Normal', expected: accept },
      {
        data: 'sam.school.org',
        kind: 'Erroneous',
        expected: reject('This must be written as a valid email address.'),
      },
      {
        data: 'sam@',
        kind: 'Erroneous',
        expected: reject('This must be written as a valid email address.'),
      },
    ],
    quiz: [
      {
        question: 'Which check makes sure an email contains an @ and a domain?',
        options: [
          'Format check',
          'Range check',
          'Length check',
          'Presence check',
        ],
        answer: 0,
        explain: 'A format check compares the data with a pattern.',
      },
      {
        question: 'Can a format check prove an email address really exists?',
        options: ['No', 'Yes'],
        answer: 0,
        explain:
          'It only checks the pattern. A real address is confirmed with verification, such as a confirmation email.',
      },
      {
        question: 'Which of these would also need a format check?',
        options: ['UK postcode', 'Age', 'Favourite food', 'Shoe size'],
        answer: 0,
        explain: 'Postcodes follow a pattern such as AA9 9AA.',
      },
    ],
  },
  {
    goal: 'Make a Meal box that only accepts Pizza, Pasta, Wrap or Salad.',
    why: 'A lookup check compares data with a list of allowed values.',
    steps: [
      'Drag a Text / number box (or a Dropdown list) onto the phone screen and label it Meal.',
      'In Validation Settings, tick Lookup check.',
      'Type the allowed values separated by commas: Pizza, Pasta, Wrap, Salad.',
      'Add a Submit button, then press Check requirements.',
    ],
    tests: [
      { data: 'Pasta', kind: 'Normal', expected: accept },
      { data: 'salad (lower case)', kind: 'Normal', expected: accept },
      {
        data: 'Burger',
        kind: 'Erroneous',
        expected: reject('This value must match one of the allowed options.'),
      },
    ],
    quiz: [
      {
        question: 'What does a lookup check do?',
        options: [
          'Checks the value is in a list of allowed values',
          'Checks the value is a number',
          'Checks the value is not blank',
          'Checks the value is the right length',
        ],
        answer: 0,
        explain:
          'The data is looked up in a list. If it is not there, it is rejected.',
      },
      {
        question:
          'Why is a dropdown list often better than a typed answer here?',
        options: [
          'Users can only pick from the allowed values',
          'It is faster to load',
          'It stores numbers',
          'It removes the need for a database',
        ],
        answer: 0,
        explain:
          'A dropdown stops spelling mistakes because the user picks an option.',
      },
      {
        question: 'What type of test data is “Burger”?',
        options: ['Erroneous', 'Normal', 'Boundary'],
        answer: 0,
        explain: 'It is not in the list, so it should be rejected.',
      },
    ],
  },
  {
    goal: 'Make a Ticket box that guides users to type a code like NF-1234.',
    why: 'An input mask shows and enforces the structure the data must have.',
    steps: [
      'Drag a Text / number box onto the phone screen and label it Ticket.',
      'In Validation Settings, tick Input mask.',
      'Choose Custom mask from the list.',
      'Type NF-0000 as the Custom mask pattern. 0 means any digit.',
      'Add a Submit button, then press Check requirements.',
    ],
    tests: [
      { data: 'NF-1234', kind: 'Normal', expected: accept },
      {
        data: 'NF-12',
        kind: 'Erroneous',
        expected: reject('This value does not match the required input mask.'),
      },
      {
        data: 'AB-1234',
        kind: 'Erroneous',
        expected: reject('This value does not match the required input mask.'),
      },
    ],
    quiz: [
      {
        question: 'In the mask NF-0000, what does each 0 stand for?',
        options: [
          'Any digit',
          'The number zero only',
          'Any letter',
          'Any character',
        ],
        answer: 0,
        explain:
          'In FormCraft masks, 0 is a digit, A is a letter and X is any character.',
      },
      {
        question: 'How does an input mask help the user?',
        options: [
          'It shows the shape the data must take as they type',
          'It checks the ticket was paid for',
          'It encrypts the ticket number',
          'It stores the ticket in a database',
        ],
        answer: 0,
        explain: 'Masks guide data entry so mistakes are less likely.',
      },
      {
        question: 'Which data suits an input mask?',
        options: ['Phone number', 'Comments', 'First name', 'Favourite film'],
        answer: 0,
        explain: 'Phone numbers have a fixed structure of digits and spaces.',
      },
    ],
  },
  {
    goal: 'Ask users to type their email twice and check that both entries match.',
    why: 'Double entry verification checks that data has been copied or typed accurately.',
    steps: [
      'Add a Text / number box labelled Email.',
      'Add a second Text / number box labelled Confirm email.',
      'Select Confirm email. In Settings, set Verification method to Double entry - match another text box.',
      'Set Linked text box to Email.',
      'Add a Submit button, then press Check requirements.',
    ],
    tests: [
      {
        data: 'sam@school.org and sam@school.org',
        kind: 'Normal',
        expected: accept,
      },
      {
        data: 'sam@school.org and sam@schol.org',
        kind: 'Erroneous',
        expected: 'Rejected. The two values do not match.',
      },
    ],
    quiz: [
      {
        question: 'What is the difference between validation and verification?',
        options: [
          'Validation checks data is sensible; verification checks it was entered accurately',
          'They mean the same thing',
          'Verification checks data is sensible; validation checks it is accurate',
          'Validation only happens in databases',
        ],
        answer: 0,
        explain:
          'Validation applies rules. Verification compares data with another copy or source.',
      },
      {
        question: 'A user types the same wrong email twice. What happens?',
        options: [
          'It is accepted, because both entries match',
          'It is rejected',
          'The form deletes it',
          'The presence check fails',
        ],
        answer: 0,
        explain:
          'Double entry only checks the two entries match, not that they are correct.',
      },
      {
        question: 'Which is another verification method?',
        options: [
          'Visual check (proofreading)',
          'Range check',
          'Lookup check',
          'Length check',
        ],
        answer: 0,
        explain:
          'A visual check means a person reads the data back to compare it with the source.',
      },
    ],
  },
];
