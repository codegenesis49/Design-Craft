// CyberCraft DoS/DDoS and malware simulators on laptop and phone sizes.
//   npx vite --port 4260
//   CHROME=/usr/bin/google-chrome SHOTS=/tmp/shots node scripts/review/cybercraft-simulators.cjs
const { chromium } = require('playwright-core');
const URL = (process.env.URL || 'http://localhost:4260') + '/cybercraft/';
const SHOTS = process.env.SHOTS;

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] });
  const problems = [];
  const check = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) problems.push(what); };

  await Promise.all([['laptop', 1366, 768], ['phone', 390, 844]].map(async ([size, width, height]) => {
    const page = await browser.newPage({ viewport: { width, height } });
    page.on('pageerror', (e) => problems.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
    const shot = (n) => SHOTS && page.screenshot({ path: `${SHOTS}/${size}-${n}.png`, fullPage: size === 'phone' });
    const press = (name) => page.getByRole('button', { name, exact: true }).click();
    const fits = async (what) =>
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${size}: ${what} fits the width`);
    const number = async (id) => parseInt(await page.locator('#' + id).textContent(), 10);
    const served = async (secs) => {
      await page.waitForTimeout(1500);
      await press('Reset');
      await page.waitForTimeout(secs * 1000);
      return [await number('s-ok'), await number('s-in')];
    };

    await page.goto(URL + 'dos.html');
    let [ok, rate] = await served(5);
    check(ok === 100 && rate < 10, `${size}: normal traffic, ${ok}% served`);
    await shot('dos-1-normal');
    await fits('dos');
    await press('DoS attack');
    [ok, rate] = await served(7);
    check(ok < 60 && rate > 10, `${size}: DoS attack, ${ok}% served, ${rate} a second`);
    await shot('dos-2-attack');
    await press('Firewall: off');
    [ok] = await served(6);
    check(ok === 100, `${size}: the firewall stops the DoS attack, ${ok}% served`);
    await shot('dos-3-firewall');
    await press('DDoS attack (botnet)');
    [ok, rate] = await served(7);
    check(ok < 100 && rate > 10, `${size}: DDoS gets past the firewall, ${ok}% served, ${rate} a second`);
    await shot('dos-4-ddos-firewall');
    await press('Firewall: on');
    await page.waitForTimeout(2500);
    await shot('dos-5-ddos');

    const text = (id) => page.locator('#' + id).innerText();
    const see = (id, words, what) =>
      page.waitForFunction(([i, w]) => document.getElementById(i).textContent.includes(w), [id, words], { timeout: 15000 })
        .then(() => check(true, `${size}: ${what}`), () => check(false, `${size}: ${what}`));
    const inside = (tab, name) => page.locator('#' + tab).getByRole('button', { name, exact: true }).click();

    await page.goto(URL + 'malware.html');
    await page.locator('.file').first().click();
    check((await text('v-n')) === '3', `${size}: running the infected file spreads the virus`);
    await shot('malware-1-virus');
    await fits('virus');
    await inside('virus', 'Scan with anti-malware');
    check((await text('v-n')) === '0', `${size}: a scan removes the virus`);

    await page.getByRole('tab', { name: 'Worm' }).click();
    await inside('worm', 'Release the worm');
    await see('w-log', 'cannot reach any more', 'the worm spreads by itself');
    check(Number(await text('w-n')) > 1, `${size}: the worm infected ${await text('w-n')} computers`);
    await shot('malware-2-worm');
    await fits('worm');
    await page.locator('#w-upd').check();
    await inside('worm', 'Release the worm');
    await see('w-log', 'The network is safe', 'security updates stop the worm');

    await page.goto(URL + 'malware.html#trojan');
    await page.reload();
    check(await page.evaluate(() => scrollY === 0), `${size}: a link to one tab opens at the top`);
    await inside('trojan', 'Download and install');
    await page.waitForTimeout(400);
    await inside('trojan', 'Reset');
    await page.waitForTimeout(2200);
    check(!(await page.locator('#tr-modal').isVisible()), `${size}: Reset stops a half-finished download`);
    await inside('trojan', 'Download and install');
    await page.locator('#tr-no').click();
    await see('tr-log', 'computer is safe', 'saying No keeps the computer safe');
    await inside('trojan', 'Reset');
    await inside('trojan', 'Download and install');
    await page.locator('#tr-yes').waitFor();
    await shot('malware-3-trojan-warning');
    await page.locator('#tr-yes').click();
    await see('tr-log', 'did not copy itself', 'saying Yes installs the Trojan');
    await shot('malware-4-trojan');
    await fits('trojan');

    await page.getByRole('tab', { name: 'Ransomware' }).click();
    await inside('ransomware', 'Open attachment: Timetable.exe');
    await page.locator('#rw-note').waitFor({ timeout: 15000 });
    await shot('malware-5-ransomware');
    await fits('ransomware');
    await page.locator('#rw-backup').click();
    await see('rw-log', 'All files restored', 'the backup restores the files');

    await page.goto(URL + 'index.html');
    check((await page.locator('a[href="dos.html"], a[href="malware.html"]').count()) === 2, `${size}: both missions are listed`);
    await shot('missions');
    await page.close();
  }));
  await browser.close();
  console.log(problems.length ? `\n${problems.length} problem(s)\n` + problems.join('\n') : '\nAll good');
  process.exit(problems.length ? 1 : 0);
})();
