// CodeCraft journey for the puzzles, algorithms, Python Editor and cheat
// sheet, then phone width and dark mode.
//   CHROME=/usr/bin/google-chrome SHOTS=/tmp node scripts/review/labs-codecraft.cjs
const fs = require('node:fs');
const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: Number(process.env.DPR || 1) });
  p.setDefaultTimeout(20000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && !/favicon|cdn\.jsdelivr|ERR_TUNNEL|net::/.test(m.text() + m.location().url) && errors.push(m.text()));
  const shots = process.env.SHOTS || '/tmp';
  const base = process.env.BASE || 'http://localhost:4260/';
  const shot = (n, fullPage = false) => p.screenshot({ path: `${shots}/${n}.png`, fullPage });
  const go = (r) => p.goto(`${base}#/codecraft${r}`);
  const fail = (m) => {
    console.error('FAIL:', m);
    process.exitCode = 1;
  };
  await go('');
  await p.evaluate(() => localStorage.clear());
  await p.reload();
  await p.getByRole('link', { name: 'Start the first lesson' }).waitFor();

  // Predict: a wrong choice explains itself, the right one can be run.
  await go('/puzzles');
  await p.getByRole('heading', { name: 'Code puzzles' }).waitFor();
  await shot('cc-02-puzzles', true);
  await p.getByRole('link', { name: /Changing score/ }).click();
  await p.locator('.cx-choices button').nth(0).click();
  await p.getByText('Not yet.').waitFor();
  await p.locator('.cx-choices button').nth(1).click();
  await p.getByText('Correct!').waitFor();
  await p.getByRole('button', { name: 'Run', exact: true }).click();
  await p.locator('.cx-done').waitFor({ timeout: 60000 });
  await shot('cc-03-predict');

  // Order: drag one line, then use the arrows.
  await go('/puzzle/hot-or-cold');
  await p.getByRole('button', { name: 'Check my answer' }).click();
  await p.locator('.cx-not-yet').waitFor();
  const want = ['temp = int', 'if temp', '    print("Hot', 'else', '    print("Cold'];
  const lines = () => p.locator('.cx-order pre').allInnerTexts();
  const first = (await lines()).findIndex((l) => l.startsWith(want[0]));
  await p.locator('.cx-order li').nth(first).dragTo(p.locator('.cx-order li').nth(0));
  if (!(await lines())[0].startsWith(want[0])) fail('dragging a line did not move it: ' + (await lines()).join(' | '));
  for (let i = 0; i < want.length; i++)
    for (let at = (await lines()).findIndex((l) => l.startsWith(want[i])); at > i; at--) await p.getByRole('button', { name: `Move line ${at + 1} up` }).click();
  await p.getByRole('button', { name: 'Check my answer' }).click();
  await p.locator('.cx-correct').waitFor();
  await shot('cc-04-order');

  // Trace: wrong boxes turn red, then all right.
  await go('/puzzle/trace-total');
  const boxes = p.locator('.cx-trace input');
  const right = ['5', '5', 'Total 5', '2', '7', 'Total 7', '4', '11', 'Total 11'];
  for (let i = 0; i < 9; i++) await boxes.nth(i).fill(i === 4 ? '2' : right[i]);
  await p.getByRole('button', { name: 'Check my answer' }).click();
  await p.getByText('1 box is wrong').waitFor();
  await shot('cc-05-trace');
  await boxes.nth(4).fill('7');
  await p.getByRole('button', { name: 'Check my answer' }).click();
  await p.locator('.cx-correct').waitFor();

  // Algorithms: watch to the end, then answer every question.
  await go('/algorithms');
  await p.getByRole('heading', { name: 'Searching and sorting' }).waitFor();
  await shot('cc-06-algorithms');
  for (const slug of ['linear-search', 'binary-search', 'bubble-sort', 'insertion-sort', 'merge-sort']) {
    await go('/algorithms/' + slug);
    await p.locator('.cx-stage').waitFor();
    const n = await p.getByRole('slider', { name: 'Step' }).getAttribute('max');
    for (let i = 0; i < Math.ceil(n / 2); i++) await p.getByRole('button', { name: 'Next step' }).click();
    await p.waitForTimeout(650);
    if ((await p.locator('.cx-stage').count()) !== 1) fail(slug + ': more than one list on the page');
    await shot(`cc-07-${slug}`, slug === 'binary-search');
  }
  await go('/algorithms/bubble-sort');
  await p.getByRole('button', { name: 'OCR exam language' }).click();
  await p.locator('.cx-two .cm-content', { hasText: 'endwhile' }).waitFor();
  await p.getByRole('button', { name: 'Use my own' }).click();
  await p.getByLabel('Numbers').fill('3, cat');
  await p.getByRole('button', { name: 'Use these' }).click();
  await p.getByRole('alert').waitFor();
  await p.getByLabel('Numbers').fill('3, 1, 2');
  await p.getByRole('button', { name: 'Use these' }).click();
  await p.getByRole('button', { name: 'Test me' }).click();
  await p.locator('.cx-quiz-count').waitFor();
  for (let q = 0; q < 40 && (await p.locator('.cx-quiz-count').count()); q++) {
    const m = /Compare (\d+) and (\d+)/.exec(await p.locator('.cx-quiz .cx-say').innerText());
    const yes = m ? +m[1] > +m[2] : !(await p.locator('.cx-quiz .cx-say').innerText()).includes('no swaps');
    await p.locator('.cx-answers button', { hasText: yes ? 'Yes' : 'No' }).click();
    await p.locator('.cx-yes').waitFor();
    if (q === 1) await shot('cc-08-test-me');
    await p.locator('.cx-quiz').getByRole('button', { name: 'Next' }).click();
  }
  await p.getByText('You know how this algorithm works.').waitFor();
  await p.getByRole('button', { name: 'Open in the editor' }).click();

  // Editor: the code arrives, runs with Ctrl + Enter, and is kept.
  await p.getByLabel('Name', { exact: true }).waitFor();
  if ((await p.getByLabel('Name', { exact: true }).inputValue()) !== 'Bubble sort') fail('algorithm did not open in the editor');
  await p.locator('.cm-content').click();
  await p.keyboard.press('Control+Enter');
  await p.locator('.cx-out', { hasText: '[1, 2, 3]' }).waitFor({ timeout: 60000 });
  await p.getByRole('button', { name: 'New', exact: true }).click();
  await p.locator('.cm-content').click();
  await p.keyboard.insertText('print("mine")');
  const [down] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Download' }).click()]);
  if (down.suggestedFilename() !== 'new_program.py') fail('download name ' + down.suggestedFilename());
  if (!fs.readFileSync(await down.path(), 'utf8').includes('print("mine")')) fail('download contents');
  await p.locator('input[type=file]').setInputFiles({ name: 'homework.py', mimeType: 'text/x-python', buffer: Buffer.from('print("from a file")\r\n') });
  await p.locator('.cm-content', { hasText: 'from a file' }).waitFor();
  await p.getByRole('button', { name: 'Delete' }).click();
  await p.getByRole('button', { name: 'Yes, delete' }).click();
  await p.getByLabel('Example').selectOption({ label: 'Star pattern' });
  await p.getByRole('button', { name: 'Run', exact: true }).click();
  await p.locator('.cx-out', { hasText: '*********' }).waitFor();
  await p.waitForTimeout(400);
  await shot('cc-09-editor');
  await p.reload();
  await p.getByLabel('Program').waitFor();
  const names = await p.getByLabel('Program').locator('option').allInnerTexts();
  if (names.join() !== 'My first program,Bubble sort,New program,Star pattern') fail('saved programs: ' + names);

  // Fix, with feedback that says what was printed.
  await go('/puzzle/one-short');
  await p.getByRole('button', { name: 'Check my answer' }).click();
  await p.locator('.cx-not-yet', { hasText: 'Your program printed' }).waitFor();
  await shot('cc-10-fix');

  await go('/cheat-sheet');
  await p.getByRole('heading', { name: 'Cheat sheet' }).waitFor();
  await shot('cc-11-cheat-sheet');
  await go('');
  await p.getByText('1 of 5 done').waitFor();
  await p.getByText('3 of 24 done').waitFor();
  await shot('cc-01-home');

  // Dark mode, then a phone.
  await p.getByRole('button', { name: 'Dark mode' }).click();
  await go('/algorithms/insertion-sort');
  for (let i = 0; i < 7; i++) await p.getByRole('button', { name: 'Next step' }).click();
  await p.waitForTimeout(650);
  await shot('cc-12-dark');
  await p.getByRole('button', { name: 'Dark mode' }).click();
  await p.setViewportSize({ width: 390, height: 844 });
  for (const r of ['', '/puzzles', '/puzzle/first-match', '/puzzle/count-the-passes', '/puzzle/trace-total', '/puzzle/never-ends', '/algorithms', '/algorithms/linear-search', '/algorithms/binary-search', '/algorithms/bubble-sort', '/algorithms/merge-sort', '/python', '/cheat-sheet', '/challenge/fizzbuzz']) {
    await go(r);
    await p.waitForTimeout(250);
    const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (wide > 0) fail(`${r || 'home'} is ${wide}px too wide on a phone`);
    if (/count-the|trace|merge|python|cheat/.test(r)) await shot('cc-13-phone' + r.replace(/\//g, '-'));
  }
  if (errors.length) fail(errors.join('\n'));
  console.log(process.exitCode ? 'codecraft: FAILED' : 'codecraft: ok');
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
