// Screenshots of hubs and the missions pathway with seeded progress.
//   CHROME=/usr/bin/google-chrome SHOTS=/tmp node scripts/review/labs-gallery.cjs
const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const shots = process.env.SHOTS || '/tmp';
  const base = process.env.BASE || 'http://localhost:4260/';
  await p.goto(base + '#/missions');
  await p.evaluate(() => {
    localStorage.clear();
    const at = new Date().toISOString();
    localStorage.setItem('itcraft.labs.progress.v1', JSON.stringify({
      'logic.streetlight': { best: 4, max: 4, attempts: 2, passed: true, at },
      'code.traffic-sequence': { best: 6, max: 6, attempts: 3, passed: true, at },
      'embedded.thermostat': { best: 3, max: 6, attempts: 1, passed: false, at },
    }));
  });
  await p.reload();
  await p.waitForSelector('.ms-path');
  await p.screenshot({ path: `${shots}/missions-01-smart-city.png` });
  const xp = await p.locator('.ms-xp').innerText();
  if (xp !== '100 XP') { console.error('FAIL xp', xp); process.exitCode = 1; }
  for (const [route, name] of [['systemscraft/logic', 'hub-logiccraft'], ['codecraft', 'hub-codecraft'], ['systemscraft/logic/alarm', 'logic-alarm'], ['systemscraft/logic/greenhouse', 'logic-greenhouse-vent']]) {
    await p.goto(base + '#/' + route);
    await p.waitForTimeout(600);
    await p.screenshot({ path: `${shots}/${name}.png` });
  }
  await p.goto(base + '#/systemscraft/logic/streetlight');
  await p.getByRole('button', { name: 'Dark mode' }).click();
  await p.getByRole('button', { name: 'Make it night-time' }).click();
  await p.waitForTimeout(900);
  await p.screenshot({ path: `${shots}/logic-05-dark-mode.png` });
  await p.getByRole('button', { name: 'Dark mode' }).click();
  if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
  console.log(process.exitCode ? 'gallery: FAILED' : 'gallery: ok');
  await b.close();
})();
