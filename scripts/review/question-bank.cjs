// Browser check of content management against the real database functions.
//   node scripts/review/question-bank-server.mjs 54399 &
//   VITE_SUPABASE_URL=http://localhost:54399 VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_x npx vite --port 4260 &
//   CHROME=... SHOTS=dir node scripts/review/question-bank.cjs
const { chromium } = require(process.env.PW ?? 'playwright-core');
const assert = require('node:assert/strict');
const BASE = process.env.BASE ?? 'http://localhost:4260/#';
const API = process.env.API ?? 'http://localhost:54399';
const SHOTS = process.env.SHOTS;

(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const errors = [];
  async function person(role, viewport = { width: 1440, height: 900 }) {
    const ctx = await b.newContext({ viewport });
    if (role) {
      const session = await (await fetch(API + '/session?as=' + role)).text();
      await ctx.addInitScript(([k, v]) => localStorage.getItem(k) || localStorage.setItem(k, v), ['sb-localhost-auth-token', session]);
    }
    const p = await ctx.newPage();
    p.setDefaultTimeout(8000);
    p.on('pageerror', (e) => errors.push(`${role}: ${e.message}`));
    p.on('dialog', (d) => d.accept());
    return p;
  }
  const go = async (p, path) => { await p.goto(BASE + path); };
  const shot = (p, name) => SHOTS && p.screenshot({ path: `${SHOTS}/${name}.png` });
  const ok = (s) => console.log('✓ ' + s);
  const said = (p, text) => p.locator('.ca-toast').getByText(text).waitFor();

  for (const role of [null, 'pupil', 'teacher']) {
    const p = await person(role);
    await go(p, '/content-admin/questions');
    await p.getByRole('heading', { name: 'Administrators only' }).waitFor();
    if (role) {
      await go(p, '/dashboard');
      await p.locator('.dash-sidebar').first().waitFor();
      assert.equal(await p.getByRole('link', { name: 'Content management' }).count(), 0);
    }
    await p.context().close();
  }
  ok('visitor, pupil and teacher are refused and see no link');

  const a = await person('admin');
  await go(a, '/teacher/dashboard');
  await a.getByRole('link', { name: 'Content management' }).first().click();
  await a.getByText(/of \d+ questions/).waitFor();
  await shot(a, 'admin-questions');
  await a.getByLabel('Specification reference').selectOption('2.1');
  await a.getByLabel('Status', { exact: true }).selectOption('published');
  await a.getByText(/^20 of \d+ questions/).waitFor();
  ok('search by specification reference finds the 20 HCI questions for 2.1');

  // Write a question, preview it, answer it, publish it.
  await a.getByRole('button', { name: 'New question' }).click();
  await a.getByLabel('Question type').selectOption('short');
  await a.getByLabel('Question text').fill('State three browser-check fruits.');
  await a.getByLabel('Marks', { exact: true }).fill('3');
  await a.getByLabel('Answers the student gives').fill('3');
  await a.getByLabel('Accepted answers').fill('apple\npear | conference pear\nplum\ncherry');
  await a.getByLabel(/Mark fully automatically/).check();
  await a.getByLabel('Explanation').fill('These are all fruits.');
  await a.getByLabel('Tags').fill('quick-marks');
  await shot(a, 'admin-editor');
  await a.getByRole('button', { name: 'Preview', exact: true }).click();
  const boxes = a.locator('.ca-modal.full input[type="text"], .ca-modal.full .ep-player-main input');
  for (const [i, v] of ['apple', 'conference pear', 'brick'].entries()) await boxes.nth(i).fill(v);
  await a.getByRole('button', { name: 'Check answer' }).click();
  await a.locator('.ca-modal.full').getByText(/2\s*(\/|of|out of)\s*3/).first().waitFor();
  await shot(a, 'admin-preview');
  await a.getByRole('button', { name: 'Close preview' }).click();
  await a.getByRole('button', { name: 'Save and publish' }).click();
  await said(a, /Saved. Students see this version/);
  const id = (await a.locator('.ca-editor .ca-bar strong').first().textContent()).trim();
  const student = await person('pupil');
  const live = async () => (await (await fetch(API + '/rest/v1/rpc/examprep_questions', { method: 'POST', headers: { authorization: 'Bearer pupil' }, body: JSON.stringify({ ids: [id] }) })).json()).questions[0];
  assert.equal((await live()).prompt, 'State three browser-check fruits.');
  ok('a new question is previewed, marked automatically and published without a deployment');

  await a.getByLabel('Question text').fill('State three fruits for the browser check.');
  await a.getByRole('button', { name: 'Save and update live question' }).click();
  await a.getByText('Version 2').waitFor();
  assert.equal((await live()).prompt, 'State three fruits for the browser check.');
  await a.getByRole('button', { name: 'History' }).click();
  await a.getByRole('button', { name: /Version 1: created/ }).click();
  await a.getByText('Different from the newest version').waitFor();
  await shot(a, 'admin-history');
  await a.getByRole('button', { name: 'Restore this version' }).click();
  await a.getByText('Version 3').waitFor();
  assert.equal((await live()).prompt, 'State three browser-check fruits.');
  ok('an edit is live at once, and an earlier version can be restored');

  await a.getByRole('button', { name: 'Duplicate' }).click();
  await a.getByText('Copy of ' + id).waitFor();
  await a.getByRole('button', { name: 'Save', exact: true }).click();
  await said(a, /Students cannot see it until/);
  const copy = (await a.locator('.ca-editor .ca-bar strong').first().textContent()).trim();
  assert.notEqual(copy, id);
  ok('duplicating makes a separate draft');

  // Every question type opens in the form.
  await go(a, '/content-admin/questions?course=j836-r050');
  await a.getByText(/of \d+ questions/).waitFor();
  for (const kind of ['multi', 'match', 'table', 'label', 'categorise', 'hierarchy', 'written', 'practical', 'choice']) {
    await a.getByLabel('Type', { exact: true }).selectOption(kind);
    await a.locator('.ca-list button.ca-open').first().click();
    await a.getByRole('region', { name: 'Answer', exact: true }).waitFor();
    if (kind === 'table') await shot(a, 'admin-table-editor');
    await a.getByRole('button', { name: 'Preview', exact: true }).click();
    await a.locator('.ca-modal.full .ep-q-prompt').waitFor();
    await a.getByRole('button', { name: 'Close preview' }).click();
    await a.getByRole('button', { name: '← All questions' }).click();
  }
  ok('every question type opens in the editor and the student preview');

  // Paper builder: Specials 01, then a new paper made by dragging.
  await a.getByRole('link', { name: 'Papers' }).click();
  await a.getByRole('button', { name: /Specials 01/ }).click();
  await a.getByText('70 of 70 marks').waitFor();
  await a.getByText('Section A: 15 of 15').waitFor();
  await shot(a, 'admin-paper-builder');
  await a.getByRole('button', { name: /^Publish with \d+ draft questions/ }).click();
  await said(a, /Published. Students see it/);
  ok('Specials 01 adds up to 15 + 55 = 70 and publishes with its questions');
  await a.getByRole('button', { name: '← All papers' }).click();
  await a.getByRole('button', { name: 'New paper' }).click();
  await a.getByLabel('Scenario or title').fill('Browser check paper');
  await a.getByLabel('Total marks').fill('4');
  await a.getByLabel('Section A marks target').fill('3');
  await a.getByLabel('Section B marks target').fill('1');
  await a.getByLabel('Search', { exact: true }).fill('browser-check fruits');
  const bank = a.getByRole('complementary', { name: 'Question bank' });
  const drop = a.locator('.ca-section');
  await bank.locator('li', { hasText: 'published' }).first().dragTo(drop.nth(0));
  await a.getByText('Section A: 3 of 3').waitFor();
  await a.getByLabel('Search', { exact: true }).fill('');
  await a.getByLabel('Type', { exact: true }).selectOption('choice');
  await a.getByLabel('Add to').selectOption('1');
  await bank.getByRole('button', { name: /^Add:/ }).first().click();
  await a.getByText('4 of 4 marks').waitFor();
  await a.getByRole('button', { name: 'Number the questions' }).click();
  await a.getByRole('button', { name: 'Save', exact: true }).click();
  await said(a, 'Paper saved.');
  await a.getByText('Version 1').waitFor();
  await a.getByRole('button', { name: /^Move down: State three/ }).click();
  await a.getByText('Section B: 4 of 1').waitFor();

  await a.getByRole('button', { name: /^Move up: State three/ }).click();
  await a.getByText('Section A: 3 of 3').waitFor();
  await a.getByRole('button', { name: 'Preview', exact: true }).click();
  await a.locator('.ca-modal.full .ep-q-prompt').waitFor();
  await a.getByRole('button', { name: 'Close preview' }).click();
  ok('a paper is built by dragging and with buttons, with live totals');

  // Flashcards.
  await a.getByRole('link', { name: 'Flashcards' }).click();
  await a.getByRole('button', { name: 'New flashcard' }).click();
  await a.getByLabel('Front', { exact: true }).fill('Browser check card?');
  await a.getByLabel('Back', { exact: true }).fill('Yes.');
  await shot(a, 'admin-flashcard');
  await a.getByRole('button', { name: 'Save and publish' }).click();
  await said(a, 'Saved and published.');
  ok('a flashcard is written and published');

  // Coverage.
  await a.getByRole('link', { name: 'Coverage' }).click();
  await a.getByRole('heading', { name: 'Specification coverage' }).waitFor();
  await a.locator('.ca-coverage section').first().waitFor();
  await shot(a, 'admin-coverage');
  await a.getByRole('button', { name: 'Write a question' }).first().click();
  await a.getByText('New question').first().waitFor();
  await a.getByRole('button', { name: '← All questions' }).click();

  // Import: one good row, one bad row, then the same file again.
  await a.getByRole('link', { name: 'Import' }).click();
  const csv = 'id,spec,type,question,options,correct,explanation\nbrowser-1,1.1,choice,Imported by the browser check?,Yes;No,A,Because.\nbrowser-2,9.9,choice,Bad place,Yes;No,A,x\n';
  await a.locator('input[type="file"]').setInputFiles({ name: 'q.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await a.getByText('1 of 2 rows are ready').waitFor();
  await shot(a, 'admin-import');
  await a.getByRole('button', { name: 'Add 1 as drafts' }).click();
  await a.getByText('1 of 1 questions added').waitFor();
  await a.locator('input[type="file"]').setInputFiles({ name: 'q.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await a.getByRole('button', { name: 'Add 1 as drafts' }).click();
  await a.getByText('Skipped').waitFor();
  ok('import adds good rows as drafts, explains bad ones and never overwrites');

  await a.getByRole('link', { name: 'History' }).click();
  await a.getByRole('button', { name: /browser-check fruits|Browser check/ }).first().waitFor();
  await a.getByRole('link', { name: 'Scenarios' }).click();
  await a.locator('.ca-list button').first().click();
  await a.getByLabel('Paragraphs').waitFor();
  await a.keyboard.press('Escape');
  await a.getByRole('link', { name: 'Qualifications' }).click();
  await a.locator('summary').first().waitFor();
  // J277 uses its own preview.
  await a.getByLabel('Course').selectOption('j277');
  await a.getByRole('link', { name: 'Questions' }).click();
  await a.locator('.ca-list button.ca-open').first().click();
  await a.getByRole('button', { name: 'Preview', exact: true }).click();
  await a.locator('.ca-modal .cs-prompt').waitFor();
  await a.getByRole('button', { name: 'Close preview' }).click();
  ok('history, scenarios, qualifications and J277 questions open');

  // What the student gets.
  await go(student, '/examprep/spec/j836-r050');
  await student.getByRole('link', { name: 'Full papers' }).first().click();
  await student.getByText('Specials 01').first().waitFor();
  await shot(student, 'student-papers');
  await go(student, '/examprep/practice?set=quick&course=j836-r050');
  await student.getByRole('button', { name: /^Start 20 questions/ }).click();
  await student.locator('.ep-q-prompt').waitFor();
  await shot(student, 'student-quick-marks');
  ok('the student sees the published paper and Quick Marks');

  const phone = await person('admin', { width: 390, height: 844 });
  await go(phone, '/content-admin/questions?course=j836-r050');
  await phone.getByText(/of \d+ questions/).waitFor();
  assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'page scrolls sideways on a phone');
  await shot(phone, 'admin-phone');
  assert.deepEqual(errors, []);
  ok('no page errors');
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
