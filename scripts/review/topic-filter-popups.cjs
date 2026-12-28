// Choosing a topic narrows the question list, and a pop-up stays open while its
// scrollbar is used. Start a fresh question-bank-server.mjs and the site first.
//   BASE='http://localhost:4272/#' API=http://localhost:54402 CHROME=… PW=… node scripts/review/topic-filter-popups.cjs
const { chromium } = require(process.env.PW || 'playwright');
const { BASE, API, SHOTS } = process.env;
const failed = [];
const check = (name, ok, seen = '') => { console.log(`${ok ? '✓' : '✗'} ${name} ${seen}`); if (!ok) failed.push(name); };

(async () => {
  // Headless Chrome hides scrollbars, and the scrollbar is what is tested.
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'], ignoreDefaultArgs: ['--hide-scrollbars'] });
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 700 } });
  const session = await (await fetch(API + '/session?as=teacher')).text();
  await ctx.addInitScript((v) => localStorage.setItem('sb-localhost-auth-token', v), session);
  const p = await ctx.newPage();
  p.setDefaultTimeout(12000);
  p.on('pageerror', (e) => check('no page errors', false, e.message));
  const total = async () => { await p.waitForTimeout(150); return Number((await p.locator('.bk-main [role=status]').innerText()).match(/\d+/)[0]); };
  const place = (name) => p.locator('.bk-place label', { hasText: name }).first();
  const own = async (name) => Number(await place(name).locator('small').innerText());
  try {
    await p.goto(BASE + '/teacher/assessments/new');
    await p.locator('.tw-types input').first().check();
    await p.getByRole('button', { name: /Content/ }).click();
    await p.locator('.as-ways input').first().check();
    await p.locator('.bk-list li').first().waitFor();
    const all = await total();
    const unit = p.locator('.bk-course > ul > li').filter({ hasText: 'R050' }).first();
    await unit.locator('.bk-open').first().click();
    const topics = unit.locator(':scope > ul > li > .bk-place label');
    const first = await topics.nth(0).locator('span').innerText(), second = await topics.nth(1).locator('span').innerText();
    await topics.nth(0).click();
    check('a topic alone', await total() === await own(first) && await own(first) < all, `${await total()} of ${all}`);
    await topics.nth(0).click();
    const whole = unit.locator(':scope > .bk-place label');
    await whole.click();
    const inUnit = await total();
    await topics.nth(0).click();
    check('a topic inside a ticked unit narrows the list', await total() === await own(first) && await total() < inUnit, `${await total()} of ${inUnit}`);
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/topic.png` });
    await topics.nth(1).click();
    check('two topics show both', await total() === await own(first) + await own(second), `${await total()}`);
    await whole.click();
    check('ticking the unit again shows all of it', await total() === inUnit, `${await total()}`);
    await topics.nth(0).click();
    for (let i = 0; i < 10; i++) await p.locator('.bk-list input').nth(i).check();
    await p.getByRole('button', { name: /Review/ }).first().click();
    await p.getByRole('button', { name: 'Preview as a student' }).click();
    const box = p.locator('dialog[open]');
    await box.waitFor();
    await p.waitForTimeout(400);
    const r = await box.evaluate((e) => ({ r: e.getBoundingClientRect().toJSON(), bar: e.offsetWidth - e.clientWidth, more: e.scrollHeight - e.clientHeight }));
    check('the pop-up has a scrollbar', r.bar > 5 && r.more > 0, JSON.stringify(r.bar));
    await p.mouse.move(r.r.right - 7, r.r.top + 40);
    await p.mouse.down();
    await p.mouse.move(r.r.right - 7, r.r.top + 160, { steps: 6 });
    await p.mouse.up();
    await p.waitForTimeout(200);
    const open = await box.count();
    check('it stays open while its scrollbar is dragged', open === 1);
    if (open) {
      check('and it scrolls', await box.evaluate((e) => e.scrollTop) > 20);
      if (SHOTS) await p.screenshot({ path: `${SHOTS}/popup.png` });
      await p.mouse.click(20, 350);
      await p.waitForTimeout(200);
      check('pressing outside still closes it', await box.count() === 0);
    }
  } catch (e) { check('finished', false, e.message); if (SHOTS) await p.screenshot({ path: `${SHOTS}/failed.png` }); }
  await browser.close();
  process.exitCode = failed.length ? 1 : 0;
})();
