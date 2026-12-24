// CodeCraft Python journey: hub, a challenge with interactive input(),
// step-through, tests and marking, then the free Python editor.
//   CHROME=/usr/bin/google-chrome SHOTS=/tmp node scripts/review/labs-python.cjs
const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: Number(process.env.DPR || 1) });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && !/favicon|cdn\.jsdelivr|ERR_TUNNEL|net::/.test(m.text() + m.location().url) && errors.push(m.text()));
  const shots = process.env.SHOTS || '/tmp';
  const base = process.env.BASE || 'http://localhost:4260/';
  const fail = (m) => {
    console.error('FAIL:', m);
    process.exitCode = 1;
  };
  const type = async (code) => {
    const ed = p.locator('.cm-content').first();
    await ed.click();
    await p.keyboard.press('Control+A');
    await p.keyboard.press('Delete');
    await p.evaluate((c) => {
      const view = document.querySelector('.cm-content').cmView?.view;
      if (view) view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: c } });
    }, code);
    // Fallback when the editor view is not reachable: insert as text.
    if (!(await p.locator('.cm-content').first().innerText()).includes(code.split('\n')[0])) await p.keyboard.insertText(code);
  };

  await p.goto(base + '#/codecraft');
  await p.evaluate(() => localStorage.clear());
  await p.reload();
  await p.getByRole('link', { name: 'Start the first lesson' }).waitFor();
  await p.screenshot({ path: `${shots}/py-01-hub.png` });

  await p.goto(base + '#/codecraft/challenge/pass-or-fail');
  await p.getByRole('button', { name: 'Hint' }).click();
  await type('mark = int(input("Enter the mark: "))\nif mark >= 50:\n    print("Pass")\nelse:\n    print("Fail")\n');
  await p.getByRole('button', { name: 'Run', exact: true }).click();
  // input() waits: the console asks, we answer.
  const box = p.locator('.cx-input input');
  await box.waitFor({ timeout: 60000 });
  await box.fill('64');
  await p.keyboard.press('Enter');
  await p.locator('.cx-done').waitFor({ timeout: 20000 });
  const out = await p.locator('.cx-console pre').innerText();
  if (!/Enter the mark: 64\s+Pass/.test(out)) fail('console: ' + out);
  await p.getByRole('button', { name: 'Step through' }).click();
  await p.locator('.cx-steps').waitFor();
  await p.getByRole('button', { name: 'Next step' }).click();
  await p.getByRole('button', { name: 'Next step' }).click();
  const vars = await p.locator('.cx-vars').innerText();
  if (!vars.includes('64')) fail('step-through variables: ' + vars);
  await p.screenshot({ path: `${shots}/py-02-challenge-run.png` });
  await p.getByRole('button', { name: 'Check my code' }).click();
  await p.locator('.cx-results h2 small').waitFor({ timeout: 30000 });
  const score = await p.locator('.cx-results h2 small').innerText();
  if (!score.includes('4 / 4')) fail('score ' + score);
  await p.screenshot({ path: `${shots}/py-03-challenge-tested.png` });

  // A wrong boundary shows which test failed and why.
  await type('mark = int(input("Enter the mark: "))\nif mark > 50:\n    print("Pass")\nelse:\n    print("Fail")\n');
  await p.getByRole('button', { name: 'Check my code' }).click();
  await p.waitForFunction(() => document.querySelector('.cx-results h2 small')?.textContent?.includes('3 / 4'), null, { timeout: 30000 });
  if (!(await p.locator('.cx-results li.fail').count())) fail('no failing test shown');
  await p.screenshot({ path: `${shots}/py-04-boundary-feedback.png` });

  // Free editor with a friendly error.
  await p.goto(base + '#/codecraft/python');
  await type('age = input("Age? ")\nprint(age + 1)\n');
  await p.getByRole('button', { name: 'Run', exact: true }).click();
  await p.locator('.cx-input input').waitFor({ timeout: 60000 });
  await p.locator('.cx-input input').fill('13');
  await p.keyboard.press('Enter');
  await p.locator('.cx-error').waitFor({ timeout: 20000 });
  if (!(await p.locator('.cx-error').innerText()).includes('mixed text and a number')) fail('friendly error missing');
  await p.screenshot({ path: `${shots}/py-05-editor-error.png` });

  if (errors.length) fail(errors.join('\n'));
  console.log(process.exitCode ? 'python: FAILED' : 'python: ok');
  await b.close();
})();
