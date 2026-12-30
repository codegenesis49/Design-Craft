// ExamPrep end-to-end journey: qualification, topic, practice (MCQ, table,
// mind map, written self-marking, DesignCraft practical), progress, revision,
// technique, a timed mock in exam mode with submit and results, reload
// persistence, dark mode and mobile.
// Run with the dev server on :4260:
//   CHROME=/usr/bin/google-chrome SHOTS=/tmp node scripts/review/examprep.cjs
const { chromium } = require('playwright-core');
const assert = require('node:assert');

const BASE = process.env.BASE ?? 'http://localhost:4260/#';
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/chromium',
    args: ['--no-sandbox'],
  });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  // ExamPrep needs an account: a student of the test server.
  const API = process.env.API ?? 'http://localhost:54399';
  const session = await (await fetch(API + '/session?as=p1')).text();
  await ctx.addInitScript((v) => location.protocol === 'about:' || localStorage.getItem('sb-localhost-auth-token') || localStorage.setItem('sb-localhost-auth-token', v), session);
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

  step('specifications');
  await go('/examprep');
  await p.getByRole('heading', { name: 'Exam prep' }).waitFor();
  await shot('01-specifications');
  await p.getByRole('button', { name: /J836/ }).click();
  await p.getByRole('heading', { name: 'R050 IT in the digital world' }).waitFor();
  await shot('02-spec-topics', true);
  await p.getByRole('tab', { name: 'Full papers' }).click();
  await p.getByRole('tabpanel', { name: 'Full papers' }).waitFor();
  await shot('03-spec-papers', true);
  await p.getByRole('tab', { name: 'Topics' }).click();

  step('topic: specification points');
  await p.getByRole('link', { name: /Data and testing/ }).click();
  await p.getByRole('heading', { name: 'Specification points' }).waitFor();
  await shot('04-topic-points', true);
  await p.getByRole('link', { name: /Practise 3\.2\.3 Validation tools/ }).click();
  await p.getByText('3.2.3 Validation tools').first().waitFor();
  await shot('04b-spec-point-practice');
  await p.getByRole('button', { name: 'Exit' }).click();

  step('notes and learning steps');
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
  // Off unless the student asks; then its clock starts, and stops while they are away.
  await p.getByRole('button', { name: /Start the paper/ }).click();
  await p.getByRole('button', { name: 'Show timer' }).waitFor();
  assert.equal(await p.getByRole('timer').count(), 0, 'no timer to begin with');
  const secs = async () => (await p.locator('.ep-timer-time').textContent()).split(':').reduce((t, x) => t * 60 + Number(x), 0);
  await p.waitForTimeout(3000);
  await p.getByRole('button', { name: 'Show timer' }).click();
  assert.ok(await secs() >= 5398, 'the clock starts when it is asked for');
  await p.locator('.ep-choice').first().click();
  await p.waitForTimeout(3000);
  const was = await secs();
  await p.getByRole('button', { name: 'Save and exit' }).click();
  await p.waitForTimeout(5000);
  await p.getByRole('link', { name: /In progress/ }).first().click();
  await p.getByRole('timer').waitFor();
  assert.ok(Math.abs(await secs() - was) <= 1, 'the clock stopped while the paper was closed');
  assert.ok(await p.locator('.ep-choice.on').count(), 'the answer is still there');
  await p.getByRole('button', { name: 'Hide timer' }).click();
  await p.reload();
  await p.getByRole('button', { name: 'Show timer' }).waitFor();
  // Starting again: empty answers and a new clock.
  await go('/examprep/mocks/tool-library');
  p.once('dialog', (d) => d.accept().catch(() => undefined));
  await p.getByText('Exam mode').click();
  await p.getByRole('button', { name: /25% extra/ }).click();
  await shot('21-mock-start', true);
  await p.getByRole('button', { name: /Start the paper/ }).click();
  await p.getByRole('timer', { name: 'Time remaining' }).waitFor();
  const t = await p.locator('.ep-timer-time').textContent();
  assert.match(t, /^1:5[23]:\d\d$|^11[23]:\d\d$/, 'countdown starts at 113 minutes, got ' + t);
  assert.equal(await p.locator('.ep-choice.on').count(), 0, 'a second go starts empty');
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

  step('new OCR formats: draw a line, tick two, labelled parts, follow the figure');
  await go('/examprep/practice?ids=ta4hw-2,ta4hw-3,wb1-mind-2,rev-4d');
  const L = (t) => p.locator('.ep-match-item', { hasText: t });
  await L('Phishing').click(); await L('Sending emails').click();
  await L('Shoulder surfing').click(); await L('Watching someone').click();
  await L('Baiting').click(); await L('infected USB').click();
  assert.equal(await p.locator('.ep-match-lines line').count(), 3);
  await p.getByRole('button', { name: 'Check answer' }).click();
  await p.getByText('3 / 3 marks').waitFor();
  await shot('24b-draw-a-line', true);
  await p.getByRole('button', { name: 'Next' }).click();
  await p.getByRole('checkbox', { name: /Spyware/ }).click();
  await p.getByRole('checkbox', { name: /Trojan/ }).click();
  assert.ok(await p.getByRole('checkbox', { name: /Phishing/ }).isDisabled(), 'only two ticks');
  await p.getByRole('button', { name: 'Check answer' }).click();
  await p.getByText('2 / 2 marks').waitFor();
  await p.getByRole('button', { name: 'Next' }).click();
  await p.getByLabel('Advantages', { exact: true }).fill('Easy to add new ideas');
  await p.getByLabel('Disadvantages').fill('Can get cluttered');
  await shot('24c-labelled-parts');
  await p.getByRole('button', { name: 'Next' }).click();
  await p.locator('.ep-figure-box svg[role=img]').waitFor();
  await p.getByRole('textbox').first().fill('Limit reached');
  await p.getByRole('button', { name: 'Check answer' }).click();
  await p.getByText('1 / 1 mark').waitFor();
  await shot('24d-follow-figure', true);

  step('persistence after reload');
  await go('/examprep/progress');
  assert.ok((await p.locator('.ep-stat strong').first().textContent()) !== '0', 'progress kept');

  step('dark mode and reading settings');
  await go('/examprep');
  await p.getByRole('button', { name: 'Use dark mode' }).click();
  await p.getByRole('button', { name: 'Reading and display settings' }).click();
  await shot('25-dark-settings');
  await p.getByRole('button', { name: 'Blue' }).click();
  await p.getByRole('checkbox', { name: /Reading ruler/ }).check();
  await p.keyboard.press('Escape');
  await p.mouse.move(400, 300);
  await p.locator('.ep-ruler').waitFor();
  await go('/examprep/spec/j836-r050/r050-ta3');
  await p.mouse.move(400, 520);
  await shot('25b-blue-ruler');
  await p.getByRole('button', { name: 'Reading and display settings' }).click();
  await p.getByRole('button', { name: 'Cream' }).click();
  await p.getByRole('checkbox', { name: /Reading ruler/ }).uncheck();
  await p.keyboard.press('Escape');

  step('mobile');
  await p.setViewportSize({ width: 390, height: 844 });
  await go('/examprep/spec/j836-r050/r050-ta3');
  await shot('26-mobile-topic', true);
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
