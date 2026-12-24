// Browser check of SQLCraft streaks. Run with the dev server on port 4260:
//   CHROME=/usr/bin/google-chrome node scripts/review/sql-streaks.cjs
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const SHOTS = process.env.SHOTS || '/tmp/shots';
const url = process.env.URL || 'http://localhost:4260/#/';

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/chromium',
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const p = await (await browser.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
  p.setDefaultTimeout(10000);
  const problems = [];
  p.on('pageerror', (e) => problems.push(e.message));
  const btn = (name) => p.getByRole('button', { name, exact: true }).first();
  const shot = (name) => p.screenshot({ path: `${SHOTS}/${name}.png` });
  const write = async (sql) => {
    await p.locator('.cm-content').fill(sql);
    await btn('Submit answer').click();
  };
  // The model answers come from the page's own "Show worked solution".
  const submitSolution = async () => {
    const first = p.getByRole('button', { name: 'Show worked solution' });
    if (!(await first.count())) return null;
    await first.click();
    const sql = await p.locator('.sql-question pre').innerText();
    await write(sql);
    return sql;
  };
  await p.goto(url + 'sqlcraft/challenges');
  await p.getByText('0 in a row').waitFor();
  await p.locator('.sql-pathway li a').first().click();
  const seen = [];
  for (let i = 1; i <= 5; i++) {
    await p.locator('.cm-content').waitFor();
    await p.waitForFunction(() => !document.body.innerText.includes('Loading practice database'));
    const { challenges } = await p.evaluate(() => import('/src/sqlcraft/challenges.ts'));
    const id = Number(p.url().split('/').pop());
    await write(challenges.find((c) => c.id === id).solution);
    if (i === 1 || i === 3 || i === 5) {
      const card = p.getByRole('dialog');
      await card.waitFor();
      seen.push(await card.getByRole('heading').innerText());
      await p.waitForTimeout(3000);
      await shot(`sql-0${(i + 1) / 2}-celebration-${i}`);
      if (i === 1) {
        await p.keyboard.press('Escape');
        await card.waitFor({ state: 'detached' });
        await shot('sql-04-solved');
        await p.getByRole('link', { name: 'Next question', exact: true }).click();
      } else await card.getByRole('link', { name: 'Next question' }).click();
      await card.waitFor({ state: 'detached' });
    } else {
      await p.getByText('Challenge complete.').waitFor();
      assert.equal(await p.getByRole('dialog').count(), 0, 'no interruption between milestones');
      await p.getByRole('link', { name: 'Next question', exact: true }).click();
    }
    await p.getByText(`${i} in a row`).waitFor();
  }
  assert.deepEqual(seen, ['Day 1: your streak has started!', "3 in a row! You're on fire!", '5 in a row! Blue flame!']);
  // A wrong answer ends the run but not the day streak.
  await p.waitForFunction(() => !document.body.innerText.includes('Loading practice database'));
  await write("SELECT 'wrong';");
  await p.getByText('0 in a row').waitFor();
  await p.getByText('Day streak: 1').waitFor();
  // Solving it afterwards starts a new run; solving it twice does not count twice.
  await submitSolution();
  await p.getByText('1 in a row').waitFor();
  await btn('Submit answer').click();
  await p.waitForTimeout(800);
  await p.getByText('1 in a row').waitFor();
  await p.reload();
  await p.getByText('1 in a row').waitFor();
  await p.goto(url + 'sqlcraft/progress');
  await p.getByText('Best run: 5').waitFor();
  await p.setViewportSize({ width: 390, height: 844 });
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scrolling');
  await shot('sql-05-progress-phone');
  assert.deepEqual(problems, []);
  await browser.close();
  console.log('SQLCraft streaks passed');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
