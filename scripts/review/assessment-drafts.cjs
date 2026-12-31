// Deleting draft assessments, and the status of set work beside what is left to mark.
//   node scripts/review/question-bank-server.mjs 54399 &
//   VITE_SUPABASE_URL=http://localhost:54399 VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_x npx vite --port 4260 &
//   CHROME=... SHOTS=dir node scripts/review/assessment-drafts.cjs
// Start the test API again before each run.
const { chromium } = require(process.env.PW ?? 'playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const BASE = process.env.BASE ?? 'http://localhost:4260/#', API = process.env.API ?? 'http://localhost:54399', SHOTS = process.env.SHOTS;
const ok = (s) => console.log('✓ ' + s);
const sql = async (q) => { const out = await (await fetch(API + '/sql', { method: 'POST', body: q })).json(); if (out?.message) throw new Error(out.message); return out; };
async function rpc(role, fn, action, payload = {}) {
  const r = await fetch(`${API}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { authorization: 'Bearer ' + role }, body: JSON.stringify({ action, payload }) });
  const out = await r.json();
  if (!r.ok) throw new Error(`${action}: ${out.message}`);
  return out;
}
const at = (n) => new Date(Date.now() + n * 864e5).toISOString();
const count = async (t, where) => (await sql(`select count(*)::int n from ${t} where ${where}`))[0].n;

/** Every option can be seen and pressed, and nothing scrolls sideways. */
async function whole(p, name) {
  const pop = p.locator('.st-pop');
  await pop.waitFor();
  await p.waitForTimeout(80);
  const bad = await pop.evaluate((el) => {
    const out = [], items = [...el.querySelectorAll('button, a')];
    if (el.scrollWidth > el.clientWidth + 1) out.push('scrolls sideways');
    if (!items.length) out.push('empty');
    for (const b of items) {
      b.scrollIntoView({ block: 'nearest' });
      const r = b.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight || !b.contains(hit)) out.push('hidden: ' + b.textContent.trim());
    }
    return out;
  });
  assert.deepEqual(bad, [], name);
}

(async () => {
  const klass = {};
  for (const name of ['11/IT1', '11/IT2']) klass[name] = await rpc('teacher', 'homework', 'save_class', { name, qualification: 'ocr-j836' });
  for (const p of ['p1', 'p2']) for (const k of Object.values(klass)) await rpc(p, 'homework', 'join_class', { code: k.code });
  const A = klass['11/IT1'].id, B = klass['11/IT2'].id;
  const [written] = await sql(`select id from qbank.questions where status = 'published' and unit_id = 'j836-r050' and kind = 'written' limit 1`);
  const task = () => ({ id: crypto.randomUUID(), kind: 'bank', question: written.id });
  const save = (title, tasks) => rpc('teacher', 'lessons', 'save', { title, kind: 'assessment', assess: 'test', unit: 'j836-r050', specs: ['1.1'], minutes: 20, list: tasks.length ? [{ id: crypto.randomUUID(), type: 'exam_question', title: 'Questions', minutes: 20, instructions: '', content: {}, notes: {}, settings: {}, tasks }] : [] });
  const made = await save('Finished test', [task()]);
  const set = await rpc('teacher', 'lesson_live', 'assign', { lesson: made.id, classes: [{ class_id: A, due: at(6) }, { class_id: B, due: at(7) }] });
  for (const id of set.ids) {
    const s = await rpc('p1', 'lesson_live', 'state', { id });
    await rpc('p1', 'lesson_live', 'submit', { id, item: s.workbooks[0].items[0].id, attempt: 1, response: { value: { text: 'A mind map shows how ideas are connected.' } } });
  }
  await rpc('teacher', 'lesson_live', 'assign', { lesson: made.id, classes: [{ class_id: A, due: at(9), opens: at(3) }] });
  await sql(`update lessons.sessions set work_until = now() - interval '1 hour', due_at = now() - interval '1 hour' where id = '${set.ids[1]}' returning id`);
  const drafts = [await save('Draft with a question', [task()]), await save('Draft used already', [task()]), await save('Archived draft', [task()])];
  for (const d of drafts) await rpc('teacher', 'paper_export', 'draft', { id: d.id, on: true });
  const empty = await save('Empty draft', []);
  const early = await rpc('teacher', 'lesson_live', 'assign', { lesson: drafts[1].id, classes: [{ class_id: B, due: at(4) }] });
  await rpc('teacher', 'lessons', 'archive', { id: drafts[2].id, on: true });

  const browser = await chromium.launch({ executablePath: process.env.CHROME });
  const errors = [];
  const open = async (width, height) => {
    const ctx = await browser.newContext({ viewport: { width, height } });
    const session = await (await fetch(API + '/session?as=teacher')).text();
    await ctx.addInitScript(([k, v]) => localStorage.setItem(k, v), ['sb-localhost-auth-token', session]);
    const p = await ctx.newPage();
    p.setDefaultTimeout(6000);
    p.on('pageerror', (e) => errors.push(e.message));
    return p;
  };
  const shot = (p, name) => SHOTS && (fs.mkdirSync(SHOTS, { recursive: true }), p.screenshot({ path: path.join(SHOTS, name + '.png') }));

  let p = await open(1366, 800);
  await p.goto(BASE + '/teacher/assessments');
  const rows = p.locator('.as-table tbody tr');
  await rows.first().waitFor();
  const status = async () => (await rows.evaluateAll((l) => l.map((r) => [r.cells[0].innerText, r.cells[1].innerText, r.cells[5].innerText.replace(/\s+/g, ' ')].join('|')))).sort();
  assert.deepEqual(await status(), ['Draft used already|11/IT2|Open', 'Finished test|11/IT1|Open 1 answer to mark', 'Finished test|11/IT1|Scheduled', 'Finished test|11/IT2|Closed 1 answer to mark']);
  await shot(p, 'status-laptop');
  const filter = p.locator('.tw-filter label', { hasText: /^Status/ }).locator('select');
  for (const [v, n] of [['open', 2], ['closed', 1], ['scheduled', 1], ['marking', 2], ['live', 0], ['', 4]]) { await filter.selectOption(v); await p.waitForTimeout(150); assert.equal(await rows.count(), n, v || 'all'); }
  await sql(`update lessons.answers set teacher_marks = 1 where session_id = '${set.ids[1]}' returning item_id`);
  await p.reload();
  await rows.first().waitFor();
  assert.ok((await status()).includes('Finished test|11/IT2|Closed All marked'));
  ok('Status says whether work is open; what is left to mark is beside it, and both can be filtered');

  const box = p.getByRole('dialog', { name: 'Delete this draft?' });
  const row = (text) => p.getByRole('row').filter({ hasText: text });
  await p.goto(BASE + '/teacher/assessments/library');
  await row('Finished test').waitFor();
  await p.waitForTimeout(500);
  await row('Finished test').locator('.st-menu > button').click();
  await whole(p, 'finished assessment');
  assert.equal(await p.locator('.st-pop').getByRole('button', { name: 'Delete draft' }).count(), 0);
  await row('Finished test').locator('.st-menu > button').click();
  await p.getByRole('button', { name: 'Drafts', exact: true }).click();
  await row('Draft with a question').waitFor();
  const n = await rows.count();
  for (let i = 0; i < n; i++) {
    await rows.nth(i).locator('.st-menu > button').click();
    await whole(p, 'draft ' + i);
    assert.equal(await p.locator('.st-pop').getByRole('button', { name: 'Delete draft' }).count(), 1);
    if (!i) await shot(p, 'draft-menu');
    await rows.nth(i).locator('.st-menu > button').click();
  }
  const ask = async (text) => { await row(text).locator('.st-menu > button').click(); await p.locator('.st-pop').getByRole('button', { name: 'Delete draft' }).click(); await box.waitFor(); };
  await ask('Draft with a question');
  assert.match(await box.innerText(), /cannot be undone/);
  assert.doesNotMatch(await box.innerText(), /already set/);
  await shot(p, 'draft-warning');
  await box.getByRole('button', { name: 'Cancel' }).click();
  assert.equal(await count('lessons.lessons', `id = '${drafts[0].id}'`), 1);
  await ask('Draft with a question');
  await box.getByRole('button', { name: 'Delete draft' }).click();
  await p.getByText('was deleted.').waitFor();
  assert.equal(await count('lessons.lessons', `id = '${drafts[0].id}'`), 0);
  assert.equal(await count('qbank.questions', `id = '${written.id}'`), 1);
  await ask('Empty draft');
  await shot(p, 'empty-draft-warning');
  await box.getByRole('button', { name: 'Delete draft' }).click();
  await row('Empty draft').waitFor({ state: 'detached' });
  assert.equal(await count('lessons.lessons', `id = '${empty.id}'`), 0);
  await ask('Draft used already');
  assert.match(await box.innerText(), /Work already set from it, with its answers and marks, is kept/);
  await box.getByRole('button', { name: 'Delete draft' }).click();
  await row('Draft used already').waitFor({ state: 'detached' });
  assert.equal(await count('lessons.sessions', `id = '${early.ids[0]}'`), 1);
  assert.equal(await count('lessons.lessons', `id = '${made.id}'`), 1);
  ok(`All ${n} drafts can be deleted after a warning; bank questions, set work and finished assessments stay`);
  await p.getByRole('button', { name: 'Archived', exact: true }).click();
  await row('Archived draft').getByRole('button', { name: 'Delete draft' }).click();
  await box.getByRole('button', { name: 'Delete draft' }).click();
  await row('Archived draft').waitFor({ state: 'detached' });
  assert.equal(await count('lessons.lessons', `id = '${drafts[2].id}'`), 0);
  ok('An archived draft can be deleted');

  const again = await save('Phone draft', [task()]);
  await rpc('teacher', 'paper_export', 'draft', { id: again.id, on: true });
  p = await open(390, 780);
  await p.goto(BASE + '/teacher/assessments/library?view=draft');
  await p.getByRole('row').filter({ hasText: 'Phone draft' }).locator('.st-menu > button').click();
  await whole(p, 'phone draft');
  await p.locator('.st-pop').getByRole('button', { name: 'Delete draft' }).click();
  const small = p.getByRole('dialog', { name: 'Delete this draft?' });
  await small.waitFor();
  await shot(p, 'draft-warning-phone');
  await small.getByRole('button', { name: 'Delete draft' }).click();
  await p.getByText('was deleted.').waitFor();
  ok('Works on a phone');
  assert.deepEqual(errors, []);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
