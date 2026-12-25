// Browser check of Do Now, lessons, workbooks and planning, against the real
// database functions.
//   node scripts/review/question-bank-server.mjs 54399 &
//   VITE_SUPABASE_URL=http://localhost:54399 VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_x npx vite --port 4260 &
//   CHROME=... SHOTS=dir node scripts/review/lessons.cjs [part ...]
// Parts: donow, builder, live, planner. Start the test API again before each run.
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
