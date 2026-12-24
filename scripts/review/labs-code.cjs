// CodeCraft traffic-light journey through the UI: run the starter, watch
// the replay, rewrite it with a loop and pass every check.
//   CHROME=/usr/bin/google-chrome SHOTS=/tmp node scripts/review/labs-code.cjs
const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 1500, height: 1000 } });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && !/favicon|cdn\.jsdelivr|ERR_TUNNEL|net::/.test(m.text() + m.location().url) && errors.push(m.text() + ' ' + m.location().url));
  const shots = process.env.SHOTS || '/tmp';
  const fail = (m) => { console.error('FAIL:', m); process.exitCode = 1; };
  const base = process.env.BASE || 'http://localhost:4260/';
  await p.goto(base + '#/codecraft/traffic/sequence');
  await p.evaluate(() => localStorage.clear());
  await p.reload();
  await p.waitForSelector('.cm-content');
  await p.getByRole('radio', { name: 'Amber', exact: true }).check();
  await p.getByRole('button', { name: 'Next step' }).click();
  await p.getByRole('button', { name: 'Run', exact: true }).click();
  await p.waitForSelector('.cc-j-lamp.amber.on, .cc-j-lamp.green.on', { timeout: 30000 });
  await p.waitForSelector('.cc-j-lamp.green.on', { timeout: 15000 });
  if (!(await p.locator('.cm-run-line').count())) fail('running line should be highlighted');
  await p.screenshot({ path: `${shots}/code-01-replay-green.png` });
  const loop = 'from junction import lights, wait\n\nfor cycle in range(3):\nlights.show("red")\nwait(5)\nlights.show("red+amber")\nwait(2)\nlights.show("green")\nwait(5)\nlights.show("amber")\nwait(3)\n';
  await p.locator('.cm-content').click();
  await p.keyboard.press('Control+A');
  await p.keyboard.press('Delete');
  // CodeMirror auto-indents after the colon; type line by line.
  for (const line of loop.split('\n')) {
    await p.keyboard.type(line);
    await p.keyboard.press('Enter');
  }
  await p.keyboard.press('Shift+Tab');
  await p.keyboard.type('lights.show("red")');
  await p.getByRole('button', { name: 'Check my code' }).click();
  await p.waitForSelector('.cx-results h2 small', { timeout: 30000 });
  const score = await p.locator('.cx-results h2 small').innerText();
  if (!score.includes('6 / 6')) fail('score ' + score + '\n' + (await p.locator('.cm-content').innerText()));
  await p.waitForTimeout(2500);
  await p.screenshot({ path: `${shots}/code-02-checked.png` });
  // Error reporting.
  await p.goto(base + '#/codecraft/python');
  await p.waitForSelector('.cm-content');
  await p.getByRole('button', { name: 'Run', exact: true }).click();
  await p.locator('.cx-input input').waitFor({ timeout: 30000 });
  await p.locator('.cx-input input').fill('Sam');
  await p.keyboard.press('Enter');
  await p.locator('.cx-done').waitFor({ timeout: 30000 });
  const out = await p.locator('.cx-console pre').innerText();
  if (!out.includes('Hello Sam 3')) fail('console output: ' + out);
  await p.screenshot({ path: `${shots}/code-03-console.png` });
  if (errors.length) fail(errors.join('\n'));
  console.log(process.exitCode ? 'code: FAILED' : 'code: ok');
  await b.close();
})();
