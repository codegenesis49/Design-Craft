// Browser check of Cache Dash: the start page, a race, an endless run, wrong
// answers, pausing, touch, and pages that must not scroll sideways.
//   node scripts/review/question-bank-server.mjs 54399 &
//   VITE_SUPABASE_URL=http://localhost:54399 VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_x npx vite --port 4260 &
//   CHROME=/usr/bin/google-chrome SHOTS=dir node scripts/review/cache-dash.cjs [desktop|phone|short]
const { chromium } = require(process.env.PW ?? 'playwright-core');
const assert = require('node:assert/strict');
const BASE = process.env.BASE ?? 'http://localhost:4260/#';
const SHOTS = process.env.SHOTS;
const ONLY = process.argv[2];
const SIZES = { desktop: [1280, 720], phone: [390, 844], short: [844, 390] };

/** Runs in the page: plays the game with a simple autopilot until `stop` says so. */
function drive({ until, answer, limit = 6000 }) {
  const { game: g } = window.__dash;
  const stop = new Function('g', 'return ' + until);
  for (let i = 0; i < limit && !stop(g); i++) {
    if (g.phase === 'explain') break;
    if (g.phase === 'read') {
      const lane = answer === 'right' ? g.question.answer : g.question.options.findIndex((o, n) => o !== null && n !== g.question.answer);
      g.choose(lane);
      g.go();
    } else if (g.phase === 'run') {
      const near = g.things.filter((t) => t.kind !== 'coin' && t.gone === undefined && t.z > g.dist && t.z < g.dist + 11);
      const z = Math.min(...near.map((t) => t.z));
      const row = near.filter((t) => t.z === z);
      const clear = [0, 1, 2].filter((l) => !row.some((t) => t.lane === l));
      if (row.length && clear.length && !clear.includes(g.lane)) (clear[0] > g.lane ? g.right_ : g.left_)();
      if (row.length && !clear.length && row[0].kind === 'low' && z - g.dist < 3.6) g.jump();
      if (row.length && !clear.length && row[0].kind === 'high' && z - g.dist < 3) g.slide();
    }
    g.step(0.02);
  }
  return { phase: g.phase, dist: g.dist, coins: g.coins, hearts: g.hearts, place: g.place, answered: g.answered.length, right: g.answered.filter((a) => a.right).length };
}

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  const ok = (s) => console.log('✓ ' + s);
  await Promise.all(Object.keys(SIZES).filter((s) => !ONLY || s === ONLY).map(async (size) => {
    const [width, height] = SIZES[size];
    const ctx = await b.newContext({ viewport: { width, height }, hasTouch: size !== 'desktop' });
    const p = await ctx.newPage();
    p.setDefaultTimeout(20000);
    p.on('pageerror', (e) => errors.push(`${size}: ${e.message}`));
    p.on('console', (m) => m.type() === 'error' && errors.push(`${size}: ${m.text()}`));
    const shot = async (name) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${size}-${name}.png` }); };
    const fits = async (what) => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${size}: ${what} scrolls sideways`);
    const button = (name) => p.getByRole('button', { name });
    const settle = () => p.waitForTimeout(500);
    const playing = () => p.waitForFunction(() => window.__dash?.game.phase === 'run');

    await p.goto(BASE + '/cache-dash');
    await button('Play').waitFor();
    await settle();
    await fits('the start page');
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/${size}-start.png`, fullPage: true });

    // ---- A race with every answer right
    await button(/^Race/).click();
    await button('Play').click();
    await p.locator('.cd-count').waitFor();
    await settle();
    await shot('countdown');
    await playing();
    await shot('run');
    await p.evaluate(drive, { until: 'g.phase === "read"', answer: 'right' });
    await p.locator('.cd-question').waitFor();
    await settle();
    await fits('the question');
    await shot('question');
    const box = await p.locator('.cd-question').evaluate((e) => [e.scrollHeight - e.clientHeight, e.getBoundingClientRect().bottom]);
    assert.ok(box[0] <= 1 && box[1] <= height, `${size}: the question does not fit (${box})`);
    if (size === 'desktop') {
      const open = await p.evaluate(() => window.__dash.game.question.options.map((o, i) => (o === null ? -1 : i)).filter((i) => i >= 0));
      await p.keyboard.press(String(open[0] + 1));
      assert.equal(await p.locator('.cd-answers [aria-pressed=true]').getAttribute('data-gate'), String(open[0]));
      await p.keyboard.press('p');
      await p.getByRole('dialog', { name: 'Paused' }).waitFor();
      const left = await p.evaluate(() => window.__dash.game.left);
      await settle();
      assert.equal(await p.evaluate(() => window.__dash.game.left), left, 'the clock runs while paused');
      await button('Carry on').click();
    } else {
      await p.locator('.cd-answers button').first().click();
      await button('Go!').click();
      await p.waitForFunction(() => window.__dash.game.answered.length === 1);
    }
    const won = await p.evaluate(drive, { until: 'g.answered.length >= 3 && g.phase === "run" && g.time > 0', answer: 'right' });
    if (won.phase === 'explain') await button('Keep running').click();
    await settle();
    await shot('right');
    for (let i = 0; i < 4; i++) {
      const at = await p.evaluate(drive, { until: 'g.finish !== null && g.dist > g.finish - 4', answer: 'right' });
      if (at.phase !== 'explain') break;
      await button('Keep running').click();
    }
    await p.locator('.cd-end').waitFor();
    await p.waitForTimeout(1500);
    await shot('results');
    await fits('the results');
    await button('Change game').click();
    await p.getByText('Best time').waitFor();
    ok(`${size}: race`);

    // ---- An endless run that ends on three wrong answers
    await button(/^Endless run/).click();
    await button('Play').click();
    await playing();
    for (let hearts = 2; hearts >= 0; hearts--) {
      const s = await p.evaluate(drive, { until: 'false', answer: 'wrong' });
      assert.equal(s.phase, 'explain');
      assert.equal(s.hearts, hearts);
      await p.getByRole('dialog').waitFor();
      if (hearts === 2) await shot('wrong');
      await button(hearts ? 'Keep running' : 'See how you did').click();
      if (hearts === 1) { await p.waitForTimeout(300); await p.evaluate(drive, { until: 'g.things.some((t) => t.kind !== "coin" && t.z > g.dist + 8 && t.z < g.dist + 14)', answer: 'wrong' }); await shot('obstacles'); }
    }
    await p.getByRole('dialog', { name: /You ran/ }).waitFor();
    assert.equal(await p.locator('.cd-missed li').count(), 3);
    await shot('over');
    await button('Play again').click();
    await p.locator('.cd-count').waitFor();
    ok(`${size}: endless run`);

    if (size === 'desktop' && SHOTS) {
      await playing();
      for (const [name, at] of [['zone2', 640], ['zone3', 1010]]) {
        await p.evaluate((d) => { const g = window.__dash.game; g.hearts = 3; g.dist = d; g.things = []; g.gate = 0; }, at);
        await settle();
        await shot(name);
      }
      console.log(await p.evaluate(() => JSON.stringify(window.__dash.world.info())));
    }
    await ctx.close();
  }));
  await b.close();
  assert.deepEqual(errors, []);
  ok('no errors');
})().catch((e) => { console.error(e); process.exit(1); });
