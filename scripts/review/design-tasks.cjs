// Browser check of the wireframe and visualisation tasks in ExamPrep: the
// canvas shows the whole design, pictures can be added, and annotations are
// matched to elements by clicking, dragging and choosing from the list.
//   node scripts/review/question-bank-server.mjs 54399 &
//   VITE_SUPABASE_URL=http://localhost:54399 VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_x npx vite --port 4260 &
//   CHROME=... SHOTS=dir node scripts/review/design-tasks.cjs [desktop|laptop|phone]
const { chromium } = require(process.env.PW ?? 'playwright-core');
const assert = require('node:assert/strict');
const BASE = process.env.BASE ?? 'http://localhost:4260/#';
const API = process.env.API ?? 'http://localhost:54399';
const SHOTS = process.env.SHOTS;
const SIZES = { desktop: [1900, 950], laptop: [1366, 680], phone: [390, 844] };

(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox'], ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}) });
  const errors = [];
  const session = await (await fetch(API + '/session?as=pupil')).text();
  const ok = (s) => console.log('✓ ' + s);
  async function run(size) {
    const [width, height] = SIZES[size];
    const ctx = await b.newContext({ viewport: { width, height }, hasTouch: size === 'phone' });
    await ctx.addInitScript(([k, v]) => localStorage.getItem(k) || localStorage.setItem(k, v), ['sb-localhost-auth-token', session]);
    const p = await ctx.newPage();
    p.setDefaultTimeout(6000);
    p.on('pageerror', (e) => errors.push(`${size}: ${e.message}`));
    p.on('console', (m) => /\[React Flow\]|^Warning:/.test(m.text()) && errors.push(`${size}: ${m.text().slice(0, 200)}`));
    p.on('dialog', (d) => d.accept());
    const shot = async (name, full) => {
      if (!SHOTS) return;
      await p.waitForTimeout(250);
      if (!full) return p.screenshot({ path: `${SHOTS}/${size}-${name}.png` });
      const tall = await p.evaluate(() => document.documentElement.scrollHeight);
      await p.screenshot({ path: `${SHOTS}/${size}-${name}.png`, fullPage: true, clip: { x: 0, y: 0, width, height: Math.min(tall, 4000) } });
    };
    const nodes = () => p.locator('.react-flow__node');
    const links = () => p.locator('.note-link').count();
    const button = (name) => p.getByRole('button', { name, exact: true });
    /** Everything is inside the canvas, and the page does not scroll sideways. */
    const whole = async (what) => {
      await p.waitForTimeout(200);
      const bad = await p.evaluate(() => {
        const c = document.querySelector('.builder-canvas').getBoundingClientRect();
        const out = [...document.querySelectorAll('.react-flow__node')].filter((n) => { const r = n.getBoundingClientRect(); return r.bottom > c.bottom + 1 || r.top < c.top - 1 || r.left < c.left - 1 || r.right > c.right + 1; }).map((n) => n.textContent);
        if (document.documentElement.scrollWidth > innerWidth + 1) out.push('page is too wide');
        for (const s of ['.builder-left', '.builder-canvas']) { const e = document.querySelector(s); if (e.scrollHeight > e.clientHeight + 2 && getComputedStyle(e).overflowY !== 'visible') out.push(s + ' hides something'); }
        return out;
      });
      assert.deepEqual(bad, [], what);
    };
    const open = async (id) => {
      await p.goto(BASE + `/examprep/practice?ids=${id}&support=full`);
      await button('Start design').click();
      await nodes().first().waitFor();
      await p.waitForTimeout(500);
    };

    // ------------------------------------------------------ visualisation
    await open('wb1-vis-4');
    assert.equal(await nodes().count(), 3);
    assert.equal(await links(), 1, 'the example annotation is matched');
    assert.ok(await p.getByLabel('Word bank').getByText('Email address').isVisible());
    await whole('guided start');
    await shot('vis-1-start');
    await button('Add picture: Sports club logo').click();
    assert.equal(await p.locator('.layout-node.has-picture').count(), 1);
    await button('Annotate this element').click();
    assert.equal(await links(), 2, 'an annotation made from an element is matched to it');
    await p.getByLabel('Annotation text').fill('Logo: top left, so people know which club it is');
    for (const k of ['Input field', 'Button']) await p.locator('.palette-item', { hasText: k }).first().click();
    await p.getByLabel('Button label').fill('Register');
    await button('Blue').click();
    assert.equal(await p.locator('.layout-button').evaluate((e) => getComputedStyle(e).color), 'rgb(255, 255, 255)');
    // Click to match: nothing is selected, so the annotation asks what it is about.
    await p.evaluate(() => document.activeElement?.blur());
    await p.locator('.react-flow__pane').click({ position: { x: 8, y: 330 } });
    await p.locator('.palette-item', { hasText: 'Annotation' }).click();
    await p.getByText('Click the element this annotation is about.').waitFor();
    if (size !== 'phone') await shot('vis-2-matching');
    await p.locator('.layout-button').click();
    assert.equal(await links(), 3, 'matched by clicking');
    // The list does the same job for keyboard users, and can undo it.
    await p.locator('.react-flow__node', { hasText: 'Explain a design choice' }).click();
    const list = p.getByLabel('This annotation is about');
    await list.selectOption('');
    assert.equal(await links(), 2);
    assert.ok(await p.getByText('One annotation is not matched to an element yet.').isVisible());
    // Dragging the dot to the element.
    const from = p.locator('.react-flow__node', { hasText: 'Explain a design choice' }).locator('.note-from');
    await from.scrollIntoViewIfNeeded();
    const a = await from.boundingBox(), c = await p.locator('.layout-input').boundingBox();
    if (c.y > 60 && c.y < height - 80) {
      await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
      await p.mouse.down();
      await p.mouse.move(c.x + 20, c.y + 14, { steps: 6 });
      await p.mouse.up();
      assert.equal(await links(), 3, 'matched by dragging');
      ok(size + ': dragging the dot matches');
    } else await list.selectOption({ label: 'Input field' });
    assert.equal(await links(), 3);
    await whole('visualisation');
    // It is all there after a reload.
    const before = await nodes().count();
    await p.waitForTimeout(400);
    await p.reload();
    await nodes().first().waitFor();
    assert.deepEqual([await nodes().count(), await links()], [before, 3]);
    // Deleting an element removes its match, and undo brings both back.
    await p.locator('.layout-input').click();
    await button('Delete element').click();
    assert.equal(await links(), 2);
    await button('Undo').click();
    assert.equal(await links(), 3);
    await p.waitForTimeout(400);
    await p.reload();
    await nodes().first().waitFor();
    assert.equal(await links(), 3);
    ok(size + ': visualisation');

    // ---------------------------------------------------------- wireframe
    await open('fm-13b');
    assert.equal(await links(), 1);
    assert.equal(await p.getByText('appointment reference').count(), 0, 'no advice from the hospital project');
    await whole('wireframe start');
    for (const k of ['Image', 'Text', 'Button', 'Button', 'Button']) await p.locator('.palette-item span', { hasText: new RegExp(`^${k}$`) }).click();
    // Drag one far down: the canvas grows and the page scrolls to it.
    const tallBefore = await p.locator('.builder-canvas').evaluate((e) => e.clientHeight);
    if (size !== 'phone') {
      const n = p.locator('.wire-button').last();
      await n.scrollIntoViewIfNeeded();
      const r = await n.boundingBox();
      await p.mouse.move(r.x + 20, r.y + 10);
      await p.mouse.down();
      await p.mouse.move(r.x + 40, height - 90, { steps: 8 });
      await p.mouse.wheel(0, 500);
      await p.waitForTimeout(200);
      await p.mouse.move(r.x + 30, height - 100, { steps: 4 });
      await p.mouse.up();
    }
    await whole('wireframe');
    const y0 = await p.evaluate(() => { scrollBy(0, document.querySelector('.builder-canvas').getBoundingClientRect().top - 60); return scrollY; });
    const box = await p.locator('.builder-canvas').boundingBox();
    if (size !== 'phone') {
      await p.mouse.move(box.x + box.width / 2, Math.max(box.y + 40, 250));
      await p.mouse.wheel(0, 200);
      await p.waitForTimeout(200);
      assert.ok((await p.evaluate(() => scrollY)) > y0, 'the wheel scrolls the page over the canvas');
      assert.ok((await p.locator('.builder-toolbar').boundingBox()).y < 120 , 'the tools stay in view');
    }
    console.log(`  canvas ${Math.round(box.width)} × ${tallBefore} → ${Math.round(box.height)}`);
    await shot('wire-1');
    await shot('wire-2-page', true);
    await button('Full screen').click();
    await p.waitForTimeout(500);
    await shot('wire-3-full');
    await button('Exit full screen').click();
    await whole('after full screen');
    ok(size + ': wireframe');
    await ctx.close();
  }
  for (const s of process.argv[2] ? [process.argv[2]] : Object.keys(SIZES)) await run(s);
  assert.deepEqual(errors, []);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
