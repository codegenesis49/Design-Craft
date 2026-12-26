// Browser check of the curriculum lessons and DesignCraft, against the real
// database functions. Restart the server before each run.
//   node scripts/review/question-bank-server.mjs 54399 &
//   VITE_SUPABASE_URL=http://localhost:54399 VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_x npx vite --port 4260 &
//   CHROME=... SHOTS=dir node scripts/review/curriculum.cjs [lessons|marking|designcraft|links|admin]
const { chromium } = require(process.env.PW ?? 'playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const BASE = process.env.BASE ?? 'http://localhost:4260/#';
const API = process.env.API ?? 'http://localhost:54399';
const SHOTS = process.env.SHOTS;
const ONLY = process.argv[2];
const part = (name) => !ONLY || ONLY === name;
const SIZES = { desktop: [1440, 900], tablet: [820, 1180], phone: [390, 844] };
const LESSONS = { ta6: '6.1', maps: '1.1/mind-maps', flow: '1.1/flowcharts', vis: '1.1/visualisation-diagrams', wire: '1.1/wireframes',
  ...Object.fromEntries(['2.1', '2.2', '2.3', '2.4', '3.1', '3.2.1', '3.3', '3.4', '3.5.1', '4.1', '4.2', '4.3', '4.4', '5.1', '5.2', '5.3', '5.4.1', '5.5'].map((x) => ['s' + x, x])) };
// Every lesson of its own: the points of 3.2, 3.5, 5.4 and TA6 are read one at a time.
for (const x of ['3.2.2', '3.2.3', '3.2.4', '3.5.2', '3.5.3', '5.4.2', '6.2']) LESSONS['s' + x] = x;
const TA2_TO_5 = ['2.1', '2.2', '2.3', '2.4', '3.1', '3.2.1', '3.2.2', '3.2.3', '3.2.4', '3.3', '3.4', '3.5.1', '3.5.2', '3.5.3', '4.1', '4.2', '4.3', '4.4', '5.1', '5.2', '5.3', '5.4.1', '5.4.2', '5.5'];

(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox'], ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}) });
  const errors = [];
  const ok = (s) => console.log('✓ ' + s);
  async function person(role, size = 'desktop', extra = {}) {
    const [width, height] = SIZES[size];
    const ctx = await b.newContext({ viewport: { width, height }, hasTouch: size !== 'desktop', ...extra });
    if (role) {
      const session = await (await fetch(API + '/session?as=' + role)).text();
      await ctx.addInitScript(([k, v]) => localStorage.getItem(k) || localStorage.setItem(k, v), ['sb-localhost-auth-token', session]);
    }
    const p = await ctx.newPage();
    p.setDefaultTimeout(10000);
    p.on('pageerror', (e) => errors.push(`${role} ${size}: ${e.message}`));
    p.on('dialog', (d) => d.accept());
    return p;
  }
  const go = (p, path) => p.goto(BASE + path);
  const shot = async (p, name, fullPage = false) => {
    if (!SHOTS) return;
    // The dashboard scrolls inside itself, so the window is made as tall as the page.
    const { width, height } = p.viewportSize();
    if (fullPage) await p.setViewportSize({ width, height: Math.min(16000, await p.evaluate(() => Math.max(...[document.documentElement, ...document.querySelectorAll('main, .dash-content')].map((e) => e.scrollHeight))) + 120) });
    await p.waitForTimeout(300);
    await p.screenshot({ path: `${SHOTS}/${name}.png` });
    if (fullPage) await p.setViewportSize({ width, height });
  };
  const oneScroll = async (p, what) => assert.ok(await p.evaluate(() => !document.querySelector('.dash-content') || document.documentElement.scrollHeight <= window.innerHeight + 2), what + ' has empty space below it');
  const fits = async (p, what) => {
    const wide = await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1 ? [] : [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1).slice(0, 5).map((e) => e.tagName + '.' + e.className));
    assert.deepEqual(wide, [], what + ' scrolls sideways');
  };
  const button = (p, name, o = {}) => p.getByRole('button', { name, ...o });
  // Reads a lesson from its first step to its last with the Next button.
  const walk = async (p, look) => {
    for (let n = 1; ; n++) {
      const [at, all] = (await p.locator('.ls-where').innerText()).match(/Step (\d+) of (\d+)/).slice(1).map(Number);
      assert.equal(at, n);
      await look(n);
      if (n === all) return all;
      await p.locator('.ls-turn a[rel=next]').click();
      await p.getByText(`Step ${n + 1} of ${all}`).waitFor();
    }
  };
  const rpc = async (role, fn, action, payload) => {
    const r = await (await fetch(`${API}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { authorization: 'Bearer ' + role }, body: JSON.stringify({ action, payload }) })).json();
    if (r?.message) throw new Error(r.message);
    return r;
  };

  if (part('admin')) {
    const v = await person(null);
    await go(v, '/designcraft/challenges');
    await v.getByText('New challenges are on their way').waitFor();
    const a = await person('admin');
    await go(a, '/content-admin/pages?course=j836-r050');
    await a.locator('.ca-open', { hasText: 'Design tools' }).first().click();
    await a.locator('.ca-section').first().waitFor();
    await a.locator('.ca-section summary').first().click();
    await a.locator('.ca-section').first().getByLabel('What to add').selectOption('illustration');
    await a.locator('.ca-section').first().getByRole('button', { name: 'Add to this section' }).click();
    const block = a.locator('.ca-section').first().locator('.ca-blocks > fieldset').last();
    await block.locator('input[type=file]').setInputFiles(__dirname + '/../../public/curriculum/r050-ta6/ioe-energy.webp');
    await block.locator('img').waitFor();
    await button(a, 'Save', { exact: true }).click();
    await a.getByText(/needs a description for people who cannot see it/).waitFor();
    await shot(a, 'admin-blocks');
    await block.getByLabel(/Description for people/).fill('A test picture');
    await block.getByRole('button', { name: /^Move Picture up/ }).click();
    await button(a, 'Preview').click();
    await a.locator('.ca-modal .ls-picture img').waitFor();
    await button(a, 'Save', { exact: true }).click();
    await a.locator('.ca-toast').getByText(/Saved/).waitFor();
    // Put the page back as it was, through History.
    await a.locator('.ca-open', { hasText: 'Design tools' }).first().click();
    await button(a, 'History').click();
    await a.locator('.ca-modal .ca-list button').nth(1).click();
    await button(a, /Restore|Bring back/).click();
    await a.locator('.ca-toast').getByText(/is back as the newest version/).waitFor();
    ok('an administrator adds a picture, must describe it, moves it, previews, saves and restores');
    await go(a, '/content-admin/practicals?course=j836-r050');
    await a.locator('.ca-open', { hasText: 'Finish the sports day mind map' }).click();
    await a.getByLabel('Minutes').fill('12');
    await shot(a, 'admin-practical');
    await button(a, 'Save', { exact: true }).click();
    await a.locator('.ca-toast').getByText('Saved.').waitFor();
    await go(a, '/content-admin/pages?course=j836-r050');
    for (const s of ['1.1', '6.1', '6.2']) await a.getByLabel('Select ' + s, { exact: true }).check();
    await button(a, 'Publish 3').click();
    await a.locator('.ca-toast').getByText(/3 pages are now published.*Published with it: \d+ questions, \d+ terms, 14 DesignCraft activities/).waitFor();
    ok('publishing three lessons publishes their questions, terms and activities');
    await a.context().close();
    await v.context().close();
  } else await rpc('admin', 'learning_admin', 'set_page_status', { ids: ['j836-r050/1.1', 'j836-r050/6.1', 'j836-r050/6.2'], status: 'published' });
  await rpc('admin', 'learning_admin', 'set_page_status', { ids: TA2_TO_5.map((x) => 'j836-r050/' + x), status: 'published' });

  if (part('lessons')) {
    await Promise.all(Object.keys(SIZES).map(async (size) => {
      const p = await person(size === 'phone' ? null : 'pupil', size);
      const root = size === 'phone' ? '/curriculum' : '/dashboard/curriculum';
      for (const [name, at] of Object.entries(LESSONS)) {
        await go(p, `${root}/j836-r050/${at}`);
        await p.locator('.ls-step').waitFor();
        const steps = await walk(p, async (n) => {
          const what = `${name} ${size} step ${n}`;
          const bad = await p.evaluate(async () => {
            document.querySelectorAll('img').forEach((i) => { i.loading = 'eager'; });
            // A drawing arrives after the page, and a picture that is not in storage is replaced by the site's own copy.
            for (let k = 0; k < 50 && ([...document.images].some((i) => !i.naturalWidth) || document.querySelector('.ls-art:empty')); k++) await new Promise((r) => setTimeout(r, 60));
            return [...document.images].filter((i) => !i.naturalWidth || (i.closest('.ls-read') && !i.alt)).map((i) => i.src.slice(0, 120));
          });
          assert.deepEqual(bad, [], what + ': pictures');
          await fits(p, what);
          const cut = await p.evaluate(() => [...document.querySelectorAll('.ls-read :is(table, .ls-art, .ls-picture, aside, dl)')].filter((e) => e.offsetParent && (e.offsetHeight < 20 || e.offsetHeight > e.parentElement.offsetHeight + 4 || e.scrollWidth > e.clientWidth + 2 || e.offsetWidth > e.parentElement.clientWidth + 2)).map((e) => e.innerText.slice(0, 60)));
          assert.deepEqual(cut, [], what + ' cuts something off');
          assert.ok(!/\*\*|term:/.test(await p.locator('.ls-read').innerText()), what + ' shows marks that are not words');
          if (n === 1 || at === '1.1/mind-maps') await shot(p, `${name}-${n}-${size}`, true);
        });
        await oneScroll(p, `${name} ${size}`);
        assert.ok(steps > 1, name + ' is one long page');
      }
      ok(`every lesson loads its pictures and fits on a ${size}`);
      await p.context().close();
    }));
  }
  if (part('marking')) {
    const p = await person('pupil');
    await go(p, '/dashboard/curriculum/j836-r050/1.1/wireframes?at=wireframe');
    const q = p.locator('.ls-check', { hasText: 'Choose the design tool for the clubs website' });
    await q.locator('summary').click();
    await q.getByText('Identify the most suitable design tool').waitFor();
    await q.locator('.ep-choice', { hasText: 'Visualisation diagram' }).click();
    await button(q, 'Check my answer').click();
    await q.getByText(/shows the finished look, including colours and fonts/).first().waitFor();
    await shot(p, 'question-wrong');
    await button(q, 'Try again').click();
    await q.locator('.ep-choice', { hasText: 'Wireframe' }).click();
    await button(q, 'Check my answer').click();
    await p.reload();
    await q.getByText('Your last try: 1 out of 1').waitFor();
    ok('a wrong answer explains the mistake, can be tried again, and the result is kept');
    // Every question in the lessons opens.
    for (const at of Object.values(LESSONS)) {
      await go(p, `/dashboard/curriculum/j836-r050/${at}`);
      await p.locator('.ls-step').waitFor();
      let all = 0;
      await walk(p, async (step) => {
        const n = await p.locator('.ls-check').count();
        for (let i = 0; i < n; i++) { const c = p.locator('.ls-check').nth(i); if (!(await c.evaluate((e) => e.open))) await c.locator('summary').first().click(); }
        await p.waitForFunction((k) => document.querySelectorAll('.ls-check .ls-check-ask').length === k, n);
        await fits(p, `${at} step ${step} with questions open`);
        all += n;
      });
      ok(`${at}: ${all} questions open`);
    }
    const g = await person(null, 'phone');
    await go(g, '/curriculum/j836-r050/1.1/mind-maps?at=mind-map-types');
    await g.locator('#read-1-1-mind-map-types h3', { hasText: 'Types of mind map' }).waitFor();
    ok('a link opens the exact section');
    await g.locator('.ls-turn a[rel=next]').click();
    await g.getByRole('heading', { name: 'Presentation', exact: true }).waitFor();
    const top = await g.locator('.ls-read').evaluate((e) => e.getBoundingClientRect().top);
    assert.ok(top > -5 && top < 200, 'the next step starts at the top: ' + top);
    await g.goBack();
    await g.getByRole('heading', { name: 'Library', exact: true }).waitFor();
    await g.locator('.ls-turn a[rel=prev]').click();
    await g.locator('.ls-contents.small summary').click();
    await g.locator('.ls-contents.small').getByRole('link', { name: 'Flowcharts' }).click();
    await g.locator('.ls-turn a[rel=prev]').click();
    await g.locator('.ls-step').getByRole('heading', { name: 'Key words' }).last().waitFor();
    ok('Next, Previous, the Back button and the contents move one step');
    await go(g, '/curriculum?course=j836-r050');
    await g.locator('.lib-card', { hasText: 'Data and testing' }).click();
    await g.locator('.lib-list').getByRole('link', { name: /Validation tools/ }).click();
    await g.locator('.ls-step').waitFor();
    ok('the library leads from a topic to a lesson');
    await g.context().close();
    await p.context().close();
  }
  if (part('designcraft')) {
    const p = await person('pupil');
    await go(p, '/dashboard/curriculum/j836-r050/1.1/wireframes?at=wireframe-practice');
    await p.locator('.ls-golink a').first().click();
    await p.locator('.builder-canvas .react-flow__node').first().waitFor();
    await p.locator('.dc-challenge').getByText('Finish the clubs page wireframe').or(p.locator('h1', { hasText: 'Finish the clubs page wireframe' })).first().waitFor();
    await p.locator('.palette-item', { hasText: 'Search' }).click();
    await button(p, 'Check my design').click();
    await p.getByText('Not finished yet').waitFor();
    await p.locator('.react-flow__node').last().click();
    await button(p, 'Zoom in').click();
    await p.waitForTimeout(400);
    const seen = () => p.evaluate(() => ({ view: document.querySelector('.react-flow__viewport').style.transform, nodes: document.querySelectorAll('.react-flow__node').length }));
    const before = await seen();
    await p.locator('.builder-toolbar').getByRole('button', { name: 'Read the lesson' }).click();
    await p.locator('.ep-drawer').getByText('A visual diagram that shows the structure and layout').waitFor();
    await p.keyboard.press('Delete');
    await p.keyboard.press('Backspace');
    await shot(p, 'editor-lesson');
    await button(p, 'Back to my design').click();
    assert.deepEqual(await seen(), before, 'the design and the zoom are the same after reading');
    await button(p, 'Undo').click();
    assert.equal((await seen()).nodes, before.nodes - 1, 'undo still works');
    await button(p, 'Redo').click();
    for (const n of ['Button', 'Annotation']) await button(p, new RegExp('^Add ' + n)).first().click();
    await button(p, 'Check my design').click();
    await p.getByText('Your design has everything the challenge asks for').waitFor();
    await shot(p, 'challenge-done');
    await p.getByRole('link', { name: /Back to the lesson/ }).click();
    await p.locator('#read-1-1-wireframe-practice').first().waitFor();
    ok('lesson to challenge and back: design, zoom and undo are kept while reading');
    await go(p, '/designcraft/challenges');
    await p.getByText('Complete', { exact: true }).first().waitFor();
    await shot(p, 'challenges', true);
    await go(p, '/designcraft/templates');
    await p.getByText('Booking form', { exact: true }).waitFor();
    await shot(p, 'templates', true);
    await p.locator('.saved-row', { hasText: 'Booking form' }).getByRole('link', { name: /Use this template/ }).click();
    await p.locator('.react-flow__node').nth(4).waitFor();
    await go(p, '/designcraft');
    await p.getByText('Carry on with').waitFor();
    await shot(p, 'editor-home', true);
    await go(p, '/lab/wireframe');
    await p.getByText('A visual diagram that shows the structure and layout').first().waitFor();
    ok('challenges, templates, the editor and the hospital project open');
    for (const size of ['tablet', 'phone']) {
      const t = await person('pupil', size);
      for (const at of ['/designcraft', '/designcraft/challenges', '/designcraft/templates']) {
        await go(t, at);
        await t.locator('h1').waitFor();
        await t.getByText('Loading…').waitFor({ state: 'detached' });
        await fits(t, at + ' ' + size);
        await shot(t, `dc${at.replace(/\W/g, '-')}-${size}`, true);
      }
      await t.context().close();
    }
    await p.context().close();
  }
  if (part('links')) {
    const p = await person('pupil');
    await go(p, '/examprep/practice?spec=6.1');
    await button(p, 'Read the lesson').first().waitFor();
    await button(p, 'Read the lesson').first().click();
    await p.locator('.ep-drawer .ep-reading h2').first().waitFor();
    await shot(p, 'practice-lesson');
    await button(p, 'Back to the question').click();
    await go(p, '/examprep/quick?spec=1.1');
    await p.getByRole('link', { name: 'Read the lesson first' }).waitFor();
    await go(p, '/examprep/flashcards/study?spec=6.1&set=all&mode=flip');
    await button(p, 'Read the lesson').click();
    await p.locator('.ep-drawer .ep-reading h2').first().waitFor();
    await shot(p, 'card-lesson');
    await p.keyboard.press('1');
    await button(p, 'Back to the card').click();
    await p.getByText(/Card 1 of/).waitFor();
    ok('ExamPrep, Quick Marks and Flashcards open the central lesson');
    const t = await person('teacher');
    await go(t, '/teacher/curriculum/j836-r050/6.1');
    await button(t, 'Show to class').click();
    await button(t, 'Next').click();
    await shot(t, 'show-to-class');
    ok('a teacher shows the lesson to a class');
    await p.context().close();
    await t.context().close();
  }
  if (part('visitor')) {
    const a = await person('admin');
    await go(a, '/content-admin/questions');
    const box = a.getByRole('checkbox', { name: /Open ExamPrep to everyone/ });
    await box.waitFor();
    assert.ok(await box.isChecked());
    await shot(a, 'open-switch');
    const v = await person(null);
    await go(v, '/examprep/practice?spec=2.1');
    await button(v, 'Check').first().waitFor();
    const all = (await v.locator('body').innerText()).match(/\b1\s*(?:of|\/)\s*(\d+)/)?.[1];
    assert.ok(Number(all) > 3, `a visitor gets ${all} questions: ` + (await v.locator('body').innerText()).slice(0, 500));
    await shot(v, 'visitor-practice');
    await go(v, '/examprep/mocks/gep1');
    await button(v, 'Start the paper').click();
    await v.waitForURL(/mocks\/gep1\/./);
    await v.locator('main h1, main h2').first().waitFor();
    assert.equal(await v.getByText('Sign in to carry on').count(), 0);
    await shot(v, 'visitor-paper');
    await go(v, '/examprep/quick?spec=2.1');
    await v.getByText('You do not need an account.').waitFor();
    ok(`a visitor practises (${all} questions), sits a full paper and takes Quick Marks without an account`);
    await box.click();
    await a.getByText('Visitors now get the free sample only.').waitFor();
    const w = await person(null);
    await go(w, '/examprep/mocks/gep1');
    await w.getByText('Sign in to carry on').waitFor();
    await box.click();
    await a.getByText('ExamPrep is open to everyone.').waitFor();
    ok('the switch in Content management closes and opens it');
    for (const x of [a, v, w]) await x.context().close();
  }
  await b.close();
  assert.deepEqual(errors, []);
  console.log('No page errors.');
})().catch((e) => { console.error(e); process.exit(1); });
