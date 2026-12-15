// NetworkCraft end-to-end: builds the London/Manchester challenge through the UI.
// Run with the dev server on :4260: CHROME=/path/to/chrome node scripts/review/networkcraft.cjs
const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/chromium',
    args: ['--no-sandbox'],
  });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const shot = (n) =>
    p.screenshot({ path: `${process.env.SHOTS || '/tmp'}/nc-${n}.png` });
  await p.goto('http://localhost:4260/#/networkcraft');
  await p.waitForSelector('.nc-top');
  await shot('01-empty');
  await p.getByRole('button', { name: 'Challenges', exact: true }).click();
  await shot('02-challenges');
  await p
    .getByRole('button', { name: 'Start with cables done (support)' })
    .click();
  await p.waitForSelector('.nc-node');
  await shot('03-support');
  const insp = p.locator('.nc-inspector');
  async function select(name) {
    await p
      .locator('.nc-node-name', { hasText: new RegExp('^' + name + '$') })
      .click();
    await insp.locator('h3', { hasText: name }).waitFor();
  }
  async function iface(legend, ip, mask) {
    const fs = insp
      .locator('fieldset', { has: p.locator('legend', { hasText: legend }) })
      .first();
    await fs.getByLabel('IP address').fill(ip);
    await fs.getByLabel('Subnet mask').fill(mask);
  }
  async function host(name, ip, gw, dns = '192.168.2.20') {
    await select(name);
    const legend = name.includes('Laptop') ? 'Wi-Fi' : 'Ethernet0';
    await iface(legend, ip, '255.255.255.0');
    await insp.getByLabel('Default gateway').fill(gw);
    await insp.getByLabel('DNS server').fill(dns);
  }
  await select('London-Router');
  await iface('Gi0/0', '192.168.1.1', '255.255.255.0');
  await iface('Se0/0/0', '10.0.0.1', '255.255.255.252');
  await insp.getByRole('button', { name: '+ Add static route' }).click();
  await insp.getByLabel('Destination network').fill('192.168.2.0');
  await insp.getByLabel('Next hop').fill('10.0.0.2');
  await shot('04-router');
  await select('Manchester-Router');
  await iface('Gi0/0', '192.168.2.1', '255.255.255.0');
  await iface('Se0/0/0', '10.0.0.2', '255.255.255.252');
  await insp.getByRole('button', { name: '+ Add static route' }).click();
  await insp.getByLabel('Destination network').fill('192.168.1.0');
  await insp.getByLabel('Next hop').fill('10.0.0.1');
  await host('London-Desktop-1', '192.168.1.10', '192.168.1.1');
  await host('London-Desktop-2', '192.168.1.11', '192.168.1.1');
  await host('London-Laptop', '192.168.1.30', '192.168.1.1');
  await host('Manchester-Desktop', '192.168.2.10', '192.168.2.1');
  await host('DNS-Server', '192.168.2.20', '192.168.2.1');
  await insp.getByRole('button', { name: '+ Add record' }).click();
  await insp
    .getByRole('textbox', { name: 'Domain name' })
    .fill('www.school.example');
  await insp
    .locator('fieldset', { hasText: 'DNS records' })
    .getByLabel('IP address')
    .fill('192.168.2.30');
  await host('Web-Server', '192.168.2.30', '192.168.2.1');
  await host('Email-Server', '192.168.2.40', '192.168.2.1');
  await select('London-AP');
  await insp.getByLabel('Network name (SSID)').fill('LondonOffice');
  await insp.getByLabel('Wireless password (fictional)').fill('Network2026');
  await iface('Management', '192.168.1.20', '255.255.255.0');
  // Check before wifi: laptop check should fail.
  await p.getByRole('button', { name: 'Check my network' }).click();
  await shot('05-check-partial');
  console.log('partial:', await p.locator('.nc-checks li').allInnerTexts());
  // Connect laptop wirelessly from its virtual desktop.
  await p.locator('.nc-node', { hasText: 'London-Laptop' }).dblclick();
  await p.getByRole('dialog').waitFor();
  await p.locator('.vd-shortcut', { hasText: 'Wi-Fi' }).click();
  await p
    .locator('.vd-wbody')
    .getByRole('button', { name: /LondonOffice/ })
    .click();
  await p
    .locator('.vd-wbody')
    .getByLabel('Password (fictional)')
    .fill('Network2026');
  await p
    .locator('.vd-wbody')
    .getByRole('button', { name: 'Connect', exact: true })
    .click();
  await p.waitForTimeout(200);
  console.log('wifi:', await p.locator('.vd-wbody [role=status]').innerText());
  await shot('06-wifi');
  await p.locator('.vd-shortcut', { hasText: 'Web Browser' }).click();
  await p
    .getByLabel('Address', { exact: true })
    .fill('http://www.school.example');
  await p.getByRole('button', { name: 'Go' }).click();
  await p.waitForTimeout(300);
  await shot('07-browser');
  console.log('page:', await p.locator('.nc-page-view').innerText());
  await p.locator('.vd-shortcut', { hasText: 'Command Prompt' }).click();
  const cmd = p.locator('.nc-terminal input');
  for (const c of [
    'ipconfig',
    'ping 192.168.2.10',
    'nslookup www.school.example',
    'tracert 192.168.2.30',
  ]) {
    await cmd.fill(c);
    await cmd.press('Enter');
  }
  await p.waitForTimeout(200);
  await shot('08-terminal');
  console.log('term:', await p.locator('.nc-terminal pre').innerText());
  await p.getByRole('button', { name: 'Close device ✕' }).click();
  await p.waitForTimeout(1500);
  await shot('09-animating');
  await p
    .locator('.nc-event button', { hasText: 'London-Router' })
    .first()
    .click();
  await p
    .locator('.nc-event button', { hasText: '⇢' })
    .nth(5)
    .click()
    .catch(() => {});
  await shot('10-inspector');
  await p.getByRole('button', { name: 'Check my network' }).click();
  console.log('final:', await p.locator('.nc-checks li').allInnerTexts());
  await shot('11-checks');
  await p
    .locator('.nc-quiz label')
    .filter({ hasText: 'To send packets for other networks to the router' })
    .click();
  await p
    .locator('.nc-quiz label')
    .filter({ hasText: 'Turns domain names into IP addresses' })
    .click();
  await p
    .locator('.nc-quiz label')
    .filter({ hasText: /^a LAN/ })
    .click();
  await p
    .locator('.nc-quiz label')
    .filter({ hasText: /^MAC addresses/ })
    .click();
  await p.getByRole('button', { name: 'Submit answers' }).click();
  console.log('quiz:', await p.locator('.nc-quiz [role=status]').innerText());
  await shot('12-quiz');
  await select('London-Switch');
  await shot('13-mac-table');
  console.log('mac rows:', await insp.locator('tbody tr').count());
  // Troubleshooting task
  await p.getByRole('button', { name: 'Troubleshooting', exact: true }).click();
  await p.getByRole('button', { name: 'Investigate' }).first().click();
  await p.getByRole('button', { name: 'Check my network' }).click();
  console.log(
    'fault before:',
    await p.locator('.nc-checks li').allInnerTexts(),
  );
  await select('Manchester-Router');
  await insp.getByRole('button', { name: '+ Add static route' }).click();
  await insp.getByLabel('Destination network').fill('192.168.1.0');
  await insp.getByLabel('Next hop').fill('10.0.0.1');
  await p.getByRole('button', { name: 'Check my network' }).click();
  console.log('fault after:', await p.locator('.nc-checks li').allInnerTexts());
  await shot('14-fault');
  await p.getByRole('button', { name: 'Protocol Library' }).click();
  await shot('15-protocols');
  await p.getByRole('button', { name: 'CyberCraft' }).click();
  await shot('16-cyber');
  await p.locator('.nc-top button[aria-label*="dark"]').click();
  await p.getByRole('button', { name: 'Network Lab' }).click();
  await shot('17-dark');
  console.log('errors:', errors);
  await b.close();
})().catch((e) => {
  console.error('FAIL', e);
  process.exit(1);
});
