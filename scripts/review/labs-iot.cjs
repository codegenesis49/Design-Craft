// IoTCraft journeys: greenhouse and smart home. Drag a device from the tray
// onto the 3D canvas, place the rest by keyboard, connect them, write rules,
// secure, sort the IoE pillars, play the day in 3D and check.
//   CHROME=/usr/bin/google-chrome SHOTS=/tmp node scripts/review/labs-iot.cjs
// Needs the dev server (npx vite --port 4260): the drag uses a dev-only hook.
const { chromium } = require('playwright-core');

const SCENARIOS = [
  {
    path: 'greenhouse',
    drag: ['Temperature sensor', 'gh-hang-1'],
    place: [
      ['Soil moisture sensor', 'Greenhouse: soil bed 1'],
      ['Roof vent motor', 'Greenhouse: roof vent'],
      ['Water pump', 'Greenhouse: water tank'],
      ['Wi-Fi gateway', 'Garden outside: post outside'],
    ],
    online: ['Cloud dashboard'],
    rules: [
      ['Temperature sensor in the greenhouse', '>', 26, 'vent-motor-1:on'],
      ['Temperature sensor in the greenhouse', '<', 22, 'vent-motor-1:off'],
      ['Soil moisture sensor in the greenhouse', '<', 40, 'water-pump-1:on'],
      ['Soil moisture sensor in the greenhouse', '>', 60, 'water-pump-1:off'],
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
    drag: ['Motion sensor', 'hall-wall'],
    place: [
      ['Smart bulb', 'Hall: ceiling light'],
      ['Temperature sensor', 'Living room: wall 1'],
      ['Smart radiator valve', 'Living room: radiator'],
      ['Door sensor', 'Hall: front door'],
      ['Wi-Fi router', 'Hall: shelf or table'],
      ['Smart fridge', 'Kitchen: fridge space'],
    ],
    online: ['Cloud service', 'Phone app'],
    rules: [
      ['Motion sensor in the hall', null, 1, 'smart-bulb-1:on'],
      ['Motion sensor in the hall', null, 0, 'smart-bulb-1:off'],
      ['Temperature sensor in the living room', '<', 19, 'radiator-valve-1:on'],
      ['Temperature sensor in the living room', '>', 21, 'radiator-valve-1:off'],
      ['Door sensor in the hall', null, 1, 'phone-app-1:on'],
    ],
    pillars: {
      'Sam, who reads the alert at work': 'People',
      'Switching the light on whenever motion is detected': 'Process',
      'The time each door opening happened': 'Data',
      'The door sensor': 'Things',
    },
    max: 6,
    playTo: 13 * 60,
    night: 17 * 60 + 32,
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
    const p = await b.newPage({ viewport: { width: 1600, height: 1000 } });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(`${base}#/emerging/iot/${sc.path}`);
    await p.evaluate(() => localStorage.clear());
    await p.reload();
    await p.waitForSelector('.iotc-canvas canvas', { timeout: 60000 });
    await p.waitForTimeout(2500);
    await p.screenshot({ path: `${shots}/iot-${sc.path}-01-story.png` });
    await p.getByRole('button', { name: /Place devices/ }).click();

    // drag the first device from the tray onto its place in 3D
    const item = p.locator('.iotc-tray-item', { hasText: sc.drag[0] });
    const box = await item.boundingBox();
    await p.mouse.move(box.x + 40, box.y + 20);
    await p.mouse.down();
    await p.mouse.move(box.x + 320, box.y + 100, { steps: 5 });
    await p.waitForTimeout(400);
    const at = await p.evaluate((id) => window.__iotSpot(id), sc.drag[1]);
    if (!at) fail(`${sc.path}: no screen position for ${sc.drag[1]}`);
    await p.mouse.move(at.x + 8, at.y + 6, { steps: 8 });
    await p.waitForTimeout(400);
    await p.screenshot({ path: `${shots}/iot-${sc.path}-02-drag.png` });
    await p.mouse.up();
    await p.waitForTimeout(300);
    if (!(await p.locator('.iotc-assets strong', { hasText: sc.drag[0] }).count())) fail(`${sc.path}: drag and drop did not place the ${sc.drag[0]}`);

    // the rest by keyboard: press a tray device, then choose a place
    for (const [name, place] of sc.place) {
      await p.locator('.iotc-tray-item', { hasText: name }).focus();
      await p.keyboard.press('Enter');
      await p.locator('.iotc-placing').getByRole('button', { name: place, exact: true }).click();
    }
    for (const name of sc.online) {
      await p.locator('.iotc-tray-item', { hasText: name }).focus();
      await p.keyboard.press('Enter');
    }
    const placed = await p.locator('.iotc-assets li').count();
    if (placed !== 1 + sc.place.length + sc.online.length) fail(`${sc.path}: ${placed} devices placed`);

    await p.getByRole('button', { name: /^3\s*Connect/ }).click();
    while (await p.getByRole('button', { name: /^Connect / }).count()) await p.getByRole('button', { name: /^Connect / }).first().click();

    await p.getByRole('button', { name: /^4\s*Rules/ }).click();
    for (let i = 0; i < sc.rules.length; i++) await p.getByRole('button', { name: 'Add a rule' }).click();
    for (const [i, [sensor, op, value, action]] of sc.rules.entries()) {
      const n = i + 1;
      await p.getByLabel(`Rule ${n}: sensor`).selectOption({ label: sensor });
      if (op) {
        await p.getByLabel(`Rule ${n}: comparison`).selectOption(op);
        await p.getByLabel(`Rule ${n}: value`).fill(String(value));
      } else await p.getByLabel(`Rule ${n}: reading`).selectOption(String(value));
      await p.getByLabel(`Rule ${n}: action`).selectOption(action);
    }
    await p.screenshot({ path: `${shots}/iot-${sc.path}-03-rules.png` });

    await p.getByRole('button', { name: /^5\s*Secure/ }).click();
    await p.getByLabel('Change the default password').check();
    await p.getByLabel(/Wi-Fi encryption/).check();
    for (const [k, v] of Object.entries(sc.pillars)) await p.getByRole('radiogroup', { name: k }).getByRole('radio', { name: v }).click();

    await p.getByRole('button', { name: /^6\s*Check/ }).click();
    await p.getByRole('button', { name: 'Check my work' }).click();
    const text = await p.locator('.iotc-step').innerText();
    if (!text.includes(`${sc.max} / ${sc.max} marks`)) fail(`${sc.path}: not full marks:\n${text.slice(0, 800)}`);

    const scrub = p.locator('.iotc-scrub input');
    await scrub.fill(String(sc.playTo));
    await p.waitForTimeout(2500);
    await p.screenshot({ path: `${shots}/iot-${sc.path}-04-day.png` });
    if (sc.night) {
      await scrub.fill(String(sc.night));
      await p.waitForTimeout(5000);
      await p.screenshot({ path: `${shots}/iot-${sc.path}-05-evening.png` });
      const hall = await p.locator('.iotc-readings li', { hasText: 'Hall light' }).innerText();
      if (!hall.includes('On')) fail(`${sc.path}: the hall light is not on when Sam comes home (${hall})`);
    }
    // play a few seconds of the day
    const play = p.locator('.iotc-play .iotc-btn');
    await play.click();
    await p.waitForTimeout(1500);
    await play.click();
    if (errors.length) fail(`${sc.path}: page errors ${errors.join(' | ')}`);
    console.log(`${sc.path}: ok`);
    await p.close();
  }
  await b.close();
})();
