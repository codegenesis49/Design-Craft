// Browser check of Do Now, lessons, workbooks and planning, against the real
// database functions.
//   node scripts/review/question-bank-server.mjs 54399 &
//   VITE_SUPABASE_URL=http://localhost:54399 VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_x npx vite --port 4260 &
//   CHROME=... SHOTS=dir node scripts/review/lessons.cjs [part ...]
// Parts: donow, builder, tools, slides, live, craft, planner, looks, journey, teaching, making, workspace. Start the test API again before each run.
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
/** Library lessons show one step at a time: press Next until the target shows. */
const readTo = async (p, target) => {
  const next = p.locator('a, button').filter({ hasText: /^Next/ }).last();
  for (let i = 0; i < 10 && !(await target.count()); i++) { await next.click(); await p.waitForTimeout(300); }
  await target.waitFor();
};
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
    p.on('console', (m) => /Content Security Policy|Refused to/.test(m.text()) && errors.push(m.text().slice(0, 200)));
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
const own = (prompt, options, answer, why) => ({ kind: 'own', q: { kind: 'choice', prompt, marks: 1, unit: 'j277-p1', spec: '1.5.1', content: { options }, answer: { answer, why: why || 'No right answer.' } } });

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
// The slide editor: bring in a PowerPoint, change it, add activities, print it.
parts.builder = async () => {
  await classOf5();
  const t = await person('teacher', { width: 1366, height: 768 });
  const d = t.getByRole('dialog');
  await t.goto(BASE + '/teacher/lessons');
  await button(t, 'PowerPoint or PDF').click();
  await d.locator('input[type=file]').setInputFiles(FIX + '/deck.pptx');
  await d.getByText('4 of 4 chosen').waitFor();
  assert.match(await d.locator('.st-stats').innerText(), /4 slides/);
  assert.match(await d.locator('.st-stats').innerText(), /1 not supported/);
  await shot(t, '20-import');
  await button(t, /Make the lesson/).click();
  await t.locator('.se-stage').waitFor();
  assert.equal(await t.getByRole('textbox', { name: 'Lesson title' }).inputValue(), 'deck');
  await t.getByRole('textbox', { name: 'Lesson title' }).fill('Memory lesson');
  assert.equal(await t.locator('.st-thumb').count(), 4);
  const saved = () => t.locator('.st-title').getByText('Saved', { exact: true }).waitFor();
  const slide = (n) => t.locator('.st-thumb > button').nth(n - 1);
  await t.waitForTimeout(1500); await saved();
  const id = t.url().split('/').pop();
  const doc = async (n) => (await sql(`select content -> 'canvas' as c from lessons.blocks where lesson_id = '${id}' order by position`))[n - 1].c;
  const title = async () => (await doc(1)).o.find((o) => o.k === 'shape' && o.p?.some((p) => p.r.some((r) => r.t.trim())));

  // Words, place and size of something that came from PowerPoint.
  const was = await title();
  const stage = await t.locator('.se-stage .sv').boundingBox();
  const k = stage.width / 1280;
  const mid = (o) => [stage.x + (o.x + o.w / 2) * k, stage.y + (o.y + o.h / 2) * k];
  await t.mouse.dblclick(...mid(was));
  await t.keyboard.press('Control+a');
  await t.keyboard.type('Changed on the site');
  await t.keyboard.press('Escape');
  await t.waitForTimeout(1500); await saved();
  await t.mouse.move(...mid(was)); await t.mouse.down();
  await t.mouse.move(mid(was)[0] + 60, mid(was)[1] + 40, { steps: 6 }); await t.mouse.up();
  await t.waitForTimeout(1500); await saved();
  const moved = await title();
  assert.ok(moved.x > was.x + 20 && moved.y > was.y + 20, 'the box did not move');
  const corner = [stage.x + (moved.x + moved.w) * k, stage.y + (moved.y + moved.h) * k];
  await t.mouse.move(...corner); await t.mouse.down();
  await t.mouse.move(corner[0] - 90, corner[1] - 20, { steps: 6 }); await t.mouse.up();
  await t.waitForTimeout(1500); await saved();
  await shot(t, '21-editor');
  const after = await title();
  assert.ok(after.w < moved.w - 30, 'the box was not resized');
  await t.reload();
  await t.locator('.se-stage').getByText('Changed on the site').waitFor();
  assert.deepEqual((await title()).w, after.w);
  ok('PowerPoint text can be rewritten, moved and resized, and is the same after a refresh');

  // Order, copies, undo.
  const names = () => t.locator('.st-thumb > button').evaluateAll((l) => l.map((x) => x.getAttribute('aria-label').replace(/^Slide \d+: /, '')));
  const before = await names();
  await slide(1).focus(); await t.keyboard.press('Alt+ArrowDown');
  assert.deepEqual((await names()).slice(0, 2), [before[1], before[0]]);
  await slide(2).hover();
  const option = async (n, name) => { await slide(n).hover(); await button(t, `Options for slide ${n}`).click(); await t.locator('.st-pop').getByRole('button', { name, exact: true }).click(); };
  await option(1, 'Duplicate');
  assert.equal(await t.locator('.st-thumb').count(), 5);
  await option(2, 'Delete');
  await option(1, 'Delete');
  await button(t, 'Undo (Ctrl+Z)').click();
  assert.equal(await t.locator('.st-thumb').count(), 4);

  // Activities: a poll, flashcards and an exit ticket with a question.
  await slide(4).click();
  const own = async (name, question, options) => {
    await button(t, 'Add activity').click();
    await d.getByRole('button', { name: new RegExp('^' + name) }).click();
    // An activity can reuse the slide you are on, or start a new one.
    const fresh = d.getByRole('button', { name: /^Add a new slide after it/ }), choose = d.getByRole('button', { name: /^Choose or write questions/ });
    await fresh.or(button(d, 'Write one here')).or(choose).first().waitFor();
    if (await choose.count()) await choose.click();
    if (await fresh.count()) await fresh.click();
    await button(d, 'Write one here').click();
    const q = t.getByRole('dialog').last();
    await q.getByRole('textbox', { name: /^Question/ }).first().fill(question);
    for (const [i, v] of options.entries()) await q.getByRole('textbox', { name: `Answer ${i + 1}`, exact: true }).fill(v);
    await shot(t, '23-own-' + name.toLowerCase().replace(/ /g, '-'));
    await q.getByRole('button', { name: /^(Save|Add)/ }).last().click();
    await button(d, 'Done').click();
  };
  await own('Poll', 'How sure are you about RAM?', ['Very sure', 'Quite sure', 'Not sure']);
  await button(t, 'Add activity').click();
  await d.getByRole('button', { name: /^Flashcards/ }).click();
  await button(d, 'Write new cards').click();
  for (const [i, [f, b]] of [['RAM', 'Fast memory that is lost when the power goes'], ['ROM', 'Holds the start-up instructions']].entries()) {
    if (!(await t.getByLabel(`Front of card ${i + 1}`).count())) await button(t, 'Card', true).click();
    await t.getByLabel(`Front of card ${i + 1}`).fill(f);
    await t.getByLabel(`Back of card ${i + 1}`).fill(b);
  }
  await own('Plenary', 'Where does virtual memory live?', ['Secondary storage', 'The CPU', 'ROM']);
  assert.equal(await t.locator('.st-thumb').count(), 7);
  await t.waitForTimeout(1500); await saved();
  await shot(t, '25-builder');
  await button(t, 'Theme', true).click();
  await d.getByRole('button', { name: /Dark mode/ }).click();
  await button(d, /^Apply/).click();
  await t.waitForTimeout(400);
  await shot(t, '25-theme');
  await button(t, 'Undo (Ctrl+Z)').click();
  await t.waitForTimeout(1500); await saved();
  ok('slides can be moved, copied, removed and restored; a poll, flashcards and an exit ticket sit between them');

  // Another tab cannot overwrite this one.
  const tab = await t.context().newPage();
  await tab.goto(BASE + '/teacher/lessons/edit/' + id);
  await tab.getByRole('textbox', { name: 'Lesson title' }).fill('From the second tab');
  await tab.waitForTimeout(1500);
  await tab.locator('.st-title').getByText('Saved', { exact: true }).waitFor();
  await t.getByRole('textbox', { name: 'Lesson title' }).fill('From the first tab');
  await t.getByText(/changed in another tab/).waitFor();
  await button(t, 'Open the newer version').click();
  await t.waitForFunction(() => document.querySelector('.st-title input')?.value === 'From the second tab');
  await tab.close();

  // The exact look, and a PDF.
  for (const [file, n] of [['deck.pptx', 4], ['deck.pdf', 4]]) {
    await t.goto(BASE + '/teacher/lessons');
    await button(t, 'PowerPoint or PDF').click();
    await d.locator('input[type=file]').setInputFiles(`${FIX}/${file}`);
    await d.getByText(`${n} of ${n} chosen`).waitFor();
    if (file.endsWith('pptx')) await d.getByRole('radio', { name: /Keep the exact look/ }).check({ force: true });
    await button(t, /Make the lesson/).click();
    await t.locator('.se-stage').waitFor();
    await t.waitForTimeout(1500);
    assert.equal(await t.locator('.st-thumb').count(), n);
    await shot(t, '26-look-' + file);
  }
  ok('the exact look and a PDF come in as pictures that can be written on');

  await t.goto(BASE + '/teacher/lessons');
  const card = t.locator('.ml-card', { hasText: 'From the second tab' });
  const act = async (name) => { await card.getByRole('button', { name: /^More for/ }).click(); await t.locator('.st-pop').getByRole('button', { name }).click(); };
  await act('Save as a template');
  await t.getByText(/template/i).first().waitFor();
  await card.getByRole('button', { name: /^Add .*favourites/ }).click();
  await button(t, 'Favourites', true).click();
  await card.waitFor();
  await shot(t, '27-my-lessons');
  const [file] = await Promise.all([t.waitForEvent('download'), act('Download as PowerPoint')]);
  assert.match(file.suggestedFilename(), /\.pptx$/);
  const { unzipSync, strFromU8 } = await import('fflate');
  const zip = unzipSync(new Uint8Array(require('node:fs').readFileSync(await file.path())));
  assert.ok(Object.keys(zip).some((n) => /slides\/slide\d+\.xml$/.test(n) && strFromU8(zip[n]).includes('Changed on the site')), 'the new words are not in the PowerPoint');
  ok('two tabs cannot overwrite each other; favourites, templates and an editable PowerPoint work');
  const m = await person('teacher', { width: 420, height: 860 });
  await m.goto(BASE + '/teacher/lessons/edit/' + id);
  await m.locator('.st-thumb').first().waitFor();
  await fits(m, 'editor on a phone');
  await shot(m, '28-editor-phone');
  return id;
};

// The rest of the slide tools: many objects at once, clipboard, picture, tables,
// lists, reveals, sections, sharing and earlier versions.
parts.tools = async () => {
  const shape = (id, x, y) => ({ id, k: 'shape', x, y, w: 160, h: 90, fill: '#cde', p: [{ r: [{ t: id, s: 20 }] }] });
  const l = await rpc('teacher', 'lessons', 'save', { title: 'Tools', kind: 'lesson', minutes: 50, list: [
    { type: 'slide', title: 'One', minutes: 2, content: { canvas: { v: 1, w: 1280, h: 720, bg: { c: '#ffffff' }, o: [shape('red', 100, 100), shape('green', 420, 240), shape('blue', 900, 420)] } } },
    { type: 'slide', title: 'Two', minutes: 2, content: { canvas: { v: 1, w: 1280, h: 720, bg: { c: '#ffffff' }, o: [] } } }] });
  const t = await person('teacher', { width: 1366, height: 768 });
  await t.goto(BASE + '/teacher/lessons/edit/' + l.id);
  const r = await t.locator('.se-stage .sv').boundingBox();
  const k = r.width / 1280;
  const at = (x, y) => [r.x + x * k, r.y + y * k];
  const o = async (n = 1) => { await t.waitForTimeout(1500); await t.locator('.st-title').getByText('Saved', { exact: true }).waitFor(); return (await sql(`select content -> 'canvas' -> 'o' as o from lessons.blocks where lesson_id = '${l.id}' order by position`))[n - 1].o; };
  const pick = (list, id) => list.find((x) => x.id === id);
  await t.mouse.click(...at(180, 145));
  for (const p of [[500, 285], [980, 465]]) { await t.keyboard.down('Shift'); await t.mouse.click(...at(...p)); await t.keyboard.up('Shift'); }
  await button(t, 'Align tops').or(button(t, /^(Align )?top/i)).first().click();
  let now = await o();
  assert.equal(new Set(now.map((x) => Math.round(x.y))).size, 1, 'tops do not line up');
  await button(t, 'Space out across').click();
  await button(t, 'Group (Ctrl+G)').click();
  now = await o();
  assert.ok(Math.abs((pick(now, 'green').x - pick(now, 'red').x) - (pick(now, 'blue').x - pick(now, 'green').x)) < 2, 'gaps differ');
  assert.ok(now[0].g && now.every((x) => x.g === now[0].g));
  await t.keyboard.press('Escape');
  await t.mouse.click(...at(180, 145));
  const was = pick(await o(), 'blue').x;
  await t.keyboard.press('ArrowRight');
  now = await o();
  assert.ok(pick(now, 'blue').x > was, 'a group did not move together');
  await t.keyboard.press('Control+c');
  await t.locator('.st-thumb > button').nth(1).click();
  await t.locator('.se-stage').click({ position: { x: 20, y: 20 } });
  await t.keyboard.press('Control+v');
  assert.equal((await o(2)).length, 3);
  await t.keyboard.press('Delete');
  assert.equal((await o(2)).length, 0);
  ok('several objects line up, space out, group, move together, and copy to another slide');

  const insert = async (name) => { await button(t, 'Insert').click(); await t.locator('.st-pop').getByRole('button', { name, exact: true }).click(); };
  await t.locator('input[type=file][accept="image/png,image/jpeg,image/webp"]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') });
  await t.waitForTimeout(800);
  await insert('Table');
  await button(t, 'Row').first().click();
  await insert('Text box');
  await t.keyboard.type('First point');
  await t.keyboard.press('Enter');
  await t.keyboard.type('Second point');
  await t.keyboard.press('Escape');
  await button(t, 'Bullets').click();
  await button(t, 'Bold (Ctrl+B)').click();
  await insert('Answer that appears on a click');
  await t.keyboard.press('Escape');
  await insert('Code'); await insert('Maths'); await insert('Arrow');
  const two = await o(2);
  assert.deepEqual(two.map((x) => x.k), ['image', 'table', 'shape', 'shape', 'code', 'math', 'line']);
  assert.equal(two[1].cells.length, 5);
  assert.ok(two[2].p.length === 2 && two[2].p.every((p) => p.bu && p.r.every((x) => x.b)));
  assert.equal(two[3].st, 1);
  await shot(t, '95-tools');
  await t.reload();
  await t.locator('.st-thumb > button').nth(1).click();
  await t.locator('.se-stage').getByText('Second point').waitFor();
  ok('pictures, tables, lists, code, maths, arrows and click answers can be added and are kept');

  await t.locator('.st-thumb > button').first().click();
  await t.getByLabel('Starts a section called').fill('Retrieval');
  await t.locator('.st-section', { hasText: 'Retrieval' }).click();
  assert.equal(await t.locator('.st-thumb').count(), 0);
  await t.locator('.st-section').click();
  await button(t, 'More', true).click();
  // Sharing with colleagues is switched off for now.
  assert.equal(await t.locator('.st-pop').getByText(/Share/).count(), 0);
  await button(t, 'More', true).click();
  const d = t.getByRole('dialog');
  await o();
  const s = await rpc('teacher', 'lesson_live', 'start', { lesson: l.id });
  await rpc('teacher', 'lesson_live', 'end', { id: s.id });
  await t.getByRole('textbox', { name: 'Lesson title' }).fill('Changed after teaching');
  await o();
  await button(t, 'More', true).click();
  await t.locator('.st-pop').getByRole('button', { name: 'Earlier versions' }).click();
  await d.getByText('Tools', { exact: true }).waitFor();
  await d.getByRole('button', { name: 'Restore' }).click();
  await t.waitForFunction(() => document.querySelector('.st-title input')?.value === 'Tools');
  await button(t, 'Preview').click();
  await button(t, 'Close preview').waitFor();
  await shot(t, '96-preview');
  ok('sections fold, sharing is switched off, and the version that was taught can be brought back');
};

// Teaching from slides: click reveals, whiteboard questions, freeze, drawing,
// a poll, flashcards, and the same lesson set for a class to do alone.
parts.slides = async () => {
  const classId = await classOf5();
  const text = (id, y, words, more = {}) => ({ id, k: 'shape', geom: 'rect', x: 80, y, w: 900, h: 60, p: [{ r: [{ t: words, s: 24 }] }], ...more });
  const canvas = (...o) => ({ v: 1, w: 1280, h: 720, bg: { c: '#ffffff' }, o });
  const l = await rpc('teacher', 'lessons', 'save', { title: 'Keys lesson', kind: 'lesson', unit: 'j277-p1', minutes: 50, list: [
    { type: 'slide', title: 'Keys', minutes: 2, content: { canvas: canvas(text('a', 60, 'What is a primary key?'), text('b', 160, 'SECRET unique identifier', { st: 1 }), text('c', 260, 'SECOND answer', { st: 2 })) }, notes: { teacher: 'PRIVATE note', asks: [{ q: 'Name a good primary key', a: 'StudentID', st: 1 }] } },
    { type: 'poll', title: 'Poll', minutes: 1, content: {}, tasks: [own('How sure are you?', ['Very', 'Quite', 'Not'], 0, '')], settings: {} },
    { type: 'flashcards', title: 'Cards', minutes: 2, content: { cards: [{ front: 'RAM', back: 'Lost when the power goes' }, { front: 'ROM', back: 'Start-up instructions' }] } },
    { type: 'exit_ticket', title: 'Exit', minutes: 3, content: { canvas: canvas(text('d', 60, 'One last question')) }, tasks: [own('Which is a key?', ['StudentID', 'Name', 'Age'], 0, 'It is unique.')], settings: { hold: true } },
  ] });
  const s = await rpc('teacher', 'lesson_live', 'start', { lesson: l.id, class_id: classId, replace: true });
  const t = await person('teacher', { width: 1366, height: 768 });
  await t.goto(BASE + '/teacher/lessons/live/' + s.id);
  await t.locator('.pr-tools').waitFor();
  const board = await t.context().newPage();
  await board.goto(BASE + '/teacher/lessons/project/' + s.id);
  const [a, b] = [await person('p1'), await person('p2', { width: 420, height: 860 })];
  for (const p of [a, b]) { await p.goto(BASE + '/lesson/' + s.id); await p.getByText('What is a primary key?').first().waitFor(); }
  const none = async (words, ...pages) => { for (const p of pages) assert.ok(!(await p.content()).includes(words), words + ' reached a pupil or the board'); };
  await none('SECRET', a, b, board); await none('PRIVATE', a, b, board);
  await t.locator('.pr-next').click();
  for (const p of [a, b, board]) await p.getByText('SECRET unique identifier').first().waitFor({ timeout: 15000 });
  await none('SECOND', a, b, board);
  await shot(t, '80-present');
  ok('each click shows the next part everywhere, and nothing arrives early');

  await button(t, 'Freeze screens').click();
  await t.locator('.pr-strip button:not(.ls-stepmenu)').nth(3).click();
  await t.waitForTimeout(4500);
  await board.getByText('What is a primary key?').first().waitFor();
  await a.getByText('What is a primary key?').first().waitFor();
  await button(t, /^Back to slide 1/).click();
  await button(t, 'Ask question').click();
  await t.locator('.pr-ask > button').first().click();
  await a.locator('.wb-app textarea').first().fill('StudentID');
  await t.locator('.pr-board').getByText('StudentID').locator('visible=true').first().waitFor({ timeout: 15000 });
  await shot(t, '81-whiteboards');
  await button(t, 'Back to the slide').first().click();
  ok('freeze holds the class while the teacher looks ahead; a whiteboard question needs no code');

  await t.locator('.pr-strip button:not(.ls-stepmenu)').nth(1).click();
  for (const [i, p] of [a, b].entries()) { await p.getByRole('radio').nth(i).check({ force: true, timeout: 15000 }); await button(p, /^Send/).click(); }
  await t.locator('.ls-choices').getByText('Quite').waitFor();
  await button(t, 'Show on the board').click();
  await board.getByText('How sure are you?').first().waitFor();
  assert.equal(await a.getByText('1 mark').count(), 0);
  await t.waitForTimeout(4500);
  await shot(t, '82-poll'); await shot(board, '82-poll-board'); await shot(a, '82-poll-pupil');
  assert.ok(!/correct|incorrect|not quite/i.test(await a.locator('main').innerText()), 'a poll was marked');
  await t.locator('.pr-strip button:not(.ls-stepmenu)').nth(2).click();
  await a.getByText('RAM').first().waitFor({ timeout: 15000 });
  await shot(a, '83-cards'); await shot(board, '83-cards-board');
  await t.locator('.pr-strip button:not(.ls-stepmenu)').nth(3).click();
  await t.waitForTimeout(4500);
  await none('Which is a key?', a, b);
  await shot(a, '84-held');
  await button(t, 'Launch activity').click();
  await a.getByRole('radio', { name: 'StudentID' }).check({ force: true, timeout: 15000 });
  await button(a, /^Send/).click();
  await button(t, 'End lesson').click();
  await button(t, 'End now').click();
  await a.getByText('Lesson finished').waitFor({ timeout: 15000 });
  await a.getByRole('link', { name: 'See my answers' }).click();
  await a.getByText('Which is a key?').first().waitFor();
  await a.waitForTimeout(800);
  await shot(a, '85-look-back');
  await none('PRIVATE', a);
  ok('polls have no right answer, held questions wait for Launch, and pupils can look back');

  // Set for the class, to do alone.
  await t.goto(BASE + '/teacher/lessons');
  const card = t.locator('.ml-card', { hasText: 'Keys lesson' });
  await card.getByRole('button', { name: /^More for/ }).click();
  await t.locator('.st-pop').getByRole('button', { name: 'Set to do alone, with a date' }).click();
  const d = t.getByRole('dialog');
  await d.getByRole('checkbox', { name: '9B Computing' }).check();
  await shot(t, '86-assign');
  await button(d, 'Assign', true).click();
  await d.getByRole('link', { name: 'See their work' }).waitFor();
  await b.goto(BASE + '/dashboard/lessons');
  await b.getByText('Keys lesson').first().waitFor();
  await shot(b, '87-set-list');
  await b.getByRole('link', { name: /Keys lesson|Start|Open/ }).first().click();
  await b.getByText('What is a primary key?').first().waitFor();
  await none('SECRET', b); await none('PRIVATE', b);
  await shot(b, '88-own-pace');
  for (let i = 0; i < 3; i += 1) { await b.getByRole('button', { name: /^Next/ }).last().click(); await b.waitForTimeout(500); }
  await b.getByRole('radio', { name: 'StudentID' }).check({ force: true });
  await button(b, /^Send/).click();
  await shot(b, '89-own-pace-question');
  await d.getByRole('link', { name: 'See their work' }).click();
  await t.waitForTimeout(3000);
  await shot(t, '90-set-results');
  ok('a set lesson is worked through alone, with answers still hidden');

  await t.goto(BASE + '/teacher/lessons/print/' + l.id);
  await button(t, 'Pupil workbook').click();
  await t.locator('.ls-paper-block').first().waitFor();
  await none('SECRET', t);
  await button(t, 'Teacher workbook with answers').click();
  await t.getByText('PRIVATE note').waitFor();
  await button(t, 'Slides').click();
  assert.equal(await t.locator('.ls-sheet').count(), 2);
  ok('slides and both workbooks print');
};

// A ready-made lesson taught from start to finish with three pupils.
parts.live = async () => {
  const classId = await classOf5();
  const t = await person('teacher');
  await t.goto(BASE + '/teacher/lessons?tab=library');
  const card = t.locator('.ml-card', { hasText: 'Operating systems' });
  await card.waitFor();
  await shot(t, '30-ready-made');
  await card.getByRole('button', { name: 'Present' }).click();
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
  await t.getByLabel('Timer controls').getByRole('button', { name: 'Pause' }).click();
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
  await button(t, 'Teacher workbook with answers').click();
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
  await t.getByRole('heading', { name: 'Today’s teaching' }).waitFor();
  await t.waitForTimeout(800);
  await shot(t, '64-teacher-dashboard');
  await button(t, 'Start lesson').click();
  await t.waitForURL(/lessons\/(live|present)\//);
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
  await t.locator('.lib-card', { hasText: 'Systems software' }).click();
  await t.getByRole('link', { name: /1\.5\.2/ }).waitFor();
  await shot(t, '67-curriculum');
  await t.getByRole('link', { name: /1\.5\.1/ }).click();
  await t.getByText('For teachers').waitFor();
  await shot(t, '68-topic-teacher');
  await p.goto(BASE + '/dashboard/curriculum/ks3-computing/KS3.2');
  await readTo(p, p.getByRole('heading', { name: 'A smart streetlight' }));
  assert.equal(await p.getByText('For teachers').count(), 0);
  await readTo(p, button(p, 'Test yourself'));
  await button(p, 'Test yourself').click();
  await button(p, /Show the meaning/).first().click();
  await button(p, 'Try some questions').click();
  await p.locator('.ls-practice .ls-task').waitFor();
  await shot(p, '69-topic-pupil');
  const v = await person('', { width: 420, height: 860 });
  await v.goto(BASE + '/curriculum/j277-p1/1.5.1');
  await readTo(v, v.getByRole('heading', { name: 'When RAM is full' }));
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
  const box = (id, y, words, more = {}) => ({ id, k: 'shape', x: 80, y, w: 900, h: 60, p: [{ r: [{ t: words, s: 24, c: '@text' }] }], ...more });
  const slides = await rpc('teacher', 'lessons', 'save', { title: 'Slides in every look', kind: 'lesson', minutes: 50, list: [
    { type: 'slide', title: 'Keys', minutes: 2, content: { canvas: { v: 1, w: 1280, h: 720, bg: { c: '@bg' }, o: [box('a', 60, 'What is a primary key?'), box('b', 160, 'A unique identifier', { st: 1 })] } }, notes: { teacher: 'Wait for hands.', asks: [{ q: 'Name one', a: 'StudentID' }] } },
    { type: 'exit_ticket', title: 'Exit', minutes: 3, content: {}, tasks: [own('Which is a key?', ['StudentID', 'Name'], 0, 'It is unique.')], settings: { hold: true } },
  ] });
  const taught = await rpc('teacher', 'lesson_live', 'start', { lesson: slides.id });
  const pages = [
    ['teacher', '/teacher/lessons/edit/' + slides.id, 'editor'], ['teacher', '/teacher/lessons/live/' + taught.id, 'present'], ['teacher', '/teacher/lessons/project/' + taught.id, 'slideboard'], ['teacher', '/teacher/lessons/print/' + slides.id, 'print'],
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
      if (theme === 'dark' && name !== 'print') assert.ok(await p.evaluate(() => { const c = getComputedStyle([...document.querySelectorAll('main, .platform, .ls-app')].at(-1)).color.match(/[\d.]+/g); return Number(c[0]) > 150; }), name + ' is not dark');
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

Object.assign(parts, require('./teacher-workspace.cjs')({ BASE, person, rpc, sql, shot, fits, classOf5, button, ok, readTo }));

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
