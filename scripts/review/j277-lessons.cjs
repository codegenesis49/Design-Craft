// Every J277 lesson and introduction, step by step, on a laptop and a phone:
// pictures load, nothing scrolls sideways, definitions show, simulations stay.
//   node scripts/review/question-bank-server.mjs 54399 &
//   VITE_SUPABASE_URL=http://localhost:54399 VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_x npx vite --port 4260 &
//   CHROME=... SHOTS=dir node scripts/review/j277-lessons.cjs
// BASE=https://itcraftlab.uk/# checks the live site, as a visitor.
const { chromium } = require(process.env.PW ?? 'playwright-core');
const made = require('../../src/tests/data/j277-lessons.json');
const BASE = process.env.BASE ?? 'http://localhost:4260/#', SHOTS = process.env.SHOTS;
const SIZES = [['laptop', 1366, 768], ['phone', 390, 844]];
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] });
  const wrong = [];
  const check = (ok, what) => { if (!ok) { wrong.push(what); console.log('FAIL', what); } };
  const lessons = [...made.introductions.map((o) => ({ code: o.topic + '.0', path: `j277-p${o.topic[0]}/intro-${o.topic}`, body: o.body, title: o.title })), ...made.pages.map((p) => ({ code: p.spec, path: `${p.unit}/${p.spec}`, body: p.body, title: p.title }))].sort((a, b) => a.code.localeCompare(b.code));
  let steps = 0, pictures = 0, sims = 0;
  const seen = {};
  const run = async ([size, width, height], list) => {
    const ctx = await browser.newContext({ viewport: { width, height } });
    const p = await ctx.newPage();
    p.setDefaultTimeout(20000);
    p.on('pageerror', (e) => wrong.push(`${size} ${p.url()}: ${e.message}`));
    for (const l of list) {
      await p.goto(`${BASE}/curriculum/${l.path}`);
      const path = [];
      for (let n = 1; ; n++) {
        await p.locator('.ls-where', { hasText: `Step ${n} of` }).waitFor();
        const where = await p.locator('.ls-where').innerText();
        if (n === 1) check(where.startsWith(l.code), `${size} ${l.code} is numbered ${where.split('\n')[0]}`);
        await p.evaluate(() => { for (const i of document.querySelectorAll('.ls-stepbox img')) i.loading = 'eager'; });
        await p.waitForFunction(() => [...document.querySelectorAll('.ls-stepbox img')].every((i) => i.complete), null, { timeout: 15000 }).catch(() => {});
        const at = await p.evaluate(() => ({ broken: [...document.querySelectorAll('.ls-stepbox img')].filter((i) => !i.naturalWidth).map((i) => i.src), images: document.querySelectorAll('.ls-stepbox figure.ls-picture img').length, defs: document.querySelectorAll('.ls-stepbox .ls-why > div, .ls-stepbox .ls-define').length, sims: document.querySelectorAll('.ls-stepbox .ls-sims b').length, wide: document.documentElement.scrollWidth > innerWidth + 1 }));
        check(!at.broken.length, `${size} ${l.code} step ${n}: no picture ${at.broken}`);
        check(!at.wide, `${size} ${l.code} step ${n} scrolls sideways`);
        const s = l.body.sections[n - 1];
        if (s && !s.id.startsWith('check-' + l.code.replaceAll('.', '-'))) {
          const want = (s.blocks ?? []).reduce((t, b) => t + (b.type === 'definition' ? 1 : b.type === 'key_points' ? b.items.length : 0), 0);
          check(at.defs === want, `${size} ${l.code} step ${n}: ${at.defs} of ${want} definitions`);
        }
        steps++; pictures += at.images; sims += at.sims;
        if (SHOTS) path.push(await p.locator('.ls-stepbox').screenshot({ path: `${SHOTS}/${size}-${l.code}-${String(n).padStart(2, '0')}.png` }));
        const total = Number(/of (\d+)/.exec(where)[1]);
        if (n === total) break;
        await p.getByRole('link', { name: /^Next/ }).last().click();
      }
      seen[size + l.code] = 1;
    }
    await ctx.close();
  };
  const part = (i) => lessons.filter((_, n) => n % 3 === i);
  await Promise.all(SIZES.flatMap((s) => [0, 1, 2].map((i) => run(s, part(i)))));
  // The list of a topic starts with its introduction.
  const p = await (await browser.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
  for (const o of made.introductions) {
    await p.goto(`${BASE}/curriculum?course=j277-p${o.topic[0]}&topic=${o.topic}`);
    await p.locator('.lib-list li', { hasText: o.topic + '.0' }).waitFor();
    const codes = await p.locator('.lib-list li > a > b').allInnerTexts();
    check(codes[0] === o.topic + '.0' && codes[1] === o.topic + '.1', `Topic ${o.topic} lists ${codes}`);
    if (SHOTS && o.topic === '1.3') await p.screenshot({ path: `${SHOTS}/topic-1.3.png` });
  }
  console.log(`${Object.keys(seen).length} readings, ${steps} steps, ${pictures} pictures, ${sims} simulations, ${wrong.length} problems`);
  if (wrong.length) { console.log(wrong.join('\n')); process.exitCode = 1; }
  await browser.close();
})();
