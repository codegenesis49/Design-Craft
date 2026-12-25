// Browser check of Do Now, lessons, workbooks and planning, against the real
// database functions.
//   node scripts/review/question-bank-server.mjs 54399 &
//   VITE_SUPABASE_URL=http://localhost:54399 VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_x npx vite --port 4260 &
//   CHROME=... SHOTS=dir node scripts/review/lessons.cjs [part ...]
// Parts: donow, builder, live, craft, planner, looks. Start the test API again before each run.
const { chromium } = require(process.env.PW ?? 'playwright-core');
const assert = require('node:assert/strict');
const BASE = process.env.BASE ?? 'http://localhost:4260/#';
const API = process.env.API ?? 'http://localhost:54399';
const SHOTS = process.env.SHOTS;

const parts = {};
module.exports = parts;
const errors = [];
let browser;
const ok = (s) => console.log('✓ ' + s);
const button = (p, name, exact) => p.getByRole('button', { name, exact });
const sql = async (q) => {
  const out = await (await fetch(API + '/sql', { method: 'POST', body: q })).json();
  if (out?.message) throw new Error(out.message);
  return out;
};
async function rpc(role, fn, action, payload = {}) {
  const r = await fetch(`${API}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { authorization: 'Bearer ' + role }, body: JSON.stringify({ action, payload }) });
  const out = await r.json();
  if (!r.ok) throw new Error(`${action}: ${out.message}`);
  return out;
}
async function person(role, viewport = { width: 1360, height: 900 }) {
  const ctx = await browser.newContext({ viewport, acceptDownloads: true });
  if (role) {
    const session = await (await fetch(API + '/session?as=' + role)).text();
    await ctx.addInitScript(([k, v]) => location.protocol === 'about:' || localStorage.getItem(k) || localStorage.setItem(k, v), ['sb-localhost-auth-token', session]);
  }
  ctx.on('page', (p) => {
    p.setDefaultTimeout(10000);
    p.on('pageerror', (e) => errors.push(`${role}: ${e.message}`));
    p.on('response', async (r) => r.status() >= 400 && !/websocket/.test(r.url()) && errors.push(`${role}: ${r.url().split('/').pop()} ${(await r.text().catch(() => '')).slice(0, 200)}`));
    p.on('dialog', (d) => d.accept());
  });
  return ctx.newPage();
}
async function shot(p, name) {
  if (!SHOTS) return;
  const size = p.viewportSize();
  // Dashboard pages scroll inside the layout, so a taller window shows more.
  if (/teacher|dashboard/.test(p.url()) && !/lessons\/(live|project)/.test(p.url()) && size.width > 600) await p.setViewportSize({ width: size.width, height: 1500 });
  await p.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
  await p.setViewportSize(size);
}
const fits = async (p, name) => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), name + ' is wider than the screen');
async function classOf5() {
  const found = await sql(`select id from labs.classes where name = '9B Computing'`);
  if (found.length) return found[0].id;
  const c = await rpc('teacher', 'homework', 'save_class', { name: '9B Computing', qualification: 'ocr-j277' });
  for (const p of ['p1', 'p2', 'p3', 'p4', 'p5']) await rpc(p, 'homework', 'join_class', { code: c.code });
  return (await sql(`select id from labs.classes where name = '9B Computing'`))[0].id;
}
const own = (prompt, options, answer, why) => ({ kind: 'own', q: { kind: 'choice', prompt, marks: 1, unit: 'j277-p1', spec: '1.5.1', content: { options }, answer: { answer, why } } });

parts.donow = async () => {
  await classOf5();
  const t = await person('teacher');
  await t.goto(BASE + '/teacher/do-now');
  await t.getByRole('combobox', { name: 'Class' }).selectOption({ label: '9B Computing' });
  await button(t, 'Choose questions for me').click();
  await t.locator('.ls-tasks li').nth(4).waitFor();
  await shot(t, '01-do-now');
  ok('five questions chosen for a topic');

  // A starter with known answers, so the counts can be checked.
  const [q] = await sql(`select q.id, q.unit_id, q.spec_ref, (select id from qbank.questions v where v.unit_id = q.unit_id and v.spec_ref = q.spec_ref and v.kind = 'choice' and v.id <> q.id and v.scenario_id is null and v.status = 'published' limit 1) as v from qbank.questions q where q.kind = 'choice' and q.scenario_id is null and q.unit_id = 'j277-p1' and q.status = 'published' and exists (select 1 from qbank.questions v where v.unit_id = q.unit_id and v.spec_ref = q.spec_ref and v.kind = 'choice' and v.id <> q.id and v.scenario_id is null and v.status = 'published') limit 1`);
  await sql(`insert into qbank.families (id, unit_id, spec_ref, title, followups) values ('test.fam', '${q.unit_id}', '${q.spec_ref}', 'Family', '[{"text":"Explain how you know.","model":"Because of the definition."}]') on conflict do nothing`);
  await sql(`update qbank.questions set family_id = 'test.fam' where id in ('${q.id}', '${q.v}')`);
  const written = { kind: 'own', q: { kind: 'written', prompt: 'Explain why an operating system manages memory.', marks: 2, unit: 'j277-p1', spec: '1.5.1', content: { lines: 4 }, answer: {}, model: 'So that programs do not overwrite each other.', points: [{ id: 'p1', text: 'shares memory' }, { id: 'p2', text: 'keeps programs apart' }] } };
  const l = await rpc('teacher', 'lessons', 'save', { title: 'Operating systems starter', kind: 'starter', unit: 'j277-p1', list: [{ type: 'do_now', title: 'Do Now', minutes: 5, tasks: [{ kind: 'bank', question: q.id }, own('Which is an operating system?', ['Linux', 'Mouse', 'Word', 'Chrome'], 0, 'Linux manages the hardware.'), written], settings: { autostart: true } }] });
  const classId = await classOf5();
  const s = await rpc('teacher', 'lesson_live', 'start', { lesson: l.id, class_id: classId });
  const key = Number((await sql(`select answer->>'answer' as a from qbank.questions where id = '${q.id}'`))[0].a);

  await t.goto(BASE + '/teacher/lessons/live/' + s.id);
  const board = await t.context().newPage();
  await board.goto(BASE + '/teacher/lessons/project/' + s.id);
  const pupils = [];
  for (const [i, role] of ['p1', 'p2', 'p3', 'p4'].entries()) {
    const p = await person(role, i ? { width: 1100, height: 800 } : { width: 420, height: 860 });
    pupils.push(p);
    await p.goto(BASE + '/lesson/' + s.id);
    const options = p.getByRole('radio');
    await options.first().waitFor();
    const count = await options.count();
    // p1 and p2 right, p3 and p4 wrong; the second question is missed by all but p1.
    await options.nth(i < 2 ? key : (key + 1) % count).check({ force: true });
    await button(p, /Send/).click();
    await p.getByText('Which is an operating system?').first().waitFor();
    await p.getByRole('radio', { name: i ? 'Mouse' : 'Linux' }).check({ force: true });
    await button(p, /Send/).click();
    const box = p.getByRole('textbox').first();
    await box.waitFor();
    await box.fill(['It shares memory between programs.', 'To stop programs overwriting each other in memory.', 'It makes it faster', 'So the CPU can work'][i]);
    if (i < 3) await button(p, /^Send/).click();
  }
  await fits(pupils[0], 'pupil page');
  await shot(pupils[0], '02-pupil-phone');
  assert.equal(await pupils[0].getByText('Linux manages the hardware').count(), 0);
  await t.getByText('taking part').waitFor();
  await t.waitForFunction(() => document.querySelectorAll('.ls-stats dd')[1]?.textContent === '3', null, { timeout: 20000 });
  await t.waitForTimeout(1500);
  await shot(t, '03-live-dashboard');
  console.log(await t.locator('.ls-stats').innerText());
  await button(t, 'Pupils').click();
  await shot(t, '04-pupil-table');
  ok('answers, accuracy and pupils arrive on the live dashboard');

  await button(t, 'Questions').click();
  await t.locator('.ls-cards button').nth(1).click();
  await t.locator('.ls-review').waitFor();
  await shot(t, '05-review');
  await button(t, 'Project question').click();
  await board.getByText('Which is an operating system?').waitFor();
  await board.waitForTimeout(300);
  assert.equal(await board.getByText('Correct answer').count(), 0);
  await shot(board, '06-board-question');
  await button(t, 'Show anonymous responses').click();
  await t.waitForTimeout(700);
  await shot(t, '07-choose-responses');
  await t.locator('.ls-responses input[type=checkbox]').nth(2).check();
  await board.getByText('Response A').waitFor();
  assert.ok(!/Ada|Alan|Grace|Katherine/.test(await board.locator('body').innerText()));
  await shot(board, '08-board-responses');
  await button(t, 'Reveal correct answer').click();
  await board.locator('.ls-choices .right, .ls-key').first().waitFor();
  assert.equal(await board.getByText('Linux manages the hardware').count(), 0);
  await button(t, 'Reveal explanation').click();
  await board.getByText('Linux manages the hardware').waitFor();
  await shot(board, '09-board-answer');
  ok('the board shows a question, anonymous answers, the answer and the explanation, each only when asked');

  // Marking the written answers.
  await button(t, 'All questions').click();
  await t.locator('.ls-cards button').nth(2).click();
  const form = t.locator('.ls-markform').first();
  await form.getByLabel(/Mark/).fill('2');
  await form.getByRole('button', { name: /Save|Mark/ }).click();
  await t.getByText('Saved.').waitFor();
  await shot(t, '10-marking');

  // A second go keeps the first answer.
  await button(t, 'All questions').click();
  await t.locator('.ls-cards button').nth(1).click();
  await button(t, 'Reattempt question').click();
  const again = pupils[1];
  await again.waitForFunction(() => [...document.querySelectorAll('[role=radio], input[type=radio]')].some((r) => !r.disabled), null, { timeout: 15000 });
  await again.getByRole('radio', { name: 'Linux' }).check({ force: true });
  await button(again, /^Send/).click();
  await t.getByText(/second/i).first().waitFor();
  await t.waitForTimeout(1500);
  await shot(t, '11-second-attempt');
  await shot(again, '12-pupil-second-attempt');
  const rows = await sql(`select attempt, response->>'value' as v, coalesce(teacher_marks, auto_marks) as m from lessons.answers a join lessons.items i on i.id = a.item_id where i.session_id = '${s.id}' and i.body->>'prompt' = 'Which is an operating system?' and a.user_id = (select id from auth.users where email = 'p2@example.test') order by attempt`);
  assert.deepEqual(rows.map((r) => [r.attempt, Number(r.m)]), [[1, 0], [2, 1]]);
  ok('a reattempt is recorded apart from the first answer');

  // Another question from the same family.
  await button(t, 'All questions').click();
  await t.locator('.ls-cards button').first().click();
  await button(t, 'Try another variant').click();
  await t.getByRole('dialog').waitFor();
  await t.waitForTimeout(600);
  await shot(t, '13-variants');
  await t.getByRole('dialog').getByRole('button', { name: 'Ask the best unseen match' }).click();
  await t.getByRole('dialog').waitFor({ state: 'hidden' });
  await pupils[2].getByRole('radio').first().waitFor();
  await t.waitForTimeout(1200);
  await shot(pupils[2], '14-pupil-variant');
  await shot(t, '15-variant-live');
  ok('an unseen variant goes to every pupil');

  // Explain further: the whiteboard, with no second code.
  await button(t, 'Explain further').click();
  await t.getByRole('dialog').waitFor();
  await t.waitForTimeout(500);
  await shot(t, '16-explain-further');
  await t.getByRole('dialog').getByText('Explain how you know.').first().click();
  await t.getByRole('dialog').getByRole('button', { name: 'Ask the class' }).click();
  for (const [i, p] of pupils.slice(0, 3).entries()) {
    const box = p.locator('.wb-app textarea').first();
    await box.waitFor();
    await box.fill(['The definition says it manages hardware.', 'I ruled the others out.', 'I guessed'][i]);
    await p.locator('.wb-app').getByRole('button', { name: 'Show My Answer' }).first().click();
  }
  await t.getByText('I ruled the others out.').first().waitFor();
  await shot(t, '17-explain-grid');
  await shot(pupils[0], '18-pupil-whiteboard');
  ok('Explain further opens the whiteboard inside the lesson with no code');
  return { t, board, pupils, s };
};

const FIX = require('node:path').join(__dirname, 'fixtures');
parts.builder = async () => {
  await classOf5();
  const t = await person('teacher');
  await t.goto(BASE + '/teacher/lessons');
  await button(t, 'From PowerPoint or PDF').click();
  await t.locator('.ls-dialog input[type=file]').setInputFiles(FIX + '/deck.pptx');
  await t.getByText('4 of 4 slides chosen').waitFor();
  await t.getByText(/Slide 4: A chart/).waitFor();
  await t.waitForTimeout(800);
  await shot(t, '20-slides-pptx');
  await button(t, /Make a lesson/).click();
  await t.getByRole('textbox', { name: 'Lesson title' }).waitFor();
  assert.equal(await t.getByRole('textbox', { name: 'Lesson title' }).inputValue(), 'deck');
  await t.getByRole('textbox', { name: 'Lesson title' }).fill('Memory lesson');
  assert.equal(await t.locator('.ls-order li').count(), 4);
  await button(t, 'Slides').click();
  await t.locator('.ls-dialog input[type=file]').setInputFiles(FIX + '/deck.pdf');
  await t.getByText('4 of 4 slides chosen').waitFor();
  await t.waitForTimeout(500);
  await shot(t, '21-slides-pdf');
  await button(t, 'None').click();
  await t.locator('.ls-slides input').nth(1).check();
  await button(t, /Add to lesson \(1\)/).click();
  ok('PowerPoint and PDF slides become activities; a chart that cannot be drawn is reported');

  // Activities of each kind, reorder by dragging and by button.
  await button(t, 'Add activity').click();
  await shot(t, '22-palette');
  await t.getByRole('dialog').getByRole('button', { name: /^Think, Pair, Share/ }).click();
  await t.getByLabel('Question', { exact: true }).fill('Why would an operating system move data out of RAM?');
  await button(t, 'Add activity').click();
  await t.getByRole('dialog').getByRole('button', { name: /^Exit ticket/ }).click();
  await button(t, 'Write my own').click();
  const d = t.getByRole('dialog');
  await d.getByRole('textbox', { name: /^Question/ }).first().fill('Where does virtual memory live?');
  for (const [i, v] of ['Secondary storage', 'The CPU', 'ROM'].entries()) await d.getByRole('textbox', { name: `Answer ${i + 1}`, exact: true }).fill(v);
  await shot(t, '23-own-question');
  await d.getByRole('button', { name: /^(Save|Add)/ }).last().click();
  await t.getByText('Where does virtual memory live?').waitFor();
  const first = await t.locator('.ls-order li').first().innerText();
  await t.locator('.ls-order li').first().dragTo(t.locator('.ls-order li').nth(2), { targetPosition: { x: 80, y: 40 } });
  assert.notEqual(await t.locator('.ls-order li').first().innerText(), first);
  await t.locator('.ls-pickblock').last().click();
  await t.locator('.ls-order li.on').getByRole('button', { name: /up$/ }).click();
  await t.locator('.ls-order li.on').getByRole('button', { name: /^Duplicate/ }).click();
  await t.locator('.ls-order li.on').getByRole('button', { name: /^Remove/ }).click();
  await button(t, 'Undo').click();
  const minutes = t.getByLabel('Minutes', { exact: true }).last();
  await minutes.fill('60');
  await t.getByText(/too long/).waitFor();
  await shot(t, '24-builder-over');
  await minutes.fill('4');
  await t.getByText('All changes saved').waitFor();
  await t.reload();
  await t.locator('.ls-order li').first().waitFor();
  assert.equal(await t.locator('.ls-order li').count(), 8);
  await shot(t, '25-builder');
  ok('activities can be added, dragged, moved, copied, removed and restored, and the lesson warns when it is too long');

  // A second tab cannot overwrite the first.
  const id = t.url().split('/').pop();
  const tab = await t.context().newPage();
  await tab.goto(BASE + '/teacher/lessons/edit/' + id);
  await tab.getByRole('textbox', { name: 'Lesson title' }).fill('From the second tab');
  await tab.getByText('All changes saved').waitFor();
  await t.getByRole('textbox', { name: 'Lesson title' }).fill('From the first tab');
  await t.getByText(/changed in another tab/).waitFor();
  await button(t, 'Open the newer version').click();
  await t.waitForFunction(() => document.querySelector('.ls-name')?.value === 'From the second tab');
  await tab.close();
  await t.goto(BASE + '/teacher/lessons');
  await button(t, /as a template$/).first().click();
  await t.getByText('Saved as a template.').waitFor();
  await shot(t, '26-my-lessons');
  const m = await person('teacher', { width: 420, height: 860 });
  await m.goto(BASE + '/teacher/lessons/edit/' + id);
  await m.locator('.ls-order li').first().waitFor();
  await fits(m, 'builder on a phone');
  await shot(m, '27-builder-phone');
  ok('two tabs cannot overwrite each other; lessons can be saved as templates');
  return id;
};

// A ready-made lesson taught from start to finish with three pupils.
parts.live = async () => {
  const classId = await classOf5();
  const t = await person('teacher');
  await t.goto(BASE + '/teacher/lessons?tab=library');
  const card = t.locator('.ls-lessons li', { hasText: 'Operating systems' });
  await card.waitFor();
  await shot(t, '30-ready-made');
  await card.getByRole('button', { name: 'Start lesson' }).click();
  await t.getByRole('dialog').getByRole('combobox').selectOption({ label: '9B Computing' });
  await t.getByRole('dialog').getByRole('button', { name: 'Start', exact: true }).click();
  await t.waitForURL(/lessons\/live\//);
  const id = t.url().split('/').pop();
  const board = await t.context().newPage();
  await board.goto(BASE + '/teacher/lessons/project/' + id);
  const [a, b, c] = [await person('p1'), await person('p2', { width: 420, height: 860 }), await person('p3', { width: 820, height: 1100 })];
  // One pupil comes in from the dashboard, which shows the lesson without a code.
  await a.goto(BASE + '/dashboard');
  await a.getByRole('link', { name: 'Join live lesson' }).waitFor();
  await shot(a, '31-pupil-dashboard');
  await a.getByRole('link', { name: 'Join live lesson' }).click();
  for (const p of [b, c]) await p.goto(BASE + '/lesson/' + id);
  for (const p of [a, b, c]) await p.getByRole('heading', { name: /Do Now: what do you remember/ }).waitFor();
  ok('pupils join from the dashboard and by link');

  const [first] = await sql(`select ends_at from (select timer->>'ends_at' as ends_at from lessons.session_blocks where session_id = '${id}' order by position limit 1) x`);
  assert.ok(first.ends_at, 'The Do Now timer did not start by itself');
  const clock = (p) => p.locator('.ls-clock').first().innerText().then((x) => { const [m, s] = x.match(/(\d+):(\d+)/).slice(1).map(Number); return m * 60 + s; });
  await t.waitForTimeout(400);
  const times = await Promise.all([t, board, a, b].map(clock));
  assert.ok(Math.max(...times) - Math.min(...times) <= 1, 'clocks differ: ' + times);
  await button(t, 'Pause').click();
  await t.waitForTimeout(1200);
  await a.waitForTimeout(4500); // the next check, when there is no realtime message
  const held = await clock(a);
  await a.waitForTimeout(1500);
  assert.equal(await clock(a), held);
  await button(t, '+1 min').click();
  await a.waitForFunction((n) => { const m = document.querySelector('.ls-clock').innerText.match(/(\d+):(\d+)/); return m[1] * 60 + Number(m[2]) > n + 50; }, held);
  await button(t, 'Resume').click();
  ok('one clock on the teacher, board and pupil screens; pause and extra time reach everyone');

  const next = async (name) => {
    await button(t, /^Next: /).click();
    for (const p of [a, c]) await p.getByRole('heading', { name, level: 1 }).waitFor();
  };
  await next('Learning objectives');
  await next('What is an operating system?');
  await shot(board, '32-board-slide');
  await shot(a, '33-pupil-slide');
  assert.ok(!(await board.locator('body').innerText()).includes('Misconception'));
  assert.ok(!(await a.locator('body').innerText()).includes('Misconception'));
  await shot(t, '34-teacher-slide');
  await next('The functions of an operating system');
  await next('Check: which function?');
  await next('How memory is managed');
  assert.equal(await a.locator('.ls-steps li').count(), 0);
  await button(t, 'Show next step').click();
  await button(t, 'Show next step').click();
  await a.locator('.ls-steps li').nth(1).waitFor();
  await board.locator('.ls-steps li').nth(1).waitFor();
  await shot(board, '35-board-modelling');
  await next('Why does it slow down?');
  await button(t, 'Start', true).click();
  await a.locator('.ls-stage h2', { hasText: 'Think' }).waitFor();
  await button(t, 'Next stage').click();
  await a.locator('.ls-stage h2', { hasText: 'Pair' }).waitFor();
  await board.locator('.ls-stage h2', { hasText: 'Pair' }).waitFor();
  await shot(board, '36-board-pair');
  ok('slides, steps and Think, Pair, Share follow the teacher; notes stay private');

  await next('Operating systems workbook');
  // Write in the workbook, then lose the page: the work and the place are kept.
  const box = a.locator('.ls-workbook section.panel', { hasText: 'A tablet has three apps open' }).getByRole('textbox');
  await box.fill('The operating system gives each app its own space in RAM.');
  await a.waitForTimeout(2200);
  await a.reload();
  await a.getByRole('heading', { name: 'Operating systems workbook' }).waitFor();
  assert.equal(await a.locator('.ls-workbook section.panel', { hasText: 'A tablet has three apps open' }).getByRole('textbox').inputValue(), 'The operating system gives each app its own space in RAM.');
  // Offline writing is sent when the connection returns.
  await a.context().setOffline(true);
  await a.locator('.ls-workbook section.panel', { hasText: 'A tablet has three apps open' }).getByRole('textbox').fill('The operating system gives each app its own space in RAM. It frees the space when an app closes.');
  await a.getByText('Not saved yet').or(a.getByText('Reconnecting')).first().waitFor({ timeout: 20000 });
  errors.length = 0;
  await a.context().setOffline(false);
  await a.locator('.ls-dot.on').waitFor({ timeout: 20000 });
  for (let n = 0; n < 20 && !(await sql(`select 1 from lessons.answers where response::text like '%frees the space%'`)).length; n++) await a.waitForTimeout(500);
  assert.equal((await sql(`select 1 from lessons.answers where response::text like '%frees the space%'`)).length, 1);
  ok('a workbook survives a refresh and a lost connection');
  await fits(b, 'workbook on a phone');
  await shot(b, '37-workbook-phone');
  await a.locator('.ls-workbook section.panel', { hasText: 'A tablet has three apps open' }).getByRole('button', { name: 'Hand in' }).click();
  await shot(a, '38-workbook');
  const wall = t.locator('.ls-wall li', { hasText: 'Ada' });
  await wall.getByText('It frees the space').waitFor({ timeout: 15000 });
  await shot(t, '39-workbook-wall');
  await wall.getByRole('button').click();
  const work = t.locator('.ls-pupilwork > section', { hasText: 'A tablet has three apps open' });
  await work.getByLabel('Feedback for the pupil').fill('Good. Now say what happens when RAM is full.');
  await work.getByRole('button', { name: 'Ask for corrections' }).click();
  await a.getByText('Now say what happens when RAM is full').waitFor({ timeout: 15000 });
  await shot(a, '40-corrections');
  await a.locator('.ls-workbook section.panel', { hasText: 'A tablet has three apps open' }).getByRole('textbox').fill('Each app gets its own space in RAM. When RAM is full, data moves to virtual memory.');
  await a.locator('.ls-workbook section.panel', { hasText: 'A tablet has three apps open' }).getByRole('button', { name: 'Hand in' }).click();
  ok('the teacher sees every workbook live, sends one back, and the pupil improves it');

  // A lab inside the lesson.
  const lab = a.locator('.ls-workbook section.panel', { hasText: 'Which OS function?' }).first();
  await lab.getByRole('button', { name: 'Start' }).click();
  await a.waitForTimeout(1500);
  await shot(a, '41-lab-in-workbook');

  await button(t, 'Everyone').click();
  await next('Exit ticket');
  await a.getByRole('navigation', { name: 'Lesson and workbook' }).getByRole('button', { name: /workbook/ }).click();
  await a.getByRole('heading', { name: 'Operating systems workbook' }).waitFor();
  await next('Homework');
  await t.getByRole('link', { name: 'Set homework from this lesson' }).waitFor();
  await shot(t, '42-homework');
  await button(t, 'End', true).click();
  await button(t, 'End now').click();
  await a.getByText('Lesson finished').waitFor({ timeout: 15000 });
  await shot(a, '43-finished');
  await t.getByText('Finishing workbooks').waitFor();
  await shot(t, '44-results');
  await a.getByRole('link', { name: 'See my answers' }).click();
  await a.getByRole('heading', { name: 'Operating systems', exact: true }).waitFor();
  await a.getByText('virtual memory').first().waitFor();
  await shot(a, '45-past-lesson');
  await a.goto(BASE + '/dashboard/lessons');
  await a.getByText('Workbooks to finish').waitFor();
  await shot(a, '46-pupil-lessons');
  ok('the lesson ends with results, and the pupil can look back and finish the workbook');

  // On paper.
  const [lesson] = await sql(`select id from lessons.lessons where slug = 'j277-operating-systems'`);
  await t.goto(BASE + '/teacher/lessons/print/' + lesson.id);
  await t.locator('.ls-paper-task').nth(3).waitFor();
  assert.ok(!(await t.locator('.ls-paper').innerText()).includes('Data is moved to virtual memory'));
  await shot(t, '47-print-pupil');
  await button(t, 'Teacher copy with answers').click();
  await t.getByText('Data is moved to virtual memory').first().waitFor();
  await shot(t, '48-print-answers');
  ok('the workbook prints for pupils and, with answers, for the teacher');
  return classId;
};

// A Craft opened from a lesson, and its result coming back.
parts.craft = async () => {
  const classId = await classOf5();
  const [l] = await sql(`select id from lessons.lessons where slug = 'ks3-boolean-logic'`);
  const s = await rpc('teacher', 'lesson_live', 'start', { lesson: l.id, class_id: classId, replace: true });
  const blocks = await sql(`select id, title from lessons.session_blocks where session_id = '${s.id}' order by position`);
  await rpc('teacher', 'lesson_live', 'go', { id: s.id, block: blocks.find((x) => x.title === 'Demonstration: build it together').id });
  const p = await person('p1');
  await p.goto(BASE + '/lesson/' + s.id);
  await p.getByText('Smart streetlight').first().waitFor();
  await p.waitForTimeout(1500);
  await shot(p, '50-streetlight');
  const canvas = await p.locator('.ls-lab .lc-editor svg').last().boundingBox();
  assert.ok(canvas.width > 450, 'the circuit canvas is wide enough to build in');
  await rpc('teacher', 'lesson_live', 'go', { id: s.id, block: blocks.find((x) => x.title === 'Independent challenge').id });
  await p.getByRole('heading', { name: 'Independent challenge' }).waitFor();
  const nav = p.getByRole('navigation', { name: 'Questions' });
  await nav.getByRole('button', { name: /Question 2/ }).click();
  const [craft] = await Promise.all([p.context().waitForEvent('page'), p.getByRole('link', { name: 'Open LogicCraft' }).click()]);
  await craft.getByRole('heading').first().waitFor();
  await craft.waitForTimeout(1200);
  await shot(craft, '51-craft');
  assert.match(craft.url(), /systemscraft\/logic\/door/);
  // A real check of an unfinished circuit is recorded by LogicCraft and comes back as "keep trying".
  await craft.getByRole('button', { name: 'Check my work' }).click();
  await craft.waitForTimeout(600);
  await p.bringToFront();
  await p.evaluate(() => window.dispatchEvent(new Event('focus')));
  await p.locator('.ls-craft .hw-tag.off').waitFor();
  // Then a pass, written where LogicCraft has just saved.
  await craft.evaluate(() => {
    const name = Object.keys(localStorage).find((k) => k.endsWith('itcraft.labs.progress.v1'));
    const all = JSON.parse(localStorage.getItem(name));
    localStorage.setItem(name, JSON.stringify({ ...all, 'logic.door': { ...all['logic.door'], passed: true, best: 4, max: 4 } }));
  });
  await craft.close();
  await p.bringToFront();
  await p.evaluate(() => window.dispatchEvent(new Event('focus')));
  await p.waitForTimeout(800);
  await shot(p, '52-craft-result');
  await p.locator('.ls-craft .hw-tag.on').waitFor();
  ok('LogicCraft opens from the lesson and its result comes back');
  await rpc('teacher', 'lesson_live', 'end', { id: s.id });
};

// Planning, the curriculum library, class progress and the two dashboards.
parts.planner = async () => {
  const classId = await classOf5();
  const other = await rpc('teacher', 'homework', 'save_class', { name: '9C Computing', qualification: 'ocr-j277' });
  void other;
  const t = await person('teacher');
  await t.goto(BASE + '/teacher/planner');
  await button(t, 'New half-term').first().click();
  const d = t.getByRole('dialog');
  await d.getByLabel('Class').selectOption({ label: '9B Computing' });
  await d.getByLabel('Name').fill('Spring 1');
  // Last week, so that something is late.
  const monday = new Date(); monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7) - 7);
  await d.getByLabel('First week starts').fill(monday.toISOString().slice(0, 10));
  await d.getByLabel('Wed').selectOption('1');
  await shot(t, '60-plan-form');
  await button(d, 'Make the plan').click();
  await t.locator('.ls-weeks > li').nth(5).waitFor();
  const week = (n) => t.locator('.ls-weeks > li').nth(n - 1);
  const add = async (n, kind, title, lesson) => {
    await week(n).getByRole('button', { name: /^Add/ }).click();
    if (kind !== 'Lesson') await button(d, kind, true).click();
    if (lesson) await d.getByLabel('Lesson to teach').selectOption({ label: lesson });
    else await d.getByRole('textbox', { name: 'Title' }).fill(title);
    await button(d, 'Add to the plan').click();
    await d.waitFor({ state: 'hidden' });
  };
  await add(1, 'Lesson', '', 'Operating systems');
  await add(1, 'Lesson', 'Utility software');
  await add(2, 'Homework', 'Operating systems questions');
  await add(6, 'Assessment', 'End of unit test');
  await t.getByText('· Saved').waitFor();
  await week(1).locator('ul li', { hasText: 'Utility software' }).dragTo(week(3));
  await week(3).getByText('Utility software').waitFor();
  await t.getByText('· Saved').waitFor();
  await shot(t, '61-planner');
  await button(t, 'Carry forward to this week').click();
  await week(2).locator('ul').getByText('Operating systems', { exact: true }).waitFor();
  await t.getByText('· Saved').waitFor();
  await t.reload();
  await week(2).locator('ul').getByText('Operating systems', { exact: true }).waitFor();
  await week(3).getByText('Utility software').waitFor();
  await week(3).getByRole('button', { name: 'Utility software: mark as taught' }).click();
  await t.getByText('· Saved').waitFor();
  await button(t, 'Copy to a class').click();
  await button(d, 'Copy the plan').click();
  await t.getByRole('heading', { name: '9C Computing: Spring 1' }).waitFor();
  assert.equal(await t.locator('.ls-weeks ul li.done').count(), 0);
  await t.getByText('Curriculum coverage').click();
  await shot(t, '62-copied-plan');
  ok('plan a half-term: add, drag, carry forward, mark taught, copy to another class with its own progress');
  const phone = await person('teacher', { width: 420, height: 860 });
  await phone.goto(BASE + '/teacher/planner');
  await phone.locator('.ls-weeks > li').first().waitFor();
  await fits(phone, 'planner on a phone');
  await shot(phone, '63-planner-phone');

  // Something for today, so the dashboard can start it.
  const plans = await rpc('teacher', 'lessons', 'plans', { class_id: classId });
  const today = new Date();
  const day = ((today.getDay() + 6) % 7) + 1;
  const [l] = await sql(`select id from lessons.lessons where slug = 'ks3-introduction-to-sql'`);
  const start = new Date(today); start.setDate(start.getDate() - day + 1);
  await rpc('teacher', 'lessons', 'save_plan', { id: plans[0].id, title: 'Spring 1', start_date: start.toISOString().slice(0, 10), weeks: 6, days: [day], items: [{ id: crypto.randomUUID(), week: 1, kind: 'lesson', lesson_id: l.id, title: 'Introduction to SQL', unit: 'ks3-computing', specs: ['KS3.5'] }] });
  await t.goto(BASE + '/teacher/dashboard');
  await t.getByRole('heading', { name: 'Today’s lessons' }).waitFor();
  await t.waitForTimeout(800);
  await shot(t, '64-teacher-dashboard');
  await t.locator('section[aria-label=Today]').getByRole('button', { name: 'Start lesson' }).click();
  await t.waitForURL(/lessons\/live\//);
  const live = t.url().split('/').pop();
  const p = await person('p2');
  await p.goto(BASE + '/dashboard');
  await p.getByRole('link', { name: 'Join live lesson' }).waitFor();
  await shot(p, '65-pupil-dashboard');
  await rpc('teacher', 'lesson_live', 'end', { id: live });
  const [item] = await sql(`select status from lessons.plan_items where title = 'Introduction to SQL'`);
  assert.equal(item.status, 'done');
  ok('today’s lesson starts from the dashboard and is marked as taught in the plan');

  await t.goto(BASE + '/teacher/lessons/class/' + classId);
  await t.getByRole('heading', { name: 'Curriculum coverage' }).waitFor();
  await shot(t, '66-class-progress');

  await t.goto(BASE + '/teacher/curriculum');
  await t.getByRole('heading', { name: 'Curriculum library' }).waitFor();
  await t.locator('.ls-topic summary', { hasText: '1.5 ' }).click();
  await t.getByText('Memory management and multitasking').waitFor();
  await shot(t, '67-curriculum');
  await t.getByRole('link', { name: /1\.5\.1/ }).click();
  await t.getByText('For teachers').waitFor();
  await shot(t, '68-topic-teacher');
  await p.goto(BASE + '/dashboard/curriculum/ks3-computing/KS3.2');
  await p.getByRole('heading', { name: 'A smart streetlight' }).waitFor();
  assert.equal(await p.getByText('For teachers').count(), 0);
  await button(p, 'Test yourself').click();
  await button(p, /Show the meaning/).first().click();
  await button(p, 'Try some questions').click();
  await p.locator('.ls-practice .ls-task').waitFor();
  await shot(p, '69-topic-pupil');
  const v = await person('', { width: 420, height: 860 });
  await v.goto(BASE + '/curriculum/j277-p1/1.5.1');
  await v.getByRole('heading', { name: 'When RAM is full' }).waitFor();
  await fits(v, 'topic on a phone');
  await shot(v, '70-topic-phone');
  ok('the curriculum library works for teachers, pupils and visitors, with teacher guidance kept private');
};

// Dark mode, a page colour and phones, on every new screen.
parts.looks = async () => {
  const classId = await classOf5();
  const [l] = await sql(`select id from lessons.lessons where slug = 'j277-operating-systems'`);
  const mine = await rpc('teacher', 'lessons', 'duplicate', { id: l.id, kind: 'lesson', title: 'Operating systems' });
  const s = await rpc('teacher', 'lesson_live', 'start', { lesson: l.id, class_id: classId, replace: true });
  const pages = [
    ['teacher', '/teacher', 'dash'], ['teacher', '/teacher/do-now', 'donow'], ['teacher', '/teacher/lessons', 'lessons'],
    ['teacher', '/teacher/lessons/edit/' + mine.id, 'builder'], ['teacher', '/teacher/planner', 'planner'],
    ['teacher', '/teacher/lessons/class/' + classId, 'class'], ['teacher', '/teacher/curriculum/j277-p1/1.5.1', 'topic'],
    ['teacher', '/teacher/lessons/live/' + s.id, 'live'], ['teacher', '/teacher/lessons/project/' + s.id, 'board'],
    ['p1', '/dashboard', 'pupil'], ['p1', '/lesson/' + s.id, 'lesson'],
  ];
  for (const [look, size, theme, tint] of [['dark', { width: 1360, height: 900 }, 'dark', ''], ['phone', { width: 375, height: 800 }, 'light', 'blue']]) {
    const people = { teacher: await person('teacher', size), p1: await person('p1', size) };
    for (const p of Object.values(people)) {
      if (tint) await p.context().addInitScript((c) => location.protocol === 'about:' || localStorage.setItem('itcraft.tint', c), tint);
      if (theme !== 'dark') continue;
      await p.goto(BASE + (p === people.p1 ? '/dashboard' : '/teacher'));
      await p.locator('.theme-toggle').first().click();
    }
    const wide = [];
    for (const [who, path, name] of pages) {
      const p = people[who];
      await p.goto(BASE + path);
      await p.waitForLoadState('networkidle').catch(() => {});
      await p.waitForTimeout(900);
      await shot(p, `8-${look}-${name}`);
      if (theme === 'dark') assert.ok(await p.evaluate(() => { const c = getComputedStyle([...document.querySelectorAll('main, .platform, .ls-app')].at(-1)).color.match(/[\d.]+/g); return Number(c[0]) > 150; }), name + ' is not dark');
      const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (over > 1) wide.push(`${name} by ${over}px`);
      // Text that is close in lightness to what is behind it.
      const faint = await p.evaluate(() => {
        const rgb = (c) => { const m = c.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0, 0]; return c.startsWith('color(') ? [m[0] * 255, m[1] * 255, m[2] * 255, m[3] ?? 1] : [m[0], m[1], m[2], m[3] ?? 1]; };
        const lum = ([r, g, b]) => [r, g, b].map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0);
        const out = [];
        for (const e of document.querySelectorAll('main *')) {
          if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || !e.getClientRects().length || e.closest('svg, :disabled, .sr-only, [aria-disabled=true], .ls-paper')) continue;
          let b = e, bg = null;
          while (b && !bg) { const st = getComputedStyle(b); if (st.backgroundImage !== 'none') break; const c = rgb(st.backgroundColor); if (c[3] > 0.9) bg = c; b = b.parentElement; }
          if (!bg) continue;
          const [x, y] = [lum(rgb(getComputedStyle(e).color)), lum(bg)].sort((a, c) => c - a);
          const r = (x + 0.05) / (y + 0.05);
          if (r < 4.4) out.push(`${e.className || e.tagName} "${e.textContent.trim().slice(0, 30)}" ${r.toFixed(1)}`);
        }
        return [...new Set(out)].slice(0, 6);
      });
      if (faint.length) console.log(`${look} ${name}: faint`, faint);
    }
    assert.deepEqual(wide, [], look);
    ok(`${look}: every new screen fits`);
  }
  await rpc('teacher', 'lesson_live', 'end', { id: s.id });
};

if (require.main === module)
  (async () => {
    browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
    try {
      for (const name of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(parts)) await parts[name]();
      assert.deepEqual([...new Set(errors)], []);
      ok('No page errors');
    } catch (e) {
      console.log(e.message, [...new Set(errors)].slice(0, 8));
      if (SHOTS) for (const c of browser.contexts()) for (const [i, p] of c.pages().entries()) await p.screenshot({ path: `${SHOTS}/fail-${browser.contexts().indexOf(c)}-${i}.png` }).catch(() => {});
      process.exitCode = 1;
    }
    await browser.close();
  })();
