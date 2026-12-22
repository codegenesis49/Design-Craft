// Step-by-step guidance for the ten stages of a guided project, shown in the
// same task card as the FormCraft challenges. The brief, field plans and test
// data come from workbook.ts; this file only turns them into instructions.
import { normal, type Brief, type Work } from '../model';
import { questions } from '../workbook';
import { normaliseDesign, type Design } from './design';
import {
  hasReview,
  plan,
  queries,
  required,
  testPlan,
  welcomeFlow,
} from '../require';

export type Tool =
  | 'brief'
  | 'formcraft'
  | 'connections'
  | 'backend'
  | 'testing'
  | 'sqlcraft'
  | 'feedback';

/** The tool that opens beside the instructions for each stage. */
export const stageTools: Tool[] = [
  'brief',
  'formcraft',
  'formcraft',
  'formcraft',
  'sqlcraft',
  'formcraft',
  'formcraft',
  'testing',
  'sqlcraft',
  'feedback',
];

export type GuideItem = { label: string; detail?: string; ok?: boolean };
export type ProjectGuide = {
  goal: string;
  why: string;
  steps: string[];
  items?: { title: string; list: GuideItem[] };
  tests?: { field: string; data: string; expected: string }[];
};

const controls: Record<string, string> = {
  'Label + Text Box': 'Text / number box',
  'Dropdown List': 'Dropdown list',
  Button: 'Submit button',
};

/** What to choose in Settings, in the words used by the FormCraft studio. */
export function settingFor(row: string[]) {
  const [name, , , rule] = row;
  if (/manual/i.test(rule))
    return 'Verification method: Manual checking. Type a made-up expected email.';
  if (/verification|double.entry/i.test(rule))
    return `Verification method: Double entry, linked to ${
      name === 'Confirm Email' ? 'Email Address' : 'Student ID'
    }`;
  if (/mask/i.test(rule))
    return name === 'Collection Time'
      ? 'Input mask: Custom mask 00:00'
      : name === 'Ticket Code'
        ? 'Input mask: Custom mask NF-0000'
        : 'Input mask: School ID STU-0000';
  if (rule === 'Lookup check')
    return 'Lookup check: type the meals you offer, separated by commas';
  return rule
    .replace(/\((\d+)–(\d+)\)/, ': $1 to $2')
    .replace(/\s+:/g, ':')
    .replace(/ \+ /g, ' and ');
}

const sqlType = (type: string) =>
  type === 'Integer' ? 'INTEGER' : type === 'Currency' ? 'REAL' : 'TEXT';

export function projectGuide(p: Brief, w: Work, step: number): ProjectGuide {
  const stored = plan(p, w).filter(
    (r) => !/confirm|password|submit/i.test(r[0]),
  );
  const column = (name: string) => name.replace(/[^a-zA-Z]/g, '');
  // Test data for the fields practised in this stage.
  const tryOut = (fields: string[]) =>
    testPlan(p, w)
      .filter((t) => fields.includes(t.field))
      .map((t) => ({ field: t.field, data: t.value, expected: t.expected }));
  const rows = required(p, w, step);
  switch (step) {
    case 0:
      return {
        goal: 'Read the client brief and choose your pathway.',
        why: 'Developers find out what the client needs before they build.',
        steps: [
          'Read the client brief, problem statement and objectives.',
          'Choose a pathway under Client brief. Foundation has the fewest fields.',
          'Look at the required fields and success criteria.',
          'Press Start building below.',
        ],
      };
    case 1:
      return {
        goal: `Build the ${
          p.id === 'canteen' ? 'order' : 'registration'
        } screen with every field in the list below.`,
        why: 'Each field collects one piece of data the client asked for.',
        steps: [
          'Drag the component named in the list onto the phone screen.',
          'Select it. In Settings, type the Field label exactly as shown.',
          'Set the Data type shown.',
          'Repeat for every field. Each one is ticked when it is right.',
          'Press Check requirements below.',
        ],
        items: {
          title: 'Fields to add',
          list: rows.map(({ row, ok }) => ({
            label: row[0],
            detail:
              (row[0] === 'Password'
                ? 'Password input'
                : (controls[row[1]] ?? row[1])) +
              (row[2] === 'N/A' ? '' : ' · ' + row[2]),
            ok,
          })),
        },
      };
    case 2:
      return {
        goal: 'Add a validation rule to each field in the list below.',
        why: 'Validation stops missing or unreasonable data being entered.',
        steps: [
          'Click a field on the phone screen.',
          'In Settings, open Validation Settings.',
          'Tick the rule shown and fill in its values.',
          'Repeat for every field, then press Check requirements.',
        ],
        items: {
          title: 'Rules to set',
          list: rows.map(({ row, ok }) => ({
            label: row[0],
            detail: settingFor(row),
            ok,
          })),
        },
        tests: tryOut(rows.map(({ row }) => row[0])),
      };
    case 3:
      return rows.length
        ? {
            goal: 'Add verification to the field in the list below.',
            why: 'Verification checks that data was copied or typed correctly.',
            steps: [
              'Click the field on the phone screen.',
              'In Field Settings, find Verification method.',
              'Choose the method shown and complete the extra box that appears.',
              'Press Check requirements.',
            ],
            items: {
              title: 'Verification to set',
              list: rows.map(({ row, ok }) => ({
                label: row[0],
                detail: settingFor(row),
                ok,
              })),
            },
            tests: tryOut(rows.map(({ row }) => row[0])),
          }
        : {
            goal: 'Ask users to review their answers before the form is sent.',
            why: 'Verification checks that data was copied or typed correctly.',
            steps: [
              'Click any text box on the phone screen.',
              'In Field Settings, find Verification method.',
              'Choose Review before submit.',
              'Press Check requirements.',
            ],
            items: {
              title: 'Verification to set',
              list: [
                {
                  label: 'One text box',
                  detail: 'Verification method: Review before submit',
                  ok: hasReview(w),
                },
              ],
            },
          };
    case 4:
      return {
        goal: `Create the ${p.db} database with a table named ${p.table}.`,
        why: 'The table stores one record for each form that is submitted.',
        steps: [
          `Press + next to Database Explorer and name the database ${p.db}.`,
          `Press Create table and name it ${p.table}.`,
          'Keep ID as the INTEGER primary key.',
          'Add the fields below with the types shown, then create the table.',
          'Press Check requirements.',
        ],
        items: {
          title: 'Fields in ' + p.table,
          list: stored.map(([name, , type]) => ({
            label: column(name),
            detail: sqlType(type),
          })),
        },
      };
    case 5: {
      const start =
        w.form &&
        normaliseDesign(w.form as unknown as Design, w.connection).screens[0];
      return {
        goal: `Connect each input to its field in ${p.table}.`,
        why: 'A binding tells the app where to store what the user types.',
        steps: [
          'Click an input on the first screen.',
          'In Settings, open Database and choose Push.',
          `Choose ${p.db}, then ${p.table}, then the matching field.`,
          'Repeat for every input below.',
          'Open the Connections tab to see that each one is Compatible.',
          'Press Check requirements.',
        ],
        items: {
          title: 'Inputs to connect',
          list: stored.map(([name]) => ({
            label: name,
            detail: `${p.table}.${column(name)}`,
            ok: !!start?.fields.some(
              (f) =>
                normal(f.label) === normal(name) &&
                f.binding?.mode !== 'get' &&
                f.binding?.database === p.db &&
                f.binding?.table === p.table &&
                normal(f.binding?.field ?? '') === normal(name),
            ),
          })),
        },
      };
    }
    case 6: {
      const flow = welcomeFlow(w);
      return {
        goal: 'Save the record and open a Welcome screen when the form is sent.',
        why: 'Users need to know that their details were accepted.',
        steps: [
          'Press + next to Screens. Name the screen Welcome and use the Welcome template.',
          'Write a greeting in the label on the Welcome screen.',
          'Open the Backend tab and select the Submit button on the first screen.',
          `Add three actions in this order: Validate form, Insert record (${p.table}), Navigate to screen (Welcome).`,
          'Go back to Studio and open Preview. A blank form must not open Welcome.',
          'Press Check requirements.',
        ],
        items: {
          title: 'What to finish',
          list: [
            {
              label: 'Welcome screen',
              detail: 'Has a greeting',
              ok: flow.screen,
            },
            {
              label: 'Submit button actions',
              detail: 'Validate form → Insert record → Navigate to Welcome',
              ok: flow.actions,
            },
          ],
        },
      };
    }
    case 7: {
      const tests = w.tests ?? testPlan(p, w);
      return {
        goal: 'Run every test in the test plan and fix anything that fails.',
        why: 'Technical testing proves that each rule works as planned.',
        steps: [
          'Press Run test on each row.',
          'Compare the actual result with the expected result.',
          'If a test fails, open Studio, fix the setting and run it again.',
          'Press Check requirements when every test has passed.',
        ],
        items: {
          title: 'Progress',
          list: [
            {
              label: `${tests.filter((t) => t.result === 'Pass').length} of ${tests.length} tests passed`,
              ok:
                tests.length > 0 && tests.every((t) => t.result === 'Pass'),
            },
          ],
        },
      };
    }
    case 8:
      return {
        goal: `Write SQL to find records in ${p.table}.`,
        why: 'Staff need to search the data that the app collects.',
        steps: [
          'In Studio, open Preview and submit a few made-up records. Include some that match each question and some that do not.',
          `Come back to SQLCraft and open ${p.db}.`,
          'Write and run one query for each question below.',
          'Press Check requirements.',
        ],
        items: {
          title: 'Queries to write',
          list: queries(p, w).map(([question]) => ({ label: question })),
        },
      };
    default: {
      const answered = questions.filter((_, i) =>
        w.feedback[i]?.trim(),
      ).length;
      return {
        goal: 'Ask a partner to use your app, then evaluate it.',
        why: 'User testing shows whether real people find the app easy to use.',
        steps: [
          'Let a partner use your form in Preview.',
          'Record their answers. Do not enter names or personal details.',
          'Answer the evaluation questions yourself.',
          'Press Submit project.',
        ],
        items: {
          title: 'Progress',
          list: [
            {
              label: `${answered} of ${questions.length} questions answered`,
              ok: answered === questions.length,
            },
          ],
        },
      };
    }
  }
}
