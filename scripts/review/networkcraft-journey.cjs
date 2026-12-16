// NetworkCraft learning journey: challenges 1 → 2 → 3 through the UI only.
// A pupil builds a wired LAN, extends it with Wi-Fi, then transfers a file
// and checks the switch's MAC address table.
// Run with the dev server on :4260:
//   CHROME=/path/to/chrome SHOTS=/tmp node scripts/review/networkcraft-journey.cjs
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
    p.screenshot({ path: `${process.env.SHOTS || '/tmp'}/journey-${n}.png` });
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
  async function select(name) {
    await node(name).click();
    await insp.locator('h3', { hasText: name }).waitFor();
  }
  async function ip(name, legend, addr) {
    await select(name);
    await insp
      .locator('fieldset', { has: p.locator('legend', { hasText: legend }) })
      .first()
      .getByLabel('IP address')
      .fill(addr);
  }
  async function cable(a, bName) {
    await node(a).click();
    await node(bName).click();
  }
  async function terminal(name, cmds) {
    await node(name).dblclick();
    await p.getByRole('dialog').waitFor();
    await p.locator('.vd-shortcut', { hasText: 'Command Prompt' }).click();
    const cmd = p.locator('.nc-terminal input');
    for (const c of cmds) {
      await cmd.fill(c);
      await cmd.press('Enter');
      await p.waitForTimeout(300);
    }
    const out = await p.locator('.nc-terminal pre').innerText();
    await p.getByRole('button', { name: 'Close device ✕' }).click();
    return out;
  }
  // Completion is automatic: once every criterion is met the banner says so
  // without pressing anything. Then read the evidence and take the quiz.
  async function testAndSubmit(n, answers) {
    await p.locator('.nc-path-complete').waitFor({ timeout: 5000 });
    console.log(
      `challenge ${n} auto:`,
      await p.locator('.nc-path-complete').innerText(),
    );
    await shot(`${n}-complete`);
    await p.locator('.nc-side-tab', { hasText: 'Challenge' }).click();
    await p.getByRole('button', { name: 'Test Network' }).click();
    const crit = await p.locator('.nc-criteria li').allInnerTexts();
    console.log(`challenge ${n} criteria:\n  ` + crit.join('\n  '));
    await shot(`${n}-tested`);
    const qs = p.locator('.nc-quiz fieldset');
    for (let i = 0; i < answers.length; i++)
      await qs.nth(i).locator('label').nth(answers[i]).click();
    await p.getByRole('button', { name: 'Submit answers' }).click();
    console.log(
      `challenge ${n} quiz:`,
      await p.locator('.nc-quiz [role=status]').innerText(),
    );
    await shot(`${n}-quiz`);
  }

  // ---- Challenge 1: teacher link opens it directly ----
  await p.goto('http://localhost:4260/#/networkcraft/challenge/tech-01');
  await p.waitForSelector('.nc-path');
  await shot('1-start');
  await tile('Desktop').click();
  await tile('Desktop').click();
  await tile('Switch').click();
  await tile('Ethernet cable').click();
  await cable('Desktop-1', 'Switch-1');
  await cable('Desktop-2', 'Switch-1');
  await p.keyboard.press('Escape');
  // Before configuring, the automatic check shows unmet criteria.
  await p.waitForTimeout(900);
  console.log(
    'before IPs:',
    await p.locator('.nc-path-top .nc-chip').nth(2).innerText(),
  );
  await ip('Desktop-1', 'Ethernet', '192.168.1.10');
  await ip('Desktop-2', 'Ethernet', '192.168.1.11');
  console.log(
    'ping:',
    (await terminal('Desktop-1', ['ping 192.168.1.11']))
      .split('\n')
      .slice(-4)
      .join(' | '),
  );
  await shot('1-ping');
  await testAndSubmit(1, [1, 1, 0]);
  await p.getByRole('button', { name: 'Next challenge →' }).first().click();

  // ---- Challenge 2: copy of challenge 1's network ----
  await p.waitForSelector('.nc-path');
  console.log(
    'from:',
    await p.locator('.nc-path-details .nc-meta').first().innerText(),
  );
  if ((await node('Desktop-1').count()) !== 1)
    fail('challenge 2 did not start from challenge 1');
  await tile('Access point').click();
  await tile('Laptop').click();
  await tile('Ethernet cable').click();
  await cable('AP-1', 'Switch-1');
  await p.keyboard.press('Escape');
  await select('AP-1');
  await insp.getByLabel('Network name (SSID)').fill('OfficeWiFi');
  await insp.getByLabel('Wireless password (fictional)').fill('Office2026');
  await ip('Laptop-1', 'Wi-Fi', '192.168.1.20');
  await node('Laptop-1').dblclick();
  await p.locator('.vd-shortcut', { hasText: 'Wi-Fi' }).click();
  await p
    .locator('.vd-wbody')
    .getByRole('button', { name: /OfficeWiFi/ })
    .click();
  await p
    .locator('.vd-wbody')
    .getByLabel('Password (fictional)')
    .fill('Office2026');
  await p
    .locator('.vd-wbody')
    .getByRole('button', { name: 'Connect', exact: true })
    .click();
  console.log('wifi:', await p.locator('.vd-wbody [role=status]').innerText());
  await p.getByRole('button', { name: 'Close device ✕' }).click();
  console.log(
    'laptop ping:',
    (await terminal('Laptop-1', ['ping 192.168.1.10', 'ping 192.168.1.11']))
      .split('\n')
      .slice(-4)
      .join(' | '),
  );
  await shot('2-wireless');
  await testAndSubmit(2, [1, 1, 0, 1]);
  await p.getByRole('button', { name: 'Next challenge →' }).first().click();

  // ---- Challenge 3: a real file transfer ----
  await p.waitForSelector('.nc-path');
  // First try without sharing: must fail and create nothing.
  await node('Desktop-2').dblclick();
  await p.locator('.vd-shortcut', { hasText: 'File Transfer' }).click();
  await p.getByPlaceholder('Desktop-1 or 192.168.1.10').fill('Desktop-1');
  await p
    .locator('.nc-ft-connect')
    .getByRole('button', { name: 'Connect' })
    .click();
  console.log('unshared:', await p.locator('.nc-ft-log li').last().innerText());
  await p.getByRole('button', { name: 'Close device ✕' }).click();
  // Share Report.txt on Desktop-1.
  await node('Desktop-1').dblclick();
  await p.locator('.vd-shortcut', { hasText: 'File Manager' }).click();
  await p.locator('.nc-fm-side button', { hasText: 'Documents' }).click();
  await p.getByRole('option', { name: /Report\.txt/ }).click();
  await p.getByLabel('Share the selected file in').selectOption('Shared');
  await p.locator('.nc-fm-side button', { hasText: 'Shared' }).click();
  await shot('3-shared');
  await p.getByRole('button', { name: 'Close device ✕' }).click();
  // Download it on Desktop-2.
  await node('Desktop-2').dblclick();
  await p.locator('.vd-shortcut', { hasText: 'File Transfer' }).click();
  await p.getByPlaceholder('Desktop-1 or 192.168.1.10').fill('192.168.1.10');
  await p
    .locator('.nc-ft-connect')
    .getByRole('button', { name: 'Connect' })
    .click();
  await p.getByRole('option', { name: 'Report.txt' }).last().click();
  await p.getByRole('button', { name: '← Download' }).click();
  await p.waitForSelector('.nc-ft-progress');
  await shot('3-progress');
  await p.waitForSelector('.nc-ft-progress', { state: 'detached' });
  console.log('transfer:', await p.locator('.nc-ft-log li').last().innerText());
  await shot('3-transferred');
  await p
    .locator('.vd-shortcut, .vd-taskbar button', { hasText: 'File Manager' })
    .first()
    .click()
    .catch(() => {});
  await p.getByRole('button', { name: 'Close device ✕' }).click();
  await node('Desktop-2').dblclick();
  await p.locator('.vd-shortcut', { hasText: 'File Manager' }).click();
  await p.locator('.nc-fm-side button', { hasText: 'Received Files' }).click();
  const received = await p.locator('.nc-fm-list').innerText();
  console.log('received files:', received.replace(/\n/g, ' '));
  if (!/Report\.txt/.test(received)) fail('Report.txt not in Received Files');
  await shot('3-received');
  await p.getByRole('button', { name: 'Close device ✕' }).click();
  // Switch window: MAC table learned during the journey.
  await node('Switch-1').dblclick();
  await p.locator('.vd-shortcut', { hasText: 'MAC Address Table' }).click();
  console.log(
    'mac table rows:',
    await p.locator('table[aria-label="MAC address table"] tbody tr').count(),
  );
  await shot('3-mac-table');
  await p
    .locator('.vd-shortcut, button', { hasText: 'Activity Log' })
    .first()
    .click()
    .catch(() => {});
  await p.getByRole('button', { name: 'Close device ✕' }).click();
  await testAndSubmit(3, [0, 0, 1]);

  // Gallery shows progress and protects submissions.
  await p.getByRole('button', { name: 'Challenges', exact: true }).click();
  console.log('stats:', await p.locator('.nc-stats').innerText());
  await shot('gallery');
  const done = await p.locator('.nc-cc .nc-chip-done').count();
  console.log('completed cards:', done);
  if (done < 3) fail('gallery does not show 3 completed');
  console.log('errors:', errors);
  if (errors.length) process.exitCode = 1;
  await b.close();
})();
