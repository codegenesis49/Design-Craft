// Learn Python journey: run and change an example, step through it, get the
// task wrong, then right, move on, and find the progress kept after a reload.
// Then checks phone width, dark mode and exam conditions.
//   CHROME=/usr/bin/google-chrome SHOTS=/tmp node scripts/review/labs-learn.cjs
const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: Number(process.env.DPR || 1) });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && !/favicon|cdn\.jsdelivr|ERR_TUNNEL|net::/.test(m.text() + m.location().url) && errors.push(m.text()));
  const shots = process.env.SHOTS || '/tmp';
  const base = process.env.BASE || 'http://localhost:4260/';
  const shot = (n) => p.screenshot({ path: `${shots}/${n}.png` });
  const fail = (m) => {
    console.error('FAIL:', m);
    process.exitCode = 1;
  };
  const write = async (box, code) => {
    await box.locator('.cm-content').click();
    await p.keyboard.press('Control+A');
    await p.keyboard.insertText(code);
  };

  await p.goto(base + '#/codecraft');
  await p.evaluate(() => localStorage.clear());
  await p.reload();
  await p.getByRole('link', { name: 'Start the first lesson' }).waitFor();
  await shot('learn-01-home');
  await p.getByRole('link', { name: 'Start the first lesson' }).click();
  await p.getByRole('heading', { name: 'Your first program' }).waitFor();

  // Examples run, can be changed and can be put back.
  const tries = p.getByRole('group', { name: 'Try it yourself' });
  const first = tries.first();
  await first.getByRole('button', { name: 'Run' }).click();
  await first.locator('.cx-done').waitFor({ timeout: 60000 });
  if (!(await first.locator('.cx-console pre').innerText()).includes('Hello, world!')) fail('example output');
  await write(first, 'print("Changed")');
  await first.getByRole('button', { name: 'Run' }).click();
  await p.waitForFunction(() => document.querySelector('.cx-console pre')?.textContent.includes('Changed'));
  await first.getByRole('button', { name: 'Undo changes' }).click();
  if (!(await first.locator('.cm-content').innerText()).includes('Hello, world!')) fail('undo changes');

  // Your turn: wrong, twice, then right.
  const turn = p.locator('.cx-turn');
  const check = turn.getByRole('button', { name: 'Check my answer' });
  await write(turn, 'print("Good morning")');
  await check.click();
  await turn.locator('.cx-not-yet').waitFor();
  if (await turn.getByRole('button', { name: 'Show an answer' }).count()) fail('answer offered too early');
  await check.click();
  await turn.getByRole('button', { name: 'Show an answer' }).waitFor();
  await shot('learn-02-not-yet');
  await write(turn, 'print("Good morning")\nprint("Good night")');
  await check.click();
  await turn.locator('.cx-correct').waitFor();
  await shot('learn-03-correct');
  await turn.getByRole('link', { name: /Next: Comments/ }).click();
  await p.getByRole('heading', { name: 'Comments', level: 1 }).waitFor();
  if ((await p.evaluate(() => scrollY)) !== 0) fail('next lesson should start at the top');
  await p.reload();
  await p.getByText('1 of 25 done').first().waitFor();

  // input() and step-through inside a lesson.
  await p.goto(base + '#/codecraft/learn/if-else');
  await p.getByRole('heading', { name: 'If and else' }).waitFor();
  await tries.first().getByRole('button', { name: 'Run' }).click();
  await tries.first().locator('.cx-input input').fill('14');
  await p.keyboard.press('Enter');
  await tries.first().locator('.cx-done').waitFor();
  await tries.first().getByRole('button', { name: 'Step through' }).click();
  await p.getByRole('button', { name: 'Next step' }).click();
  await p.locator('.cx-vars td').first().waitFor();
  await shot('learn-04-step-through');

  // Random numbers change from one Run to the next.
  await p.goto(base + '#/codecraft/learn/random');
  await p.getByRole('heading', { name: 'Random numbers' }).waitFor();
  await write(tries.first(), 'import random\nprint(random.randint(1, 10**9))');
  const seen = new Set();
  for (let i = 0; i < 2; i++) {
    await tries.first().getByRole('button', { name: 'Run' }).click();
    await p.waitForTimeout(700);
    seen.add(await tries.first().locator('.cx-console pre').innerText());
  }
  if (seen.size < 2) fail('random gave the same number twice');

  // Every lesson fits a phone, and every editor's line numbers line up.
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto(base + '#/codecraft/learn/print');
  await p.getByRole('button', { name: 'All lessons' }).click();
  await shot('learn-05-phone-menu');
  const links = await p.locator('.cx-learn aside a').evaluateAll((a) => a.map((x) => x.getAttribute('href')));
  if (links.length !== 25) fail(`${links.length} lessons listed`);
  for (const l of [...links, '#/codecraft', '#/codecraft/challenges', '#/codecraft/challenge/medals', '#/codecraft/traffic/sensor', '#/codecraft/python']) {
    await p.goto(base + (l.startsWith('#') ? l : '#' + l));
    await p.waitForTimeout(120);
    const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (wide > 0) fail(`${l} is ${wide}px too wide on a phone`);
  }
  await p.goto(base + '#/codecraft/learn/for-loops');
  await p.locator('.cx-turn').scrollIntoViewIfNeeded();
  await p.waitForTimeout(400);
  const off = await p.evaluate(() => {
    const n = [...document.querySelectorAll('.cx-turn .cm-lineNumbers .cm-gutterElement')].filter((e) => e.offsetHeight);
    const l = document.querySelector('.cx-turn .cm-line');
    return Math.abs(n[0].getBoundingClientRect().height - l.getBoundingClientRect().height);
  });
  if (off > 2) fail(`line numbers are ${off}px out`);
  await shot('learn-06-phone-task');

  // Exam conditions: no hints, no step-through.
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.goto(base + '#/codecraft/challenge/medals');
  await p.locator('.cx-details summary').click();
  await shot('learn-07-details');
  await p.getByLabel('How to work').selectOption('exam');
  if (await p.getByRole('button', { name: 'Hint' }).count()) fail('hints in exam conditions');
  await p.getByRole('button', { name: 'Check my code' }).click();
  await p.getByText(/Your score: \d out of 5/).waitFor({ timeout: 20000 });
  if (await p.locator('.cx-results li.fail').count()) fail('exam conditions should show only the score');

  if (errors.length) fail(errors.join('\n'));
  console.log(process.exitCode ? 'learn: FAILED' : 'learn: ok');
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
