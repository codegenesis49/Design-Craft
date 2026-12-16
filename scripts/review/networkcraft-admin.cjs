// NetworkCraft Network Administrator journey through the UI: challenges 17
// (SMTP), 18 (IMAP), 19 (POP3) and 20 (FTP), each opened by its teacher link
// so it starts from the ready-made network for the challenge before it.
// Run with the dev server on :4260:
//   CHROME=/path/to/chrome SHOTS=/tmp node scripts/review/networkcraft-admin.cjs
const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/chromium',
    args: ['--no-sandbox'],
  });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on(
    'console',
    (m) =>
      m.type() === 'error' &&
      !m.location().url.endsWith('/favicon.ico') &&
      errors.push(m.text()),
  );
  p.on('dialog', (d) => d.accept());
  const shot = (n) =>
    p.screenshot({ path: `${process.env.SHOTS || '/tmp'}/admin-${n}.png` });
  const fail = (m) => {
    console.error('FAIL:', m);
    process.exitCode = 1;
  };
  const insp = p.locator('.nc-inspector');
  const node = (name) =>
    p.locator('.nc-node', {
      has: p.locator('.nc-node-name', { hasText: new RegExp(`^${name}$`) }),
    });
  const tile = (label) =>
    p.locator('.nc-lib-tile', {
      has: p.locator('span', { hasText: new RegExp(`^${label}$`) }),
    });
  const win = p.locator('.vd-wbody');
  async function select(name) {
    await node(name).click();
    await insp.locator('h3', { hasText: name }).waitFor();
  }
  async function open(name, app) {
    await node(name).dblclick();
    await p.getByRole('dialog').waitFor();
    await p.locator('.vd-shortcut', { hasText: app }).click();
  }
  const close = () => p.getByRole('button', { name: 'Close device ✕' }).click();
  async function account(name, address, password, incoming) {
    await open(name, 'Email Client');
    await win.getByRole('tab', { name: 'Account settings' }).click();
    await win.getByLabel('Email address').fill(address);
    await win.getByLabel('Password (fictional)').fill(password);
    await win.getByLabel('Mail server').fill('Mail-1');
    await win.getByLabel('Incoming mail').selectOption(incoming);
  }
  async function send(to, subject) {
    await win.getByRole('tab', { name: 'New email' }).click();
    await win.getByLabel('To').fill(to);
    await win.getByLabel('Subject').fill(subject);
    await win.getByRole('button', { name: 'Send (SMTP)' }).click();
    return win.locator('[role=status]').innerText();
  }
  async function check() {
    await win.getByRole('tab', { name: 'Inbox' }).click();
    await win.getByRole('button', { name: /Check mail/ }).click();
    return win.locator('[role=status]').innerText();
  }
  async function test(n) {
    await p.locator('.nc-side-tab', { hasText: 'Challenge' }).click();
    await p.getByRole('button', { name: 'Test Network' }).click();
    const crit = await p.locator('.nc-criteria li').allInnerTexts();
    console.log(
      `challenge ${n}:\n  ` + crit.join('\n  ').replace(/\n(?! )/g, ' | '),
    );
    await shot(`${n}-tested`);
    await p.locator('.nc-path-complete').waitFor({ timeout: 5000 });
    if (await p.locator('.nc-criteria li.nc-error').count())
      fail(`challenge ${n} not passing`);
  }
  const go = async (id) => {
    await p.goto(`http://localhost:4260/#/networkcraft/challenge/${id}`);
    await p.reload();
    await p.waitForSelector('.nc-path');
  };

  // ---- 17: SMTP. Starts from the DNS network: add and configure a mail server.
  await go('admin-17');
  await tile('Email server').click();
  await tile('Ethernet cable').click();
  await node('Mail-1').click();
  await node('Switch-1').click();
  await p.keyboard.press('Escape');
  await select('Mail-1');
  await insp
    .locator('fieldset', { has: p.locator('legend', { hasText: 'Ethernet' }) })
    .first()
    .getByLabel('IP address')
    .fill('192.168.1.35');
  for (const [u, pw] of [
    ['amy', 'Amy2026'],
    ['ben', 'Ben2026'],
    ['cara', 'Cara2026'],
  ]) {
    await insp.getByRole('button', { name: '+ Add mailbox' }).click();
    await insp.getByLabel('User name').last().fill(u);
    await insp.getByLabel('Password (fictional)').last().fill(pw);
  }
  await shot('17-mail-server');
  await account('Desktop-1', 'amy@office.example', 'Amy2026', 'IMAP');
  console.log('bounce:', await send('zed@office.example', 'Lost'));
  console.log('send:', await send('ben@office.example', 'Welcome'));
  await shot('17-sent');
  await close();
  await test(17);

  // ---- 18: IMAP on two devices.
  await go('admin-18');
  for (const d of ['Desktop-2', 'Laptop-1']) {
    await account(d, 'ben@office.example', 'Ben2026', 'IMAP');
    console.log(`${d} imap:`, await check());
    await close();
  }
  await open('Laptop-1', 'Email Client');
  await shot('18-imap-inbox');
  await close();
  await test(18);

  // ---- 19: POP3 removes mail from the server.
  await go('admin-19');
  await open('Desktop-1', 'Email Client');
  console.log('send to cara:', await send('cara@office.example', 'Rota'));
  await close();
  await account('Desktop-3', 'cara@office.example', 'Cara2026', 'POP3');
  console.log('pop3:', await check());
  console.log('pop3 again:', await check());
  await shot('19-pop3');
  await close();
  await test(19);

  // ---- 20: FTP server and client.
  await go('admin-20');
  await tile('FTP server').click();
  await tile('Ethernet cable').click();
  await node('FTP-1').click();
  await node('Switch-1').click();
  await p.keyboard.press('Escape');
  await select('FTP-1');
  await insp
    .locator('fieldset', { has: p.locator('legend', { hasText: 'Ethernet' }) })
    .first()
    .getByLabel('IP address')
    .fill('192.168.1.45');
  await insp.getByRole('button', { name: '+ Add FTP user' }).click();
  await insp.getByLabel('FTP user name').fill('staff');
  await insp.getByLabel('FTP password (fictional)').fill('Staff2026');
  await insp.getByLabel('Allow uploads').check();
  await open('Desktop-1', 'File Transfer');
  await win.getByLabel('Protocol').selectOption('ftp');
  await win.getByLabel('User', { exact: true }).fill('staff');
  await win.getByLabel('Password', { exact: true }).fill('wrong');
  await win.getByPlaceholder('Desktop-1 or 192.168.1.10').fill('192.168.1.45');
  await win.getByRole('button', { name: 'Connect' }).click();
  console.log(
    'ftp wrong pw:',
    await win.locator('.nc-ft-log li').last().innerText(),
  );
  await win.getByLabel('Password', { exact: true }).fill('Staff2026');
  await win.getByRole('button', { name: 'Connect' }).click();
  await win.getByRole('option', { name: 'PriceList.txt' }).click();
  await win.getByRole('button', { name: '← Download' }).click();
  await p.waitForSelector('.nc-ft-progress', { state: 'detached' });
  await win
    .getByRole('option', { name: /Report\.txt/ })
    .first()
    .click();
  await win.getByRole('button', { name: 'Upload →' }).click();
  await p.waitForSelector('.nc-ft-progress', { state: 'detached' });
  console.log(
    'ftp log:',
    (await win.locator('.nc-ft-log').innerText()).replace(/\n/g, ' | '),
  );
  await shot('20-ftp');
  await close();
  await test(20);
  await p.getByRole('button', { name: 'Challenges', exact: true }).click();
  await p.getByRole('tab', { name: /Network Administrator/ }).click();
  await shot('gallery');
  console.log('errors:', errors);
  if (errors.length) process.exitCode = 1;
  await b.close();
})();
