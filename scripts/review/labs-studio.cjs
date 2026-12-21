// Teacher builds a mixed-lab assignment, two pupils complete parts of it,
// and the teacher reviews scores, objectives and misconceptions.
//   CHROME=/usr/bin/google-chrome SHOTS=/tmp node scripts/review/labs-studio.cjs
const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 1500, height: 1000 } });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && !m.location().url.endsWith('favicon.ico') && errors.push(m.text()));
  const shots = process.env.SHOTS || '/tmp';
  const fail = (m) => { console.error('FAIL:', m); process.exitCode = 1; };
  const base = process.env.BASE || 'http://localhost:4260/';
  await p.goto(base + '#/studio');
  await p.evaluate(() => localStorage.clear());
  await p.reload();
  await p.getByLabel('Class name').fill('10C Computer Science');
  await p.getByRole('button', { name: 'Use five demo pupils' }).click();
  await p.getByRole('button', { name: 'Create class' }).click();
  await p.getByRole('link', { name: 'New assignment' }).click();
  await p.getByRole('button', { name: 'use the smart city template' }).click();
  await p.getByRole('button', { name: 'Add Two-key safety press' }).click();
  await p.screenshot({ path: `${shots}/studio-01-builder.png`, fullPage: true });
  await p.getByRole('button', { name: 'Publish to class' }).click();
  await p.waitForSelector('.st-grid');
  const aid = p.url().split('/').pop();

  const tool = (name) => p.locator('.lc-tool', { hasText: name }).first().click();
  const port = async (sel) => {
    const box = await p.locator(`[data-port^="${sel}"]`).first().boundingBox();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const wire = async (from, to) => {
    const a = await port(`${from}:out:out`);
    const z = await port(to);
    await p.mouse.move(a.x, a.y);
    await p.mouse.down();
    await p.mouse.move(z.x, z.y, { steps: 8 });
    await p.mouse.up();
  };
  const streetlight = async (gate) => {
    await tool('Darkness sensor');
    await tool('Motion sensor');
    await tool(gate);
    await tool('Streetlight');
    const ids = await p.$$eval('.lc-node', (ns) => ns.map((n) => n.querySelector('[data-port]').getAttribute('data-port').split(':')[0]));
    await wire(ids[0], `${ids[2]}:a:in`);
    await wire(ids[1], `${ids[2]}:b:in`);
    await wire(ids[2], `${ids[3]}:in:in`);
    for (const k of ['00', '01', '10', '11']) await p.getByRole('button', { name: `Test row ${k}` }).click();
    await p.getByRole('button', { name: 'Check my work' }).click();
    await p.waitForSelector('.lab-score');
  };
  const asPupil = async (name) => {
    await p.goto(base + '#/assignment/' + aid);
    await p.reload();
    await p.getByRole('button', { name, exact: true }).click();
  };
  await asPupil('Ada');
  await p.screenshot({ path: `${shots}/studio-02-pupil-tasks.png` });
  await p.getByRole('button', { name: /1\. Smart streetlight/ }).click();
  await streetlight('AND gate');
  await p.getByRole('button', { name: 'All tasks' }).click();
  await p.getByRole('button', { name: /3\. Keep it cosy/ }).click();
  await p.getByRole('button', { name: 'Check my work' }).click();
  await p.getByRole('button', { name: 'All tasks' }).click();
  await p.screenshot({ path: `${shots}/studio-03-pupil-after.png` });

  await asPupil('Bilal');
  await p.getByRole('button', { name: /1\. Smart streetlight/ }).click();
  await streetlight('OR gate');
  await p.screenshot({ path: `${shots}/studio-04-pupil-feedback.png` });

  await p.goto(base + '#/studio/assignment/' + aid);
  await p.waitForSelector('.st-cell');
  const cells = await p.locator('.st-cell').count();
  if (cells !== 3) fail('expected 3 marked cells, got ' + cells);
  const mis = await p.locator('.st-mis').allInnerTexts();
  if (!mis.some((m) => m.includes('Uses OR where both conditions must be true'))) fail('missing AND/OR misconception: ' + mis.join('|'));
  await p.locator('.st-cell').nth(1).click();
  await p.screenshot({ path: `${shots}/studio-05-teacher-progress.png`, fullPage: true });
  if (errors.length) fail(errors.join('\n'));
  console.log(process.exitCode ? 'studio: FAILED' : 'studio: ok');
  await b.close();
})();
