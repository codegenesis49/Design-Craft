// Browser check of the lively parts of ITCraft Live: characters, sounds switch,
// countdown, streaks, leaderboard and podium, on the real migrations in PGlite.
// Run with the dev server on port 4260 (see docs/classroom.md):
//   CHROME=/usr/bin/google-chrome node scripts/review/live-streaks.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { database, signUpTeacher } from './db.mjs';

const SHOTS = process.env.SHOTS || '/tmp/shots';
const url = process.env.URL || 'http://localhost:4260/#/';
const db = await database();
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

for (let i = 1; i <= 5; i++) {
  const q = await rpc(teacher, 'save_question', {
    topic_id: 'j277-2.4',
    kind: 'multiple_choice',
    difficulty: 'foundation',
    text: ['Which gate outputs 1 only when both inputs are 1?', 'What is the output of NOT 1?', 'Which gate outputs 1 when either input is 1?', 'What is the output of 1 AND 0?', 'What is the output of 0 OR 1?'][i - 1],
    options: i % 2 ? ['AND', 'OR', 'NOT', 'None of these'] : ['0', '1', '2', 'It depends'],
    correct: 0,
    explanation: 'Check the truth table row by row.',
  });
  await rpc(teacher, 'publish_question', { id: q.id, published: true });
}
const game = await rpc(teacher, 'create_game', { title: 'Logic gates', count: 5, time_limit: 20, scoring: 'accuracy' });
const correct = async () => (await rpc(teacher, 'host_state', { game_id: game.id })).question.correct;
const letter = (i) => 'ABCD'[i];

const t = await context(true);
watch(t);
try {
  await t.goto(url + 'teacher/itcraft-live/host/' + game.id);
  await t.getByText('Waiting for players to join…').waitFor();
  const s1 = await context(false);
  const s2 = await context(false, { viewport: { width: 390, height: 844 } });
  const calm = await context(false, { reducedMotion: 'reduce' });
  for (const [p, name] of [[s1, 'BlueFalcon'], [s2, 'RedPanda'], [calm, 'QuietOwl']]) {
    watch(p);
    await p.goto(url + 'join-game?pin=' + game.pin);
    await p.getByLabel('Nickname').fill(name);
    if (p === s1) {
      // Pasting: a spaced code, a whole link and a labelled code all work.
      const pin = p.getByLabel('Game PIN');
      await p.context().grantPermissions(['clipboard-read', 'clipboard-write']);
      const spaced = `${game.pin.slice(0, 3)} ${game.pin.slice(3)}`;
      for (const text of [spaced, ` PIN: ${spaced}\n`, `https://itcraftlab.uk/#/join-game?pin=${game.pin}`]) {
        await pin.fill('');
        await p.evaluate((t) => navigator.clipboard.writeText(t), text);
        await pin.focus();
        await p.keyboard.press('Control+V');
        assert.equal(await pin.inputValue(), game.pin, 'pasted ' + text);
      }
      await p.waitForTimeout(1200);
      await shot(p, '01-pupil-join');
    }
    await btn(p, 'Join game').click();
    await p.getByText("You're in!").waitFor();
  }
  // BlueFalcon builds a character; the teacher's screen receives it.
  // RedPanda builds a person, which the server stores as the same five numbers.
  for (const pick of ['Afro and hoodie']) await btn(s2, pick).click();
  await s2.waitForTimeout(900);
  await shot(s2, '01d-pupil-person');
  await btn(s2, 'Hat').click();
  await btn(s2, 'Glasses').click();
  await btn(s1, 'Creatures').click();
  await btn(s1, 'Penguin').click();
  for (const [tab, pick] of [['Colour', 'Teal'], ['Hat', 'Wizard hat'], ['Name', 'Bubbly'], ['Move', 'Backflip']]) {
    await btn(s1, tab).click();
    await btn(s1, pick).click();
    if (tab === 'Hat') {
      await s1.waitForTimeout(900);
      await shot(s1, '01b-pupil-hats');
    }
  }
  await btn(s1, 'Creatures').click();
  const chosen = { c: 4, h: 4, a: 5, f: 1, m: 4 };
  await s1.waitForTimeout(1500);
  await shot(s1, '01c-pupil-character');
  const stored = async () => (await rpc(teacher, 'host_state', { game_id: game.id })).leaderboard.find((x) => x.nickname === 'BlueFalcon').look;
  assert.deepEqual(await stored(), chosen);
  await s1.reload();
  await btn(s1, 'Creatures').click();
  assert.equal(await btn(s1, 'Penguin').getAttribute('aria-pressed'), 'true', 'kept after a refresh');
  const panda = (await rpc(teacher, 'host_state', { game_id: game.id })).leaderboard.find((x) => x.nickname === 'RedPanda').look;
  assert.equal(panda.c, 16 + 5, 'the teacher gets the person');
  assert.equal(panda.a, 10);
  const bots = [];
  const names = ['PixelFox', 'ByteBear', 'NeonNewt', 'CodeCat', 'TurboToad'];
  for (const [i, nickname] of names.entries())
    bots.push((await rpc(null, 'join', { pin: game.pin, nickname, look: { c: [2, 9, 37, 51, 21][i], h: [1, 8, 7, 6, 3][i], a: [6, 4, 0, 2, 8][i], f: [2, 3, 6, 4, 7][i], m: i } })).token);
  await t.getByText('8 players').waitFor();
  await t.waitForTimeout(2600);
  await shot(t, '02-host-lobby');
  await shot(s2, '03-pupil-lobby-phone');

  // Sound starts on for the teacher and off for pupils, and is remembered.
  await btn(t, 'Sound on').click();
  await btn(t, 'Sound off').click();
  await btn(t, 'Sound on').waitFor();
  await btn(s1, 'Sound off').click();
  await btn(s1, 'Sound on').waitFor();

  await btn(t, 'Start game').click();
  await t.getByText('Get ready!').waitFor();
  await t.waitForTimeout(350);
  await shot(t, '04-host-countdown');
  for (let i = 0; i < 5; i++) {
    await s1.getByText(`Question ${i + 1} of 5`).waitFor();
    await calm.getByText(`Question ${i + 1} of 5`).waitFor();
    const right = await correct();
    const wrong = (right + 1) % 4;
    const before = await s1.locator('.live-score').innerText();
    // BlueFalcon: four right, then one wrong. QuietOwl: all right.
    await s1.getByRole('button', { name: `Answer ${letter(i < 4 ? right : wrong)}:` }).click();
    await s1.getByText('Answer locked in').waitFor();
    await calm.getByRole('button', { name: `Answer ${letter(right)}:` }).click();
    for (const [b, token] of bots.entries())
      await rpc(null, 'answer', { token, position: i, choice: (b + i) % 3 ? right : (right + 1 + b) % 4 });
    await s2.getByRole('button', { name: `Answer ${letter(i % 2 ? right : wrong)}:` }).click();
    await t.getByText('8 of 8 answered').waitFor();
    if (i === 1) {
      await s1.waitForTimeout(700);
      await shot(s1, '06b-pupil-waiting');
    }
    if (i === 0) {
      await t.waitForTimeout(1500);
      await shot(t, '05-host-question');
      await shot(s2, '06-pupil-answered-phone');
    }
    // Two polls later the pupil still cannot tell whether they were right.
    if (i < 2) await s1.waitForTimeout(3200);
    assert.equal(await s1.locator('.live-score').innerText(), before, 'score is held until the reveal');
    await btn(t, 'Reveal answer').click();
    await s1.locator('.live-feedback').waitFor();
    if (i >= 1 && i < 4) {
      await s1.locator('.live-feedback').getByText(`${i + 1} in a row.`).waitFor();
      assert.equal(await s1.locator('.streak-flame canvas:visible').count(), 1, '3D flame is drawn');
    }
    if (i === 1) {
      // A refresh keeps the streak.
      await s1.reload();
      await s1.locator('.live-feedback').getByText('2 in a row.').waitFor();
    }
    if (i === 3) {
      await t.getByText('On fire').waitFor();
      await t.waitForTimeout(1500);
      await shot(t, '07-host-reveal');
      await shot(s1, '08-pupil-streak');
      await shot(calm, '09-pupil-streak-reduced-motion');
      assert.equal(await calm.locator('.confetti').count(), 0, 'no confetti with reduced motion');
    }
    if (i === 2) {
      // Three in a row: a rocket on the pupil's screen and on the big one.
      // Each screen starts when its 3D part is ready, so each has its own picture.
      await Promise.all(
        [[t, '07b-host-rocket'], [s1, '07c-pupil-rocket']].map(async ([page, name]) => {
          await page.locator('.gift[data-playing]').waitFor({ timeout: 20000 });
          await page.waitForTimeout(1300);
          await shot(page, name);
        }),
      );
      assert.equal(await calm.locator('.gift').count(), 0, 'no full-screen celebration with reduced motion');
      await s1.locator('.gift').waitFor({ state: 'detached' });
    }
    if (i === 4) {
      await s1.getByText('Your streak reached 4').waitFor();
      await calm.locator('.live-feedback').getByText('5 in a row.').waitFor();
      await calm.waitForTimeout(900);
      await shot(s1, '10-pupil-streak-ended');
      await shot(calm, '11-pupil-blue-flame');
    }
    await btn(t, 'Show leaderboard').click();
    await t.getByRole('heading', { name: 'Leaderboard' }).waitFor();
    if (i === 3) {
      await t.waitForTimeout(2200);
      assert.equal(await t.locator('.board li:not([data-hidden])').count(), 5, 'top five only');
      await shot(t, '12-host-leaderboard');
    }
    await btn(t, i === 4 ? 'Finish game' : 'Next question').click();
    if (i === 0) {
      await t.waitForTimeout(700);
      await shot(t, '04b-host-splash');
    }
  }
  await t.getByRole('heading', { name: 'Game complete' }).waitFor();
  await t.waitForTimeout(4200);
  await shot(t, '13-host-podium');
  await t.locator('.gift[data-kind=treasure][data-playing]').waitFor();
  await t.waitForTimeout(2300);
  await shot(t, '13b-host-treasure');
  await s1.getByText('Best streak: 4 in a row').waitFor();
  await s2.getByRole('heading', { name: 'Game over' }).waitFor();
  await shot(s2, '14-pupil-game-over-phone');
  const wide = await s2.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert(wide <= 0, 'no sideways scrolling on a phone');
  assert.deepEqual(problems, []);
  console.log('Lively quiz workflow passed');
} catch (e) {
  await shot(t, 'zz-failure').catch(() => undefined);
  throw e;
} finally {
  await browser.close();
}
