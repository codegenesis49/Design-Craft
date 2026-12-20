// ExamPrep end-to-end journey: qualification, topic, practice (MCQ, table,
// mind map, written self-marking, DesignCraft practical), progress, revision,
// technique, a timed mock in exam mode with submit and results, reload
// persistence, dark mode and mobile.
// Run with the dev server on :4260:
//   CHROME=/usr/bin/google-chrome SHOTS=/tmp node scripts/review/examprep.cjs
const { chromium } = require('playwright-core');
const assert = require('node:assert');

const BASE = 'http://localhost:4260/#';
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/chromium',
    args: ['--no-sandbox'],
  });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const shot = (n, full = false) =>
    p.screenshot({ path: `${process.env.SHOTS || '/tmp'}/ep-${n}.png`, fullPage: full });
  const step = (s) => console.log('·', s);
  const go = async (path) => {
    await p.goto(BASE + path);
    await p.waitForSelector('.ep-app');
    await p.waitForTimeout(300);
  };

  step('qualification picker');
  await go('/examprep');
  await p.getByRole('heading', { name: 'What are you revising for?' }).waitFor();
  assert.ok(await p.getByRole('button', { name: /J277/ }).isDisabled(), 'J277 not available yet');
  await shot('01-qualifications');
  await p.getByRole('button', { name: /J836/ }).click();
  await p.getByRole('heading', { name: 'Ready to start revising?' }).waitFor();
  await shot('02-home', true);

  step('topics and topic detail');
  await p.getByRole('navigation', { name: 'ExamPrep' }).getByRole('link', { name: 'Topics' }).click();
  await p.getByText('Not enough evidence yet').first().waitFor();
  await shot('03-topics', true);
  await go('/examprep/topics/r050-ta3');
  await shot('04-topic-ta3', true);
  await p.getByRole('button', { name: /Read and Learn/ }).click();
  await p.getByRole('dialog').waitFor();
  await shot('05-learn-sheet');
  await p.keyboard.press('Escape');

  step('practice: multiple choice');
  const mcq = 'tl-a09,gep1-1a,mm-attach,hw-1e';
  await go('/examprep/practice?ids=' + mcq);
  await p.locator('.ep-choice').first().waitFor();
  await shot('06-mcq');
  await p.locator('.ep-choice').nth(1).click();
  await p.getByRole('button', { name: 'Check answer' }).click();
  await p.locator('.ep-feedback').waitFor();
  await shot('07-mcq-feedback', true);

  step('practice: table');
  await p.getByRole('button', { name: 'Next' }).click();
  await p.locator('.ep-table').waitFor();
  const inputs = p.locator('.ep-table input.ep-input, .ep-table textarea');
  const n = await inputs.count();
  for (let i = 0; i < n; i++) await inputs.nth(i).fill(i % 2 ? 'Range check' : '12');
  // Word-bank cells: click a chip, then click the slot (no dragging needed).
  const slots = p.locator('.ep-table .ep-slot-btn');
  for (let i = 0; i < (await slots.count()); i++) {
    const chip = p.locator('.ep-bank .ep-chip:not(.used)').first();
    if (!(await chip.count())) break;
    await chip.click();
    await slots.nth(i).click();
  }
  await shot('08-table');
  await p.getByRole('button', { name: 'Check answer' }).click();
  await p.locator('.ep-feedback').waitFor();
  await shot('09-table-feedback', true);

  step('practice: mind map hierarchy by click-to-place');
  await p.getByRole('button', { name: 'Next' }).click();
  await p.locator('.ep-tree').waitFor();
  const firstChip = p.locator('.ep-bank .ep-chip').first();
  await firstChip.click();
  await p.locator('.ep-tree-branch .ep-zone-head').first().click();
  assert.ok((await p.locator('.ep-tree-branch .ep-placed').count()) >= 1, 'click-to-place works');
  await shot('10-mindmap');
  // Keyboard alternative: select with Enter, place with Enter.
  await p.locator('.ep-bank .ep-chip').first().focus();
  await p.keyboard.press('Enter');
  await p.locator('.ep-tree-branch .ep-zone-head').nth(1).focus();
  await p.keyboard.press('Enter');
  await p.getByRole('button', { name: 'Check answer' }).click();
  await p.locator('.ep-feedback').waitFor();
  await shot('11-mindmap-feedback', true);

  step('practice: written answer and self-marking');
  await p.getByRole('button', { name: 'Next' }).click();
  await p.locator('textarea.ep-answer').fill(
    'A questionnaire is quick to complete so more members reply, which means the centre gets more data.',
  );
  await p.getByRole('button', { name: 'Submit for marking' }).click();
  await p.locator('.ep-self').waitFor();
  await shot('12-self-assess', true);
  await p.locator('.ep-self .ep-check input').first().check();
  await p.getByRole('button', { name: 'Save my mark' }).click();
  await p.locator('.ep-score').waitFor();
  await shot('13-written-marked', true);

  step('practical in DesignCraft');
  await go('/examprep/practical');
  await shot('14-practical-list');
  await go('/examprep/practice?ids=pr-flow');
  await p.getByRole('button', { name: 'Start design' }).click();
  await p.locator('.ep-canvas .react-flow__renderer').waitFor({ timeout: 15000 });
  await p.waitForTimeout(800);
  await shot('15-practical-editor');

  step('progress and revision');
  await go('/examprep/progress');
  await p.getByRole('heading', { name: 'How you are doing' }).waitFor();
  await shot('16-progress', true);
  await go('/examprep/revision');
  await shot('17-revision', true);

  step('exam technique');
  await go('/examprep/technique');
  await shot('18-technique');
  await go('/examprep/technique/explain');
  await shot('19-technique-explain', true);

  step('mock in exam mode with extra time');
  await go('/examprep/mocks');
  await shot('20-mocks');
  await go('/examprep/mocks/tool-library');
  await p.getByText('Exam mode').click();
  await p.getByRole('button', { name: /25% extra/ }).click();
  await shot('21-mock-start', true);
  await p.getByRole('button', { name: /Start the paper/ }).click();
  await p.getByRole('timer', { name: 'Time remaining' }).waitFor();
  const t = await p.locator('.ep-timer-time').textContent();
  assert.match(t, /^1:5[23]:\d\d$|^11[23]:\d\d$/, 'countdown starts at 113 minutes, got ' + t);
  assert.equal(await p.getByRole('button', { name: 'Check answer' }).count(), 0, 'no checking in exam mode');
  await p.locator('.ep-choice').first().click();
  await p.locator('.ep-flag').click();
  const openNav = async () => {
    if (await p.locator('.ep-navigator[hidden]').count()) await p.getByRole('button', { name: /Questions/ }).click();
    await p.locator('.ep-navigator').waitFor();
  };
  await openNav();
  await shot('22-mock-exam');
  // Reload mid-paper: autosave keeps the answer and the timer.
  await p.reload();
  await p.getByRole('timer', { name: 'Time remaining' }).waitFor();
  assert.ok(await p.locator('.ep-choice.on').count(), 'answer survives reload');
  // Jump to the last question and finish.
  await openNav();
  await p.locator('.ep-nav-q').last().click();
  await p.getByRole('contentinfo').getByRole('button', { name: 'Finish paper' }).click();
  await p.locator('dialog.ep-dialog[open]').waitFor();
  await shot('23-mock-confirm');
  await p.getByRole('button', { name: 'Submit paper' }).click();
  await p.locator('.ep-results').waitFor();
  await shot('24-mock-results', true);

  step('persistence after reload');
  await go('/examprep/progress');
  assert.ok((await p.locator('.ep-stat strong').first().textContent()) !== '0', 'progress kept');

  step('dark mode and reading settings');
  await go('/examprep');
  await p.getByRole('button', { name: 'Use dark mode' }).click();
  await p.getByRole('button', { name: 'Reading settings' }).click();
  await shot('25-dark-settings');
  await p.keyboard.press('Escape');
  await p.getByRole('button', { name: 'Use light mode' }).click();

  step('mobile');
  await p.setViewportSize({ width: 390, height: 844 });
  await go('/examprep');
  await shot('26-mobile-home', true);
  await go('/examprep/practice?ids=mm-classify');
  await shot('27-mobile-player');

  console.log(errors.length ? 'page errors: ' + errors.join('\n') : 'no page errors');
  await b.close();
  if (errors.length) process.exit(1);
  console.log('ExamPrep journey passed');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
