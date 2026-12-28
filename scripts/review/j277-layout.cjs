// Browser check that J277 has the same ExamPrep layout as J836.
// Start the same two servers as quick-marks.cjs, then:
//   CHROME=... SHOTS=dir node scripts/review/j277-layout.cjs
const { chromium } = require(process.env.PW ?? 'playwright-core');
const assert = require('node:assert/strict');
const BASE = process.env.BASE ?? 'http://localhost:4260/#';
const API = process.env.API ?? 'http://localhost:54399';
const SHOTS = process.env.SHOTS;

(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const errors = [];
  const ok = (s) => console.log('✓ ' + s);
  async function person(role, [width, height] = [1440, 900]) {
    const ctx = await b.newContext({ viewport: { width, height } });
    const session = role && (await (await fetch(API + '/session?as=' + role)).text());
    await ctx.addInitScript((s) => {
      if (s && !localStorage.getItem('sb-localhost-auth-token')) localStorage.setItem('sb-localhost-auth-token', s);
    }, session);
    const p = await ctx.newPage();
    p.setDefaultTimeout(10000);
    p.on('pageerror', (e) => errors.push(e.message));
    return p;
  }
  const go = (p, path) => p.goto(BASE + path);
  const shot = async (p, name, fullPage = false) => { if (SHOTS) { await p.waitForTimeout(250); await p.screenshot({ path: `${SHOTS}/${name}.png`, fullPage }); } };
  const fits = async (p, what) => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), what + ' scrolls sideways');
  const look = (p) => p.evaluate(() => {
    const css = (q, keys) => { const e = document.querySelector(q), s = getComputedStyle(e), r = e.getBoundingClientRect(); return { q, x: r.x, w: r.width, ...Object.fromEntries(keys.map((k) => [k, s[k]])) }; };
    return [css('.ep-p-page', ['maxWidth']), css('h1', ['fontSize', 'fontFamily', 'fontWeight']), css('.ep-p-switch button', ['fontSize', 'padding']), css('.ep-quick', ['borderRadius', 'padding', 'backgroundColor']), css('.ep-p-list .ep-p-row', ['borderRadius', 'padding', 'backgroundColor', 'fontSize'])];
  });

  const p = await person('p1');
  await go(p, '/examprep/spec/j836-r050');
  await p.locator('.ep-p-list .ep-p-row').first().waitFor();
  const r050 = await look(p);
  await shot(p, 'j836-topics');
  await go(p, '/examprep/spec/j277');
  await p.locator('.ep-p-list .ep-p-row').first().waitFor();
  assert.deepEqual(await look(p), r050);
  assert.equal(await p.locator('.ep-p-list .ep-p-row').count(), 11);
  assert.equal(await p.getByRole('tab').count(), 2);
  await shot(p, 'j277-topics');
  await shot(p, 'j277-topics-full', true);
  ok('the J277 page has the same sizes, fonts, colours and tabs as J836');

  await p.getByRole('tab', { name: 'Full papers' }).click();
  await p.getByText('Practise a whole paper').waitFor();
  await shot(p, 'j277-papers');
  await p.getByRole('tab', { name: 'Topics' }).click();
  await p.getByRole('link', { name: /Computer networks, connections/ }).click();
  await p.getByRole('heading', { name: 'Specification points' }).waitFor();
  assert.match(await p.getByRole('link', { name: 'Open NetworkCraft' }).getAttribute('href'), /networkcraft/);
  assert.match(await p.getByRole('link', { name: /Read and Learn 1.3.1/ }).getAttribute('href'), /curriculum\/j277-p1\/1\.3\.1/);
  assert.equal(await p.evaluate(() => scrollY), 0, 'a new page starts at its top');
  await shot(p, 'j277-topic', true);
  await p.getByRole('link', { name: 'Practise the whole topic' }).click();
  await p.locator('.ep-q-prompt').waitFor();
  await p.locator('.ep-choice, .ep-question textarea, .ep-shorts').first().waitFor();
  await shot(p, 'j277-question');
  // Every question of the topic opens and shows its answer space.
  const n = await p.locator('.ep-nav-q').count();
  for (let i = 0; i < n; i++) {
    await p.locator('.ep-nav-q').nth(i).click();
    await p.locator('.ep-q-prompt').waitFor();
  }
  // Answer the first tick-one-box question.
  await p.locator('.ep-nav-q').first().click();
  await p.locator('.ep-choice').first().click();
  await p.getByRole('button', { name: 'Check answer' }).click();
  await p.locator('.ep-feedback').first().waitFor();
  // A written answer: compared with the model answer and marked by the pupil.
  for (let i = 0; i < n; i++) {
    await p.locator('.ep-nav-q').nth(i).click();
    if (await p.getByRole('button', { name: 'Submit for marking' }).count()) break;
  }
  await p.locator('.ep-question textarea').first().fill('A switch sends data to one device.');
  await p.getByRole('button', { name: 'Submit for marking' }).click();
  await p.locator('.ep-feedback').first().waitFor();
  await shot(p, 'j277-written');
  await p.getByRole('button', { name: 'Exit' }).click();
  await p.getByRole('heading', { name: 'Specification points' }).waitFor();
  await p.getByRole('link', { name: 'All topics' }).click();
  await p.getByText('1 of 9 done').or(p.getByText('1 of 8 done')).or(p.getByText('1 of 6 done')).first().waitFor();
  ok('a topic opens on its points, practice works and the card counts the answer');

  await p.locator('.ep-quick').click();
  await p.getByRole('button', { name: /^5$/ }).click();
  await shot(p, 'j277-quick');
  await p.getByRole('button', { name: /^Start/ }).click();
  await p.locator('.ep-q-prompt').waitFor();
  await p.getByRole('button', { name: 'Finish test' }).first().click();
  await p.getByRole('button', { name: 'Finish and see results' }).click();
  await p.getByRole('heading', { name: 'Marks by topic' }).waitFor();
  assert.match(await p.getByRole('link', { name: /Flashcards on/ }).first().getAttribute('href'), /j277\/flashcards\/study\?spec=\d\.\d\.\d/);
  await p.getByRole('link', { name: /Flashcards on/ }).first().click();
  await p.locator('.ep-fc, .ep-card, .ep-flash').first().waitFor().catch(() => {});
  assert.doesNotMatch(await p.locator('#ep-main').innerText(), /No cards|Nothing to/i);
  await go(p, '/examprep/spec/j277?view=progress');
  await p.getByRole('heading', { name: 'Topic mastery' }).waitFor();
  assert.equal(await p.locator('.ep-pt-row').count(), 12);
  await p.locator('#quick').getByRole('link', { name: /Results/ }).waitFor();
  await shot(p, 'j277-progress', true);
  await go(p, '/examprep/progress');
  await p.getByRole('heading', { name: 'Your progress will appear here' }).waitFor();
  ok('Quick Marks works for J277, results sit on its progress page and J836 progress is separate');

  for (const [from, want] of [['set=1.5', /topic=1\.5/], ['set=2', /paper=2/], ['set=retry', /set=review/]]) {
    await go(p, '/examprep/spec/j277?' + from);
    await p.waitForURL(want);
    await p.locator('.ep-q-prompt, .ep-empty h1').first().waitFor();
  }
  ok('older links still open the right practice');

  for (const [name, size, dark] of [['phone', [390, 844], false], ['dark', [1440, 900], true]]) {
    const v = await person(null, size);
    if (dark) {
      await go(v, '/examprep/spec/j277');
      await v.getByRole('button', { name: 'Use dark mode' }).click();
    }
    for (const [path, wait, as] of [['', '.ep-p-row', 'topics'], ['?view=papers', '.ep-level', 'papers'], ['/1.3', '.ep-p-point', 'topic'], ['?view=progress', '#quick', 'progress']]) {
      await go(v, '/examprep/spec/j277' + path);
      await v.locator(wait).first().waitFor();
      assert.equal(await v.locator('.ep-app').getAttribute('data-theme'), dark ? 'dark' : 'light');
      await fits(v, name + ' ' + as);
      await shot(v, `${name}-${as}`);
    }
  }
  ok('phone and dark mode fit');
  assert.deepEqual(errors, []);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
