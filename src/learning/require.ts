import { inspect } from './Connection';
import {
  normaliseDesign,
  storable,
  type Design,
  type EventName,
} from './formcraft/design';
import { codeToActions } from './formcraft/actions';
import { checkBindings } from './formcraft/bindings';
import {
  normal,
  persistable,
  type Brief,
  type Control,
  type Work,
  type TestRow,
} from './model';
import { optionsMatch } from './Forms';
import { questions } from './workbook';
import { identifier } from '../sqlcraft/model';
import { compareResults } from '../sqlcraft/challenges';
export function plan(p: Brief, w: Work): string[][] {
  return p.levels[w.level as keyof typeof p.levels] ?? p.levels.Foundation;
}
export function checks(
  field: Control | undefined,
  row: string[],
  fields: Control[],
  step: number,
) {
  if (!field) return false;
  const [name, control, type, rule] = row,
    v = field.validations;
  if (step === 1)
    return (
      (control === 'Button'
        ? field.type === 'submit'
        : name === 'Password'
          ? field.type === 'password'
          : field.type === (control === 'Dropdown List' ? 'select' : 'text')) &&
      (type === 'N/A' || type === field.dataType)
    );
  if (step === 3)
    return rule.toLowerCase().includes('manual')
      ? field.verification === 'manualCheck' && !!field.manualVerificationValue
      : field.verification === 'doubleEntryLinked' &&
          fields.some(
            (t) =>
              t.id === field.verificationTargetId &&
              normal(t.label) ===
                (name === 'Confirm Email' ? 'emailaddress' : 'studentid'),
          );
  if (/presence/i.test(rule) && !v.presence) return false;
  if (/data type/i.test(rule) && !v.typeCheck) return false;
  if (/range/i.test(rule)) {
    const [min, max] =
      name === 'Age'
        ? [13, 120]
        : name === 'Amount to Pay'
          ? [0.5, 10]
          : [7, 11];
    if (
      !v.rangeCheck.enabled ||
      Number(v.rangeCheck.min) !== min ||
      Number(v.rangeCheck.max) !== max
    )
      return false;
  }
  if (
    /email address/i.test(rule) &&
    (!v.formatCheck.enabled || v.formatCheck.format !== 'email')
  )
    return false;
  if (
    /length/i.test(rule) &&
    (!v.lengthCheck.enabled || +v.lengthCheck.min !== 8)
  )
    return false;
  if (/lookup/i.test(rule)) {
    if (!v.lookupCheck.enabled || !v.lookupCheck.allowedValues.trim())
      return false;
    if (
      name !== 'Meal Option' &&
      !optionsMatch(
        v.lookupCheck.allowedValues,
        name === 'Camping Option'
          ? 'Standard, VIP, None'
          : 'Pizza,Pasta,Wrap,Salad',
      )
    )
      return false;
  }
  if (/mask/i.test(rule)) {
    const mask = v.inputMask.enabled
      ? v.inputMask.pattern === 'schoolId'
        ? 'STU-0000'
        : v.inputMask.pattern === 'custom'
          ? v.inputMask.customPattern
          : ''
      : '';
    if (name === 'Collection Time')
      return mask === '00:00' || (field.dataType === 'Time' && v.typeCheck);
    return mask === (name === 'Ticket Code' ? 'NF-0000' : 'STU-0000');
  }
  return true;
}
export function required(p: Brief, w: Work, step: number) {
  const fields = w.form?.screens[0].fields ?? [];
  return plan(p, w)
    .filter((row) =>
      step === 1 || step === 3
        ? /verification|double.entry/i.test(row[3]) || step === 1
        : row[3] !== 'None' && !/verification|double.entry/i.test(row[3]),
    )
    .map((row) => ({
      row,
      ok: checks(
        fields.find((f) => normal(f.label) === normal(row[0])),
        row,
        fields,
        step,
      ),
    }));
}
export function testPlan(p: Brief, w: Work): TestRow[] {
  const authored =
    w.level === 'Advanced'
      ? p.tests
      : plan(p, w)
          .filter((r) => r[3] !== 'None')
          .map(([name, , , rule]) => [
            rule,
            name,
            ...(name === 'Year Group'
              ? ['12', 'Error: outside accepted range']
              : name === 'Collection Time'
                ? ['12:30', 'Accepted']
                : name === 'Meal Option'
                  ? ['Unknown', 'Error: not in allowed list']
                  : name === 'Confirm Student ID'
                    ? [
                        'Different from Student ID',
                        'Error: values do not match',
                      ]
                    : name === 'Student ID' || name === 'Age'
                      ? ['abc', 'Error: must be a whole number']
                      : ['Leave blank', 'Error: field cannot be blank']),
          ]);
  return authored.map(([method, field, value, expected]) => ({
    method,
    field,
    value,
    expected,
    kind: expected === 'Accepted' ? 'Normal' : 'Erroneous',
    actual: '',
    result: 'Not tested',
  }));
}
export function queries(p: Brief, w: Work) {
  const table = identifier(p.table),
    names = plan(p, w)
      .filter((r) => !/confirm|password|submit/i.test(r[0]))
      .slice(0, 2)
      .map((r) => identifier(r[0].replace(/[^a-zA-Z]/g, '')))
      .join(', ');
  return [
    ['Retrieve all records.', 'SELECT * FROM ' + table],
    [
      'Retrieve the first two planned fields.',
      'SELECT ' + names + ' FROM ' + table,
    ],
    p.id === 'novafest'
      ? [
          'Retrieve all visitors aged 18 or above.',
          'SELECT * FROM ' + table + ' WHERE Age >= 18',
        ]
      : [
          'Retrieve all orders from Year 9.',
          'SELECT * FROM ' + table + ' WHERE YearGroup = 9',
        ],
    ...(p.id === 'novafest' && w.level === 'Advanced'
      ? [
          [
            'Retrieve all visitors selecting VIP camping.',
            'SELECT * FROM ' + table + " WHERE CampingOption = 'VIP'",
          ],
        ]
      : []),
  ];
}
export const hasReview = (w: Work) =>
  !!w.form?.screens[0]?.fields.some(
    (f) => f.verification === 'reviewBeforeSubmit',
  );
/** Progress on stage 7: a Welcome screen, reached after validate and insert. */
export function welcomeFlow(w: Work) {
  const welcome = w.form?.screens
    .slice(1)
    .find(
      (s) =>
        normal(s.name) === 'welcome' &&
        s.fields.some(
          (f) =>
            f.type === 'label' && f.label.trim() && f.label !== 'New label text',
        ),
    );
  // Events replace the old per-control action lists; legacy lists are
  // converted by normaliseDesign. Code-mode events count when they match.
  const design = w.form
    ? normaliseDesign(w.form as unknown as Design, w.connection)
    : undefined;
  const start = design?.screens[0];
  const sequences =
    !design || !start
      ? []
      : [start, ...(start?.fields ?? [])].flatMap((owner) =>
          Object.entries(owner?.events ?? {}).map(([name, event]) =>
            event?.mode === 'code'
              ? (codeToActions(
                  event.code ?? '',
                  name as EventName,
                  design,
                  start,
                ) ?? codeOrder(event.code ?? '', design))
              : (event?.actions ?? []),
          ),
        );
  return {
    screen: !!welcome,
    actions:
      !!welcome &&
      sequences.some((a) => {
        const insert = a.findIndex((x) => x.kind === 'insert');
        return (
          insert > 0 &&
          a.slice(0, insert).some((x) => x.kind === 'validate') &&
          a.findIndex((x) => x.kind === 'navigate' && x.screen === welcome.id) >
            insert
        );
      }),
  };
}
/** What is missing from a stage that only depends on the form itself. */
function formProblem(p: Brief, w: Work, step: number) {
  if (step === 6)
    return welcomeFlow(w).actions
      ? ''
      : 'Add a Welcome screen with a message. In the Backend tab, configure Validate form → Insert record → Navigate to Welcome on the starting screen.';
  const rows = required(p, w, step);
  const missing = rows.filter((x) => !x.ok);
  if (missing.length)
    return 'Check ' + missing.map((x) => x.row[0]).join(', ') + '.';
  if (step === 3 && !rows.length && !hasReview(w))
    return 'Enable review before submit for one field.';
  return '';
}
/** Finished stages that are still correct after the form changes. */
export function stillMet(p: Brief, before: Work, form: Work['form']) {
  const after = { ...before, form };
  // Stage 6 depends on the bound inputs of the starting screen.
  const bindings = (w: Work) =>
    JSON.stringify(
      (w.form as unknown as Design | undefined)?.screens[0]?.fields.map((f) => [
        f.id,
        f.type,
        f.label,
        f.dataType,
        f.verification,
        f.binding,
      ]),
    );
  return before.done.filter((step) =>
    step === 5
      ? bindings(before) === bindings(after)
      : [1, 2, 3, 6].includes(step) && !formProblem(p, after, step),
  );
}
export async function verify(store: string, p: Brief, w: Work, step: number) {
  if (!step) return '';
  if (step <= 3 || step === 6) return formProblem(p, w, step);
  if (step === 7)
    return w.tests?.length && w.tests.every((r) => r.result === 'Pass')
      ? ''
      : 'Run every test and resolve any failures.';
  if (step === 9)
    return questions.every((_, i) => w.feedback[i]?.trim())
      ? ''
      : 'Complete all peer feedback and reflection questions.';
  if (w.database !== p.db) return 'Create and select ' + p.db + ' first.';
  return inspect(store, p.db, async (db, reply) => {
    const table = reply.schema.find((t) => t.name === p.table);
    if (!table || !table.columns.some((c) => c[5]))
      return 'Create ' + p.table + ' with a primary key.';
    const rows = plan(p, w).filter(
      (r) => !/confirm|password|submit/i.test(r[0]),
    );
    for (const [name, , type] of rows) {
      const column = table.columns.find(
        (c) => normal(String(c[1])) === normal(name),
      );
      const sqliteType =
        type === 'Integer' ? 'INTEGER' : type === 'Currency' ? 'REAL' : 'TEXT';
      if (!column || column[2] !== sqliteType)
        return 'Check field name and type for ' + name + '.';
    }
    if (step === 5) {
      // Bindings live on the controls of the starting screen.
      const design = normaliseDesign(w.form as unknown as Design, w.connection);
      const start = design.screens[0];
      const pushed = start.fields.filter(
        (f) =>
          f.binding &&
          f.binding.mode !== 'get' &&
          f.binding.database === p.db &&
          f.binding.table === p.table,
      );
      if (!pushed.length)
        return (
          'Bind the inputs on the starting screen to ' +
          p.table +
          ' with Push bindings.'
        );
      if (pushed.some((f) => !storable(f)))
        return 'Passwords and confirmation fields must not be stored.';
      const catalog = [
        {
          name: p.db,
          tables: reply.schema.map((t) => ({
            name: t.name,
            columns: t.columns.map((c) => ({
              name: String(c[1]),
              type: String(c[2] ?? '').toUpperCase(),
              notnull: !!c[3],
              dflt: c[4],
              pk: !!c[5],
            })),
          })),
        },
      ];
      const problem = checkBindings(design, catalog).find(
        (r) => r.screen.id === start.id && r.level === 'error',
      );
      if (problem) return problem.message;
      if (
        rows.some(
          ([name]) =>
            !pushed.some(
              (f) =>
                normal(f.label) === normal(name) &&
                normal(f.binding!.field) === normal(name),
            ),
        )
      )
        return 'Bind all the planned fields to their matching database fields.';
    }
    if (step === 8) {
      for (const [title, sql] of queries(p, w)) {
        const expected = (await db.run('retrieve', { sql })).results[0];
        if (!expected.values.length)
          return 'Add fictional records that match this task first. ' + title;
        let matched = false;
        for (const attempt of w.queries ?? []) {
          try {
            const actual = (await db.run('retrieve', { sql: attempt }))
              .results[0];
            if (
              /\bfrom\b/i.test(attempt) &&
              (!/WHERE/.test(sql) || /\bwhere\b/i.test(attempt)) &&
              !compareResults(actual, expected, false)
            ) {
              matched = true;
              break;
            }
          } catch {}
        }
        if (!matched) return title;
      }
    }
    return '';
  });
}

// Hand-written code with no exact visual form: read the order of the
// validate, insert and navigate calls from the source text.
function codeOrder(code: string, design: Design) {
  const found: { at: number; kind: string; screen?: string }[] = [];
  const add = (
    re: RegExp,
    kind: string,
    screen?: (m: RegExpMatchArray) => string | undefined,
  ) => {
    for (const m of code.matchAll(re))
      found.push({ at: m.index ?? 0, kind, screen: screen?.(m) });
  };
  add(/form\.validate\s*\(/g, 'validate');
  add(/db\.insert\s*\(/g, 'insert');
  add(
    /navigate\s*\(\s*["']([^"']+)["']/g,
    'navigate',
    (m) => design.screens.find((s) => s.name === m[1])?.id,
  );
  return found.sort((a, b) => a.at - b.at);
}
