// The three-dots menu on Assessments and the timetable, and deleting set work.
//   node scripts/review/question-bank-server.mjs 54399 &
//   VITE_SUPABASE_URL=http://localhost:54399 VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_x npx vite --port 4260 &
//   CHROME=... SHOTS=dir node scripts/review/assessment-menu.cjs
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
  const classes = {};
  for (const name of ['11/IT1', '11/IT2']) classes[name] = await rpc('teacher', 'homework', 'save_class', { name, qualification: 'ocr-j836' });
  for (const p of ['p1', 'p2']) await rpc(p, 'homework', 'join_class', { code: classes['11/IT1'].code });
  await rpc('p3', 'homework', 'join_class', { code: classes['11/IT2'].code });
  const A = classes['11/IT1'].id, B = classes['11/IT2'].id;
  await sql(`update qbank.questions set status = 'published' where id like 'ta1-%' returning id`);
  const qs = (await rpc('teacher', 'lessons', 'pick', { mode: 'topic', unit: 'j836-r050', topics: ['r050-ta1'], kinds: ['choice'], count: 3 })).questions;
  const list = [{ id: crypto.randomUUID(), type: 'exam_question', title: 'Questions', minutes: 20, instructions: '', content: {}, notes: {}, settings: {}, tasks: qs.map((q) => ({ id: crypto.randomUUID(), kind: 'bank', question: q.id })) }];
  const made = await rpc('teacher', 'lessons', 'save', { title: 'R050 Guided Practice 1', kind: 'assessment', assess: 'test', unit: 'j836-r050', specs: ['1.1'], minutes: 20, list });
  const set = await rpc('teacher', 'lesson_live', 'assign', { lesson: made.id, classes: [{ class_id: A, due: at(6) }, { class_id: B, due: at(7) }] });
  const state = await rpc('p1', 'lesson_live', 'state', { id: set.ids[0] });
  await rpc('p1', 'lesson_live', 'submit', { id: set.ids[0], item: state.workbooks[0].items[0].id, attempt: 1, response: 0 });
  const link = await rpc('teacher', 'homework', 'create', { title: 'Test (delete me)', questions: qs.map((q) => q.id), expires_at: at(1) });
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/London' });
  const lesson = await rpc('teacher', 'lessons', 'save', { title: 'Mind maps today', kind: 'lesson', unit: 'j836-r050', specs: ['1.1'], minutes: 20, list: [{ ...list[0], id: crypto.randomUUID() }] });
  await rpc('teacher', 'lessons', 'schedule_save', { lesson_id: lesson.id, classes: [A], date: today });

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

  for (const [size, w, h] of [['laptop', 1366, 768], ['short', 1366, 600], ['phone', 390, 780]]) {
    const p = await open(w, h);
    for (const [page, url] of [['assigned', '/teacher/assessments'], ['library', '/teacher/assessments/library'], ['timetable', '/teacher/dashboard']]) {
      await p.goto(BASE + url);
      const dots = p.locator('.as-table .st-menu > button');
      await dots.first().waitFor();
      await p.waitForTimeout(500);
      const n = await dots.count();
      if (page === 'assigned') assert.equal(n, 3);
      for (let i = 0; i < n; i++) {
        await dots.nth(i).click();
        await whole(p, `${size} ${page} row ${i + 1}`);
        if (page === 'assigned') assert.equal(await p.locator('.st-pop').getByRole('button', { name: 'Delete' }).count(), 1);
        if (i === 0) await shot(p, `${size}-${page}`);
        await dots.nth(i).click();
      }
      ok(`${size}, ${page}: every option shows on all ${n} rows`);
    }
    await p.context().close();
  }

  const p = await open(1366, 700);
  await p.goto(BASE + '/teacher/assessments');
  const row = (text) => p.getByRole('row').filter({ hasText: text });
  const box = p.getByRole('dialog', { name: 'Delete this assessment?' });
  const del = async (text) => { await row(text).locator('.st-menu > button').click(); await p.locator('.st-pop').getByRole('button', { name: 'Delete' }).click(); await box.waitFor(); };
  await row('11/IT1').waitFor();

  // The menu stays with its button when the page scrolls.
  await row('11/IT1').locator('.st-menu > button').click();
  await p.locator('.st-pop').waitFor();
  const gap = () => p.evaluate(() => document.querySelector('.st-pop').getBoundingClientRect().left - document.querySelector('.st-menu > button[aria-expanded=true]').getBoundingClientRect().left);
  const before = await gap();
  await p.evaluate(() => scrollBy(0, 60));
  await p.waitForTimeout(150);
  assert.equal(await gap(), before);
  await whole(p, 'after scrolling');
  await row('11/IT1').locator('.st-menu > button').click();

  await del('11/IT1');
  assert.match(await box.innerText(), /1 student has answers in this work/);
  assert.match(await box.innerText(), /cannot be undone/);
  await shot(p, 'warning-with-answers');
  await box.getByRole('button', { name: 'Cancel' }).click();
  assert.equal(await count('lessons.sessions', `id = '${set.ids[0]}'`), 1);
  ok('Cancel deletes nothing');
  await del('11/IT1');
  await box.getByRole('button', { name: 'Delete work and answers' }).click();
  await p.getByText('was deleted.').waitFor();
  assert.equal(await count('lessons.sessions', `id = '${set.ids[0]}'`), 0);
  assert.equal(await count('lessons.answers', `session_id = '${set.ids[0]}'`), 0);
  assert.equal(await count('lessons.sessions', `id = '${set.ids[1]}'`), 1);
  assert.equal(await count('lessons.lessons', `id = '${made.id}'`), 1);
  assert.equal(await row('11/IT1').count(), 0);
  await assert.rejects(rpc('p1', 'lesson_live', 'state', { id: set.ids[0] }));
  ok('Delete removes that class’s work and answers; the other class and the original stay');
  await del('11/IT2');
  assert.match(await box.innerText(), /No student has answered this work yet/);
  await shot(p, 'warning-no-answers');
  await box.getByRole('button', { name: 'Delete', exact: true }).click();
  await p.getByText('was deleted.').waitFor();
  assert.equal(await count('lessons.sessions', `id = '${set.ids[1]}'`), 0);
  await del('Test (delete me)');
  assert.match(await box.innerText(), /link will stop working/);
  await box.getByRole('button', { name: 'Delete', exact: true }).click();
  await p.getByText('No work has been set yet').waitFor();
  assert.equal(await count('homework.sets', `id = '${link.id}'`), 0);
  ok('Unanswered work and link homework delete too');
  assert.deepEqual(errors, []);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
