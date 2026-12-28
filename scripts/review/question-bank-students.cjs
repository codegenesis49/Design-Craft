// Browser check of what students get from the question bank, including a
// protected exam, the free sample and what shows when the database is down.
// Start the same two servers as question-bank.cjs, with a fresh database.
const { chromium } = require(process.env.PW ?? 'playwright-core');
const assert = require('node:assert/strict');
const BASE = process.env.BASE ?? 'http://localhost:4260/#';
const API = process.env.API ?? 'http://localhost:54399';
const SHOTS = process.env.SHOTS;
const admin = async (action, payload) => {
  const r = await fetch(API + '/rest/v1/rpc/question_admin', { method: 'POST', headers: { authorization: 'Bearer admin' }, body: JSON.stringify({ action, payload }) });
  const out = await r.json();
  if (!r.ok) throw new Error(action + ': ' + out.message);
  return out;
};

(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const errors = [];
  async function person(role) {
    const ctx = await b.newContext({ viewport: { width: 1366, height: 900 } });
    if (role) {
      const session = await (await fetch(API + '/session?as=' + role)).text();
      await ctx.addInitScript(([k, v]) => localStorage.getItem(k) || localStorage.setItem(k, v), ['sb-localhost-auth-token', session]);
    }
    const p = await ctx.newPage();
    p.setDefaultTimeout(8000);
    p.on('pageerror', (e) => errors.push(e.message));
    return p;
  }
  const shot = async (p, name, tall) => {
    if (!SHOTS) return;
    if (tall) await p.setViewportSize({ width: 1366, height: 1500 });
    await p.screenshot({ path: `${SHOTS}/${name}.png` });
    if (tall) await p.setViewportSize({ width: 1366, height: 900 });
  };
  const ok = (s) => console.log('✓ ' + s);
  const go = (p, path) => p.goto(BASE + path);

  // Publish the three new papers and every Quick Marks question.
  const all = await admin('questions', { course: 'j836-r050' });
  const papers = (await admin('papers', { course: 'j836-r050' })).filter((p) => p.status === 'draft');
  const quick = all.filter((q) => q.tags.includes('quick-marks')).map((q) => q.id);
  const inPapers = papers.flatMap((p) => p.sections.flatMap((s) => s.items.map((i) => i.id)));
  const drafts = [...new Set([...quick, ...inPapers])].filter((id) => all.find((q) => q.id === id).status !== 'published');
  await admin('set_status', { entity: 'question', ids: drafts, status: 'published' });
  await admin('set_status', { entity: 'paper', ids: papers.map((p) => p.id), status: 'published' });
  console.log(`  published ${papers.map((p) => p.id).join(', ')}; ${quick.length} Quick Marks questions`);

  // A visitor gets the free sample and is asked to sign in for the rest.
  const w = await person(null);
  const seenByVisitor = [];
  w.on('response', async (r) => { if (r.url().includes('/rpc/examprep_questions')) seenByVisitor.push(...JSON.parse(await r.text()).questions.map((q) => q.id)); });
  await go(w, '/examprep/practice?topic=r050-ta4');
  await w.locator('.ep-q-prompt').waitFor();
  assert.match(await w.locator('.ep-player-title').textContent(), /free sample.*of 3/);
  await shot(w, 'visitor-sample');
  await go(w, '/examprep/mocks/gep1');
  await w.getByRole('link', { name: /Sign in or create/ }).waitFor();
  assert.equal(await w.getByRole('button', { name: /Start the paper/ }).count(), 0);
  await shot(w, 'visitor-paper');
  await go(w, '/examprep/spec/j277?set=1.1');
  await w.getByText('Question 1 of 3').waitFor();
  assert.ok(new Set(seenByVisitor).size <= 6, 'a visitor received ' + seenByVisitor);
  ok('a visitor gets three questions per topic and a sign-in prompt for full papers');

  // Topic practice fetches questions as they are reached, not the whole topic.
  const t = await person('pupil');
  const opened = new Set();
  t.on('response', async (r) => { if (r.url().includes('/rpc/examprep_questions')) for (const q of JSON.parse(await r.text()).questions) opened.add(q.id); });
  await go(t, '/examprep/practice?topic=r050-ta4');
  await t.locator('.ep-q-prompt').waitFor();
  await t.waitForTimeout(400);
  assert.ok(opened.size <= 3, 'fetched ' + opened.size);
  const total = await t.locator('.ep-nav-q').count();
  assert.ok(total > 20);
  await t.locator('.ep-nav-q').nth(total - 1).click();
  await t.locator('.ep-q-prompt').waitFor();
  await t.waitForTimeout(300);
  assert.ok(opened.size <= 5, 'fetched ' + opened.size);
  ok(`a pupil opens a topic of ${total} questions and only the ones reached are sent`);

  // Specials 01 as a pupil: look at every question.
  const v = await person('pupil');
  const special = papers.find((p) => p.series === 'special');
  await go(v, '/examprep/mocks/' + special.id);
  await v.getByRole('button', { name: /Start the paper/ }).click();
  await v.locator('.ep-q-prompt').waitFor();
  await shot(v, 'specials-q1', true);
  const n = await v.locator('.ep-nav-q').count();
  for (let i = 0; i < n; i++) {
    await v.locator('.ep-nav-q').nth(i).click();
    assert.ok((await v.locator('.ep-q-prompt').textContent()).length > 10);
    if (i === 1) await shot(v, 'specials-q2', true);
    if (await v.locator('.ep-player-main table select').count()) await shot(v, 'specials-justify', true);
  }
  ok(`a pupil opens Specials 01: all ${n} questions show`);

  // Quick Marks, and the data types table with a justification drop-down.
  const p = await person('pupil');
  await go(p, '/examprep/practice?set=quick&course=j836-r050');
  await p.getByRole('button', { name: /^Start 20 questions/ }).click();
  await p.locator('.ep-q-prompt').waitFor();
  assert.match(await p.locator('.ep-player-title').textContent(), /of 20/);
  let seen = false;
  for (let i = 0; i < 20; i++) {
    await p.locator('.ep-nav-q').nth(i).click();
    if (!seen && (await p.locator('.ep-player-main table select').count())) {
      seen = true;
      const s = p.locator('.ep-player-main table select').first();
      await s.selectOption({ index: 1 });
      assert.ok(await p.locator('.ep-cell-chosen').first().isVisible());
      await shot(p, 'quick-marks-justification', true);
    }
    if (i === 0) await shot(p, 'quick-marks', true);
  }
  ok('Quick Marks gives 20 self-marking questions' + (seen ? ', with a justification drop-down' : ''));

  // A protected exam: made by the administrator, sat by a pupil.
  const secret = 'Only the mark scheme says this sentence.';
  const src = all.find((q) => q.kind === 'choice' && q.spec === '1.1');
  const [base] = await admin('preview', { ids: [src.id] });
  const q = await admin('save_question', { question: { ...base, id: 'secret-1', prompt: 'Protected check question?', visibility: 'protected', answer: { ...base.answer, why: secret } }, expected: null });
  await admin('set_status', { entity: 'question', ids: ['secret-1'], status: 'published' });
  const paper = await admin('save_paper', { paper: { id: 'secret-paper', unit: 'j836-r050', series: 'mock', number: 9, title: 'Protected check', minutes: 10, marks: q.marks, visibility: 'protected', feedback: 'on_release', sections: [{ title: 'Section A', items: [{ id: 'secret-1' }] }] }, expected: null });
  await admin('set_status', { entity: 'paper', ids: [paper.id], status: 'published' });
  const g = await person('pupil');
  const replies = [];
  g.on('response', async (r) => { if (r.url().includes('/rpc/')) replies.push(await r.text().catch(() => '')); });
  await go(g, '/examprep/secure/secret-paper');
  await shot(g, 'secure-start');
  await g.getByRole('button', { name: /start/i }).first().click();
  await g.getByText('Protected check question?').first().waitFor();
  await g.locator('.ep-player-main input[type="radio"], .ep-player-main [role="radio"], .ep-player-main .ep-option').first().click();
  await g.waitForTimeout(1500);
  await shot(g, 'secure-sitting');
  await g.getByRole('button', { name: /submit|finish/i }).last().click();
  await g.getByRole('button', { name: /submit/i }).last().click();
  await g.waitForTimeout(1200);
  await shot(g, 'secure-submitted');
  assert.ok(replies.join('').includes('Protected check question?'));
  assert.ok(!replies.join('').includes(secret), 'the answer reached the browser before release');
  ok('a pupil sits a protected exam; the answer never reaches the browser');
  await admin('release_feedback', { id: 'secret-paper', release: true });
  await g.reload();
  await g.waitForTimeout(1500);
  await shot(g, 'secure-released');
  assert.ok(replies.join('').includes(secret), 'feedback shows after release');
  ok('after release the same pupil sees the mark scheme');

  // Database down: menus and progress work, and questions say why they do not.
  const off = await person('pupil');
  await off.route(API + '/**', (r) => r.abort());
  await go(off, '/examprep/mocks/gep1');
  await off.getByRole('button', { name: /Start the paper/ }).click();
  await off.getByText(/could not be loaded/).waitFor();
  await go(off, '/examprep/spec/j277');
  await off.getByRole('heading', { name: 'Computer Science', exact: true }).waitFor();
  await go(off, '/examprep/practice?topic=r050-ta4');
  await off.getByRole('button', { name: 'Try again' }).waitFor();
  await off.unroute(API + '/**');
  await off.getByRole('button', { name: 'Try again' }).click();
  await off.locator('.ep-q-prompt').waitFor();
  ok('with the database unreachable, menus still work, questions say so, and Try again recovers');
  assert.deepEqual(errors, []);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
