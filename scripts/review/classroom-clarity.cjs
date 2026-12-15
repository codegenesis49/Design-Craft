// Walks through the FormCraft task card and the SQLCraft GCSE track.
// Run with the dev server on port 4260:
//   CHROME=/usr/bin/google-chrome node scripts/review/classroom-clarity.cjs
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const SHOTS = process.env.SHOTS || '/tmp/shots';
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/chromium',
    args: ['--no-sandbox'],
  });
  const p = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const url = process.env.URL || 'http://localhost:4260/#/';
  p.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
  p.setDefaultTimeout(8000);
  const shot = (name) =>
    p.screenshot({ path: `${SHOTS}/${name}.png` }).then(() => console.log('shot', name));

  // FormCraft challenge 3: follow the written steps exactly.
  await p.goto(url + 'formcraft/challenges');
  await p.getByText('Build it · Test it · Quiz').first().waitFor();
  await shot('formcraft-challenges');
  await p.goto(url + 'formcraft/challenges/3');
  await p.getByText('Your task:').waitFor();
  const f = p.frameLocator('iframe');
  await f.locator('[data-type=text].tool-item').click();
  await f.locator('#setLabel').fill('Year Group');
  await f.locator('#setDataType').selectOption('Integer');
  await f.locator('#valRangeEnabled').check();
  await f.locator('#valRangeMin').fill('7');
  await f.locator('#valRangeMax').fill('11');
  await f.locator('[data-type=submit].tool-item').click();
  await p.waitForTimeout(500);
  await p.getByRole('button', { name: 'Check requirements' }).click();
  await p.getByText('Configured correctly').waitFor();
  await shot('formcraft-task-build');
  // Test 12 in Preview: the expected message from the guide appears.
  await f.locator('.tab-btn[data-tab=test]').click();
  await f.locator('#testScreen input').first().fill('12');
  await f.locator('.test-submit-btn').click();
  await f.getByText('This value must be between the minimum and maximum values.').first().waitFor();
  for (let i = 1; i <= 5; i++) await p.getByLabel(`Test ${i} behaved as expected`).check();
  await p.locator('.skill-guide').evaluate((el) => (el.scrollTop = 520));
  await p.evaluate(() => window.scrollTo(0, 0));
  await shot('formcraft-task-test');
  // Quiz: one wrong answer first, then all correct.
  const quiz = p.locator('.skill-quiz');
  await quiz.nth(0).getByLabel('6 and 12').check();
  await quiz.nth(1).getByLabel('To check that < and <= were set up correctly').check();
  await quiz.nth(2).getByLabel('No', { exact: true }).check();
  await p.getByRole('button', { name: 'Check answers' }).click();
  await p.getByText('You scored 2 out of 3.').waitFor();
  await p.locator('.skill-guide').evaluate((el) => (el.scrollTop = el.scrollHeight));
  await p.evaluate(() => window.scrollTo(0, 0));
  await shot('formcraft-task-quiz');
  await quiz.nth(0).getByLabel('7 and 11').check();
  await p.getByRole('button', { name: 'Check answers' }).click();
  await p.getByText('You scored 3 out of 3.').waitFor();
  assert.equal(await p.locator('.skill-stages li[data-done=true]').count(), 3);

  // SQLCraft: GCSE track first; question pinned while scrolling.
  await p.goto(url + 'sqlcraft/challenges');
  await p.getByRole('heading', { name: /GCSE/ }).waitFor();
  await shot('sqlcraft-pathway');
  await p.goto(url + 'sqlcraft/challenges/33');
  await p.getByRole('heading', { name: /Score greater than 800/ }).waitFor();
  await p.getByText('Question 3 of 46').waitFor();
  await p.locator('summary').filter({ hasText: 'tblPlayers' }).waitFor();
  const editor = p.getByLabel('Write your SQL');
  await editor.click();
  await p.keyboard.insertText('SELECT Player, Score FROM tblPlayers WHERE Score > 800;');
  await p.getByRole('button', { name: 'Submit answer' }).click();
  await p.getByText('Challenge complete.').waitFor();
  await shot('sqlcraft-gcse-question');
  // On a short laptop screen the page scrolls; the question stays pinned.
  await p.setViewportSize({ width: 1280, height: 620 });
  await p.evaluate(() => window.scrollTo(0, 400));
  await p.waitForTimeout(300);
  assert.ok(await p.evaluate(() => window.scrollY > 50), 'page scrolled');
  const box = await p.locator('.sql-question').boundingBox();
  assert.ok(box && box.y < 5, 'question panel stays at the top: ' + box?.y);
  await shot('sqlcraft-question-pinned');
  await p.getByRole('link', { name: 'Next question' }).click();
  await p.getByText('Question 4 of 46').waitFor();
  await p.getByRole('heading', { name: /Genre is 'Science'/ }).waitFor();
  console.log('ok');
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
