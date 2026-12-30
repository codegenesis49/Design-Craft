// An assessment a teacher has set, as the student meets it: the ExamPrep paper,
// saving, leaving, coming back, a lost connection, time running out, handing
// in, marks, practice, and what the teacher sees. Real database functions.
//   node scripts/review/question-bank-server.mjs 54399 &
//   VITE_SUPABASE_URL=http://localhost:54399 VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_x npx vite --port 4260 &
//   CHROME=... SHOTS=dir node scripts/review/assessment-paper.cjs
const { chromium } = require(process.env.PW ?? 'playwright-core');
const assert = require('node:assert/strict');
const BASE = process.env.BASE ?? 'http://localhost:4260/#';
const API = process.env.API ?? 'http://localhost:54399';
const SHOTS = process.env.SHOTS;
const LAPTOP = { width: 1366, height: 768 }, PHONE = { width: 390, height: 844 };
const errors = [];
const ok = (s) => console.log('✓ ' + s);
let browser, last, klass;

const sql = async (q) => { const out = await (await fetch(API + '/sql', { method: 'POST', body: q })).json(); if (out?.message) throw new Error(out.message); return out; };
async function rpc(role, fn, action, payload = {}) {
  const r = await fetch(`${API}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { authorization: 'Bearer ' + role }, body: JSON.stringify({ action, payload }) });
  const out = await r.json();
  if (!r.ok) throw new Error(`${action}: ${out.message}`);
  return out;
}
async function person(role, viewport = LAPTOP) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: viewport === PHONE, isMobile: viewport === PHONE });
  const session = await (await fetch(API + '/session?as=' + role)).text();
  await ctx.addInitScript(([k, v]) => location.protocol === 'about:' || localStorage.getItem(k) || localStorage.setItem(k, v), ['sb-localhost-auth-token', session]);
  const p = await ctx.newPage();
  p.setDefaultTimeout(10000);
  p.on('pageerror', (e) => errors.push(`${role}: ${e.message}`));
  p.on('console', (m) => m.type() === 'error' && !/websocket|ERR_FAILED|Failed to load/i.test(m.text()) && errors.push(`${role}: ${m.text().slice(0, 300)}`));
  p.on('dialog', (d) => d.accept());
  last = p;
  return p;
}
const shot = async (p, name) => { if (SHOTS) { await p.waitForTimeout(400); await p.screenshot({ path: `${SHOTS}/${name}.png` }); } };
const button = (p, name, exact) => p.getByRole('button', { name, exact });
const saved = (p, words = 'Saved, not handed in') => p.locator('.ep-player-foot .ep-saved', { hasText: words }).waitFor();
const label = (n) => new RegExp(`^Question ${n.replace(/[()]/g, '\\$&')},`);
/** Opens a question from the navigator, which is a drawer on a phone. */
async function question(p, n) {
  await p.locator('.ep-player').waitFor();
  if (await p.locator('#ep-navigator').isHidden()) await button(p, 'Questions', true).click();
  await p.locator('#ep-navigator').getByRole('button', { name: label(n) }).click();
  await p.locator('.ep-q-line .ep-q-number', { hasText: n }).first().waitFor();
}
const bank = (id) => ({ kind: 'bank', question: id });
async function assign(title, delivery, a, b = [], plus = {}) {
  const list = [{ type: 'workbook', title: 'Section A: Section A', minutes: 20, content: {}, notes: {}, settings: {}, tasks: a.map(bank) }];
  if (b.length) list.push({ type: 'workbook', title: 'Section B: Section B', minutes: 20, instructions: 'Use the StudentWell scenario.', content: {}, notes: {}, settings: {}, tasks: b.map(bank) });
  const l = await rpc('teacher', 'lessons', 'save', { title, kind: 'assessment', assess: 'custom', unit: 'j836-r050', specs: [], delivery: { mode: 'set', ...delivery }, list });
  const s = await rpc('teacher', 'lesson_live', 'assign', { lesson: l.id, delivery: l.delivery, assess: 'custom', classes: [{ class_id: klass.id, due: new Date(Date.now() + 5 * 864e5).toISOString() }], ...plus });
  return s.ids[0];
}
const answersOf = (session, role) => sql(`select i.body ->> 'id' as q, a.status, a.response, a.auto_marks, a.auto_in from lessons.answers a join lessons.items i on i.id = a.item_id where a.session_id = '${session}' and a.user_id = (select id from auth.users where email like '${role}%' limit 1)`);
const state = (role, id) => rpc(role, 'lesson_live', 'state', { id });
const items = (s) => s.workbooks.flatMap((b) => b.items);
const noOverflow = async (p, where) => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'the page is wider than the screen: ' + where);

async function run() {
  klass = await rpc('teacher', 'homework', 'save_class', { name: 'Paper ' + (Date.now() % 100000), qualification: 'ocr-j836' });
  for (const p of ['p1', 'p2', 'p3', 'p4', 'p5']) await rpc(p, 'homework', 'join_class', { code: klass.code });
  await sql(`update qbank.questions set prompt = E'StudentWell is a company that helps secondary schools to look after their students. It wants to find out how Year 11 students feel about their workload.\\n\\nIdentify two primary data collection methods that StudentWell could use.' where id = 'gep1-10b'`);
  const A = ['gep1-1a', 'gep1-1b', 'gep1-2', 'gep1-9'], B = ['gep1-10a', 'gep1-10b', 'gep1-10c'];

  // ---- a new attempt, marks after the whole assessment is submitted
  const id = await assign('R050 Guided Practice 1', { feedback: 'on_finish' }, A, B);
  const a = await person('p1');
  await a.goto(`${BASE}/dashboard`);
  await a.getByRole('link', { name: 'Start R050 Guided Practice 1' }).click();
  await a.locator('.ep-player').waitFor();
  assert.deepEqual(await a.locator('.ep-nav-section').allInnerTexts(), ['Section A', 'Section B']);
  assert.deepEqual(await a.locator('.ep-nav-q').allInnerTexts(), ['1(a)', '1(b)', '2', '3', '4(a)', '4(b)', '4(c)']);
  assert.equal(await a.locator('.ep-scenario').count(), 1);
  for (const t of ['Save and exit', 'Next', 'Flag', 'Read aloud', 'Read the scenario aloud']) assert.equal(await button(a, t, true).count(), 1, t);
  assert.equal(await a.getByRole('button', { name: /print|export|download/i }).count(), 0, 'students cannot print or export the questions');
  await shot(a, '01-laptop-first-question');
  ok('a new attempt opens as the ExamPrep paper, with sections, parts, marks and one scenario');

  // ---- figures
  const names = ['Figure A', 'Figure B', 'Figure C', 'Figure D'];
  for (const n of names) assert.equal(await button(a, `Enlarge ${n}`).count(), 1, n);
  for (const [p, size] of [[a, 'laptop'], [await person('p2', PHONE), 'phone']]) {
    if (size === 'phone') { await p.goto(`${BASE}/lesson/${id}`); await p.locator('.ep-player').waitFor(); await noOverflow(p, 'phone question'); await shot(p, '02-phone-first-question'); }
    // The smallest words in the mind map and the flowchart, as drawn on this screen.
    for (const n of ['Figure C', 'Figure D']) {
      const px = await p.locator('figure', { hasText: n }).last().locator('svg').first().evaluate((s) => Math.min(...[...s.querySelectorAll('text')].map((t) => parseFloat(getComputedStyle(t).fontSize) * (s.getBoundingClientRect().width / s.viewBox.baseVal.width))));
      assert.ok(px >= (size === 'phone' ? 8.5 : 14), `${n} on a ${size}: ${px}px`);
    }
    for (const n of names) {
      await button(p, `Enlarge ${n}`).click();
      const v = p.getByRole('dialog', { name: n + ', enlarged' });
      const art = v.locator('.ep-view-art > *');
      const at = await art.evaluate((e) => { const r = e.getBoundingClientRect(), b = e.viewBox?.baseVal; return { r: r.width / r.height, own: b ? b.width / b.height : e.naturalWidth / e.naturalHeight }; });
      assert.ok(Math.abs(at.r - at.own) < 0.02, `${n} keeps its proportions`);
      if (n === 'Figure D') await shot(p, `03-${size}-figure-d-enlarged`);
      const before = (await art.boundingBox()).width;
      for (let i = 0; i < 3; i++) await button(v, 'Zoom in').click();
      assert.ok((await art.boundingBox()).width > before * 2, n + ' zooms');
      const stage = v.locator('.ep-view-stage');
      const from = await stage.evaluate((s) => s.scrollLeft + s.scrollTop), box = await stage.boundingBox();
      await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await p.mouse.down(); await p.mouse.move(box.x + box.width / 2 - 60, box.y + box.height / 2 - 60, { steps: 4 }); await p.mouse.up();
      assert.ok(await stage.evaluate((s) => s.scrollLeft + s.scrollTop) > from + 40, n + ' pans');
      if (n === 'Figure C') await p.keyboard.press('Escape'); else await button(v, 'Close').click();
      await v.waitFor({ state: 'detached' });
      assert.ok(await button(p, `Enlarge ${n}`).evaluate((b) => b === document.activeElement), 'focus goes back to the button');
    }
    await p.locator('figure', { hasText: 'Figure C' }).last().scrollIntoViewIfNeeded();
    await shot(p, `04-${size}-figures-c-d`);
  }
  ok('Figures A to D: each enlarges, zooms, pans and closes at its own proportions, on a laptop and a phone');

  // ---- context kept apart from the question
  await question(a, '4(b)');
  assert.equal(await a.locator('.ep-scenario strong').innerText(), 'StudentWell');
  assert.match(await a.locator('.ep-q-fact').innerText(), /^StudentWell is a company/);
  assert.match(await a.locator('.ep-q-ask').innerText(), /Identify two primary data collection methods that StudentWell could use\.$/);
  await a.locator('.ep-scenario-head').click();
  await question(a, '4(c)');
  assert.equal(await a.locator('.ep-scenario-head').getAttribute('aria-expanded'), 'false', 'a folded scenario stays folded for the next part');
  await a.locator('.ep-scenario-head').click();
  ok('the scenario is one panel, extra facts are normal text and the question is bold');

  // ---- partial answers save, and nothing gives the answer away
  await question(a, '2');
  await a.locator('.ep-question').getByRole('radio').first().click();
  await saved(a);
  await question(a, '4(b)');
  await a.locator('.ep-question input').first().fill('Interviews');
  await button(a, 'Flag', true).click();
  await saved(a);
  await shot(a, '05-laptop-saved-and-flagged');
  let rows = await answersOf(id, 'p1');
  assert.equal(rows.length, 2);
  assert.ok(rows.every((r) => r.status === 'draft'));
  assert.deepEqual(rows.find((r) => r.q === 'gep1-10b').response.value.answers.filter(Boolean), ['Interviews']);
  const hidden = JSON.stringify(await state('p1', id));
for (const k of ['answer', 'accepted', 'model', 'points', 'why', 'misconceptions']) assert.ok(!new RegExp(`"${k}":(?!\\[\\]|""|null)`).test(hidden), k + ' reached the student early');
  // Handing in one answer early, past the page, still shows nothing.
  const first = items(await state('p3', id))[2];
  await rpc('p3', 'lesson_live', 'submit', { id, item: first.id, attempt: 1, response: { value: 0 } });
  assert.ok(!items(await state('p3', id)).some((i) => i.shown || i.answers.some((x) => x.marks != null)));
  ok('a half-finished answer is saved, and no answer or mark scheme is sent before the paper is submitted');

  // ---- save and exit, resume, another device, refresh
  await button(a, 'Save and exit').click();
  await a.getByRole('heading', { name: 'All saved' }).waitFor();
  await shot(a, '06-save-and-exit');
  await button(a, 'Go to my dashboard').click();
  await a.getByRole('link', { name: 'Resume assessment R050 Guided Practice 1' }).waitFor();
  await shot(a, '07-dashboard-resume');
  const phone = await person('p1', PHONE);
  await phone.goto(`${BASE}/dashboard`);
  await phone.getByRole('link', { name: 'Resume assessment R050 Guided Practice 1' }).click();
  const back = async (p) => {
    await p.locator('.ep-q-line .ep-q-number', { hasText: '4(b)' }).waitFor();
    assert.equal(await p.locator('.ep-question input').first().inputValue(), 'Interviews');
    assert.equal(await button(p, 'Flagged', true).count(), 1);
  };
  await back(phone);
  await noOverflow(phone, 'phone, section B');
  for (const w of await phone.locator('.ep-facts dd').evaluateAll((l) => l.map((e) => e.getBoundingClientRect().right))) assert.ok(w <= 390, 'the scenario facts fit a phone');
  await shot(phone, '08-phone-resumed');
  await phone.reload();
  await back(phone);
  await question(phone, '3');
  await phone.reload();
  await phone.locator('.ep-q-line .ep-q-number', { hasText: '3' }).waitFor();
  assert.equal(Number((await sql(`select count(*) from lessons.answers where session_id = '${id}' and user_id = (select user_id from lessons.answers a join lessons.items i on i.id = a.item_id where a.session_id = '${id}' and i.body ->> 'id' = 'gep1-10b' limit 1)`))[0].count), 2);
  ok('Save and exit confirms the save; the dashboard offers Resume; another device and a refresh return to the same question, answer and flag');

  // ---- a save that fails
  await phone.locator('.ep-question input').first().fill('Worm');
  await phone.context().route('**/rest/v1/rpc/lesson_live', (r) => /"(save|submit)"/.test(r.request().postData() ?? '') ? r.abort() : r.continue());
  await phone.locator('.ep-question input').first().fill('Trojan');
  await phone.getByText('Your last change is not saved yet').waitFor();
  assert.equal(await phone.locator('.ep-saved').innerText(), 'Not saved');
  await shot(phone, '09-phone-not-saved');
  await button(phone, 'Save and exit').click();
  await phone.getByRole('heading', { name: 'Your answers are not saved yet' }).waitFor();
  await shot(phone, '10-phone-save-failed');
  await phone.context().unroute('**/rest/v1/rpc/lesson_live');
  await phone.getByRole('dialog').getByRole('button', { name: 'Try again' }).click();
  await phone.getByRole('heading', { name: 'All saved' }).waitFor();
  assert.equal((await answersOf(id, 'p1')).find((r) => r.q === 'gep1-9').response.value.answers[0], 'Trojan');
  await button(phone, 'Keep working').click();
  ok('a failed save says so, keeps the answer, does not leave, and Try again saves it');

  // ---- submit the whole assessment
  await a.goto(`${BASE}/lesson/${id}`);
  await a.locator('.ep-player').waitFor();
  await button(a, 'Review and hand in').first().click();
  const ask = a.getByRole('dialog', { name: 'Submit your assessment?' });
  assert.match(await ask.innerText(), /4 not answered: 1\(a\), 1\(b\), 4\(a\), 4\(c\)/);
  assert.match(await ask.innerText(), /Flagged: 4\(b\)/);
  await shot(a, '11-submit-dialog');
  await button(ask, 'Submit assessment').click();
  await a.getByText('All handed in. Well done.').waitFor();
  await a.locator('.ep-end-score').waitFor();
  assert.equal(await a.locator('.ep-end-list li').count(), 7);
  await shot(a, '12-results');
  rows = await answersOf(id, 'p1');
  assert.equal(rows.length, 7);
  assert.ok(rows.every((r) => r.status === 'submitted'));
  const late = items(await state('p1', id))[3];
  await assert.rejects(rpc('p1', 'lesson_live', 'save', { id, item: late.id, attempt: 1, response: { value: { answers: ['Virus'] } } }), /cannot change/);
  ok('submitting lists what is blank or flagged, then marks appear and nothing can change');

  // ---- practice only
  await button(a, 'Try similar questions').click();
  await a.locator('.ep-player-title strong', { hasText: 'Practice' }).waitFor();
  await a.locator('.ep-q-prompt').waitFor();
  await shot(a, '13-similar-practice');
  await button(a, 'Back to my results').click();
  await button(a, 'Retry the ones I missed').click();
  await a.locator('.ep-q-line').waitFor();
  assert.equal(await button(a, 'Check answer', true).count(), 1);
  await button(a, 'Back to my results').click();
  assert.deepEqual(await answersOf(id, 'p1'), rows, 'practice never changes what was handed in');
  ok('similar questions and a retry of the missed ones are offered, and neither changes the marks');

  // ---- what the teacher sees
  const t = await person('teacher');
  await t.goto(`${BASE}/teacher/lessons/live/${id}`);
  await t.waitForTimeout(2500);
  await shot(t, '14-teacher-results');
  const board = await rpc('teacher', 'lesson_live', 'live', { id });
  assert.equal(board.answers.filter((x) => x.status === 'submitted').length, 8);
  await t.waitForTimeout(500);
  const marked = (await answersOf(id, 'p1')).filter((r) => r.auto_marks != null).length;
  console.log(`  the teacher's page recorded ${marked} of 7 marks`);
  ok('the teacher has every answer that was handed in');

  // ---- marks straight away: one clear result for each kind of answer
  const now = await assign('Check as you go', { feedback: 'on_submit' }, ['gep1-2', 'gep1-9', 'gep1-10c']);
  const key = (await sql(`select content -> 'options' as options, answer from qbank.questions where id = 'gep1-2'`))[0];
  const c = await person('p4');
  await c.goto(`${BASE}/lesson/${now}`);
  await c.locator('.ep-question').getByRole('radio', { name: new RegExp(key.options[key.answer.answer]) }).click();
  await button(c, 'Check answer').click();
  await c.locator('.ep-mark-line', { hasText: 'Correct · 1/1' }).waitFor();
  assert.equal(await c.locator('.ep-mark details[open]').count(), 0);
  await shot(c, '15-correct');
  await button(c, 'Next').click();
  await c.locator('.ep-question input').first().fill('A thing that gets in');
  await button(c, 'Check answer').click();
  await c.locator('.ep-mark-line', { hasText: 'Review your answer' }).waitFor();
  assert.equal(await c.locator('.ep-mark').getByText('A thing that gets in').count(), 0, 'the answer is not repeated');
  assert.equal(await c.locator('.ep-mark input, .ep-mark button').count(), 0, 'no self-marking without permission');
  await shot(c, '16-review-your-answer');
  await button(c, 'Next').click();
  await c.locator('.ep-question textarea').first().fill('It reaches many students quickly, so StudentWell can collect a lot of data.');
  await button(c, 'Check answer').click();
  await c.locator('.ep-mark-line', { hasText: 'Waiting for a mark' }).waitFor();
  assert.equal(await c.locator('.ep-mark details', { hasText: 'Model answer' }).getAttribute('open'), null);
  await shot(c, '17-written');
  ok('Correct · 1/1, Review your answer, and a written answer waiting for the teacher');

  // ---- time runs out
  const timed = await assign('Timed paper', { feedback: 'on_finish', time_limit: 30, resubmit: false }, ['gep1-2', 'gep1-9', 'gep1-10c']);
  const d = await person('p5');
  await d.goto(`${BASE}/lesson/${timed}`);
  await d.getByText(/30 minutes/).first().waitFor();
  await button(d, 'Start', true).click();
  await button(d, 'Show timer').waitFor();
  assert.equal(await d.getByRole('timer').count(), 0, 'no clock until the student asks for it');
  await shot(d, '18-timer-off');
  await button(d, 'Show timer').click();
  await d.getByRole('timer').waitFor();
  const began = async () => (await sql(`select count(*), min(started_at) as at from lessons.tries where session_id = '${timed}'`))[0];
  const start = await began();
  await d.reload();
  await d.getByRole('timer').waitFor();
  await rpc('p5', 'lesson_live', 'begin', { id: timed });
  assert.deepEqual(await began(), start, 'opening it again neither restarts the clock nor makes a second attempt');
  await shot(d, '18-timer');
  // Closed for ten minutes: the answer comes back and the limit has kept running.
  await d.locator('.ep-question').getByRole('radio').nth(1).click();
  await saved(d);
  await d.goto('about:blank');
  await sql(`update lessons.tries set started_at = started_at - interval '10 minutes' where session_id = '${timed}' returning n`);
  await d.goto(`${BASE}/lesson/${timed}`);
  assert.match(await d.getByRole('timer').innerText(), /^19:/, 'the limit ran on while the page was closed');
  await question(d, '1');
  assert.equal(await d.locator('.ep-question [role=radio][aria-checked=true]').count(), 1, 'the answer is still there');
  await button(d, 'Hide timer').click();
  await sql(`update lessons.tries set started_at = now() - interval '30 minutes' + interval '9 seconds' where session_id = '${timed}' returning n`);
  await d.reload();
  await button(d, 'Last minute').waitFor(); // hidden, but the end does not come as a surprise
  await question(d, '3');
  await d.locator('.ep-question textarea').first().fill('It is quick');
  await d.getByText('Your time is up. Everything you wrote has been handed in.').waitFor({ timeout: 15000 });
  await d.waitForTimeout(2500);
  const end = (await answersOf(timed, 'p5')).find((r) => r.q === 'gep1-10c');
  assert.equal(end.status, 'submitted'); assert.match(JSON.stringify(end.response), /It is quick/);
  await shot(d, '19-time-up');
  ok('the clock is the server’s; when it ends, the answer being typed is handed in');

  // ---- a second attempt, where the teacher allows two
  const twice = await assign('Two attempts', { feedback: 'on_submit', attempts: 2, time_limit: 30 }, ['gep1-2']);
  const f = await person('p4');
  await f.goto(`${BASE}/lesson/${twice}`);
  await button(f, 'Start', true).click();
  await f.locator('.ep-question').getByRole('radio').first().click();
  await saved(f);
  await button(f, 'Review and hand in').first().click();
  await button(f.getByRole('dialog'), 'Hand in', true).click();
  await sql(`update lessons.tries set started_at = now() - interval '20 minutes' where session_id = '${twice}' returning n`);
  await button(f, 'Try again').click();
  await button(f, 'Show timer').click();
  assert.match(await f.getByRole('timer').innerText(), /^(30:00|29:)/, 'a second attempt has its own full time');
  assert.equal(await f.locator('.ep-question [role=radio][aria-checked=true]').count(), 0, 'and starts empty');
  assert.equal((await sql(`select count(*)::int n from lessons.past_tries where session_id = '${twice}' and answers::text like '%submitted%'`))[0].n, 1, 'the first attempt is kept');
  ok('a second attempt starts empty with its own full time, and the teacher keeps the first');

  // ---- marks only when the teacher releases them, and answers that may change
  const held = await assign('Held marks', { feedback: 'teacher' }, ['gep1-2', 'gep1-9']);
  const e = await person('p2');
  await e.goto(`${BASE}/lesson/${held}`);
  await e.locator('.ep-question').getByRole('radio').first().click();
  await saved(e);
  await button(e, 'Review and hand in').first().click();
  await button(e.getByRole('dialog'), 'Hand in', true).click();
  await e.getByText('1 of 2 handed in').waitFor();
  assert.equal(await e.locator('.ep-end-score, .ep-end-practice').count(), 0);
  await e.locator('.ep-end-list button').first().click();
  await saved(e, 'Handed in');
  await button(e, 'Change my answer').click();
  await e.locator('.ep-question').getByRole('radio').nth(1).click();
  await saved(e);
  ok('with marks held back, handing in shows no marks, and an answer can still be changed where the teacher allows it');

  await a.context().newPage().then((p) => p.close());
  assert.deepEqual(errors, []);
  ok('no errors in the browser');
}

(async () => {
  browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome' });
  try { await run(); } catch (e) { console.error(e); console.error(errors); await last?.screenshot({ path: (SHOTS ?? '/tmp') + '/failed.png' }).catch(() => undefined); process.exitCode = 1; }
  await browser.close();
})();
