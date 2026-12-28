// NetworkCraft canvas controls: reset an activity, start a blank canvas, clear
// it, and undo each one. Also checks that nothing spills off the page.
// Run with the dev server on :4260: CHROME=/path/to/chrome node scripts/review/networkcraft-canvas.cjs
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/chromium',
    args: ['--no-sandbox'],
  });
  const errors = [];
  for (const [name, width, height] of [
    ['desktop', 1900, 880],
    ['laptop', 1366, 768],
    ['tablet', 900, 1100],
    ['phone', 390, 844],
  ]) {
    const context = await b.newContext({ viewport: { width, height } });
    const p = await context.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('dialog', (d) => {
      errors.push('dialog: ' + d.message());
      void d.dismiss();
    });
    const shot = (n) =>
      process.env.SHOTS &&
      p.screenshot({ path: `${process.env.SHOTS}/${name}-${n}.png` });
    const btn = (n) => p.getByRole('button', { name: n, exact: true });
    const nodes = p.locator('.react-flow__node-device');
    const count = async (n) => {
      await p.waitForFunction(
        (k) =>
          document.querySelectorAll('.react-flow__node-device').length === k,
        n,
      );
    };
    const url = process.env.URL || 'http://localhost:4260/';
    await p.goto(url + '#/networkcraft');
    await btn('Clear canvas').waitFor();
    assert.ok(await btn('Clear canvas').isDisabled());

    // Load a template, then every way of starting again.
    await btn('Templates').click();
    await p
      .locator('.nc-template', { hasText: 'Wireless LAN' })
      .getByRole('button', { name: 'Explore' })
      .click();
    await count(6);
    await p.waitForTimeout(400);
    await p.evaluate(() => scrollTo(0, 0));
    await shot('1-template');
    await p.locator('.nc-lib-tile', { hasText: 'Desktop' }).click();
    await count(7);
    await btn('Reset activity').click();
    await count(6);
    await p.locator('.nc-toast').getByRole('button', { name: 'Undo' }).click();
    await count(7);
    await btn('New blank canvas').click();
    await count(0);
    assert.equal(await p.locator('.nc-activity').count(), 0);
    await shot('2-blank');
    await p.locator('.nc-toast').getByRole('button', { name: 'Undo' }).click();
    await count(7);
    assert.equal(await p.locator('.nc-activity').count(), 1);
    await btn('New blank canvas').click();
    await count(0);
    await p.reload();
    await btn('Clear canvas').waitFor();
    assert.equal(await nodes.count(), 0, 'blank canvas survives a refresh');

    // Free build: clear, undo from the message, clear, undo from the toolbar.
    await p.locator('.nc-lib-tile', { hasText: 'Desktop' }).click();
    await p.locator('.nc-lib-tile', { hasText: 'Router' }).click();
    await count(2);
    await btn('Clear canvas').click();
    await count(0);
    await p.locator('.nc-toast').getByRole('button', { name: 'Undo' }).click();
    await count(2);
    await btn('Clear canvas').click();
    await count(0);
    await p
      .getByRole('toolbar', { name: 'Canvas' })
      .getByRole('button', { name: 'Undo' })
      .click();
    await count(2);

    // A pathway challenge opened by link: blank drops it from the address,
    // and the challenge keeps its own draft.
    await p.goto(url + '#/networkcraft/challenge/engineer-21');
    await p.locator('.nc-path-top').waitFor();
    const before = await nodes.count();
    assert.ok(before > 0);
    await p.waitForTimeout(700);
    await shot('3-challenge');
    await btn('New blank canvas').click();
    await count(0);
    assert.ok(!p.url().includes('/challenge/'));
    await p.reload();
    await btn('Clear canvas').waitFor();
    assert.equal(await nodes.count(), 0);
    await p.goto(url + '#/networkcraft/challenge/engineer-21');
    await count(before);

    // View menu, and no sideways scrolling.
    await btn('View').click();
    await p.getByRole('radio', { name: 'Large devices' }).click();
    await shot('4-view');
    await p.keyboard.press('Escape');
    assert.equal(await p.locator('.nc-view-menu').count(), 0);
    const spill = await p.evaluate(() => ({
      x: document.documentElement.scrollWidth - innerWidth,
      y: document.documentElement.scrollHeight - innerHeight,
    }));
    assert.ok(spill.x <= 0, `${name} spills sideways by ${spill.x}`);
    if (width > 700) assert.ok(spill.y <= 0, `${name} spills down ${spill.y}`);
    console.log(name, 'ok');
    await context.close();
  }
  assert.deepEqual(errors, []);
  console.log('PASS');
  await b.close();
})().catch((e) => {
  console.error('FAIL', e);
  process.exit(1);
});
