// LogicCraft essential acceptance test, through the UI only:
// place a darkness sensor, a motion sensor and an AND gate, wire them to the
// streetlight, switch to night, release the cat and watch the light follow it;
// swap AND for OR and see the wrong behaviour in daylight; inspect the truth
// table; repair; get automatic marks; save and reopen the project.
// Run with the dev server on :4260:
//   CHROME=/usr/bin/google-chrome SHOTS=/tmp node scripts/review/logiccraft-acceptance.cjs
const { chromium } = require('playwright-core');

(async () => {
  // Real scrollbars (headless Chrome hides them by default): the old flicker needed them.
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'], ignoreDefaultArgs: ['--hide-scrollbars'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 960 } });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && !m.location().url.endsWith('favicon.ico') && !m.location().url.endsWith('/rpc/logiccraft_challenges') /* not applied yet: built-in list */ && errors.push(m.text().slice(0, 300)));
  const shots = process.env.SHOTS || '/tmp';
  const base = process.env.BASE || 'http://localhost:4260/';
  let failed = 0;
  const ok = (cond, msg) => {
    console.log(`${cond ? 'PASS' : 'FAIL'}: ${msg}`);
    if (!cond) failed++;
  };
  const shot = (name) => p.screenshot({ path: `${shots}/${name}.png` });
  const wait = (ms) => p.waitForTimeout(ms);

  await p.goto(base + '#/systemscraft/logic/challenge/11');
  await p.evaluate(() => localStorage.clear());
  await p.reload();
  await p.waitForSelector('.lg-canvas');

  const add = (name) => p.locator('.lg-library .lg-item', { hasText: name }).first().click();
  const nodeId = (type) => p.locator(`[data-node][data-type="${type}"]`).first().getAttribute('data-node');
  const centre = async (sel) => {
    const el = p.locator(sel).first();
    await el.scrollIntoViewIfNeeded();
    const box = await el.boundingBox();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const wire = async (from, to) => {
    const a = await centre(`[data-port="${from}:out:out"]`);
    const z = await centre(`[data-port="${to}"]`);
    await p.mouse.move(a.x, a.y);
    await p.mouse.down();
    await p.mouse.move((a.x + z.x) / 2, (a.y + z.y) / 2, { steps: 6 });
    await p.mouse.move(z.x, z.y, { steps: 6 });
    await p.mouse.up();
  };
  const scene = (label) => p.locator('.lg-sim-controls .lg-ctl').getByText(label, { exact: true }).first().click();
  const lightOn = async () => (await p.locator('[data-node][data-type="streetlight"]').first().getAttribute('class')).includes(' lit');
  const reading = async (label) => (await p.locator('.lg-io li', { hasText: label }).first().getAttribute('class')) === 'on';
  const waitFor = async (fn, ms = 8000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (await fn()) return true;
      await wait(100);
    }
    return false;
  };
  const tab = (name) => p.locator(`.lg-toolbar button[title="${name}"]`).first().click();
  const check = () => p.getByRole('button', { name: 'Check circuit' }).click();
  /** Counts changes of the canvas window over a second: it must stay still. */
  const still = () =>
    p.evaluate(() => new Promise((res) => {
      const svg = document.querySelector('.lg-canvas-box > svg');
      let n = 0;
      let last = svg.getAttribute('viewBox');
      const t = setInterval(() => { const v = svg.getAttribute('viewBox'); if (v !== last) { n++; last = v; } }, 8);
      setTimeout(() => { clearInterval(t); res(n); }, 1000);
    }));

  // 1. Place the components.
  await add('Darkness sensor');
  await add('Motion sensor');
  await add('AND gate');
  await add('Streetlight');
  const dark = await nodeId('ldr');
  const motion = await nodeId('pir');
  let gate = await nodeId('and');
  const lamp = await nodeId('streetlight');
  ok(dark && motion && gate && lamp, 'darkness sensor, motion sensor, AND gate and streetlight placed');

  // 2. Connect them.
  await wire(dark, `${gate}:a:in`);
  await wire(motion, `${gate}:b:in`);
  await wire(gate, `${lamp}:in:in`);
  ok((await p.locator('[data-wire]').count()) === 3, 'three wires connected');
  await shot('lc-01-built');

  // 3. Night, release the cat.
  ok(!(await lightOn()), 'daytime: streetlight off');
  await scene('Night');
  ok(await waitFor(() => reading('Darkness sensor')), 'night: darkness sensor reads 1');
  ok(!(await lightOn()), 'night with no movement: streetlight still off');
  await shot('lc-02-night');
  await scene('Release cat');
  ok(await waitFor(() => reading('Motion sensor')), 'the cat walks into the sensor zone: motion sensor reads 1');
  const catX = await p.evaluate(() => { const g = document.querySelector('.sp-cat'); return g ? Number(/translate\(([-\d.]+)/.exec(g.getAttribute('transform'))[1]) : null; });
  ok(catX !== null && catX < 470, `the sensor detects the cat before it reaches the lamp (cat at x=${Math.round(catX)})`);
  ok((await still()) === 0, 'the circuit editor stays still while the scene animates (no flicker)');
  await wait(250);
  await shot('lc-03-signal-travelling');
  ok(await waitFor(lightOn), 'the signal reaches the streetlight and it lights');
  await shot('lc-04-cat-light-on');
  ok(await waitFor(async () => !(await reading('Motion sensor')), 15000), 'the cat leaves the sensor zone');
  ok(await waitFor(async () => !(await lightOn())), 'the streetlight switches off after the cat leaves');
  await shot('lc-05-cat-gone');

  // 4. Replace AND with OR.
  await p.locator(`[data-node="${gate}"] .lg-hit`).click();
  await p.locator('.lg-toolbar button[aria-label="Delete"]').click();
  await add('OR gate');
  gate = await nodeId('or');
  await wire(dark, `${gate}:a:in`);
  await wire(motion, `${gate}:b:in`);
  await wire(gate, `${lamp}:in:in`);
  await scene('Day');
  await waitFor(async () => !(await reading('Darkness sensor')), 10000);
  await scene('Pedestrian');
  await waitFor(() => reading('Motion sensor'), 10000);
  ok(await waitFor(lightOn), 'with OR, the streetlight wrongly lights in daylight when there is movement');
  await shot('lc-06-or-wrong');

  // 5. Inspect the truth table, then check: feedback explains the fault.
  await tab('Truth table');
  await wait(300);
  await shot('lc-07-truth-table');
  await check();
  await wait(500);
  const wrongText = await p.locator('.lg-drawer').innerText();
  ok(/daylight/i.test(wrongText) && /should stay off/i.test(wrongText), 'feedback names the daylight + movement case');
  ok(/both of its inputs are 1\?/.test(wrongText), 'feedback asks a question instead of giving the answer');
  await p.getByRole('button', { name: 'Close panel' }).click();
  await shot('lc-08-feedback-wrong');

  // 6. Repair: OR back to AND.
  await p.locator(`[data-node="${gate}"] .lg-hit`).click();
  await p.locator('.lg-toolbar button[aria-label="Delete"]').click();
  await add('AND gate');
  gate = await nodeId('and');
  await wire(dark, `${gate}:a:in`);
  await wire(motion, `${gate}:b:in`);
  await wire(gate, `${lamp}:in:in`);
  // Try every combination in the simulation: day+motion, night+motion, night alone, day alone.
  await scene('Pedestrian');
  await waitFor(() => reading('Motion sensor'), 10000);
  await wait(800);
  ok(!(await lightOn()), 'repaired: no light in daylight with movement');
  await scene('Night');
  await waitFor(() => reading('Darkness sensor'), 10000);
  await scene('Cyclist');
  ok(await waitFor(lightOn, 10000), 'repaired: light at night with movement');
  ok(await waitFor(async () => !(await reading('Motion sensor')), 15000) && (await waitFor(async () => !(await lightOn()))), 'repaired: no light at night without movement');
  await scene('Day');
  await waitFor(async () => !(await reading('Darkness sensor')), 10000);
  await wait(1200);
  await check();
  await wait(600);
  const rightText = await p.locator('.lg-drawer').innerText();
  const m = rightText.match(/(\d+)\s*(?:\/|out of)\s*(\d+)/);
  ok(m && m[1] === m[2], `automatic marks: ${m ? `${m[1]}/${m[2]}` : 'none found'}`);
  await shot('lc-09-full-marks');
  const quick = p.locator('.lg-exit');
  ok(await quick.isVisible(), 'a quick exit question appears after solving');
  await quick.locator('.lg-option').first().click();
  ok(/Correct|Not quite/.test(await quick.innerText()), 'the exit question explains its answer at once');

  // 7. Save and reopen.
  await p.locator('.lg-toolbar button[aria-label="Save"]').first().click();
  await wait(300);
  await p.goto(base + '#/systemscraft/logic/projects');
  await p.waitForSelector('.lg-projects a');
  await shot('lc-10-projects');
  await p.locator('.lg-projects a').first().click();
  await p.waitForSelector('.lg-canvas');
  await wait(800);
  const nodes = await p.locator('[data-node]').count();
  const wires = await p.locator('[data-wire]').count();
  ok(nodes === 4 && wires === 3, `reopened project has ${nodes} components and ${wires} wires`);
  ok((await p.locator('[data-node][data-type="and"]').count()) === 1, 'reopened project keeps the AND gate');
  await shot('lc-11-reopened');

  ok(errors.length === 0, `no console errors${errors.length ? `: ${errors.join(' | ')}` : ''}`);
  await b.close();
  console.log(failed ? `${failed} check(s) failed` : 'All acceptance checks passed');
  process.exitCode = failed ? 1 : 0;
})();
