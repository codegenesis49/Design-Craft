// Browser check that a guest stays a guest on every page, and that ExamPrep is
// on the guest and pupil dashboards. Set-up as in examprep-results.cjs.
//   CHROME=... SHOTS=dir node scripts/review/guest-session.cjs
const { chromium } = require(process.env.PW ?? 'playwright-core');
const assert = require('node:assert/strict');
const BASE = process.env.BASE ?? 'http://localhost:4260/#';
const API = process.env.API ?? 'http://localhost:54399';
const SHOTS = process.env.SHOTS;

(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const errors = [];
  const ok = (s) => console.log('✓ ' + s);
  const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${name}.png` }); };
  const noSignIn = async (p, where) => assert.equal(await p.getByRole('link', { name: /^(Sign in|Register|Create account)$/ }).filter({ visible: true }).count(), 0, where + ' asks a guest to sign in');
  async function page(viewport, session) {
    const ctx = await b.newContext({ viewport });
    if (session) await ctx.addInitScript(([k, v]) => localStorage.getItem(k) || localStorage.setItem(k, v), ['sb-localhost-auth-token', session]);
    const p = await ctx.newPage();
    p.setDefaultTimeout(15000);
    p.on('pageerror', (e) => errors.push(e.message));
    return p;
  }
  const wide = { width: 1440, height: 1000 };

  for (const nickname of [null, 'Robin']) {
    const who = nickname ? 'a guest with a nickname' : 'a guest without a nickname';
    const p = await page(wide);
    if (nickname) {
      await p.goto(BASE + '/register');
      await p.getByLabel(/nickname/).fill(nickname);
      await p.getByRole('button', { name: 'Start exploring' }).click();
    } else {
      await p.goto(BASE + '/');
      await p.getByRole('link', { name: 'Start as a guest' }).click();
    }
    await p.locator('nav.hub-parts').waitFor();
    if (!nickname) await shot(p, '1-guest-dashboard');
    await p.getByRole('link', { name: 'ITCraft Lab', exact: true }).first().click();
    await p.getByRole('heading', { name: 'Learn computing by building.' }).waitFor();
    await noSignIn(p, 'the start page');
    if (!nickname) await shot(p, '2-start-page-as-guest');
    for (const path of ['/labs', '/project-library', '/curriculum', '/whiteboard', '/about', '/systemscraft', '/codecraft', '/networkcraft', '/examprep', '/sqlcraft', '/formcraft', '/designcraft', '/cache-dash']) {
      await p.goto(BASE + path);
      await p.waitForTimeout(500);
      await noSignIn(p, path);
    }
    await p.goto(BASE + '/labs');
    await p.reload();
    await p.getByRole('link', { name: 'Dashboard', exact: true }).click();
    await p.locator('nav.hub-parts').waitFor();
    if (nickname) await p.getByRole('heading', { name: 'Welcome, Robin!' }).waitFor();
    ok(who + ' stays signed in on every page and after a reload');

    await p.locator('.desktop-sidebar').getByRole('link', { name: 'ExamPrep' }).click();
    await p.getByRole('heading', { level: 1, name: 'ExamPrep' }).waitFor();
    if (!nickname) await shot(p, '3-guest-examprep');
    for (const part of ['Topics', 'Quick Marks', 'Flashcards', 'Full papers', 'My progress']) {
      await p.locator('nav.hub-parts a').filter({ hasText: part }).click();
      await p.waitForURL(/#\/examprep\//);
      if (/Topics|My progress/.test(part)) await p.locator('.ep-app h1').first().waitFor();
      else await p.getByRole('heading', { name: 'Sign in to carry on' }).waitFor();
      await p.getByRole('link', { name: 'Dashboard' }).first().waitFor();
      await p.goto(BASE + '/guest/exam-prep');
    }
    ok(who + ' finds ExamPrep on the dashboard and is asked for an account');
    p.on('dialog', (d) => d.accept());
    await p.getByRole('button', { name: 'Sign out' }).filter({ visible: true }).click();
    await p.getByRole('link', { name: 'Sign in' }).waitFor();
    ok(who + ' can end the session');
  }

  const phone = await page({ width: 390, height: 844 });
  await phone.goto(BASE + '/guest/exam-prep');
  await phone.locator('nav.hub-parts').waitFor();
  assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'too wide on a phone');
  await shot(phone, '4-phone');

  const session = await (await fetch(API + '/session?as=p1')).text();
  const s = await page(wide, session);
  await s.goto(BASE + '/dashboard');
  await s.locator('nav.hub-parts').waitFor();
  await s.waitForTimeout(1500);
  await s.locator('.desktop-sidebar').getByRole('link', { name: 'ExamPrep' }).waitFor();
  await s.locator('nav.hub-parts').scrollIntoViewIfNeeded();
  await shot(s, '5-pupil-dashboard');
  await s.locator('nav.hub-parts a').filter({ hasText: 'My progress' }).click();
  await s.waitForURL(/dashboard\/exam-prep/);
  ok('a signed-in pupil has ExamPrep in the menu and on the dashboard');

  await b.close();
  assert.deepEqual(errors, []);
  console.log('All guest checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
