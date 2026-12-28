const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/chromium',
    args: ['--no-sandbox'],
  });
  const p = await b.newPage({ viewport: { width: 1366, height: 768 } });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const btn = (name) => p.getByRole('button', { name, exact: true }).first();
  const go = async (id, search = '') => {
    await p.goto(
      (process.env.URL || 'http://localhost:4260/') +
        '#/networkcraft/challenge/' +
        (id <= 30 ? 'engineer-' : 'specialist-') +
        id +
        search,
    );
    await p
      .locator('.nc-path-top .nc-chip')
      .filter({ hasText: 'Challenge ' + id })
      .waitFor();
    console.log('Challenge', id);
  };
  const shot = async (id) => {
    if (process.env.SHOTS)
      await p.screenshot({ path: process.env.SHOTS + '/' + id + '.png' });
  };
  const node = (name) =>
    p.locator('.nc-node').filter({ has: p.getByText(name, { exact: true }) });
  const tile = (name) =>
    p
      .locator('.nc-lib-tile')
      .filter({ has: p.getByText(name, { exact: true }) });
  const win = p.locator('.vd-wbody');
  const panel = p.locator('.nc-inspector');
  const close = async () => btn('Close device ✕').click();
  const open = async (name, app) => {
    await node(name).dblclick();
    await p.locator('.vd-shortcut', { hasText: app }).click();
  };
  const pass = async () => {
    await p.locator('.nc-path-complete').waitFor();
    await p
      .getByText(/and saved/)
      .first()
      .waitFor();
  };
  p.setDefaultTimeout(6500);
  try {
    await go(21);
    await tile('Ethernet cable').click();
    for (const name of [
      'West PC',
      'West switch',
      'Atlas services',
      'East switch',
    ])
      await node(name).click();
    await p.keyboard.press('Escape');
    await pass();
    const next = async (n) => {
      await btn('Next challenge →').click();
      await p
        .locator('.nc-path-top .nc-chip')
        .filter({ hasText: 'Challenge ' + n })
        .waitFor();
      console.log('Challenge', n);
    };
    await next(22);
    await p.getByLabel('West gateway').fill('10.1.0.1');
    await p.getByLabel('East gateway').fill('10.2.0.1');
    await pass();
    await next(23);
    await p.getByLabel('West next hop').fill('172.16.0.2');
    await p.getByLabel('East next hop').fill('172.16.0.1');
    await pass();
    await next(24);
    await open('West PC', 'Email Client');
    await win.getByRole('tab', { name: 'New email' }).click();
    await win.getByLabel('To').fill('east@atlas.example');
    await win.getByLabel('Subject').fill('Opening day');
    await btn('Send (SMTP)').click();
    await close();
    await pass();
    await next(25);
    await open('West PC', 'File Transfer');
    await win.getByLabel('Protocol').selectOption('ftp');
    await win.getByLabel('User', { exact: true }).fill('staff');
    await win.getByLabel('Password', { exact: true }).fill('atlas');
    await win.getByPlaceholder('Desktop-1 or 192.168.1.10').fill('10.2.0.10');
    await win.getByRole('button', { name: 'Connect' }).click();
    await win.getByRole('option', { name: /Plan.txt/ }).click();
    await btn('← Download').click();
    await p.waitForSelector('.nc-ft-progress', { state: 'detached' });
    await close();
    await pass();
    await next(26);
    await btn('Run TCP 16').click();
    await p.locator('.nc-filters select').first().selectOption('Message');
    await p
      .locator('.nc-event button')
      .filter({ hasText: '⇢' })
      .first()
      .click();
    await p.locator('.nc-branch select').selectOption('MAC addresses');
    await pass();
    await next(27);
    await btn('Run TCP 8').click();
    await btn('Run TCP 4').click();
    await p.locator('.nc-branch select').selectOption('Four');
    await pass();
    await go(28, '?assessment=1');
    assert.equal(await btn('Network Intelligence').count(), 0);
    await btn('Run TCP loss').click();
    await shot('loss');
    await btn('Teacher demo').click();
    await shot('demo');
    await p.locator('.nc-filters select').first().selectOption('TCP');
    await btn('Next event').click();
    await btn('Replay').click();
    await btn('Pause').click();
    await btn('Return to lab').click();
    await p.locator('.nc-branch select').selectOption('4');
    await pass();
    await next(29);
    await btn('Run TCP loss').click();
    await btn('Run UDP loss').click();
    await p.locator('.nc-branch select').selectOption('UDP');
    await pass();
    await next(30);
    await btn('Install relay and two backup links').click();
    await p.getByLabel('West next hop').fill('172.17.0.2');
    await p.getByLabel('East next hop').fill('172.18.0.2');
    await pass();
    await next(31);
    await node('West PC').click();
    await panel.getByLabel('DNS server').fill('10.2.0.10');
    await pass();
    await next(32);
    await node('Atlas services').click();
    await panel.getByLabel(/SMTP – sending/).check();
    await pass();
    await next(33);
    await node('Atlas services').click();
    await panel.getByLabel(/IMAP – read/).check();
    await pass();
    await next(34);
    await node('West PC').click();
    await panel.getByLabel('Default gateway').fill('10.1.0.1');
    await pass();
    await next(35);
    await open('Visitor phone', 'Wi-Fi');
    await win.getByRole('button', { name: /Atlas/ }).click();
    await win.getByLabel('Password (fictional)').fill('atlas-lab');
    await win.getByRole('button', { name: 'Connect', exact: true }).click();
    await close();
    await pass();
    await next(36);
    await btn('Run HTTP').click();
    await btn('Run HTTPS').click();
    await p.locator('.nc-branch select').selectOption('HTTPS');
    await pass();
    await next(37);
    await btn('Run HTTPS').click();
    await btn('Run FTP').click();
    await p.locator('.nc-branch select').selectOption('FTP');
    await pass();
    await next(38);
    await p.getByLabel('HTTP 80').check();
    await p.getByLabel('FTP 21').check();
    await pass();
    await next(39);
    await btn('Run HTTPS').click();
    await p.getByLabel('HTTPS 443').uncheck();
    await p.getByLabel('FTP 21').check();
    for (const kind of ['HTTPS', 'HTTP', 'FTP'])
      await btn('Run ' + kind).click();
    await p.locator('.nc-branch select').selectOption('Port 443 denied');
    await pass();
    await shot('incident');
    const [mission] = await Promise.all([
      p.context().waitForEvent('page'),
      p.getByText('Test these rules in CyberCraft', { exact: false }).click(),
    ]);
    await mission
      .getByText('100 / 100 XP', { exact: true })
      .waitFor({ timeout: 10000 });
    await mission.close();
    await next(40);
    await shot('capstone');
    await p.getByLabel('HTTP 80').check();
    await p.getByLabel('FTP 21').check();
    await node('Atlas services').click();
    await panel.getByLabel(/HTTPS – HTTP Secure/).check();
    await tile('Desktop').click();
    await tile('Ethernet cable').click();
    await node('Desktop-1').click();
    await node('West switch').click();
    await p.keyboard.press('Escape');
    await node('Desktop-1').click();
    await panel.getByLabel('IP address').first().fill('10.1.0.30');
    await panel.getByLabel('Default gateway').fill('10.1.0.1');
    await panel.getByLabel('DNS server').fill('10.2.0.10');
    await pass();
    await go(21);
    await btn('View').click();
    await p.getByLabel('Hide Network Intelligence').check();
    assert.equal(await btn('Network Intelligence').count(), 0);
    assert.deepEqual(errors, []);
    console.log('PASS');
  } catch (e) {
    console.error(
      e.message,
      errors,
      (await p.locator('body').innerText()).slice(0, 1350),
    );
    await shot('problem');
    process.exitCode = 1;
  } finally {
    await b.close();
  }
})();
