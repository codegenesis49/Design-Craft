// SystemsCraft journeys: home, builder drag-and-drop and boot, CPU
// simulator, predict mode, every lab page and a marked challenge.
//   CHROME=/usr/bin/google-chrome SHOTS=/tmp node scripts/review/systemscraft.cjs
const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: +(process.env.W || 1500), height: +(process.env.H || 960) } });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && !m.location().url.endsWith('favicon.ico') && errors.push(m.text()));
  const shots = process.env.SHOTS || '/tmp';
  const fail = (m) => { console.error('FAIL:', m); process.exitCode = 1; };
  const base = process.env.BASE || 'http://localhost:4260/';
  const shot = (n) => p.screenshot({ path: `${shots}/${n}.png` });
  const go = async (h) => { await p.goto(base + '#' + h); await p.waitForTimeout(500); };

  // The CPU simulator keeps less-used controls behind Options.
  const options = () => p.getByRole('button', { name: 'Options' }).click();

  await go('/systemscraft');
  await p.evaluate(() => localStorage.clear());
  await p.reload();
  await p.waitForSelector('.sx-home-art');
  await p.locator('.sx-hot[aria-label^="Processor"]').hover();
  await shot('sc-01-home');
  await p.locator('.sx-hot[aria-label^="Processor"]').click();
  await p.waitForSelector('.sx-cpu');
  if (!p.url().endsWith('/systemscraft/cpu')) fail('cpu hotspot ' + p.url());

  // Builder: drag the motherboard, CPU and RAM; check feedback for a wrong slot.
  await go('/systemscraft/builder');
  const drag = async (name, slot) => {
    const item = p.getByRole('button', { name: `${name}: drag to install` });
    await item.scrollIntoViewIfNeeded();
    const from = await item.boundingBox();
    const to = await p.locator(`[data-slot="${slot}"]`).boundingBox();
    await p.mouse.move(from.x + 20, from.y + 10);
    await p.mouse.down();
    await p.mouse.move(from.x + 60, from.y + 30, { steps: 4 });
    await p.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
    return to;
  };
  await drag('Processor (CPU)', 'bay1');
  await shot('sc-02-builder-dragging');
  await p.mouse.up();
  const msg1 = await p.locator('.sx-msg').innerText();
  if (!/does not fit/.test(msg1)) fail('wrong slot feedback: ' + msg1);
  for (const [n, s] of [['Motherboard', 'board'], ['Processor (CPU)', 'socket'], ['RAM module', 'ram1'], ['Firmware chip (ROM)', 'rom'], ['Solid state drive', 'bay1'], ['Power supply (PSU)', 'psu'], ['Monitor', 'display'], ['Keyboard', 'usb1'], ['Mouse', 'usb2'], ['Case fan', 'fan']]) {
    await drag(n, s);
    await p.mouse.up();
    await p.waitForTimeout(80);
  }
  // Power on without a cooler: overheating diagnosis.
  await p.getByRole('button', { name: 'Power on' }).click();
  await p.waitForTimeout(4500);
  const diag = await p.locator('.sx-boot').innerText();
  if (!/CPU overheating/.test(diag)) fail('expected overheating, got ' + diag);
  await shot('sc-03-builder-overheat');
  await p.getByRole('button', { name: 'Switch off' }).click();
  await drag('CPU cooler', 'socket');
  await p.mouse.up();
  await p.getByRole('button', { name: /Show cables/ }).click();
  await p.getByRole('button', { name: 'Power on' }).click();
  await p.waitForSelector('.sx-desktop', { timeout: 15000 });
  await shot('sc-04-builder-desktop');
  await p.locator('[data-slot="socket"]').click({ position: { x: 5, y: 5 } }).catch(() => {});
  await p.getByText('Installed parts').click();
  await p.locator('.sx-installed button', { hasText: 'Processor (CPU)' }).click();
  await p.getByLabel('Cores').selectOption('8');
  await shot('sc-05-builder-inspect');

  // CPU: run the 7 + 5 program to the end.
  await go('/systemscraft/fde');
  await p.getByRole('button', { name: 'Next step' }).click();
  await p.getByRole('button', { name: 'Next step' }).click();
  await p.waitForTimeout(400);
  await shot('sc-06-fde-mar');
  await options();
  for (let k = 0; k < 5; k++) await p.getByRole('button', { name: /Execute instruction/ }).click();
  const out = await p.locator('.sx-io-val').last().textContent();
  if (out.trim() !== '12') fail('output ' + out);
  if (!(await p.getByText('Program finished').isVisible())) fail('not finished');
  await p.getByRole('button', { name: 'Previous step' }).click();
  await p.getByRole('button', { name: 'Restart' }).click();
  await options();
  for (let k = 0; k < 2; k++) await p.getByRole('button', { name: /Execute instruction/ }).click();
  for (let k = 0; k < 3; k++) await p.getByRole('button', { name: 'Next step' }).click();
  await p.waitForTimeout(300);
  await options();
  await p.getByLabel('Binary').check();
  await shot('sc-07-fde-binary');
  await p.getByLabel('Binary').uncheck();
  // Predict mode.
  await p.getByRole('button', { name: 'Restart' }).click();
  await p.getByLabel('Predict the next step').check();
  await p.getByRole('button', { name: 'Next step' }).click();
  await p.getByRole('button', { name: 'Next step' }).click();
  await p.waitForSelector('.sx-predict');
  await p.locator('.sx-predict-options button', { hasText: /^00$/ }).click();
  await shot('sc-08-fde-predict');
  if (!(await p.locator('.sx-predict p.ok').isVisible())) fail('prediction not marked correct');
  await p.getByRole('button', { name: /Show me/ }).click();

  // Labs.
  await go('/systemscraft/cpu');
  await p.locator('.sx-reg[aria-label^="MDR"]').click();
  await shot('sc-09-cpu-lab');
  await go('/systemscraft/performance');
  await p.getByRole('button', { name: 'Race' }).click();
  await p.waitForTimeout(4600);
  await shot('sc-10-performance');
  await go('/systemscraft/memory');
  await p.getByRole('tab', { name: 'Virtual memory' }).click();
  await p.getByLabel('RAM installed').selectOption('4');
  for (const a of ['Open Game', 'Open Video editor', 'Open Web browser (20 tabs)']) await p.getByRole('button', { name: a }).click();
  await shot('sc-11-virtual-memory');
  const pill = await p.locator('.sx-speed-pill').innerText();
  if (!/virtual memory|thrashing/i.test(pill)) fail('vm pill ' + pill);
  await p.getByRole('tab', { name: 'Cache' }).click();
  await p.getByRole('button', { name: 'Run all' }).click();
  await shot('sc-12-cache');
  await go('/systemscraft/storage');
  await p.getByRole('button', { name: 'Start copying' }).click();
  await p.waitForTimeout(1200);
  await p.getByRole('button', { name: /Knock the desk/ }).click();
  await p.waitForTimeout(4500);
  await shot('sc-13-storage');
  await go('/systemscraft/os');
  await p.getByLabel('Password').fill('pupil');
  await p.getByRole('button', { name: 'Sign in' }).click();
  await p.locator('.sx-osicons button', { hasText: 'Docs' }).click();
  await p.locator('.sx-osicons button', { hasText: 'Music' }).click();
  await p.getByRole('button', { name: /Plug in printer/ }).click();
  await p.getByRole('button', { name: 'Switch to Docs' }).click();
  await p.getByRole('button', { name: 'Save' }).click();
  await p.getByRole('button', { name: 'Print', exact: true }).click();
  await shot('sc-14-os');
  const used = await p.locator('.sx-fncard.used').count();
  if (used < 4) fail('os functions used ' + used);
  await go('/systemscraft/utility');
  await p.getByRole('button', { name: 'Defragment' }).click();
  await p.waitForTimeout(6000);
  await shot('sc-15-defrag');
  await go('/systemscraft/troubleshoot');
  await p.getByRole('button', { name: /Listen to the start-up beeps/ }).click();
  await p.getByRole('button', { name: /Open the case/ }).click();
  await p.getByLabel(/cause/).selectOption({ index: 2 });
  await p.getByLabel(/fix/).selectOption({ index: 2 });
  await p.getByRole('button', { name: 'Repair the computer' }).click();
  await shot('sc-16-troubleshoot');
  if (!(await p.locator('.sx-outcome.ok').isVisible())) fail('troubleshoot');

  // Challenge: program the CPU to add two inputs and check.
  await go('/systemscraft/challenges/program-sum');
  const cells = ['INPUT', 'STORE 14', 'INPUT', 'ADD 14', 'STORE 15', 'OUTPUT 15', 'HALT'];
  for (let k = 0; k < cells.length; k++) await p.getByLabel(`Address ${String(k).padStart(2, '0')}`).fill(cells[k]);
  await p.getByRole('button', { name: 'Check my work' }).click();
  const score = await p.locator('.lx-score').innerText();
  if (!score.includes('4 / 4')) fail('program score ' + score);
  await shot('sc-17-challenge-program');
  await go('/systemscraft/challenges');
  await shot('sc-18-challenges');
  await go('/systemscraft/embedded/classify');
  await shot('sc-19-embedded-classify');
  await go('/systemscraft/challenges/build-office');
  await shot('sc-20-build-challenge');
  await go('/systemscraft');
  await shot('sc-21-home-progress');
  if (errors.length) fail(errors.join('\n'));
  console.log(process.exitCode ? 'systemscraft: FAILED' : 'systemscraft: ok');
  await b.close();
})();
