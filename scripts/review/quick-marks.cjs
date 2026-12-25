// Browser check of the whole Quick Marks journey on four screen sizes, against
// the real database functions. Restart the server before each run.
//   node scripts/review/question-bank-server.mjs 54399 &
//   VITE_SUPABASE_URL=http://localhost:54399 VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_x npx vite --port 4260 &
//   CHROME=... SHOTS=dir node scripts/review/quick-marks.cjs [admin|screens|journey]
const { chromium } = require(process.env.PW ?? 'playwright-core');
const assert = require('node:assert/strict');
const BASE = process.env.BASE ?? 'http://localhost:4260/#';
const API = process.env.API ?? 'http://localhost:54399';
const SHOTS = process.env.SHOTS;
const ONLY = process.argv[2];
const part = (name) => !ONLY || ONLY === name;
const SIZES = { desktop: [1440, 900], laptop: [1366, 768], tablet: [820, 1180], phone: [390, 844] };

(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const errors = [];
  const ok = (s) => console.log('✓ ' + s);
  const sql = async (q) => (await fetch(API + '/sql', { method: 'POST', body: q })).json();
  async function person(role, size = 'desktop', extra = {}) {
    const [width, height] = SIZES[size];
    const ctx = await b.newContext({ viewport: { width, height }, hasTouch: size === 'phone' || size === 'tablet', ...extra });
    if (role) {
      const session = await (await fetch(API + '/session?as=' + role)).text();
      await ctx.addInitScript(([k, v]) => localStorage.getItem(k) || localStorage.setItem(k, v), ['sb-localhost-auth-token', session]);
    }
    const p = await ctx.newPage();
    p.setDefaultTimeout(10000);
    p.on('pageerror', (e) => errors.push(`${role} ${size}: ${e.message}`));
    p.on('dialog', (d) => d.accept());
    return p;
  }
  const go = (p, path) => p.goto(BASE + path);
  const shot = async (p, name, fullPage = false) => { if (SHOTS) { await p.waitForTimeout(250); await p.screenshot({ path: `${SHOTS}/${name}.png`, fullPage }); } };
  const fits = async (p, what) => {
    const wide = await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1 ? [] : [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1).slice(0, 6).map((e) => `${e.tagName}.${e.getAttribute('class')}`));
    assert.deepEqual(wide, [], what + ' scrolls sideways');
  };
  const kept = (p) => p.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter((k) => k.includes('examprep.quick.v1')).map((k) => [k, localStorage.getItem(k)])));
  const button = (p, name, o = {}) => p.getByRole('button', { name, ...o });

  const rpc = async (role, fn, action, payload) => (await fetch(`${API}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { authorization: 'Bearer ' + role }, body: JSON.stringify({ action, payload }) })).json();
  // ------------------------------------ the administrator publishes the drafts
  if (part('admin')) {
  const a = await person('admin');
  await go(a, '/content-admin/terms?course=j836-r050');
  await a.getByText('139 shown').waitFor();
  await button(a, 'Select all shown').click();
  await button(a, 'Publish 139').click();
  await a.locator('.ca-toast').getByText(/139 terms are now published/).waitFor();
  await a.getByLabel('Search terminology').fill('user testing');
  await a.locator('.ca-open', { hasText: 'Representative users' }).first().click();
  await a.getByLabel('Example').fill('Pupils try a revision app and say where they got stuck.');
  await shot(a, 'admin-term');
  await a.locator('.ca-modal').getByRole('button', { name: 'Save', exact: true }).click();
  await a.locator('.ca-toast').getByText(/everywhere the word is used/).waitFor();
  await a.getByRole('link', { name: 'Lesson pages' }).click();
  await a.getByText('1.1 Design tools', { exact: true }).waitFor();
  await button(a, 'Select all shown').click();
  await button(a, 'Publish 27').click();
  await a.locator('.ca-toast').getByText(/27 pages are now published/).waitFor();
  await shot(a, 'admin-pages');
  await a.locator('.ca-open', { hasText: '3.5.3' }).click();
  await a.locator('.ca-modal').getByRole('button', { name: 'Preview' }).click();
  await a.locator('.ca-modal').getByRole('heading', { name: 'Technical and user testing' }).waitFor();
  await shot(a, 'admin-page');
  await a.locator('.ca-modal').getByRole('button', { name: 'Close' }).click();
  await a.getByRole('link', { name: 'Diagrams' }).click();
  await a.getByText('34 shown').waitFor();
  await shot(a, 'admin-diagrams');
  await a.locator('.ca-gallery button', { hasText: 'mm-library' }).click();
  await a.locator('.ca-modal').getByText(/Used in: qm-mm-types/).waitFor();
  await a.locator('.ca-modal').getByRole('button', { name: 'Close' }).click();
  await go(a, '/content-admin/questions?course=j836-r050&edit=qm-mm-types');
  await a.getByLabel('Section that opens').waitFor();
  assert.equal(await a.getByLabel('Section that opens').inputValue(), 'Types of mind map');
  await shot(a, 'admin-question', true);
  await button(a, 'Preview').first().click();
  await a.locator('.ep-q-prompt').waitFor();
  await button(a, 'Close preview').click();
  await go(a, '/content-admin/history');
  await a.getByText(/Term edited/).first().waitFor();
  ok('an administrator edits and publishes terms, lesson pages and diagrams, and sees each change in the history');
  }
  await rpc('admin', 'question_admin', 'set_status', { entity: 'question', ids: (await sql(`select id from qbank.questions where id like 'qm-%'`)).map((r) => r.id), status: 'published' });
  await rpc('admin', 'learning_admin', 'set_term_status', { ids: (await sql('select id from qbank.terms')).map((r) => r.id), status: 'published' });
  await rpc('admin', 'learning_admin', 'set_page_status', { ids: (await sql(`select unit_id || '/' || spec_ref id from lessons.topic_pages`)).map((r) => r.id), status: 'published' });

  /** Opens a test made of chosen questions, as "Retry" does. */
  async function chosen(p, list, id) {
    const qs = await sql(`select q.id, q.version v, q.marks max, q.topic_id topic, q.subtopic_id subtopic, q.spec_ref spec from qbank.questions q join unnest(array[${list.map((x) => `'${x}'`)}]) with ordinality o(id, n) on o.id = q.id order by o.n`);
    const now = new Date().toISOString();
    const session = { id, course: 'j836-r050', title: 'Browser check', filters: { source: 'chosen', size: qs.length }, startedAt: now, updatedAt: now, status: 'open', seconds: 0, index: 0, questions: qs };
    await rpc(p.role, 'examprep_quick', 'save', { session });
    await go(p, '/examprep/progress');
    await p.locator('#quick').waitFor();
    await p.locator('#quick').getByText('Browser check').first().waitFor();
    await go(p, '/examprep/quick/' + id);
    await p.locator('.ep-q-prompt').waitFor();
  }

  // ----------------------------------------- the pictures and the matching
  if (part('screens')) {
  const [hci] = await sql(`select content, answer from qbank.questions where id = 'qm-hci-areas'`);
  await Promise.all(Object.keys(SIZES).map(async (size, who) => {
    const p = await person('p' + (who + 1), size);
    p.role = 'p' + (who + 1);
    await chosen(p, ['qm-mm-types', 'qm-hci-areas', 'qm-test-kinds', 'qm-vis-label', 'qm-vis-notes', 'qm-wire-label', 'qm-flow-gap'], 'sizes-' + size);
    // Mind maps: tap a name, then the diagram it belongs on.
    assert.match(await p.locator('.ep-player-main').innerText(), /Name each diagram/i);
    const main = p.locator('.ep-player-main');
    for (const [n, name] of ['Library', 'Presentation', 'Tunnel timeline'].entries()) {
      await main.locator('.ep-chip', { hasText: name }).click();
      // The first by its picture, the others by the box below it.
      if (n) await main.locator('.ep-gallery > * .ep-slot-btn').nth(n).click();
      else await main.locator('.ep-gallery .ep-label-badge').first().click();
    }
    await fits(p, size + ' mind maps');
    await shot(p, size + '-mindmaps', size !== 'desktop');
    await button(p, /^Check/).click();
    await main.getByText(/3 (out of|\/|of) 3/).first().waitFor();
    // HCI: lines stay on their items when the window changes.
    await p.locator('.ep-nav-q').nth(1).click().catch(() => button(p, /^Next/).first().click());
    await p.getByText('Use each option once.').first().waitFor();
    const left = p.locator('.ep-lm-left .ep-match-item');
    const right = p.locator('.ep-match-item.right');
    assert.equal(await left.count(), 6, size + ' left ' + (await left.count()));
    const shown = await right.allInnerTexts();
    for (let i = 0; i < 6; i++) {
      const want = hci.content.right[hci.answer.pairs[i]];
      await left.nth(i).click();
      await right.nth(shown.findIndex((t) => t.includes(want))).click();
    }
    const gap = () => p.evaluate(() => {
      const box = document.querySelector('.ep-match-lines').getBoundingClientRect();
      const middle = (e) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; };
      const left = [...document.querySelectorAll('.ep-lm-left')].map(middle);
      const lines = [...document.querySelectorAll('.ep-match-lines line')].map((l) => Number(l.getAttribute('y1')) + box.top);
      return { n: lines.length, worst: Math.max(...lines.map((y) => Math.min(...left.map((m) => Math.abs(m - y))))) };
    });
    let g = await gap();
    assert.ok(g.n >= 6 && g.worst < 4, size + ' lines ' + JSON.stringify(g));
    await shot(p, size + '-hci', size !== 'desktop');
    const [w, h] = SIZES[size];
    await p.setViewportSize({ width: Math.round(w * 0.86), height: h });
    await p.waitForTimeout(300);
    g = await gap();
    assert.ok(g.worst < 4, size + ' lines after resizing ' + JSON.stringify(g));
    await p.setViewportSize({ width: w, height: h });
    await button(p, /^Check/).click();
    await p.locator('.ep-player-main').getByText(/6 (out of|\/|of) 6/).first().waitFor();
    for (const [i, name] of [[2, 'testing'], [3, 'poster'], [4, 'notes'], [5, 'wireframe'], [6, 'flowchart']]) {
      if (await p.locator('.ep-nav-q').nth(i).isVisible()) await p.locator('.ep-nav-q').nth(i).click();
      else await button(p, /^Next/).first().click();
      await p.waitForTimeout(350);
      await fits(p, `${size} ${name}`);
      await shot(p, `${size}-${name}`, size !== 'desktop');
    }
    await p.context().close();
  }));
  ok('mind maps, matching, sorting, posters, wireframes and flowcharts fit all four screen sizes, and lines stay joined after a resize');
  }

  // ------------------------------------------------------------ the journey
  if (part('journey')) {
  const p = await person('pupil', 'laptop');
  await go(p, '/examprep/spec/j836-r050');
  await p.locator('a[href*="/examprep/quick"]').first().click();
  await p.getByRole('heading', { name: 'Quick Marks' }).waitFor();
  assert.equal(await button(p, '20', { exact: true }).getAttribute('aria-pressed'), 'true');
  await shot(p, 'setup', true);
  await p.getByText('One specification point').click();
  await p.locator('.ep-qm-select select').selectOption('3.5.3');
  await button(p, '5', { exact: true }).click();
  await button(p, /^Start 5 questions/).click();
  await p.locator('.ep-q-prompt').waitFor();
  const testId = p.url().split('/').pop();
  const prompt = () => p.locator('.ep-q-prompt').innerText();
  assert.equal(new Set(await p.locator('.ep-nav-q').allInnerTexts()).size, 5);

  // Find the sorting question, half-answer it, then use every kind of help.
  let at = -1;
  for (let i = 0; i < 5 && at < 0; i++) {
    await p.locator('.ep-nav-q').nth(i).click();
    await p.locator('.ep-q-prompt').waitFor();
    if (await p.locator('.ep-term').count()) at = i;
  }
  assert.ok(at >= 0, 'no information button in the test');
  await p.locator('.ep-term').first().click();
  await p.locator('.ep-term-box').waitFor();
  await shot(p, 'term');
  await p.keyboard.press('Escape');
  const before = await prompt();
  const option = p.locator('.ep-player-main').locator('.ep-choice, .ep-chip').first();
  await option.click();
  const mineBefore = await p.locator('.ep-player-main .on, .ep-player-main .used').allInnerTexts();
  await button(p, 'Read the lesson').click();
  await p.locator('.ep-drawer h3, .ep-drawer h2').first().waitFor();
  await p.locator('.ep-reading').waitFor();
  assert.ok((await p.locator('.ep-reading').innerText()).length > 150, 'the lesson is empty');
  await shot(p, 'lesson');
  await p.keyboard.press('Escape');
  await p.locator('.ep-drawer').waitFor({ state: 'detached' });
  assert.equal(await prompt(), before);
  assert.deepEqual(await p.locator('.ep-player-main .on, .ep-player-main .used').allInnerTexts(), mineBefore);
  await button(p, 'Revise flashcards').click();
  await p.locator('.ep-minideck').waitFor();
  await button(p, 'Show the answer').click();
  await shot(p, 'cards');
  await p.keyboard.press('Escape');
  await button(p, /hint/i).first().click();
  ok('a definition, the lesson and flashcards open beside a question, and the question is still there afterwards');

  // Leave and come back: same place, same answers.
  await go(p, '/dashboard');
  await go(p, '/examprep/quick');
  await p.getByRole('heading', { name: 'Carry on' }).waitFor();
  await p.locator('.ep-qm-open a').first().click();
  await p.locator('.ep-q-prompt').waitFor();
  assert.equal(await prompt(), before);
  ok('an unfinished test carries on where it was left');

  // Answer what can be answered with the first option, then finish.
  for (let i = 0; i < 4; i++) {
    await p.locator('.ep-nav-q').nth(i).click();
    await p.locator('.ep-q-prompt').waitFor();
    const main = p.locator('.ep-player-main');
    if (await main.locator('.ep-choice').count()) await main.locator('.ep-choice').first().click();
    else if (await main.locator('.ep-zone').count()) { await main.locator('.ep-chip').first().click(); await main.locator('.ep-zone-head').first().click(); }
    if (i < 3 && (await button(p, /^Check/).count()) && (await button(p, /^Check/).first().isEnabled())) await button(p, /^Check/).first().click();
  }
  await p.locator('.ep-nav-q').nth(4).click();
  await button(p, 'Finish test').first().click();
  if (await p.locator('.ep-ask').count()) { await shot(p, 'finish'); await button(p, 'Finish and see results').click(); }
  await p.waitForURL(/\/results$/);
  await p.locator('.ep-qm-hero').waitFor();
  const page = await p.locator('.ep-qm-results').innerText();
  for (const t of ['Fully correct', 'Partly correct', 'Incorrect', 'Not answered', 'Time taken', 'Answered with help', 'Marks by topic', 'Marks by subtopic', 'What to revise next', 'Review all answers', 'Attempt similar questions', 'Start another Quick Marks test', 'Return to dashboard'])
    assert.ok(page.includes(t), 'results leave out ' + t);
  await p.waitForTimeout(900);
  await shot(p, 'results', true);
  const helped = Number((await p.locator('.ep-qm-stats div', { hasText: 'Answered with help' }).locator('dd').innerText()));
  assert.ok(helped >= 1);
  await button(p, /Read the lesson/).first().click();
  await p.locator('.ep-reading').waitFor();
  await p.keyboard.press('Escape');
  ok('finishing opens the results with marks, counts, time, help used, topics and what to revise');

  const first = await kept(p);
  const mine = Object.entries(first).find(([k]) => k.endsWith(testId));
  assert.equal(JSON.parse(mine[1]).status, 'finished');
  await p.getByRole('link', { name: 'Review all answers' }).click();
  await p.locator('.ep-q-prompt').waitFor();
  await p.getByText(/You scored|You did not answer/).first().waitFor();
  await shot(p, 'review');
  await button(p, 'Results').first().click();
  await p.locator('.ep-qm-hero').waitFor();
  await button(p, 'Retry mistakes').click();
  await p.locator('.ep-q-prompt').waitFor();
  const retry = p.url().split('/').pop();
  assert.notEqual(retry, testId);
  const fresh = JSON.parse(Object.entries(await kept(p)).find(([k]) => k.endsWith(retry))[1]);
  assert.ok(fresh.questions.every((q) => q.value === undefined && q.score === undefined), 'a new test starts with old answers');
  await button(p, 'Finish test').first().click();
  await button(p, 'Finish and see results').click();
  await p.locator('.ep-qm-hero').waitFor();
  await go(p, '/examprep/progress#quick');
  await p.locator('#quick').scrollIntoViewIfNeeded();
  await p.locator('#quick').getByText(/Retry:/).first().waitFor();
  await shot(p, 'history', true);
  assert.equal(Object.entries(await kept(p)).find(([k]) => k.endsWith(testId))[1], mine[1], 'the first test changed');
  ok('review, retry and history work; the first test is untouched and the retry starts blank');

  // Another computer: the same history, from the account.
  await p.waitForTimeout(600);
  const q = await person('pupil', 'tablet');
  await go(q, '/examprep/progress');
  await q.locator('#quick').getByText(/Retry:/).first().waitFor();
  await go(q, `/examprep/quick/${testId}/results`);
  await q.locator('.ep-qm-hero').waitFor();
  assert.equal(await q.locator('.ep-qm-score').innerText(), await (async () => { await go(p, `/examprep/quick/${testId}/results`); await p.locator('.ep-qm-score').waitFor(); return p.locator('.ep-qm-score').innerText(); })());
  await fits(q, 'tablet results');
  await shot(q, 'tablet-results', true);
  ok('the same tests and marks appear on another computer');

  // A fresh mixed test of 20.
  await go(p, '/examprep/quick');
  await button(p, /^Start 20 questions/).click();
  await p.locator('.ep-q-prompt').waitFor();
  assert.equal(await p.locator('.ep-nav-q').count(), 20);
  assert.equal(await p.locator('.ep-nav-q.done, .ep-nav-q.right, .ep-nav-q.wrong').count(), 0);
  await shot(p, 'mixed');
  ok('a new mixed test has 20 questions and no old answers');

  // Phone and dark mode.
  const d = await person('pupil', 'phone', { colorScheme: 'dark' });
  await d.addInitScript(() => { localStorage.setItem('itcraft.theme', '"dark"'); });
  await go(d, '/examprep/quick');
  await button(d, /^Start 20/).waitFor();
  await fits(d, 'phone set-up');
  await shot(d, 'phone-setup', true);
  await go(d, '/examprep/progress');
  await d.locator('#quick').getByText(/Retry:/).first().waitFor();
  await go(d, `/examprep/quick/${testId}/results`);
  await d.locator('.ep-qm-hero').waitFor();
  await d.waitForTimeout(900);
  await fits(d, 'phone results');
  await shot(d, 'phone-results', true);
  // A visitor can take a sample test; it stays on this computer.
  const v = await person(null, 'phone');
  await go(v, '/examprep/quick');
  await button(v, /^Start \d+/).click();
  await v.locator('.ep-q-prompt').waitFor();
  await fits(v, 'visitor question');
  ok('set-up and results fit a phone, and a visitor can take a sample test');

  // Exam papers: no help unless the teacher allowed it.
  await go(p, '/examprep/mocks');
  const paper = (await sql(`select id from qbank.papers where status = 'published' and unit_id = 'j836-r050' limit 1`))[0].id;
  await go(p, '/examprep/mocks/' + paper);
  await button(p, /Start the paper/).click();
  await p.locator('.ep-q-prompt').waitFor();
  assert.equal(await button(p, 'Read the lesson').count(), 0);
  assert.equal(await p.locator('.ep-term').count(), 0);
  ok('a full paper offers no help');
  }
  assert.deepEqual(errors, []);
  ok('no page errors');
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
