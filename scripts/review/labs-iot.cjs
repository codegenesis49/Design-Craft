// IoTCraft journeys: greenhouse and smart home. Add devices, connect them,
// write rules, secure, sort the IoE pillars, play the day in 3D and check.
//   CHROME=/usr/bin/google-chrome SHOTS=/tmp node scripts/review/labs-iot.cjs
const { chromium } = require('playwright-core');

const SCENARIOS = [
  {
    path: 'greenhouse',
    devices: ['Temperature sensor', 'Soil moisture sensor', 'Roof vent motor', 'Water pump', 'Wi-Fi gateway', 'Cloud dashboard'],
    connect: ['Temperature sensor', 'Soil moisture sensor', 'Roof vent motor', 'Water pump', 'Wi-Fi gateway'],
    rules: [
      ['temp', '>', 26, 'vent:on'],
      ['temp', '<', 22, 'vent:off'],
      ['soil', '<', 40, 'pump:on'],
      ['soil', '>', 60, 'pump:off'],
    ],
    pillars: {
      'The gardener who gets an alert on their phone': 'People',
      'Watering automatically whenever the soil is dry': 'Process',
      'Soil moisture readings sent every minute': 'Data',
      'The water pump': 'Things',
    },
    max: 7,
    playTo: 13 * 60,
  },
  {
    path: 'smart-home',
    devices: ['Motion sensor', 'Door sensor', 'Temperature sensor', 'Smart hall light', 'Smart radiator', 'Wi-Fi router', 'Cloud service', 'Phone app'],
    connect: ['Motion sensor', 'Door sensor', 'Temperature sensor', 'Smart hall light', 'Smart radiator', 'Wi-Fi router'],
    rules: [
      ['motion', null, 1, 'lamp:on'],
      ['motion', null, 0, 'lamp:off'],
      ['temp', '<', 19, 'heater:on'],
      ['temp', '>', 21, 'heater:off'],
      ['door', null, 1, 'phone:on'],
    ],
    pillars: {
      'The owner who reads the alert at work': 'People',
      'Switching the light on whenever motion is detected': 'Process',
      'The time each door opening happened': 'Data',
      'The door sensor': 'Things',
    },
    max: 6,
    playTo: 13 * 60,
    night: 22 * 60 + 31,
  },
];

(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/chromium',
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const shots = process.env.SHOTS || '/tmp';
  const base = process.env.BASE || 'http://localhost:4260/';
  const fail = (m) => {
    console.error('FAIL:', m);
    process.exitCode = 1;
  };
  for (const sc of SCENARIOS) {
    const p = await b.newPage({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: Number(process.env.DPR || 1) });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => m.type() === 'error' && !m.location().url.endsWith('favicon.ico') && errors.push(m.text()));
    await p.goto(base + '#/emerging/iot/' + sc.path);
    await p.evaluate(() => localStorage.clear());
    await p.reload();
    await p.locator('.iotc-canvas canvas').waitFor({ timeout: 20000 });
    await p.waitForTimeout(800);
    await p.screenshot({ path: `${shots}/iot-${sc.path}-01-story.png` });
    await p.getByRole('button', { name: 'Next' }).click();
    for (const d of sc.devices) await p.getByRole('button', { name: `Add ${d}`, exact: true }).click();
    await p.getByRole('button', { name: 'Next' }).click();
    for (const d of sc.connect) await p.getByRole('button', { name: `Connect ${d}`, exact: true }).click();
    await p.getByRole('button', { name: 'Next' }).click();
    for (let i = 0; i < sc.rules.length; i++) {
      await p.getByRole('button', { name: 'Add a rule' }).click();
      const [s, op, v, a] = sc.rules[i];
      await p.getByLabel(`Rule ${i + 1}: sensor`).selectOption(s);
      if (op) {
        await p.getByLabel(`Rule ${i + 1}: comparison`).selectOption(op);
        await p.getByLabel(`Rule ${i + 1}: value`).fill(String(v));
      } else await p.getByLabel(`Rule ${i + 1}: reading`).selectOption(String(v));
      await p.getByLabel(`Rule ${i + 1}: action`).selectOption(a);
    }
    if (await p.locator('.iotc-rules .iotc-warn').count()) fail(sc.path + ': a rule is marked as not working');
    await p.screenshot({ path: `${shots}/iot-${sc.path}-02-rules.png` });
    await p.getByRole('button', { name: 'Next' }).click();
    await p.getByLabel('Change the default password').check();
    await p.getByLabel('Turn on Wi-Fi encryption (WPA3)').check();
    for (const [l, v] of Object.entries(sc.pillars)) await p.getByRole('radiogroup', { name: l }).getByRole('radio', { name: v }).click();
    await p.getByRole('button', { name: 'Next' }).click();
    // Play, then jump to the moment of interest with the time slider.
    await p.getByRole('button', { name: 'Play the day' }).click();
    await p.waitForTimeout(1500);
    await p.getByRole('button', { name: 'Pause' }).click();
    await p.locator('.iotc-scrub input').fill(String(sc.playTo));
    await p.waitForTimeout(1200);
    await p.screenshot({ path: `${shots}/iot-${sc.path}-03-playing.png` });
    if (sc.night) {
      await p.locator('.iotc-scrub input').fill(String(sc.night));
      await p.waitForTimeout(1200);
      await p.screenshot({ path: `${shots}/iot-${sc.path}-03b-night.png` });
    }
    await p.getByRole('button', { name: 'Check my work' }).click();
    const score = await p.locator('.lx-score').innerText();
    if (!score.includes(`${sc.max} / ${sc.max}`)) fail(`${sc.path}: score ${score}`);
    await p.screenshot({ path: `${shots}/iot-${sc.path}-04-checked.png` });
    if (errors.length) fail(sc.path + ': ' + errors.join('\n'));
    await p.close();
  }
  console.log(process.exitCode ? 'iot: FAILED' : 'iot: ok');
  await b.close();
})();
