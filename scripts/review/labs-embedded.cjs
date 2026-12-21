// Thermostat journey: sort the parts, configure, simulate a day, check.
//   CHROME=/usr/bin/google-chrome SHOTS=/tmp node scripts/review/labs-embedded.cjs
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
  await p.goto(base + '#/systemscraft/embedded/thermostat');
  await p.evaluate(() => localStorage.clear());
  await p.reload();
  const roles = { 'Temperature sensor (thermistor)': 'input', 'Up and down buttons': 'input', 'Compare the reading with the target': 'process', 'Choose day or night target from the clock': 'process', 'Boiler relay (heating on or off)': 'output', 'LCD display': 'output' };
  for (const [label, role] of Object.entries(roles)) await p.getByLabel(label).selectOption(role);
  const slide = async (label, value) => p.getByLabel(new RegExp('^' + label)).fill(String(value));
  await slide('Day target', 20.5);
  await slide('Night target', 16);
  await slide('Switching margin', 0.5);
  await slide('Day setting starts', 6.5);
  await p.getByRole('radio', { name: /dedicated job/ }).check();
  await p.getByRole('button', { name: 'Simulate a winter day' }).click();
  await p.waitForTimeout(6000);
  await p.screenshot({ path: `${shots}/embedded-01-day.png` });
  await p.getByRole('button', { name: 'Check my work' }).click();
  const score = await p.locator('.lab-score').innerText();
  if (!score.includes('6 / 6')) fail('score ' + score);
  if (errors.length) fail(errors.join('\n'));
  console.log(process.exitCode ? 'embedded: FAILED' : 'embedded: ok');
  await b.close();
})();
