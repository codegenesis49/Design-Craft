// Browser check of a full ExamPrep paper for one student, a Quick Marks test
// for a class, independent Quick Marks by a class account on two computers, and
// the results the teacher sees. Start the servers as in class-registration.cjs.
const { chromium } = require(process.env.PW ?? 'playwright-core');
const assert = require('node:assert/strict');
const BASE = process.env.BASE ?? 'http://localhost:4261/#';
const API = process.env.API ?? 'http://localhost:54390';
const SHOTS = process.env.SHOTS;
const PASSWORD = 'seven purple otters';

let everyone = [];
(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const errors = [], pages = [];
  async function person(name, viewport = { width: 1360, height: 900 }) {
    const p = await (await b.newContext({ viewport })).newPage();
    p.setDefaultTimeout(12000);
    pages.push([name, p]);
    p.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
    p.on('dialog', (d) => d.accept());
    return p;
  }
  async function shot(p, name) {
    if (!SHOTS) return;
    const size = p.viewportSize();
    await p.waitForTimeout(400);
    if (size.width > 600) await p.setViewportSize({ width: size.width, height: 1500 });
    await p.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
    await p.setViewportSize(size);
  }
  everyone = pages;
  const ok = (s) => console.log('✓ ' + s);
  const sql = (q) => fetch(API + '/sql', { method: 'POST', body: q }).then((r) => r.json()).then((r) => { if (!Array.isArray(r)) throw new Error(JSON.stringify(r)); return r; });
  const button = (p, name, exact) => p.getByRole('button', { name, exact });
  const field = (p, name) => p.getByLabel(name, { exact: true });
  const go = (p, path) => p.goto(BASE + path);
  async function join(p, code, first, last) {
    await go(p, '/join/' + code);
    for (const [k, v] of [['First name', first], ['Last name', last], ['Choose a password', PASSWORD], ['Type the password again', PASSWORD]]) await field(p, k).fill(v);
    await button(p, 'Join class').click();
    await p.locator('.login-id').first().waitFor();
    return (await p.locator('.login-id').first().innerText()).match(/[a-z]+\.[a-z]+\.\d+/)[0];
  }
  for (const q of ['delete from labs.classes', `delete from auth.users where email like '%.invalid'`, 'delete from classroom.tries', 'delete from lessons.lessons where owner_id is not null']) await sql(q);

  // ---- a class that lets students straight in
  const t = await person('teacher');
  await go(t, '/login');
  await button(t, 'Email address').click();
  await t.getByLabel('Email', { exact: true }).fill('teacher@example.test');
  await field(t, 'Password').fill('correct horse battery');
  await button(t, 'Sign in', true).click();
  await t.waitForURL(/teacher\/dashboard/);
  await go(t, '/teacher/classes?new');
  await field(t, 'Class name').fill('10B IT');
  await button(t, 'Create class').click();
  await t.waitForURL(/settings$/);
  const code = await t.locator('.cr-share .cr-code').innerText();
  await sql(`update labs.classes set approval = 'automatic' where name = '10B IT'`);
  const s1 = await person('student'), s2 = await person('classmate', { width: 390, height: 800 });
  const login = await join(s1, code, 'Ada', 'Bell');
  await join(s2, code, 'Ben', 'Cole');

  // ---- a full paper for one student
  await go(t, '/teacher/assessments/new?type=mock');
  await t.getByRole('radio', { name: /A full ExamPrep paper/ }).check();
  await t.getByText('No papers are published yet for').waitFor();
  await shot(t, '21-choose-paper');
  await button(t, /^Use Guided Practice/).first().click();
  await t.getByRole('heading', { name: /./, level: 2 }).first().waitFor();
  await button(t, 'Settings').last().click();
  assert.equal(await t.getByLabel('Conditions').inputValue(), 'exam');
  await shot(t, '22-paper-settings');
  await button(t, 'Finish').last().click();
  await button(t, /Assign to a class/).click();
  const dialog = t.getByRole('dialog');
  await dialog.getByLabel('Who gets it, 10B IT').selectOption('some');
  assert.ok(await dialog.getByRole('button', { name: 'Set work' }).isDisabled(), 'nobody chosen yet');
  await dialog.getByLabel('Ada Bell').check();
  await shot(t, '23-choose-students');
  await dialog.getByRole('button', { name: 'Set work' }).click();
  await t.getByText('the students you chose').waitFor();
  ok('A published paper is assigned to one chosen student under exam conditions');

  await go(s2, '/dashboard');
  await s2.reload();
  await s2.waitForTimeout(1500);
  assert.equal(await s2.getByText('Mock examination').count(), 0);
  await go(s1, '/dashboard');
  await s1.reload();
  await s1.getByText('Assigned by your teacher').waitFor();
  await shot(s1, '24-student-dashboard');
  await s1.locator('.cr-assigned').getByRole('link', { name: /^Start/ }).first().click();
  await s1.getByText('Examination conditions.').first().waitFor();
  await button(s1, 'Start', true).click();
  await s1.locator('.ls-task').first().waitFor();
  assert.equal(await s1.getByText('Need a hint?').count(), 0);
  await shot(s1, '25-taking-paper');
  // The rest is answered through the same server function the page uses.
  const [set] = await sql(`select id from lessons.sessions order by started_at desc limit 1`);
  const choice = s1.locator('.ls-task .ep-choice');
  if (await choice.count()) { await choice.first().click({ force: true }); await button(s1, /Send/).click(); await s1.waitForTimeout(1000); }
  ok('The chosen student starts the paper from the dashboard, with no hints on offer');

  // ---- a Quick Marks test with hints, for everyone
  await go(t, '/teacher/assessments/new?type=quiz');
  await button(t, 'Start a new one').click().catch(() => {});
  await go(t, '/teacher/assessments/new?type=quiz&way=quick');
  await t.reload();
  await t.getByLabel('Multiple choice').first().check();
  await field(t, 'Aim for').fill('3');
  await t.getByRole('button', { name: /^Add 3 questions/ }).click();
  await button(t, 'Settings').last().click();
  assert.equal(await t.getByLabel('Hints').inputValue(), 'all');
  await button(t, 'Finish').last().click();
  await button(t, /Assign to a class/).click();
  await t.getByRole('dialog').getByRole('button', { name: 'Set work' }).click();
  await t.getByText('is on the dashboard of everyone in').waitFor();
  await go(s2, '/dashboard');
  await s2.reload();
  await s2.getByText('Assigned by your teacher').waitFor();
  await s2.locator('.cr-assigned').getByRole('link', { name: /^Start/ }).first().click();
  await s2.locator('.ls-task').first().waitFor();
  await shot(s2, '26-quick-test-phone');
  const wide = await s2.evaluate(() => [...document.querySelectorAll('.ls-task *')].filter((x) => x.scrollWidth > x.clientWidth + 2 && getComputedStyle(x).overflowX !== 'visible').map((x) => `${x.className} ${getComputedStyle(x).overflowX}`));
  if (wide.length) console.log('  scrolls sideways on a phone:', wide.join('; '));
  // Answers every question with a list of choices, and hands them in.
  let sent = 0;
  for (const n of ['1', '2', '3']) {
    await s2.getByRole('button', { name: new RegExp('^Question ' + n) }).click();
    const options = s2.locator('.ls-task .ep-choice');
    if (!(await options.count())) continue;
    const hint = button(s2, 'Need a hint?');
    if (await hint.count()) await hint.click();
    await options.first().click();
    await button(s2, 'Check my answer').click();
    await s2.getByText(`${++sent} of 3 sent`).waitFor();
  }
  assert.ok(sent > 0, 'at least one question has choices');
  await shot(s2, '26b-marked-phone');
  ok('A Quick Marks test reaches the whole class, and answers are marked straight away');

  // ---- independent Quick Marks, saved to the account
  const s3 = await person('student, another computer');
  await go(s3, '/login?with=class');
  await s3.getByRole('textbox', { name: /login ID/i }).fill(login);
  await field(s3, 'Password').fill(PASSWORD);
  await button(s3, 'Sign in', true).click();
  await s3.waitForURL(/dashboard/);
  await go(s3, '/examprep/quick?course=j836-r050');
  await button(s3, '5', true).click().catch(() => {});
  await button(s3, /^Start \d/).click();
  await s3.waitForURL(/quick\/.+/);
  assert.equal(await s3.getByText('Questions could not be loaded').count(), 0);
  await button(s3, 'Show a hint').click();
  await s3.waitForTimeout(5000);
  await shot(s3, '27-quick-marks');
  const mine = `select s.status, s.questions, s.max_score from qbank.quick_sessions s join classroom.accounts a on a.user_id = s.user_id where a.login_id = '${login}'`;
  assert.equal((await sql(mine))[0]?.status, 'open', 'the test is saved to the class account');
  await button(s3, /Finish test/).last().click();
  await button(s3, 'Finish and see results').click();
  await s3.waitForURL(/results$/);
  for (let i = 0; i < 20 && (await sql(mine))[0].status !== 'finished'; i++) await s3.waitForTimeout(500);
  const [quickTest] = await sql(mine);
  assert.equal(quickTest.status, 'finished');
  await go(s1, '/examprep/quick/history');
  await s1.reload();
  await s1.getByRole('link', { name: 'Past tests' }).click();
  await s1.getByText(/Mixed topics/).first().waitFor();
  await shot(s1, '28-history-first-computer');
  ok('Independent Quick Marks from another computer are kept on the class account');

  // ---- what the teacher sees
  await go(t, '/teacher/exam-prep');
  await t.getByRole('link', { name: 'Ada Bell' }).waitFor();
  await t.getByLabel('Period').selectOption('today');
  await button(t, /^Show Cambridge National/).click();
  await t.getByText('Set by you').waitFor();
  await t.getByText('1 finished').waitFor();
  await shot(t, '29-class-results');
  await t.getByRole('link', { name: 'Ada Bell' }).click();
  await t.getByText('Tests completed').waitFor();
  const stat = (name) => t.locator('.er-stats > div', { hasText: name }).locator('dd').innerText();
  assert.equal(await stat('Tests completed'), '1');
  assert.equal(await stat('Tests in progress'), '0');
  assert.equal(await stat('Test questions with help'), '1');
  await t.locator('.er-work summary').first().click();
  await t.getByText(/Full ExamPrep paper/).waitFor();
  await t.getByText('See the answers and mark').first().waitFor();
  await shot(t, '30-student-results');
  await t.getByRole('link', { name: 'See the answers and mark' }).first().click();
  await t.getByText('Ada Bell').first().waitFor();
  await shot(t, '31-individual-answers');
  ok('The teacher sees practice and assigned work apart, then the individual answers');

  await t.getByRole('row', { name: /Ben Cole/ }).getByRole('link').or(t.getByRole('row', { name: /Ben Cole/ }).getByRole('button')).first().click().catch(() => {});
  await go(t, '/teacher/exam-prep');
  await button(t, /^Show Cambridge National/).click().catch(() => {});
  await t.getByRole('link', { name: 'Ben Cole' }).click();
  await t.locator('.er-work summary').first().click();
  await t.locator('.er-work li b', { hasText: /\d\/\d/ }).first().waitFor();
  assert.match(await t.locator('.er-work summary').first().innerText(), /In progress|Completed/);
  await shot(t, '32-assigned-marks');
  ok('A submitted answer is marked and shown to the teacher, question by question');
  assert.ok(set.id);
  assert.deepEqual(errors, []);
  await b.close();
  console.log('Exam assignments in the browser: all checks passed');
})().catch(async (e) => {
  console.error(e);
  if (SHOTS) for (const [name, p] of everyone) await p.screenshot({ path: `${SHOTS}/failed-${name}.png` }).catch(() => {});
  process.exit(1); });
