// The assessment builder: section marks, clearing a loaded paper, moving
// questions with a mouse and a finger, and previewing them.
//   node scripts/review/question-bank-server.mjs 54399 &
//   VITE_SUPABASE_URL=http://localhost:54399 VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_x npx vite --port 4260 &
//   CHROME=... SHOTS=dir node scripts/review/section-marks.cjs
// Start the test API again before each run.
const { chromium } = require(process.env.PW ?? 'playwright-core');
const assert = require('node:assert/strict');
const BASE = process.env.BASE ?? 'http://localhost:4260/#', API = process.env.API ?? 'http://localhost:54399', SHOTS = process.env.SHOTS;
const sql = async (q) => { const out = await (await fetch(API + '/sql', { method: 'POST', body: q })).json(); if (out?.message) throw new Error(out.message); return out; };
const PAPERS = "select md5(string_agg(p::text, '|' order by p.id)) h from qbank.papers p", QUESTIONS = "select md5(string_agg(q::text, '|' order by q.id)) h from qbank.questions q";

async function journey(browser, session, name, viewport, touch) {
  const ok = (s) => console.log(`✓ ${name}: ${s}`);
  const ctx = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch });
  await ctx.addInitScript((v) => localStorage.setItem('sb-localhost-auth-token', v), session);
  const p = await ctx.newPage(), errors = [];
  p.setDefaultTimeout(15000);
  p.on('pageerror', (e) => errors.push(e.message));
  const shot = (n) => SHOTS && p.screenshot({ path: `${SHOTS}/${name}-${n}.png` });
  const b = (n, exact = true) => p.getByRole('button', { name: n, exact }), bar = p.locator('.pb-secs'), dialog = p.getByRole('dialog'), rows = (i) => p.locator('.pb-order > section').nth(i).locator('li:not(.none)');
  const text = (i, n) => rows(i).nth(n).locator('.pb-line > span > span').innerText();
  const saved = async () => { await p.waitForTimeout(300); if (touch) await p.waitForTimeout(3500); else await p.locator('.pb-saved', { hasText: /^Saved$/ }).waitFor(); };
  const wide = async () => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'nothing runs off the side');
  try {
    // Targets first, then a ready-made paper compared with them.
    await p.goto(BASE + '/teacher/assessments/new?type=mock&way=paper');
    await p.locator('.pb-more .tw-rows button').first().waitFor();
    if (touch) await b('Close this panel').click();
    await b('Set section marks').click();
    await b('OCR R050: A 15, B 55').click();
    assert.equal(await dialog.getByLabel('Section B marks').inputValue(), '55');
    await shot('1-targets'); await wide();
    await dialog.getByRole('button', { name: 'Save' }).click();
    assert.match(await bar.innerText(), /Section A\s+0 of 15 marks, 0 questions\s+15 marks to add/);
    if (touch) await b('Question bank panel').click();
    await p.locator('.pb-more .tw-rows button').first().click();
    await bar.getByText('20 of 15 marks').waitFor();
    assert.match(await bar.innerText(), /5 marks over[\s\S]*50 of 55 marks[\s\S]*5 marks to add/);
    ok('sets 15 and 55, and compares a ready-made 20 and 50 paper with them');

    if (!touch) await b('Questions').click();
    await rows(0).first().waitFor(); await shot('2-questions'); await wide();
    // Buttons, then dragging, then straight to another section.
    const [one, two, three, four] = [await text(0, 0), await text(0, 1), await text(0, 2), await text(0, 3)];
    await b('Move question 1 down').click();
    assert.deepEqual([await text(0, 0), await text(0, 1)], [two, one]);
    const grip = rows(0).nth(0).locator('.pb-grip');
    await p.locator('.pb-order').evaluate((el) => { el.scrollTop += el.querySelector('[data-line]').getBoundingClientRect().top - el.getBoundingClientRect().top; });
    const from = await grip.boundingBox(), to = await rows(0).nth(2).boundingBox();
    const x = from.x + from.width / 2, y = from.y + from.height / 2, end = to.y + to.height - 6;
    if (touch) {
      const c = await ctx.newCDPSession(p), send = (type, yy) => c.send('Input.dispatchTouchEvent', { type, touchPoints: yy === undefined ? [] : [{ x, y: yy }] });
      await send('touchStart', y); for (let i = 1; i <= 8; i++) await send('touchMove', y + ((end - y) * i) / 8); await shot('3-dragging'); await send('touchEnd');
    } else { await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x, end, { steps: 8 }); await shot('3-dragging'); await p.mouse.up(); }
    await p.waitForTimeout(150);
    assert.deepEqual([await text(0, 0), await text(0, 1), await text(0, 2), await text(0, 3)], [one, three, two, four], 'dragged below the third');
    await b('Move question 1 to another place').click();
    await dialog.locator('select').nth(0).selectOption({ label: 'Section B' });
    await dialog.locator('select').nth(1).selectOption('0');
    await b('Move it').click();
    assert.equal(await text(1, 0), one);
    assert.match(await bar.innerText(), /19 of 15 marks[\s\S]*51 of 55 marks/);
    ok('moves questions with buttons, by dragging, and to another section');

    // Preview: from a row, then through the paper, with the answer on request.
    await b('Preview question 2').click();
    await dialog.getByText('2 of 30').waitFor(); await dialog.getByText('Read aloud').waitFor();
    await shot('4-preview'); await wide();
    await dialog.getByRole('button', { name: 'Next' }).click();
    await dialog.getByText('3 of 30').waitFor();
    await b('Show the answer').click(); await b('Hide the answer').waitFor();
    await dialog.getByRole('button', { name: 'Close' }).click();
    await bar.getByRole('button', { name: 'Preview' }).click(); await dialog.getByText(/of 30/).waitFor(); await dialog.getByRole('button', { name: 'Close' }).click();
    ok('previews one question and steps through the rest');

    // Clear, undo, clear again and save; it must stay cleared when opened again.
    await saved();
    await bar.getByRole('button', { name: 'Clear' }).click(); await shot('5-clear'); await wide();
    assert.ok(await dialog.getByRole('checkbox').isChecked());
    await b('Clear it').click();
    await p.getByText('No questions yet').waitFor();
    await b('Undo').click(); await bar.getByText('19 of 15 marks').waitFor();
    await bar.getByRole('button', { name: 'Clear' }).click(); await b('Clear it').click();
    await saved();
    const id = /edit=([\w-]+)/.exec(p.url())[1];
    assert.equal((await sql(`select coalesce(sum(jsonb_array_length(tasks)), 0)::int n from lessons.blocks where lesson_id = '${id}'`))[0].n, 0);
    await p.reload(); await bar.getByText('0 of 15 marks').waitFor(); await p.getByText('No questions yet').waitFor();
    assert.match(await bar.innerText(), /0 of 55 marks/);
    ok('clears, undoes, and stays cleared with its section marks after a reload');

    // Filled from the bank to the section marks.
    if (touch) await b('Question bank panel').click();
    await p.locator('.pb-side').getByRole('button', { name: 'Build for me' }).click();
    await p.getByText('Section A: 15 marks', { exact: true }).waitFor(); await shot('6-build');
    await b('Build the paper').click();
    await bar.getByText('15 of 15 marks').waitFor(); await bar.getByText('55 of 55 marks').waitFor();
    if (touch) await b('Close this panel').click();
    await shot('7-filled'); await wide();
    await saved(); await p.reload(); await bar.getByText('55 of 55 marks').waitFor();
    ok('builds each section to its marks, and keeps it');

    // A chosen section takes new questions; clearing without the sections leaves one plain list.
    if (touch) await b('Question bank panel').click(); 
    const side = p.locator('.pb-side').first();
    await side.getByRole('button', { name: 'Question bank' }).click();
    await side.locator('.bk-list li').first().waitFor();
    await side.getByLabel('Add to').selectOption({ index: 0 });
    await side.locator('.bk-list input[type=checkbox]:not(:checked)').first().check();
    await bar.getByText(/mark(s)? over/).waitFor();
    if (touch) await b('Close this panel').click();
    await b('Assign online').click(); await p.getByText('does not match your section marks yet').waitFor();
    await dialog.getByRole('button', { name: 'Close' }).click();
    await bar.getByRole('button', { name: 'Clear' }).click(); await dialog.getByRole('checkbox').uncheck(); await b('Clear it').click();
    await b('Set section marks').waitFor(); assert.doesNotMatch(await bar.innerText(), /Section A/);
    ok('adds to the chosen section, warns before assigning, and clears completely');
    assert.deepEqual(errors, []);
  } catch (e) { await shot('failed'); throw new Error(`${name}: ${e.message}`); } finally { await ctx.close(); }
}

(async () => {
  const before = [await sql(PAPERS), await sql(QUESTIONS)], session = await (await fetch(API + '/session?as=teacher')).text();
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] });
  try {
    const done = await Promise.allSettled([journey(browser, session, 'laptop', { width: 1366, height: 800 }, false), journey(browser, session, 'phone', { width: 390, height: 844 }, true)]);
    for (const d of done) if (d.reason) { console.error('✗ ' + d.reason.message); process.exitCode = 1; }
  } finally { await browser.close(); }
  assert.deepEqual([await sql(PAPERS), await sql(QUESTIONS)], before);
  console.log('✓ the published papers and the question bank are exactly as they were');
})().catch((e) => { console.error(e); process.exitCode = 1; });
