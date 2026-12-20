// Round 3 acceptance demo for ExamPrep (dev server on :4260):
//   CHROME=/opt/pw-browsers/chromium SHOTS=dir node scripts/review/examprep-round3.cjs
const { chromium } = require(process.env.PW ?? 'playwright');
const assert = require('node:assert/strict');
const BASE = process.env.BASE ?? 'http://localhost:4260/#';
const SHOTS = process.env.SHOTS;
(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const errors = [];
  const page = async (vp = { width: 1366, height: 768 }) => {
    const p = await b.newPage({ viewport: vp });
    p.on('pageerror', (e) => errors.push(e.message));
    return p;
  };
  const shot = async (p, name, full = false) => SHOTS && p.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: full });
  const step = (s) => console.log('·', s);
  const go = async (p, path) => { await p.goto(BASE + path); await p.waitForTimeout(700); };

  step('10. existing records stay intact: an older saved state still loads');
  let p = await page();
  await go(p, '/examprep');
  await p.evaluate(() => {
    const k = Object.keys(sessionStorage).concat(Object.keys(localStorage)).find((x) => x.includes('examprep.v1'));
    const store = sessionStorage.getItem(k ?? '') !== null ? sessionStorage : localStorage;
    const key = k ?? 'examprep.v1';
    store.setItem(key, JSON.stringify({
      version: 1, qualification: 'j836-r050', responses: {}, flags: ['tl-a01'], reviewed: [],
      attempts: { 'tl-a01': [{ at: '2026-12-01T10:00:00Z', score: 1, max: 1, auto: true, mode: 'practice' }] },
      mocks: {}, mockHistory: [{ paper: 'gep1', mode: 'exam', at: '2026-12-01T10:00:00Z', score: 40, max: 70, pending: 0 }],
      settings: { textScale: 1, readable: false, reduceMotion: false, practiceTimer: false }, recent: [],
    }));
  });
  await go(p, '/examprep/progress');
  await p.reload(); await p.waitForTimeout(800);
  assert.ok(await p.getByText('Supported and independent work').isVisible());
  await shot(p, '10-progress-old-record', true);
  await p.close();

  step('1. every question number is visible and selectable (four screen sizes)');
  for (const [w, h] of [[1366, 768], [1280, 800], [1920, 1080], [390, 844]]) {
    p = await page({ width: w, height: h });
    await go(p, '/examprep/mocks/independent-01');
    await p.getByRole('button', { name: /Start the paper/ }).click();
    await p.waitForTimeout(600);
    if (w < 1100) await p.getByRole('button', { name: /Questions/ }).first().click();
    const r = await p.evaluate(() => {
      const nav = document.querySelector('.ep-navigator').getBoundingClientRect();
      return [...document.querySelectorAll('.ep-nav-q')].map((b) => {
        const x = b.getBoundingClientRect();
        return { t: b.textContent, ok: x.left >= nav.left - 1 && x.right <= nav.right + 1 && b.scrollWidth <= b.clientWidth + 1 };
      });
    });
    assert.ok(r.every((x) => x.ok), 'clipped: ' + r.filter((x) => !x.ok).map((x) => x.t));
    const labels = r.map((x) => x.t);
    assert.ok(labels.includes('15(a)') && labels.includes('23'), labels.join(' '));
    // the last question is reachable
    await p.locator('.ep-nav-q').last().click();
    await p.waitForTimeout(300);
    if (w >= 1100) assert.match(await p.locator('.ep-player-title span').textContent(), /Question 30 of 30/);
    await shot(p, `01-navigator-${w}x${h}`);
    await p.close();
  }

  step('2. guided and independent practice behave differently');
  p = await page();
  await go(p, '/examprep/practice?ids=os-15a,fm-17&support=full');
  assert.ok(await p.getByRole('group', { name: 'Word bank' }).first().isVisible());
  await shot(p, '02a-guided-table-wordbank');
  await p.getByRole('button', { name: /^Next/ }).click(); await p.waitForTimeout(300);
  assert.ok(await p.getByRole('group', { name: 'Sentence starters' }).isVisible());
  await shot(p, '02b-guided-sentence-starters');
  await go(p, '/examprep/practice?ids=os-15a,fm-17&support=none');
  assert.equal(await p.locator('.ep-bank').count(), 0, 'no word bank from memory');
  assert.ok(await p.getByLabel('Prevention measure, row 1').isVisible(), 'typed cell');
  await shot(p, '02c-independent-typed-table');

  step('3. plural and abbreviation variants are marked correctly');
  await go(p, '/examprep/practice?ids=fm-16b&support=none');
  const inputs = p.locator('.ep-short input');
  await inputs.nth(0).fill('Range checks');
  await inputs.nth(1).fill('TYPE CHECK.');
  await p.getByRole('button', { name: 'Check answer' }).click(); await p.waitForTimeout(300);
  assert.match(await p.locator('.ep-feedback, .ep-outcome, [class*=feedback]').first().textContent(), /2\s*\/\s*2|2 of 2|2 marks/);
  await shot(p, '03-plural-variants');

  step('4. storage classification with categories, sub-groups and a distractor');
  await go(p, '/examprep/practice?ids=r3-cls-storage-all');
  const place = async (card, zone) => {
    await p.locator('.ep-bank .ep-chip', { hasText: card }).first().click();
    await p.getByRole('button', { name: new RegExp('^Place .* in ' + zone.replace(/[()]/g, '\\$&')) }).click();
  };
  for (const [c, z] of [
    ['Hard disk drive (HDD)', 'Physical: internal'], ['Solid state drive (SSD)', 'Physical: internal'],
    ['Portable external', 'Physical: external'], ['USB flash drive', 'Physical: external'], ['SD memory card', 'Physical: external'],
    ['Optical disc', 'Physical: external'], ['Network attached storage', 'Physical: external'],
    ['Cloud storage', 'Logical (cloud)'], ['Online backup', 'Logical (cloud)'],
  ]) await place(c, z);
  await p.getByRole('button', { name: 'Check answer' }).click(); await p.waitForTimeout(300);
  assert.ok(await p.getByText(/3 of 3/).isVisible(), 'one mark per category, 3 / 3');
  await shot(p, '04-storage-classification', true);

  step('5. legislation table');
  await go(p, '/examprep/practice?ids=r3-law-table&support=reduced');
  const acts = ['Computer Misuse Act', 'Copyright, Designs and Patents Act', 'Data Protection Act', 'Freedom of Information Act', 'Health and Safety at Work Act'];
  for (let r = 0; r < 5; r++) {
    await p.locator('.ep-bank .ep-chip', { hasText: acts[r] }).first().click();
    await p.getByRole('button', { name: new RegExp(`^Act, row ${r + 1}: empty`) }).click();
    await p.getByLabel(`Reason, row ${r + 1}`).fill('Example reason ' + (r + 1));
  }
  await p.getByRole('button', { name: 'Check answer' }).click(); await p.waitForTimeout(300);
  await shot(p, '05-legislation-table', true);

  step('6. line matching: click to link, change a link, drag a connector');
  await go(p, '/examprep/practice?ids=r3-lm-checks');
  const left = (t) => p.locator('.ep-lm-left .ep-match-item', { hasText: t });
  const right = (t) => p.locator('[data-right]', { hasText: new RegExp('^' + t + '$') });
  await left('Range check').click(); await right('Verification').click();
  assert.equal(await p.locator('.ep-match-lines line').count(), 1);
  await left('Range check').click(); await right('Validation').click(); // change it
  assert.equal(await p.locator('.ep-match-lines line').count(), 1, 'replaced, not added');
  for (const [l, r] of [['Double entry', 'Verification'], ['Presence check', 'Validation'], ['Proofreading', 'Verification']]) {
    await left(l).click(); await right(r).click();
  }
  // drag Format check's connector onto Validation
  const dot = p.locator('.ep-lm-left', { hasText: 'Format check' }).locator('.ep-lm-dot');
  const a = await dot.boundingBox(); const t = await right('Validation').boundingBox();
  await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await p.mouse.down();
  await p.mouse.move(t.x + 20, t.y + t.height / 2, { steps: 8 }); await p.mouse.up();
  await p.waitForTimeout(200);
  assert.equal(await p.locator('.ep-match-lines line').count(), 5);
  await shot(p, '06a-lines-drawn');
  await p.getByRole('button', { name: 'Check answer' }).click(); await p.waitForTimeout(400);
  await shot(p, '06b-lines-marked');

  step('7. DesignCraft task saves its editable state and reopens');
  await go(p, '/examprep/practice?ids=os-12b&support=full');
  assert.ok(await p.getByRole('group', { name: 'Word bank' }).isVisible());
  await p.getByLabel('Mind map type').selectOption('tunnel');
  await p.getByRole('button', { name: 'Start design' }).click();
  await p.waitForTimeout(1500);
  assert.ok(await p.locator('.react-flow__node').first().isVisible(), 'partial canvas');
  await shot(p, '07a-guided-mindmap');
  await p.getByRole('button', { name: /Exit/ }).first().click(); await p.waitForTimeout(500);
  await go(p, '/examprep/practice?ids=os-12b&support=full');
  await p.waitForTimeout(1500);
  assert.ok(await p.locator('.react-flow__node').first().isVisible(), 'reopened with the saved design');
  await shot(p, '07b-reopened');

  step('8. papers have accurate totals, named by level');
  await go(p, '/examprep/mocks');
  const metas = await p.locator('.ep-p-meta').allTextContents();
  assert.ok(metas.length >= 6 && metas.every((m) => /90 minutes · 70 marks/.test(m)), metas.join('|'));
  for (const n of ['Guided Practice 01', 'Guided Practice 02', 'Intermediate Practice 01', 'Independent Practice Paper 01', 'Mock Examination 01', 'Mastery Challenge 01'])
    assert.ok(await p.getByText(n, { exact: true }).isVisible(), n);
  await shot(p, '08-papers-by-level', true);

  step('9. Mastery Challenge runs in exam mode only');
  await go(p, '/examprep/mocks/mastery-01');
  assert.ok(await p.getByText(/exam mode only/).isVisible());
  await shot(p, '09a-mastery-start');
  await p.getByRole('button', { name: /Start the paper/ }).click(); await p.waitForTimeout(600);
  await p.locator('.ep-nav-q', { hasText: '10(c)' }).click(); await p.waitForTimeout(300);
  await shot(p, '09b-mastery-question');

  step('flashcards: flip, type, rate');
  await go(p, '/examprep/flashcards');
  await shot(p, '11a-flashcards-home', true);
  await go(p, '/examprep/flashcards/study?topic=r050-ta4&set=all&mode=type');
  await p.locator('.ep-fc-type input').fill('White hats');
  await p.keyboard.press('Enter'); await p.waitForTimeout(700);
  assert.match(await p.locator('.ep-fc-verdict').textContent(), /Correct/);
  await shot(p, '11b-flashcard-typed');
  await p.keyboard.press('3'); await p.waitForTimeout(300);
  await go(p, '/examprep/flashcards/study?topic=r050-ta1&set=all&mode=flip');
  await p.keyboard.press('Space'); await p.waitForTimeout(700);
  await shot(p, '11c-flashcard-flipped');

  await b.close();
  assert.deepEqual(errors, [], 'page errors: ' + errors.join('\n'));
  console.log('ExamPrep round 3 acceptance passed');
})().catch((e) => { console.error(e); process.exit(1); });
