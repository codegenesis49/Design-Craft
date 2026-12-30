// The 14 journeys of the teacher workspace brief, in a browser, against the
// real database functions. Nothing is seeded except accounts and classes: the
// teacher makes everything through the pages.
//   node scripts/review/question-bank-server.mjs 54399 &
//   VITE_SUPABASE_URL=http://localhost:54399 VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_x npx vite --port 4260 &
//   CHROME=... SHOTS=dir node scripts/review/teacher-journeys.cjs
// Start the test API again before each run.
const { chromium } = require(process.env.PW ?? 'playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const BASE = process.env.BASE ?? 'http://localhost:4260/#';
const API = process.env.API ?? 'http://localhost:54399';
const SHOTS = process.env.SHOTS;
const errors = [];
const ok = (s) => console.log('✓ ' + s);
let browser, last;

const sql = async (q) => { const out = await (await fetch(API + '/sql', { method: 'POST', body: q })).json(); if (out?.message) throw new Error(out.message); return out; };
async function rpc(role, fn, action, payload = {}) {
  const r = await fetch(`${API}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { authorization: 'Bearer ' + role }, body: JSON.stringify({ action, payload }) });
  const out = await r.json();
  if (!r.ok) throw new Error(`${action}: ${out.message}`);
  return out;
}
async function person(role) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1, acceptDownloads: true });
  const session = await (await fetch(API + '/session?as=' + role)).text();
  await ctx.addInitScript(([k, v]) => location.protocol === 'about:' || localStorage.getItem(k) || localStorage.setItem(k, v), ['sb-localhost-auth-token', session]);
  ctx.on('page', (p) => {
    p.setDefaultTimeout(12000);
    p.on('pageerror', (e) => errors.push(`${role}: ${e.message}`));
    p.on('response', async (r) => r.status() >= 400 && !/websocket/.test(r.url()) && errors.push(`${role}: ${r.url().split('/').pop()} ${(await r.text().catch(() => '')).slice(0, 200)}`));
    p.on('dialog', (d) => d.accept());
  });
  const p = await ctx.newPage();
  if (role === 'teacher') last = p;
  return p;
}
const shot = async (p, name) => { if (SHOTS) { await p.waitForTimeout(500); await p.screenshot({ path: `${SHOTS}/${name}.png` }); } };
const button = (p, name, exact) => p.getByRole('button', { name, exact });
const dialog = (p) => p.getByRole('dialog');
const day = (n) => { const d = new Date(Date.now() + n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** Answers every question on a student's screen: a choice, or some words. */
async function answerAll(p, which) {
  for (let i = 0; i < 14; i++) {
    const options = p.locator('main [role=radiogroup] [role=radio]');
    const box = p.locator('main textarea:visible').first();
    await options.first().or(box).first().waitFor({ timeout: 4000 }).catch(() => undefined);
    if (await options.count() && await options.first().isEnabled()) await options.nth(which % (await options.count())).click();
    if (await box.count() && await box.isEnabled()) await box.fill('A mind map shows how ideas are connected around a central idea.');
    const send = p.getByRole('button', { name: /^(Send|Check my answer|Save)/ }).first();
    if (!(await send.count()) || !(await send.isEnabled())) break;
    await send.click();
    await p.waitForTimeout(400);
    const next = p.getByRole('button', { name: 'Next', exact: true });
    if (await next.count() && await next.isEnabled()) await next.click();
  }
}
/** A set assessment uses the ExamPrep paper: answer each question, then hand in. */
async function sitPaper(p, which) {
  await p.locator('.ep-player').waitFor();
  for (let i = 0; i < 14; i++) {
    const options = p.locator('.ep-question [role=radio], .ep-question input[type=radio]');
    const box = p.locator('.ep-question textarea:visible').first();
    await options.first().or(box).first().waitFor({ timeout: 4000 }).catch(() => undefined);
    if (await options.count()) await options.nth(which % (await options.count())).click();
    if (await box.count()) await box.fill('A mind map shows how ideas are connected around a central idea.');
    await p.waitForTimeout(400);
    const next = p.getByRole('button', { name: 'Next', exact: true });
    if (!(await next.count()) || !(await next.isEnabled())) break;
    await next.click();
  }
  await p.getByRole('button', { name: 'Review and hand in' }).first().click();
  await p.getByRole('dialog').getByRole('button', { name: /^(Hand in|Submit assessment)/ }).click();
  await p.getByRole('dialog').waitFor({ state: 'detached' });
}
/** Ticks the first few questions of the list on the page. */
async function tick(p, n) {
  const boxes = p.locator('.bk-list input[type=checkbox]');
  await boxes.nth(n - 1).waitFor();
  for (let i = 0; i < n; i++) await boxes.nth(i).check();
}
const lessonNamed = async (title) => (await sql(`select id from lessons.lessons where title = '${title}' order by created_at desc limit 1`))[0]?.id;

async function run() {
  // New content arrives as a draft; an administrator has published this much.
  await sql(`update qbank.questions set status = 'published' where id like 'ta1-%' returning id`);
  await sql(`update lessons.topic_pages set status = 'published' where unit_id = 'j836-r050' returning version`);
  const [draft] = (await rpc('admin', 'lessons', 'library_drafts')).filter((x) => x.slug === 'r050-mind-maps');
  if (draft) await rpc('admin', 'lessons', 'library_status', { id: draft.id, status: 'published' });
  await rpc('admin', 'overview_admin', 'status', { topic: 'r050-ta1', status: 'published' });
  const classes = {};
  for (const name of ['10A', '10B', '11C']) classes[name] = await rpc('teacher', 'homework', 'save_class', { name, qualification: 'ocr-j836' });
  for (const p of ['p1', 'p2', 'p3']) await rpc(p, 'homework', 'join_class', { code: classes['10A'].code });
  await rpc('p4', 'homework', 'join_class', { code: classes['10B'].code });
  await rpc('p5', 'homework', 'join_class', { code: classes['11C'].code });

  const t = await person('teacher');
  await t.goto(BASE + '/teacher/dashboard');
  await t.getByRole('navigation', { name: 'Quick actions' }).waitFor();
  await shot(t, '00-first-day');

  // 1. A lesson on design tools and mind maps, from the curriculum.
  await t.goto(BASE + '/teacher/curriculum?course=j836-r050&topic=r050-ta1');
  await t.getByRole('checkbox', { name: 'Choose Mind maps' }).check();
  await shot(t, '01-choose-subtopics');
  await t.getByRole('region', { name: 'Chosen subtopics' }).getByRole('button', { name: 'Create lesson' }).click();
  await t.waitForURL(/lessons\/new/);
  await t.getByRole('checkbox', { name: 'Mind maps' }).and(t.locator(':checked')).waitFor();
  await t.getByLabel('Title', { exact: true }).fill('Design tools and mind maps');
  await t.getByLabel(/^Learning objectives/).fill('Explain what design tools are for\nCreate a mind map from a scenario');
  await t.getByLabel(/^Success criteria/).fill('I can name the components of a mind map');
  await t.getByRole('radio', { name: /A blank lesson/ }).check();
  await shot(t, '01-plan-a-lesson');
  await button(t, 'Create and plan activities').click();
  await t.waitForURL(/lessons\/edit\//);
  ok('1: a lesson on design tools and mind maps, started from the curriculum');

  const first = await lessonNamed('Design tools and mind maps');

  // 2. Its activities, from the add panel.
  const panel = t.getByRole('dialog', { name: 'Add activity' });
  const add = async (name) => { await button(t, /^Add activity/).last().click(); await panel.getByRole('button', { name: new RegExp('^' + name) }).first().click(); };
  const fromBank = async (n, kind) => {
    const box = t.getByRole('dialog', { name: /^Questions:/ }), pick = t.getByRole('dialog', { name: 'Add questions' });
    await box.getByRole('button', { name: 'Add questions' }).click();
    if (kind) await pick.getByRole('checkbox', { name: kind, exact: true }).check();
    await tick(pick, n);
    await pick.getByRole('button', { name: /^Add \d/ }).click();
    await box.getByRole('button', { name: 'Done' }).click();
  };
  const withQuestions = async (as, n, kind) => { await add(as); await panel.getByRole('button', { name: /Choose or write questions/ }).click(); await fromBank(n, kind); };
  await withQuestions('Do Now', 3, 'Multiple choice');
  await add('Curriculum content');
  await panel.getByRole('button', { name: /^Mind maps/ }).first().click();
  for (const name of [/^What is a mind map/, /^I do: from scenario/, /^You do: create/]) await panel.getByRole('checkbox', { name }).check();
  await panel.getByRole('button', { name: /to the lesson$/ }).click();
  await withQuestions('Plenary', 2, 'Multiple choice');
  await withQuestions('Homework', 2);
  await t.getByRole('checkbox', { name: 'Ready to teach' }).check();
  await t.waitForTimeout(1500);
  await shot(t, '02-lesson-plan');
  const parts = (await sql(`select type from lessons.blocks where lesson_id = '${first}' order by position`)).map((b) => b.type);
  assert.equal(parts.length, 6);
  for (const type of ['do_now', 'plenary', 'homework']) assert.ok(parts.includes(type), `${type} in ${parts}`);
  ok('2: Do Now, teaching content, practical activity, plenary and homework');

  // 3. Scheduled, delivered from the dashboard with three students, homework set at the end.
  await t.goto(BASE + '/teacher/lessons');
  await button(t, 'More for Design tools and mind maps').click();
  await t.locator('.st-pop').getByRole('button', { name: /Schedule/ }).click();
  await dialog(t).getByRole('checkbox', { name: '10A' }).check();
  await dialog(t).getByLabel('Period or time').fill('P1');
  await dialog(t).getByRole('button', { name: 'Schedule', exact: true }).click();
  await dialog(t).waitFor({ state: 'hidden' });
  await t.goto(BASE + '/teacher/dashboard');
  const today = t.getByRole('row').filter({ hasText: 'Design tools and mind maps' });
  await today.waitFor();
  await shot(t, '03-dashboard-today');
  await today.getByRole('button', { name: 'Start lesson' }).click();
  await t.waitForURL(/lessons\/(present|live)/);
  const students = [];
  for (const role of ['p1', 'p2', 'p3']) {
    const p = await person(role);
    students.push(p);
    await p.goto(BASE + '/dashboard');
    await p.getByRole('link', { name: /Join live/ }).first().click();
    await p.waitForURL(/lesson\//);
  }
  for (const [i, p] of students.entries()) await answerAll(p, i);
  await t.waitForTimeout(2500);
  await shot(t, '03-live-do-now');
  assert.equal((await sql('select count(*)::int n from lessons.answers'))[0].n, 9);
  await button(t, 'Pause').click();
  await button(t, 'Resume', true).click();
  for (let i = 0; i < 4; i++) { await button(t, /^Next/).first().click(); await t.waitForTimeout(1500); }
  for (const [i, p] of students.entries()) await answerAll(p, i + 1);
  await button(t, 'End lesson').click();
  await button(t, 'Set the homework').click();
  const set = t.getByRole('dialog', { name: 'Set work for a class' });
  await set.getByRole('checkbox', { name: '10A' }).waitFor();
  await t.waitForTimeout(400);
  await set.getByRole('button', { name: 'Set work' }).click();
  await t.getByRole('dialog', { name: 'Work set' }).getByRole('button', { name: 'Done' }).click();
  if (!(await button(t, 'End now').count())) await button(t, 'End lesson').click();
  await button(t, 'End now').click();
  await t.waitForTimeout(1500);
  ok('3: scheduled, delivered to 10A, answered live, homework set');

  // 4. A second lesson, from the Create menu.
  // The step by step builder these journeys were written for is still there; "Create" now opens the paper builder.
  const steps = { Homework: 'homework', Test: 'test' };
  const create = async (what) => {
    if (steps[what]) return t.goto(BASE + '/teacher/assessments/steps?type=' + steps[what]);
    await t.goto(BASE + '/teacher/dashboard');
    await button(t, 'Create', true).click();
    await t.getByRole('navigation', { name: 'Create' }).getByRole('link', { name: what, exact: true }).click();
  };
  await create('Lesson');
  await t.getByLabel('Title', { exact: true }).fill('Design tools: flowcharts');
  await t.getByLabel('Qualification and unit').selectOption({ label: 'R050 IT in the digital world' });
  const area = t.locator('details').filter({ hasText: 'TA1 Design tools' }).first();
  await area.locator('summary').click();
  await area.getByRole('checkbox', { name: 'Flowcharts' }).check();
  await t.getByRole('radio', { name: /A full lesson sequence/ }).check();
  await button(t, 'Create and plan activities').click();
  await t.waitForURL(/lessons\/edit\//);
  await t.waitForTimeout(800);
  const second = await lessonNamed('Design tools: flowcharts');
  ok('4: a second lesson, on flowcharts');

  // 5. Its starter looks back at the first lesson and fills the empty Do Now.
  await add('Do Now');
  await panel.getByRole('button', { name: /Look back at earlier learning/ }).click();
  await panel.getByRole('combobox', { name: 'Lesson', exact: true }).selectOption({ index: 1 });
  await panel.getByRole('button', { name: 'Suggest questions' }).click();
  await panel.locator('.bk-list li').first().waitFor();
  await button(panel, /^Choose \d/).scrollIntoViewIfNeeded();
  await shot(t, '05-retrieval-starter');
  await button(panel, /^Choose \d/).click();
  await button(panel, 'Add to the lesson').click();
  await t.waitForTimeout(1500);
  const starter = await sql(`select b.id, array_agg(distinct q.subtopic_id) subs from lessons.blocks b, jsonb_array_elements(b.tasks) k join qbank.questions q on q.id = k ->> 'question' where b.lesson_id = '${second}' and b.type = 'do_now' group by 1`);
  assert.equal(starter.length, 1);
  assert.deepEqual([].concat(starter[0].subs), ['ta1-mind']);
  ok('5: the starter asks about the first lesson');

  // 6. Homework without a lesson.
  const tree = async (...path) => {
    for (const x of path.slice(0, -1)) { const b = button(t, 'Open ' + x, true); if (await b.count()) await b.first().click(); }
    await t.getByRole('checkbox', { name: path[path.length - 1] }).first().check();
    await t.waitForTimeout(300);
  };
  const go = (name) => t.locator('.hw-bar').getByRole('button', { name }).click();
  await create('Homework');
  await t.getByLabel('Title', { exact: true }).fill('Wireframes homework');
  await tree('IT in the digital world', 'Design tools', 'Design tools', /^Wireframes \d/);
  await tick(t, 3);
  await shot(t, '06-homework-content');
  for (const step of ['Review', 'Settings', 'Finish']) { await go(step); await t.waitForTimeout(400); }
  await shot(t, '06-homework-finish');
  await button(t, /^Assign to a class/).click();
  await set.getByRole('checkbox', { name: '10A' }).check();
  await set.getByRole('button', { name: 'Set work', exact: true }).click();
  await t.getByRole('dialog', { name: 'Work set' }).waitFor();
  assert.equal((await sql(`select count(*)::int n from lessons.lessons where kind = 'lesson' and title like 'Design tools%'`))[0].n, 2);
  ok('6: homework set without making a lesson');

  // 7. A test across two subtopics, built from the bank.
  await t.reload();
  await create('Test');
  await t.getByLabel('Title', { exact: true }).fill('Design tools test');
  await t.getByRole('radio', { name: /Build it for me/ }).check();
  await tree('IT in the digital world', 'Design tools', 'Design tools', /^Mind maps \d/);
  await t.getByRole('checkbox', { name: /^Flowcharts \d/ }).check();
  for (const kind of ['Multiple choice', 'Written response']) await t.getByRole('checkbox', { name: kind, exact: true }).check();
  await t.getByLabel('Aim for').fill('8');
  await t.waitForTimeout(500);
  await shot(t, '07-test-content');
  await t.locator('.qp-auto').getByRole('button', { name: /^Add 8/ }).click();
  await t.waitForTimeout(500);
  await go('Settings');
  await go('Finish');
  await t.waitForTimeout(500);
  await shot(t, '07-test-finish');
  ok('7: a test on mind maps and flowcharts');

  // 8. One test, three classes, three deadlines.
  await button(t, /^Assign to a class/).click();
  for (const [i, name] of ['10A', '10B', '11C'].entries()) {
    await set.getByRole('checkbox', { name }).check();
    await set.getByLabel('Due, ' + name).fill(day(3 + i * 2) + 'T09:00');
  }
  await shot(t, '08-three-classes');
  await set.getByRole('button', { name: /Set for 3 classes/ }).click();
  await t.getByRole('dialog', { name: 'Work set' }).waitFor();
  const test = await lessonNamed('Design tools test');
  assert.equal((await sql(`select count(*)::int n from lessons.lessons where title = 'Design tools test'`))[0].n, 1);
  const sent = await sql(`select id, due_at from lessons.sessions where title = 'Design tools test' order by due_at`);
  assert.equal(new Set(sent.map((s) => s.due_at)).size, 3);
  await t.getByRole('link', { name: 'See assigned work' }).click();
  await t.waitForTimeout(1000);
  await shot(t, '08-assigned');
  ok('8: one test set for three classes, each with its own deadline');

  // 9. A game on its own.
  await create('Game');
  await t.getByRole('textbox', { name: 'Name' }).fill('Flowchart symbols game');
  await tree('IT in the digital world', 'Design tools', 'Design tools', /^Flowcharts \d/);
  await tick(t, 4);
  await shot(t, '09-new-game');
  await button(t, 'Save and host').click();
  await t.waitForURL(/host\//);
  await t.getByText(/PIN \d{6}/).first().waitFor();
  await shot(t, '09-host');
  const player = await person('p5');
  await player.goto(BASE + '/join-game?pin=' + (await t.locator('main').innerText()).match(/PIN (\d{6})/)[1]);
  await player.getByLabel('Nickname').fill('BlueFalcon');
  await button(player, 'Join game').click();
  await player.waitForTimeout(1500);
  await player.getByRole('button', { name: /ready|play|Join|Choose|Go/i }).last().click({ timeout: 3000 }).catch(() => undefined);
  await t.getByText('1 player').waitFor();
  await button(t, 'Start game').click();
  await t.waitForTimeout(5000);
  await button(t, /End game/).click();
  await t.waitForTimeout(1000);
  ok('9: a game made, hosted and joined');

  // 10. The same game inside a lesson.
  await t.goto(BASE + '/teacher/games');
  await button(t, 'More for Flowchart symbols game').click();
  await t.locator('.st-pop').getByRole('button', { name: 'Add to a lesson' }).click();
  await dialog(t).getByRole('button', { name: /^Design tools: flowcharts/ }).click();
  await t.waitForTimeout(1200);
  await shot(t, '10-game-in-lesson');
  assert.equal((await sql(`select count(*)::int n from lessons.blocks where lesson_id = '${second}' and type = 'game'`))[0].n, 1);
  ok('10: the game added to the flowcharts lesson');

  // 11. Three students sit the test. The teacher marks the written answers.
  for (const [i, p] of students.entries()) {
    await p.goto(BASE + '/lesson/' + sent[0].id);
    await button(p, 'Start').waitFor();
    if (!i) await shot(p, '11-student-test');
    await button(p, 'Start').click();
    await p.waitForTimeout(700);
    await sitPaper(p, i);
  }
  await t.goto(BASE + '/teacher/assessments/marking');
  await t.getByRole('link', { name: /to mark/ }).first().waitFor();
  await shot(t, '11-marking');
  for (let left = 12; left > 0;) {
    const link = t.getByRole('link', { name: /to mark/ }).first();
    if (!(await link.count())) break;
    await link.click();
    const cards = t.locator('main li').filter({ has: t.getByRole('spinbutton') });
    await cards.first().waitFor(); // the link opens the question itself
    for (let i = 0; i < 3; i++, left--) {
      await cards.nth(i).getByRole('spinbutton').fill(String(Math.max(0, 2 - i)));
      await cards.nth(i).getByRole('textbox').fill('Say what each symbol is for.');
      await cards.nth(i).getByRole('button', { name: 'Save' }).click();
      await t.waitForTimeout(500);
    }
    if (left === 9) await shot(t, '11-mark-one');
    await t.getByRole('link', { name: 'Back to Marking' }).click();
    await t.waitForTimeout(1800);
  }
  await t.getByText('Everything is marked.').waitFor();
  ok('11: every written answer marked');

  // 12. What the class knows, by topic.
  await t.goto(BASE + '/teacher/reports');
  await t.getByRole('row', { name: /^Mind maps \d+%/ }).waitFor();
  await t.getByRole('row', { name: /^Flowcharts \d+%/ }).waitFor();
  await shot(t, '12-reports');
  ok('12: results by topic and subtopic');

  // 13. The class report as files and on paper.
  await t.getByRole('combobox', { name: 'Class', exact: true }).selectOption({ label: '10A' });
  await t.waitForTimeout(800);
  await t.getByRole('combobox', { name: 'Assessment', exact: true }).selectOption({ label: 'Design tools test' });
  await t.waitForTimeout(1500);
  const save = async (name) => { const [file] = await Promise.all([t.waitForEvent('download'), button(t, name).click()]); return { name: file.suggestedFilename(), data: fs.readFileSync(await file.path()) }; };
  const excel = await save('Excel'), csv = await save('CSV');
  assert.ok(excel.name.endsWith('.xlsx') && excel.data.subarray(0, 2).toString() === 'PK');
  assert.match(csv.data.toString(), /Design tools,1\.1,Design tools,\d+%,24,3/);
  await t.emulateMedia({ media: 'print' });
  assert.ok((await t.locator('.rp-page').boundingBox()).width > 900, 'the printed report uses the whole page');
  await t.emulateMedia({ media: 'screen' });
  await shot(t, '13-report');
  ok('13: the 10A test report as Excel, CSV and a printed page');

  // 14. A copy for another class. Editing it, or the test, changes nothing already done.
  const history = async () => JSON.stringify(await sql(`select ${['answers', 'items', 'session_blocks'].map((x) => `(select count(*) || md5(string_agg(a::text, '|' order by a::text)) from lessons.${x} a) ${x}`).join(', ')}`));
  const before = await history();
  await t.goto(BASE + '/teacher/lessons');
  await button(t, 'More for Design tools and mind maps').click();
  await shot(t, '14-lesson-menu');
  await t.locator('.st-pop').getByRole('button', { name: 'Duplicate for another class' }).click();
  await dialog(t).getByRole('checkbox', { name: '11C' }).check();
  await shot(t, '14-duplicate');
  await dialog(t).getByRole('button', { name: 'Schedule', exact: true }).click();
  await dialog(t).waitFor({ state: 'hidden' });
  await t.locator('.ml-grid > li').filter({ hasText: 'mind maps, 11C' }).getByRole('link', { name: 'Edit' }).click();
  await t.getByRole('textbox', { name: 'Slide name' }).fill('Do Now for 11C');
  await t.keyboard.press('Tab');
  await t.waitForTimeout(3000);
  const opening = async (id) => (await sql(`select title from lessons.blocks where lesson_id = '${id}' order by position limit 1`))[0].title;
  assert.equal(await opening(first), 'Do Now');
  assert.equal(await opening(await lessonNamed('Design tools and mind maps, 11C')), 'Do Now for 11C');
  await t.goto(BASE + '/teacher/assessments/steps?edit=' + test);
  await button(t, 'Remove task 1', true).click();
  await go('Settings');
  await go('Finish');
  await t.getByText('Save to the assessment library').click();
  await t.waitForTimeout(2000);
  assert.equal((await sql(`select jsonb_array_length(tasks) n from lessons.blocks where lesson_id = '${test}'`))[0].n, 7);
  assert.equal(await history(), before);
  ok('14: a copy for 11C; the first lesson, the set test and every answer are unchanged');

  // The student sees set work under Homework, and the rest of the site still opens.
  await students[0].goto(BASE + '/dashboard/homework');
  await students[0].getByRole('link', { name: /Wireframes homework/ }).waitFor();
  await shot(students[0], '15-student-homework');
}

(async () => {
  browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] });
  try {
    await run();
    if (errors.length) throw new Error('Errors on the pages:\n' + errors.join('\n'));
    console.log('All 14 journeys pass.');
  } catch (e) {
    console.error('✗ ' + (e.stack ?? e), errors.length ? '\nErrors on the pages:\n' + errors.join('\n') : '');
    if (SHOTS && last) await last.screenshot({ path: `${SHOTS}/failed.png` }).catch(() => undefined);
    process.exitCode = 1;
  } finally { await browser.close(); }
})();
