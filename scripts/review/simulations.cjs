// The simulations in the curriculum lessons, on laptop and phone sizes.
//   node scripts/review/question-bank-server.mjs 54399 &
//   VITE_SUPABASE_URL=http://localhost:54399 VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_x npm run build
//   node scripts/review/serve-dist.mjs dist 4260 http://localhost:54399 &
//   CHROME=/usr/bin/google-chrome SHOTS=/tmp/shots node scripts/review/simulations.cjs [pages|lessons]
const { chromium } = require('playwright-core');
const SITE = process.env.URL || 'http://localhost:4260', API = process.env.API || 'http://localhost:54399';
const SHOTS = process.env.SHOTS, ONLY = process.argv[2];
const PAGES = ['cpu', 'computer', 'ram', 'tcpip', 'images-sound', 'translators', 'connectivity'];
const OWN = PAGES.slice(4);

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const problems = [];
  const check = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) problems.push(what); };
  const open = async (size, width, height, role) => {
    const ctx = await browser.newContext({ viewport: { width, height } });
    if (role) { const s = await (await fetch(`${API}/session?as=${role}`)).text(); await ctx.addInitScript((v) => localStorage.setItem('sb-localhost-auth-token', v), s); }
    const page = await ctx.newPage(); page.setDefaultTimeout(15000);
    page.on('pageerror', (e) => problems.push(`${size} ${page.url()}: ${e}`));
    page.on('console', (m) => m.type() === 'error' && problems.push(`${size} ${page.url()}: ${m.text()}`));
    return page;
  };
  const shot = (page, n, full = false) => SHOTS && page.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: full });
  const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  const SIZES = [['laptop', 1366, 768], ['phone', 390, 844]];

  const pages = () => SIZES.map(async ([size, w, h]) => {
    const page = await open(size, w, h);
    for (const p of PAGES) {
      await page.goto(`${SITE}/simulators/${p}.html`);
      await page.waitForTimeout(p === 'cpu' || p === 'computer' ? 3000 : 400);
      check(await wide(page), `${size}: ${p} fits the width`);
      await shot(page, `${size}-${p}`, OWN.includes(p) && size === 'phone');
    }
    const press = (name) => page.getByRole('button', { name, exact: true }).click();
    const text = (id) => page.locator('#' + id).innerText();
    await page.goto(`${SITE}/simulators/images-sound.html`);
    for (const [r, d, want] of [['32 × 32', '4 bits', '512 bytes'], ['64 × 64', '24 bits', '12.29 kB'], ['8 × 8', '1 bit', '8 bytes']]) {
      await press(r); await page.locator('#depth').getByRole('button', { name: d, exact: true }).click();
      check((await text('i-s')) === want, `${size}: ${r} at ${d} is ${await text('i-s')}`);
    }
    await press('Sound'); await press('8,000 Hz'); await page.locator('#bits').getByRole('button', { name: '8 bits', exact: true }).click();
    check((await text('s-s')) === '16 kB', `${size}: 2 seconds at 8,000 Hz and 8 bits is ${await text('s-s')}`);
    await press('▶ Stored sound'); await shot(page, `${size}-sound`);
    await page.goto(`${SITE}/simulators/translators.html`);
    const finish = async () => { while (await page.locator('#next').isEnabled()) await page.locator('#next').click(); };
    await finish();
    const outs = async () => [await text('c-o'), await text('i-o')].map((x) => x.replace(/\s+/g, ' ').trim());
    let o = await outs(); check(o[0] === o[1] && o[0].includes('Total: 12'), `${size}: both print the same, ${o[0]}`);
    await press('Run the program again'); await finish();
    check((await text('c-k')) === '6' && (await text('i-k')) === '12' && (await text('c-t')) === '0', `${size}: the second run takes 6 and 12 steps`);
    await page.locator('#err').check(); await finish(); o = await outs();
    check(/Line 4.*Line 5/.test(o[0]) && /Price: 4 Line 4/.test(o[1]) && !/Line 5/.test(o[1]), `${size}: the compiler lists both mistakes, the interpreter only the first`);
    await shot(page, `${size}-translators-mistakes`);
    await page.goto(`${SITE}/simulators/connectivity.html`);
    const far = (v) => page.locator('#far').fill(String(v));
    const rows = async () => Object.fromEntries((await page.locator('#all tr').allInnerTexts()).map((t) => { const [a, b, c] = t.split('\t').map((x) => x.trim()); return [a, `${b} ${c}`]; }));
    await far(55); let r = await rows();
    check(r['Bluetooth'] === 'None No' && r['Wi-Fi'].endsWith('Yes') && r['Wired'] === 'Strong Yes', `${size}: at ${await text('farv')} ${JSON.stringify(r)}`);
    await page.locator('#walls').check(); r = await rows(); check(r['Wi-Fi'] === 'None No', `${size}: thick walls stop the Wi-Fi there`);
    await page.locator('#walls').uncheck(); await page.locator('#down').check(); r = await rows();
    check(/^(Weak|Fair|Strong) No$/.test(r['Wi-Fi']) && r['4G / 5G'].endsWith('Yes'), `${size}: Wi-Fi stays connected without internet`);
    await shot(page, `${size}-connectivity-down`);
    await far(90); r = await rows(); check(r['Wired'] === 'None No' && r['Hotspot'].endsWith('Yes'), `${size}: at ${await text('farv')} only mobile internet is left`);
  });

  const lessons = () => SIZES.map(async ([size, w, h]) => {
    const page = await open(size, w, h);
    const go = async (path, title) => {
      await page.goto('about:blank'); await page.goto(`${SITE}/#/curriculum/${path}`);
      await page.locator('.ls-sims b').filter({ hasText: title }).first().waitFor();
      check(await wide(page), `${size}: ${path} shows ${title}`);
    };
    const stage = page.locator('.ls-stage');
    const launch = async (title, inside) => {
      await page.getByRole('button', { name: `Open ${title}` }).click();
      await page.frameLocator('.ls-stage iframe').locator('body').getByText(inside).first().waitFor();
    };
    await go('j277-p1/1.1.1?at=the-fetch-decode-execute-cycle', 'Fetch, decode, execute: Inside the CPU'); await shot(page, `${size}-lesson-111`, true);
    await launch('Fetch, decode, execute: Inside the CPU', 'Next clock cycle'); await page.waitForTimeout(2500); await shot(page, `${size}-open-cpu`);
    await page.getByRole('button', { name: 'Back to the lesson' }).click(); check((await stage.count()) === 0, `${size}: closes back to the lesson`);
    await go('j277-p1/1.4.1?at=types-of-malware', 'Malware simulator'); await shot(page, `${size}-lesson-141`, true);
    await go('j836-r050/4.3?at=logical', 'Network filtering: firewall mission'); await shot(page, `${size}-lesson-43`, true);
    await launch('Network filtering: firewall mission', 'CYBERCRAFT'); await shot(page, `${size}-open-firewall`);
    await page.getByRole('button', { name: 'Back to the lesson' }).click(); check(page.url().includes('at=logical'), `${size}: still at the same step`);
    await go('j836-r050/4.1?at=malware', 'Malware simulator');
    await go('j836-r050/5.4.2?at=methods', 'Which connection still works?');
    await page.goto(`${SITE}/#/curriculum/j836-r050/4.3?at=destruction`); await page.locator('.ls-step').getByText('Secure destruction of data').first().waitFor();
    check((await page.locator('.ls-sims').count()) === 0, `${size}: other steps have no simulation`);
    await go('j277-p1/1.2.2?at=how-to-compare-two-storage-devices', 'Storage lab'); await page.getByRole('link', { name: /Open the lab/ }).click();
    await page.waitForURL(/systemscraft\/storage/); await page.goBack(); await page.locator('.ls-sims').waitFor(); check(true, `${size}: a lab opens, and Back returns to the lesson`);
    if (size === 'laptop') {
      const t = await open('teacher', w, h, 'teacher'); await t.goto(`${SITE}/#/teacher/curriculum/j836-r050/4.3?at=logical`);
      await t.getByRole('button', { name: 'Show to class' }).click();
      await t.locator('.ls-show').getByRole('button', { name: /Open Network filtering/ }).click();
      await t.frameLocator('.ls-stage iframe').locator('body').getByText('CYBERCRAFT').first().waitFor(); await shot(t, 'teacher-show');
      await t.getByRole('button', { name: 'Back to the lesson' }).focus(); await t.keyboard.press('ArrowRight'); await t.keyboard.press('Escape');
      check((await t.locator('.ls-stage').count()) === 0 && (await t.locator('.ls-show h2').first().innerText()) === 'Logical measures', 'teacher: Escape returns to the same slide of Show to class');
    }
  });
  if (ONLY !== 'pages') {
    const r = await fetch(`${API}/rest/v1/rpc/learning_admin`, { method: 'POST', headers: { authorization: 'Bearer admin' }, body: JSON.stringify({ action: 'set_page_status', payload: { ids: ['4.1', '4.2', '4.3', '5.4.2', '3.2.3', '6.1'].map((x) => 'j836-r050/' + x), status: 'published' } }) });
    check(r.ok, 'the R050 lessons are published');
  }
  const done = await Promise.allSettled([...(ONLY === 'lessons' ? [] : pages()), ...(ONLY === 'pages' ? [] : lessons())]);
  for (const d of done) if (d.status === 'rejected') problems.push(String(d.reason).slice(0, 600));
  await browser.close();
  console.log(problems.length ? 'PROBLEMS\n' + problems.join('\n') : 'All good'); process.exitCode = problems.length ? 1 : 0;
})();
