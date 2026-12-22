// LogicCraft streetlight journey through the UI only: build Dark AND Motion,
// test the rows, walk the cat past at night and check the lamp lights.
// Run with the dev server on :4260:
//   CHROME=/usr/bin/google-chrome SHOTS=/tmp node scripts/review/labs-logic.cjs
const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && !m.location().url.endsWith('favicon.ico') && !m.location().url.endsWith('/rpc/logiccraft_challenges') /* not applied yet: built-in list */ && errors.push(m.text() + ' ' + m.location().url));
  const shots = process.env.SHOTS || '/tmp';
  const fail = (m) => { console.error('FAIL:', m); process.exitCode = 1; };
  const base = process.env.BASE || 'http://localhost:4260/';
  await p.goto(base + '#/systemscraft/logic/streetlight');
  await p.evaluate(() => localStorage.clear());
  await p.reload();
  await p.waitForSelector('.lc-canvas');
  const tool = (name) => p.locator('.lc-tool', { hasText: name }).first().click();
  await tool('Darkness sensor');
  await tool('Motion sensor');
  await tool('AND gate');
  await tool('Streetlight');
  const port = async (sel) => {
    const box = await p.locator(`[data-port^="${sel}"]`).first().boundingBox();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const ids = await p.$$eval('.lc-node', (ns) => ns.map((n) => n.querySelector('[data-port]').getAttribute('data-port').split(':')[0]));
  const [d, m, g, l] = ids;
  const wire = async (from, to) => {
    const a = await port(`${from}:out:out`);
    const z = await port(to);
    await p.mouse.move(a.x, a.y);
    await p.mouse.down();
    await p.mouse.move((a.x + z.x) / 2, (a.y + z.y) / 2, { steps: 5 });
    await p.mouse.move(z.x, z.y, { steps: 5 });
    await p.mouse.up();
  };
  await wire(d, `${g}:a:in`);
  await wire(m, `${g}:b:in`);
  await wire(g, `${l}:in:in`);
  const wires = await p.locator('.lc-wire').count();
  if (wires !== 3) fail(`expected 3 wires, got ${wires}`);
  await p.screenshot({ path: `${shots}/logic-01-built-day.png` });
  await p.getByRole('button', { name: 'Make it night-time' }).click();
  await p.getByRole('button', { name: 'Walk the cat past' }).click();
  await p.waitForSelector('.sc-sensor.hit', { timeout: 6000 });
  await p.waitForTimeout(300);
  const lit = await p.locator('.sc-lamp.on').count();
  if (!lit) fail('lamp should be on when dark and the cat is detected');
  const live = await p.locator('.lc-wire.on').count();
  if (live !== 3) fail(`expected 3 live wires, got ${live}`);
  await p.screenshot({ path: `${shots}/logic-02-cat-detected.png` });
  await p.waitForSelector('.sc-sensor:not(.hit)', { timeout: 8000 });
  if (await p.locator('.sc-lamp.on').count()) fail('lamp should switch off after the cat leaves');
  for (const k of ['00', '01', '10', '11']) await p.getByRole('button', { name: `Test row ${k}` }).click();
  await p.getByRole('button', { name: 'Check my work' }).click();
  const score = await p.locator('.lx-score').innerText();
  if (!score.includes('4 / 4')) fail('score ' + score);
  await p.screenshot({ path: `${shots}/logic-03-checked.png`, fullPage: true });
  // The old sandbox now opens the new Circuit Builder: build OR, read its truth table.
  await p.goto(base + '#/systemscraft/logic/sandbox');
  await p.waitForSelector('.lg-canvas');
  const item = (name) => p.locator('.lg-library .lg-item', { hasText: name }).first().click();
  await item('Switch A');
  await item('Switch B');
  await item('OR gate');
  await item('Ceiling light');
  const id = (type, i = 0) => p.locator(`[data-node][data-type="${type}"]`).nth(i).getAttribute('data-node');
  const [s0, s1, og, ol] = [await id('switch', 0), await id('switch', 1), await id('or'), await id('lamp')];
  await wire(s0, `${og}:a:in`);
  await wire(s1, `${og}:b:in`);
  await wire(og, `${ol}:in:in`);
  await p.locator('.lg-toolbar button[title="Truth table"]').click();
  const outs = await p.locator('.lg-drawer .lg-table tbody tr').evaluateAll((rows) => rows.map((r) => r.lastElementChild.textContent.trim()));
  if (outs.filter((x) => x === '1').length !== 3) fail('OR truth table should have three 1 outputs: ' + outs.join(','));
  await p.screenshot({ path: `${shots}/logic-04-builder.png` });
  if (errors.length) fail(errors.join('\n'));
  console.log(process.exitCode ? 'logic: FAILED' : 'logic: ok');
  await b.close();
})();
