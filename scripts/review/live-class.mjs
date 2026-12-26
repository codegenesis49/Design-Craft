// A class of 32 on the teacher's screen, and a very small phone.
//   CHROME=/usr/bin/google-chrome node scripts/review/live-class.mjs
//   BEFORE=1 …the same, on a database without the characters migration
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { database, signUpTeacher } from './db.mjs';

const SHOTS = process.env.SHOTS || '/tmp/shots';
const url = process.env.URL || 'http://localhost:4260/#/';
// BEFORE=1 runs without the characters migration, as on a site that has not applied it.
const before = !!process.env.BEFORE;
const db = await database(undefined, before ? 'live_characters' : null);
const teacher = await signUpTeacher(db, 'teacher@example.test', { display_name: 'Test Teacher' });

// One PGlite connection: run calls one at a time with the caller's identity.
let queue = Promise.resolve();
function rpc(uid, action, payload) {
  const run = async () => {
    await db.exec(
      `set app.uid = '${uid ?? ''}'; set app.role = '${uid ? 'authenticated' : 'anon'}'; set role ${uid ? 'authenticated' : 'anon'};`,
    );
    try {
      return (await db.query('select public.itcraft_live($1, $2) v', [action, JSON.stringify(payload ?? {})])).rows[0].v;
    } finally {
      await db.exec('reset role;');
    }
  };
  const result = queue.then(run, run);
  queue = result.catch(() => undefined);
  return result;
}

const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  ignoreDefaultArgs: ['--mute-audio'],
});
async function context(asTeacher, options = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, ...options });
  await ctx.route('https://fixture.invalid/**', async (route) => {
    const req = route.request();
    const auth = req.headers()['authorization'] || '';
    const uid = asTeacher && auth.includes('dev.local.token') ? teacher : null;
    if (req.url().includes('/rest/v1/profiles'))
      return route.fulfill({ status: 200, json: asTeacher ? { account_type: 'teacher' } : null });
    if (!req.url().includes('/rpc/itcraft_live')) return route.abort();
    const { action, payload } = req.postDataJSON();
    try {
      const data = await rpc(uid, action, payload);
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
    } catch (e) {
      await route.fulfill({ status: 400, json: { message: e.message, code: 'P0001' } });
    }
  });
  if (asTeacher)
    await ctx.addInitScript((id) => {
      localStorage.setItem(
        'sb-fixture-auth-token',
        JSON.stringify({
          access_token: 'dev.local.token',
          refresh_token: 'fixture-only',
          expires_at: Math.round(Date.now() / 1000) + 6000,
          token_type: 'bearer',
          user: {
            id,
            email: 'teacher@example.test',
            email_confirmed_at: new Date().toISOString(),
            app_metadata: { itcraft_role: 'teacher' },
            user_metadata: { display_name: 'Test Teacher' },
          },
        }),
      );
    }, teacher);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
  page.setDefaultTimeout(8000);
  page.on('dialog', (d) => d.accept());
  return page;
}
const btn = (p, name) => p.getByRole('button', { name, exact: true }).first();
const shot = (p, name) => p.screenshot({ path: `${SHOTS}/${name}.png` }).then(() => console.log('shot', name));

const problems = [];
const watch = (p) => p.on('pageerror', (e) => problems.push(e.message));
const NAMES = 'PixelFox ByteBear NeonNewt CodeCat TurboToad MegaMoth LunaLynx ZipZebra DotDingo HexHawk BitBat JavaJay LoopLion NanoNarwhal OrbitOtter PingPanda QuadQuail RamRhino SqlSloth TagTiger UsbUrchin VectorVole WifiWolf XorXerus YottaYak ZeroZorilla AdaAnt BinaryBee CacheCrab DataDuck EchoEel'.split(' ');

for (let i = 1; i <= 5; i++) {
  const q = await rpc(teacher, 'save_question', {
    topic_id: 'j277-2.4', kind: 'multiple_choice', difficulty: 'foundation',
    text: ['Which gate outputs 1 only when both inputs are 1?', 'What is the output of NOT 1?'][i % 2 ? 0 : 1],
    options: i % 2 ? ['AND', 'OR', 'NOT', 'None of these'] : ['0', '1', '2', 'It depends'],
    correct: 0, explanation: 'Check the truth table row by row.',
  });
  await rpc(teacher, 'publish_question', { id: q.id, published: true });
}
const game = await rpc(teacher, 'create_game', { title: 'Logic gates', count: 5, time_limit: 60, scoring: 'accuracy' });
const tag = before ? 'before' : 'class';
const t = await context(true, { viewport: { width: 1920, height: 1080 } });
watch(t);
const sideways = (p) =>
  p.evaluate(() => {
    const over = document.documentElement.scrollWidth - innerWidth;
    if (over > 0)
      for (const e of document.querySelectorAll('body *'))
        if (e.getBoundingClientRect().right > innerWidth + 1) console.log('too wide:', e.tagName, e.className, Math.round(e.getBoundingClientRect().right));
    return over;
  });
// Milliseconds the page's own script takes for each frame.
const cost = (p) =>
  p.evaluate(
    () =>
      new Promise((done) => {
        let n = 0;
        const start = performance.now();
        const step = () => (++n < 40 ? requestAnimationFrame(step) : done(Math.round((performance.now() - start) / n)));
        requestAnimationFrame(step);
      }),
  );
try {
  await t.goto(url + 'teacher/itcraft-live/host/' + game.id);
  await t.getByText('Waiting for players to join…').waitFor();
  const s = await context(false, { viewport: { width: 320, height: 640 } });
  watch(s);
  s.on('console', (m) => m.text().startsWith('too wide') && console.log(m.text()));
  await s.goto(url + 'join-game');
  await s.getByLabel('Game PIN').fill(game.pin);
  await s.getByLabel('Nickname').fill('TinyPhone');
  await s.getByRole('button', { name: /^Join/ }).click();
  await s.getByText("You're in!").waitFor();
  await btn(s, 'Creatures').click();
  await btn(s, 'Burger').click();
  await btn(s, 'Hat').click();
  await btn(s, 'Party hat').click();
  assert((await sideways(s)) <= 0, 'no sideways scrolling at 320px');
  const tokens = [];
  for (const [i, nickname] of NAMES.entries())
    tokens.push((await rpc(null, 'join', { pin: game.pin, nickname, look: { c: i % 2 ? 16 + ((i * 7) % 48) : i % 16, h: (i * 7) % 10, a: (i * 3) % 10, f: (i * 5) % 64, m: i % 8 } })).token);
  await t.getByText('32 players').waitFor();
  await t.waitForTimeout(2500);
  assert.equal(await t.locator('.lobby-floor li').count(), 32);
  assert((await sideways(t)) <= 0, 'the lobby fits');
  console.log('lobby frame', await cost(t), 'ms with a software renderer');
  await shot(t, tag + '-lobby');
  await shot(s, tag + '-pupil-320');
  await btn(t, 'Start game').click();
  await t.locator('.live-tile').first().waitFor({ timeout: 15000 });
  const { correct } = (await rpc(teacher, 'host_state', { game_id: game.id })).question;
  for (const [i, token] of tokens.entries()) await rpc(null, 'answer', { token, position: 0, choice: i % 3 ? correct : (correct + 1) % 4 });
  await s.locator('.live-tile').nth(correct).click();
  await s.getByText('Answer locked in').waitFor();
  await t.getByText('32 of 32 answered').waitFor();
  await t.waitForTimeout(1500);
  await shot(t, tag + '-question');
  assert(
    await t.evaluate(() => {
      const edge = document.querySelector('.live-host').getBoundingClientRect().right;
      return [...document.querySelectorAll('.live-tile, .crowd')].every((e) => e.getBoundingClientRect().right < edge);
    }),
    'answers and the crowd stay inside the stage',
  );
  await btn(t, 'Reveal answer').click();
  await s.locator('.live-feedback').waitFor();
  await t.waitForTimeout(1500);
  await shot(t, tag + '-reveal');
  await btn(t, 'Show leaderboard').click();
  await t.waitForTimeout(2000);
  await shot(t, tag + '-leaderboard');
  assert.deepEqual(problems, []);
  console.log(before ? 'Works without the characters migration' : 'Full class passed');
} catch (e) {
  await shot(t, 'zz-class-failure').catch(() => undefined);
  throw e;
} finally {
  await browser.close();
}
