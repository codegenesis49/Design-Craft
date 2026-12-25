// Opens every part of a build with the live security headers applied and
// fails on anything a policy blocks, any page error or a wrong status.
//   node scripts/review/question-bank-server.mjs 54399 &
//   VITE_SUPABASE_URL=http://localhost:54399 VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_x \
//     VITE_USAGE_COUNTS=true npx vite build --outDir /tmp/site
//   node scripts/review/serve-dist.mjs /tmp/site 4260 http://localhost:54399 &
//   CHROME=/usr/bin/google-chrome node scripts/review/security-headers.cjs
const { chromium } = require(process.env.PW ?? 'playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const SITE = process.env.SITE ?? 'http://localhost:4260/';
const API = process.env.API ?? 'http://localhost:54399';
const SHOTS = process.env.SHOTS;
const problems = [];
let checks = 0;
const ok = (value, what) => (checks++, value ? undefined : problems.push('failed: ' + what));

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });
  async function person(role) {
    const ctx = await b.newContext({ viewport: { width: 1360, height: 900 }, acceptDownloads: true });
    if (role) {
      const session = await (await fetch(API + '/session?as=' + role)).text();
      await ctx.addInitScript(([k, v]) => localStorage.getItem(k) || localStorage.setItem(k, v), ['sb-localhost-auth-token', session]);
    }
    const p = await ctx.newPage();
    p.setDefaultTimeout(15000);
    const note = (text) => problems.push(`${role ?? 'visitor'} ${p.url().replace(SITE, '/')}: ${text}`.slice(0, 260));
    p.on('pageerror', (e) => note(e.message));
    p.on('console', (m) => /Content Security Policy|Permissions.Policy|Refused to/i.test(m.text()) && note(m.text()));
    p.on('dialog', (d) => d.accept());
    // The Python runtime's usual address, answered from the local copy.
    await ctx.route('https://cdn.jsdelivr.net/npm/pyodide@314.0.8/**', (r) => {
      const file = path.resolve(__dirname, '../../public/pyodide', path.basename(new URL(r.request().url()).pathname));
      r.fulfill({ path: file, headers: { 'access-control-allow-origin': '*', 'content-type': file.endsWith('mjs') ? 'text/javascript' : file.endsWith('wasm') ? 'application/wasm' : 'application/octet-stream' } });
    });
    return p;
  }
  const visit = async (p, route, wait = 500) => {
    await p.goto(SITE + '#' + route);
    await p.waitForFunction(() => !/^(Loading|Checking)[^.]*…$/.test(document.body.innerText.trim()));
    await p.waitForTimeout(wait);
    ok((await p.locator('body').innerText()).trim().length > 40, route + ' shows content');
    ok(!(await p.locator('.update-notice').count()), route + ' loads all its parts');
  };
  const shot = (p, name) => SHOTS && p.screenshot({ path: path.join(SHOTS, name + '.png') });

  async function files() {
    const get = async (u) => { const r = await fetch(SITE + u, { redirect: 'manual' }); return [r.status, r.headers]; };
    const html = await (await fetch(SITE)).text();
    const main = /assets\/index-[\w-]+\.js/.exec(html)[0];
    let [s, h] = await get('');
    ok(s === 200 && /script-src 'self';/.test(h.get('content-security-policy')) && h.get('x-frame-options') === 'SAMEORIGIN', 'the page has its policy');
    ok(/max-age=0/.test(h.get('cache-control')), 'the page itself is always checked for a new version');
    [s, h] = await get(main);
    ok(s === 200 && /immutable/.test(h.get('cache-control')), 'a real file is cached for a year');
    [s, h] = await get('assets/index-gone.js');
    ok(s === 404 && /max-age=0/.test(h.get('cache-control')), 'a missing file is not cached');
    for (const u of ['.env', '.git/config', 'src/main.tsx', 'package.json', 'netlify.toml', '_headers', 'wp-login.php', 'wp-admin/', '@vite/client', main + '.map', 'supabase/migrations/x.sql', 'node_modules/x', 'server-status', 'api/.env'])
      ok((await get(u))[0] === 404, u + ' is not found');
    for (const u of ['404.html', 'robots.txt', 'sitemap.xml', 'site.webmanifest', 'favicon.ico', 'reading-colours.css', 'formcraft/', 'cybercraft/', 'cybercraft/firewall.html'])
      ok((await get(u))[0] === 200, u + ' is available');
  }

  async function visitor() {
    const p = await person();
    for (const r of ['/', '/about', '/privacy', '/contact', '/labs', '/curriculum', '/project-library', '/login', '/register', '/whiteboard', '/whiteboard/join', '/join-game', '/guest/dashboard', '/designcraft', '/lab/mindmap', '/lab/flowchart', '/lab/visualisation', '/lab/wireframe', '/designcraft/projects', '/resources', '/glossary', '/assessment', '/examprep', '/examprep/spec/r050', '/examprep/spec/j277', '/examprep/spec/j277/flashcards'])
      await visit(p, r, 250);
    for (const f of ['firewall', 'ransomware', 'virus', 'worm', 'spyware', 'index']) {
      await p.goto(SITE + `cybercraft/${f}.html`);
      await p.waitForTimeout(400);
      const button = p.locator('button:visible, a:visible').first();
      ok(await button.count(), f + ' mission has controls');
    }
    await p.goto(SITE + 'cybercraft/ransomware.html');
    ok(await p.evaluate(async () => { await document.fonts.load('700 16px Rajdhani'); return document.fonts.check('700 16px Rajdhani'); }), 'mission fonts come from this site');
    await p.goto(SITE + 'cybercraft/firewall.html#atlas=80,21');
    await p.waitForTimeout(4000);
    ok(await p.locator('#trafficRows .request').count() === 6, 'the firewall traffic test runs');
    await p.context().close();
  }

  async function labs() {
    const p = await person();
    for (const r of ['/systemscraft', '/systemscraft/logic', '/codecraft', '/emerging', '/studio', '/missions', '/networkcraft', '/project/canteen', '/project/novafest', '/formcraft', '/formcraft/challenges', '/sqlcraft', '/sqlcraft/challenges'])
      await visit(p, r, 400);
    // SQLCraft: SQLite in its worker.
    await visit(p, '/sqlcraft/studio', 1500);
    await shot(p, 'sql');
    ok(!/could not start/i.test(await p.locator('body').innerText()), 'SQLite starts');
    // FormCraft: the sandboxed frame runs and draws its own editor.
    await visit(p, '/formcraft/studio', 1500);
    const frame = p.frames().find((f) => /formcraft\/index/.test(f.url()));
    ok(frame && (await frame.locator('button').count()) > 5, 'FormCraft Studio loads in its frame');
    if (frame) {
      await frame.evaluate(() => document.getElementById('screenDialog').showModal());
      await frame.locator('#screenDialog button[data-close]').click();
      ok(!(await frame.evaluate(() => document.getElementById('screenDialog').open)), 'the Add screen box can be cancelled');
    }
    await shot(p, 'form');
    await p.context().close();
  }

  async function python() {
    const p = await person();
    await visit(p, '/codecraft', 500);
    // Runs the worker file directly, as the editor does.
    const worker = fs.readdirSync(process.env.DIST ?? '/tmp/site/assets').find((f) => f.startsWith('python.worker'));
    for (const source of ['https://cdn.jsdelivr.net/npm/pyodide@314.0.8/', SITE + 'pyodide/']) {
      const out = await p.evaluate(([w, u]) => new Promise((done) => {
        const k = new Worker(w, { type: 'module' });
        k.onerror = (e) => done('error ' + e.message);
        k.onmessage = (e) => (e.data.type === 'ready' ? k.postMessage({ type: 'run', id: 1, code: 'print(6*7)', cfg: { world: 'console', stdin: [] } }) : done(JSON.stringify(e.data)));
        k.postMessage({ type: 'init', indexURLs: [u] });
      }), [SITE + 'assets/' + worker, source]);
      ok(/42/.test(out), `Python runs from ${source}: ${out.slice(0, 160)}`);
    }
    // A different site cannot frame this one, but the page can frame itself.
    const outside = await b.newPage();
    await outside.route('http://other.test/', (r) => r.fulfill({ contentType: 'text/html', body: `<iframe src="${SITE}"></iframe>` }));
    await outside.goto('http://other.test/');
    await outside.waitForTimeout(1200);
    ok(!outside.frames().some((f) => f.url() === SITE), 'another site cannot frame the app');
    await outside.close();
    await p.context().close();
  }

  async function accounts() {
    for (const [role, routes] of [
      ['pupil', ['/dashboard', '/dashboard/class', '/dashboard/homework', '/dashboard/classwork', '/dashboard/whiteboards', '/dashboard/my-projects', '/dashboard/progress', '/dashboard/settings', '/examprep']],
      ['teacher', ['/teacher/dashboard', '/teacher/classes', '/teacher/assignments', '/teacher/projects', '/teacher/challenges', '/teacher/whiteboard', '/teacher/itcraft-live', '/teacher/live', '/teacher/reports', '/teacher/resources', '/teacher/settings']],
      ['admin', ['/content-admin', '/content-admin/papers', '/content-admin/flashcards', '/content-admin/logiccraft', '/content-admin/usage']],
    ]) {
      const p = await person(role);
      for (const r of routes) await visit(p, r, 300);
      if (role === 'admin') { ok(/Registered users/.test(await p.locator('main').innerText()), 'the administrator sees usage'); await shot(p, 'usage'); }
      if (role === 'pupil') { await visit(p, '/content-admin/usage'); ok(/Administrators only/.test(await p.locator('body').innerText()), 'a pupil does not see usage'); }
      await p.context().close();
    }
  }
  // A tab left open while a new version replaced the files it needs.
  async function update() {
    const p = await person();
    await visit(p, '/labs');
    let loads = 0;
    p.on('load', () => loads++);
    await p.route('**/assets/NetworkCraft-*.js', (r) => r.fulfill({ status: 404, contentType: 'text/html', body: 'Not found' }));
    await p.route('**/index.html', async (r) => r.fulfill({ contentType: 'text/html', body: '<script type="module" src="./assets/index-newer.js"></script>' }));
    await p.evaluate(() => { location.hash = '#/networkcraft'; });
    await p.waitForTimeout(6000);
    ok(loads === 1, 'a missing part refreshes the page once, not ' + loads + ' times');
    ok(await p.locator('.update-notice').count(), 'then it explains what to do');
    await shot(p, 'updated');
    await p.unroute('**/assets/NetworkCraft-*.js');
    await p.getByRole('button', { name: 'Refresh' }).click();
    await p.waitForTimeout(2500);
    ok(!(await p.locator('.update-notice').count()), 'Refresh opens the new version');
    await p.context().close();
  }

  // A guest hosts, a pupil joins, and a new tab does not take the pupil's seat.
  async function guest() {
    const host = await person();
    await visit(host, '/whiteboard');
    await host.getByRole('button', { name: /Create whiteboard/ }).click();
    await host.waitForURL(/host\/whiteboard\/host/);
    await host.waitForTimeout(1500);
    const code = /\b(\d{3})\s?(\d{3})\b/.exec(await host.locator('body').innerText());
    ok(code, 'a guest can host');
    const pupil = await person();
    await visit(pupil, '/whiteboard/join?code=' + code[1] + code[2]);
    await pupil.getByLabel('Your name').fill('Ada L');
    await pupil.getByRole('button', { name: 'Join', exact: true }).click();
    await pupil.waitForTimeout(1500);
    ok(/Ada L/.test(await pupil.locator('body').innerText()), 'a pupil joins');
    await pupil.reload();
    await pupil.waitForTimeout(1500);
    ok(!/Are you Ada L/.test(await pupil.locator('body').innerText()), 'a refresh keeps the seat');
    const next = await pupil.context().newPage();
    await next.goto(SITE + '#/whiteboard/join');
    await next.getByRole('heading', { name: 'Are you Ada L?' }).waitFor();
    await shot(next, 'seat');
    await next.getByRole('button', { name: /someone else/ }).click();
    ok(await next.getByLabel('Your name').inputValue() === '', 'the next pupil starts with an empty form');
    await host.context().close();
    await pupil.context().close();
  }

  // The 3D scenes.
  async function drawing() {
    const p = await person();
    await visit(p, '/emerging', 800);
    const scene = await p.evaluate(() => [...document.querySelectorAll('a[href*="emerging/"]')].map((a) => a.hash));
    for (const hash of scene.slice(0, 2)) {
      await visit(p, hash.slice(1), 2500);
      if (await p.locator('canvas').count()) { ok(true, '3D scene'); break; }
    }
    ok(await p.locator('canvas').count(), 'the 3D house draws');
    await shot(p, 'iot');
    await p.context().close();
  }

  const started = Date.now();
  await Promise.all([files(), visitor(), labs(), python(), accounts(), update(), guest(), drawing()].map((job, i) => job.catch((e) => problems.push(['files', 'visitor', 'labs', 'python', 'accounts', 'update', 'guest', 'drawing'][i] + ' stopped: ' + e.message.split('\n')[0]))));
  await b.close();
  for (const p of [...new Set(problems)]) console.error('✗ ' + p);
  assert.equal(problems.length, 0, problems.length + ' problems');
  console.log(`✓ ${checks} checks with the live security headers in ${Math.round((Date.now() - started) / 1000)} s`);
})().catch((e) => { console.error(e.message); process.exit(1); });
