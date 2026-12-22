// Browser check of LogicCraft challenges in content management, against the
// real database functions on PGlite:
//   node scripts/review/question-bank-server.mjs 54399 &
//   VITE_SUPABASE_URL=http://localhost:54399 VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_x npx vite --port 4261 &
//   CHROME=/usr/bin/google-chrome BASE=http://localhost:4261/# node scripts/review/logiccraft-content.cjs
// Start the server afresh for each run: it keeps what the run saved.
const { chromium } = require(process.env.PW ?? 'playwright-core');
const assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const errors = [];
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const session = await (await fetch((process.env.API ?? 'http://localhost:54399') + '/session?as=admin')).text();
  await ctx.addInitScript(([k, v]) => localStorage.getItem(k) || localStorage.setItem(k, v), ['sb-localhost-auth-token', session]);
  const p = await ctx.newPage();
  p.setDefaultTimeout(10000);
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text()) && errors.push(m.text().slice(0, 200)));
  p.on('dialog', (d) => d.accept());
  const B = process.env.BASE ?? 'http://localhost:4261/#';
  // Before anything is in the table: pupils get the 50 built-in challenges.
  await p.goto(B + '/systemscraft/logic/challenges');
  await p.getByText('All 50').waitFor();
  console.log('✓ built-in list of 50');
  await p.goto(B + '/content-admin/logiccraft');
  await p.getByRole('heading', { name: 'LogicCraft challenges' }).waitFor();
  await p.getByText('47. Restaurant automatic door').waitFor();
  await p.getByRole('button', { name: 'New challenge' }).click();
  const m = p.locator('dialog.ca-modal');
  await m.getByLabel('Title').fill('Café door');
  await m.getByLabel('Scene').selectOption('restaurant');
  await m.getByLabel(/Door motion sensor/).check();
  await m.getByLabel(/Open sign switch/).check();
  await m.getByRole('textbox', { name: 'Expected behaviour' }).fill('A AND B');
  await m.getByLabel('Instruction for pupils').fill('Open the café door when someone arrives and the café is open.');
  await m.getByLabel('Hints').fill('Both must be 1.');
  await m.getByLabel('Show it after').selectOption('47');
  const rows = await m.locator('.lc-admin-table tbody tr').evaluateAll((r) => r.map((x) => x.lastElementChild.textContent.trim()).join(''));
  assert.equal(rows, '0001');
  console.log('✓ truth table preview');
  await m.getByRole('button', { name: 'Save draft' }).click();
  await p.locator('.ca-toast').getByText(/saved as a draft/).waitFor();
  await m.getByRole('button', { name: 'Publish' }).click();
  await p.locator('.ca-toast').getByText(/Published/).waitFor();
  await m.getByRole('button', { name: 'Close' }).first().click();
  await p.getByText('51. Café door').waitFor();
  console.log('✓ saved and published');
  // Built-in 2: hide it.
  await p.getByRole('button', { name: /^2\. Night-light/ }).click();
  await m.getByLabel('Title').fill('Night-light (edited)');
  await m.getByRole('button', { name: 'Save draft' }).click();
  await p.locator('.ca-toast').getByText(/saved as a draft/).waitFor();
  await m.getByRole('button', { name: 'Hide from pupils' }).click();
  await p.locator('.ca-toast').getByText(/Hidden/).waitFor();
  await m.getByRole('button', { name: 'Close' }).first().click();
  // Pupil view.
  const pupil = await b.newPage({ viewport: { width: 1366, height: 768 } });
  pupil.on('pageerror', (e) => errors.push(e.message));
  await pupil.goto(B + '/systemscraft/logic/challenges');
  await pupil.getByText('All 50').waitFor();
  const titles = await pupil.locator('body').innerText();
  assert.ok(titles.includes('Café door'), 'new challenge listed');
  assert.ok(!/\bNight-light\b/.test(titles.replace('Night-light LED', '')), 'hidden built-in gone');
  await pupil.goto(B + '/systemscraft/logic/challenge/51');
  await pupil.getByText('Open the café door when someone arrives').waitFor();
  await pupil.locator('.lg-sim-controls .lg-ctl').getByText('Diners arrive', { exact: true }).click();
  await pupil.waitForTimeout(1500);
  await pupil.goto(B + '/systemscraft/logic/challenge/47');
  await pupil.getByRole('button', { name: 'Check circuit' }).waitFor();
  await pupil.getByRole('button', { name: 'Check circuit' }).click();
  await pupil.waitForTimeout(400);
  console.log('✓ pupil sees the new challenge, the hidden one is gone');
  console.log(errors.join('\n') || 'no errors');
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
