// Greenhouse journey: build, connect, add rules, secure, simulate, check.
//   CHROME=/usr/bin/google-chrome SHOTS=/tmp node scripts/review/labs-iot.cjs
const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 1500, height: 1050 } });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && !m.location().url.endsWith('favicon.ico') && errors.push(m.text()));
  const shots = process.env.SHOTS || '/tmp';
  const fail = (m) => { console.error('FAIL:', m); process.exitCode = 1; };
  const base = process.env.BASE || 'http://localhost:4260/';
  await p.goto(base + '#/emerging/iot/greenhouse');
  await p.evaluate(() => localStorage.clear());
  await p.reload();
  for (const d of ['Temperature sensor', 'Soil moisture sensor', 'Roof vent motor', 'Water pump', 'Wi-Fi gateway', 'Cloud dashboard'])
    await p.getByRole('button', { name: `Add ${d}` }).click();
  for (const c of await p.getByLabel('Connected').all()) await c.check();
  const rules = [['temp', '>', 26, 'vent:on'], ['temp', '<', 22, 'vent:off'], ['soil', '<', 40, 'pump:on'], ['soil', '>', 60, 'pump:off']];
  for (let i = 0; i < rules.length; i++) {
    await p.getByRole('button', { name: 'Add rule' }).click();
    const [s, op, v, a] = rules[i];
    await p.getByLabel(`Rule ${i + 1} sensor`).selectOption(s);
    await p.getByLabel(`Rule ${i + 1} comparison`).selectOption(op);
    await p.getByLabel(`Rule ${i + 1} value`).fill(String(v));
    await p.getByLabel(`Rule ${i + 1} action`).selectOption(a);
  }
  await p.getByLabel('Replace the default admin password').check();
  await p.getByLabel('Turn on WPA3 Wi-Fi encryption').check();
  const pillars = { 'The gardener who gets an alert on their phone': 'people', 'Watering automatically whenever the soil is dry': 'process', 'Soil moisture readings sent every minute': 'data', 'The water pump': 'things' };
  for (const [l, v] of Object.entries(pillars)) await p.getByLabel(l).selectOption(v);
  await p.getByRole('button', { name: 'Simulate a sunny day' }).click();
  await p.waitForTimeout(10000);
  await p.screenshot({ path: `${shots}/iot-01-midday.png` });
  await p.getByRole('button', { name: 'Check my work' }).click();
  const score = await p.locator('.lab-score').innerText();
  if (!score.includes('7 / 7')) fail('score ' + score);
  if (errors.length) fail(errors.join('\n'));
  console.log(process.exitCode ? 'iot: FAILED' : 'iot: ok');
  await b.close();
})();
