// End-to-end check of ITCraft Live: a teacher and two students in separate
// browser contexts. Supabase RPC calls are answered by a local PGlite database
// running the real migrations, so server rules (hidden answers, scoring,
// deadlines) are exercised. Run with the dev server on port 4260:
//   CHROME=/usr/bin/google-chrome node scripts/review/live.mjs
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
  args: ['--no-sandbox'],
});
async function context(asTeacher) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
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

const t = await context(true);
try {
  // Teacher: question bank. Platform drafts are not usable until reviewed.
  await t.goto(url + 'teacher/itcraft-live');
  await t.getByRole('heading', { name: 'ITCraft Live' }).waitFor();
  await t.getByText('No reviewed questions are available yet').waitFor();
  await t.getByRole('link', { name: 'Question bank' }).first().click();
  await t.getByLabel('Status').selectOption('review');
  await t.getByText('Platform draft · needs review').first().waitFor();
  for (let i = 0; i < 3; i++) {
    await btn(t, 'Review and add to my bank').click();
    await t.getByText('has not been reviewed yet').waitFor();
    if (i === 0) await shot(t, '14-question-bank-review');
    await btn(t, 'I have reviewed it: add to my bank').click();
    await t.getByText('Reviewed and added to your bank').waitFor();
  }
  // Own question: Save draft then Publish.
  await t.getByLabel('Status').selectOption('all');
  await btn(t, 'New question').click();
  const editor = t.getByRole('region', { name: 'Question editor' });
  await editor.getByLabel('Topic').selectOption('j277-2.4');
  await editor.getByLabel('Question', { exact: true }).fill('What is the output of NOT 1?');
  await editor.getByLabel('Option A', { exact: true }).fill('0');
  await editor.getByLabel('Option B', { exact: true }).fill('1');
  await editor.getByLabel('Explanation (shown after the answer is revealed)').fill('NOT reverses the input, so 1 becomes 0.');
  await btn(t, 'Preview').click();
  await shot(t, '13-question-editor');
  await btn(t, 'Save draft').click();
  await t.getByText('Draft saved').waitFor();
  const row = t.getByRole('row').filter({ hasText: 'What is the output of NOT 1?' });
  await row.getByRole('button', { name: 'Publish' }).click();
  await t.getByText('Question published.').waitFor();
  // CSV import: one valid row, one invalid; imported rows stay drafts.
  await btn(t, 'Import CSV').click();
  await t.getByLabel('Or paste CSV').fill(
    'topic_code,type,difficulty,question,option_a,option_b,option_c,option_d,correct,explanation\n' +
      '2.4,true_false,foundation,"AND gives 1 only when both inputs are 1.",,,,,True,"Both inputs must be 1."\n' +
      '9.9,multiple_choice,foundation,"Broken row",a,b,,,A,\n',
  );
  await t.getByText('1 valid rows, 1 invalid.').waitFor();
  await t.getByText('Unknown topic code "9.9"').waitFor();
  await shot(t, '15-question-import');
  await btn(t, 'Import 1 valid rows as drafts').click();
  await t.getByText('1 questions imported as drafts').waitFor();
  const imported = t.getByRole('row').filter({ hasText: 'AND gives 1 only when both inputs are 1.' });
  await imported.getByText('Imported draft').waitFor();
  await imported.getByRole('button', { name: 'Publish' }).click();
  await t.getByText('Question published.').waitFor();

  // Create a game: 5 questions, 20 seconds.
  await t.getByRole('link', { name: 'Create game' }).first().click();
  await t.getByRole('radio', { name: /OCR J277/ }).waitFor();
  await btn(t, 'Select all').click();
  await btn(t, '10').click();
  await t.getByText(/Only 5 questions match/).waitFor();
  assert(await btn(t, 'Create game').isDisabled(), 'cannot make 10 from 5 without repetition');
  await btn(t, '5').click();
  await t.getByLabel('Game title').fill('Logic and networks');
  await shot(t, '11-itcraft-live-create');
  await btn(t, 'Create game').click();
  await t.getByText('Waiting for players to join…').waitFor();
  const pin = (await t.getByLabel(/Game PIN/).getAttribute('aria-label')).match(/\d{6}/)[0];

  // Students join in separate contexts.
  const s1 = await context(false);
  await s1.goto(url);
  await s1.getByRole('link', { name: 'Games' }).first().click();
  await s1.getByLabel('Game PIN').fill('000000');
  await btn(s1, 'Join game').click();
  await s1.getByRole('heading', { name: 'Join a game' }).waitFor();
  await s1.getByLabel('Nickname').fill('BlueFalcon');
  await btn(s1, 'Join game').click();
  await s1.getByText('Check the game PIN').waitFor();
  await s1.getByLabel('Game PIN').fill(pin);
  await shot(s1, '17-student-join');
  await btn(s1, 'Join game').click();
  await s1.getByText("You're in!").waitFor();
  await shot(s1, '18-student-lobby');
  const s2 = await context(false);
  await s2.goto(url + 'join-game?pin=' + pin);
  await s2.getByLabel('Nickname').fill('BlueFalcon');
  await btn(s2, 'Join game').click();
  await s2.getByText('already taken').waitFor();
  await s2.getByLabel('Nickname').fill('RedPanda');
  await btn(s2, 'Join game').click();
  await s2.getByText("You're in!").waitFor();
  await t.getByText('2 players').waitFor();
  await shot(t, '12-itcraft-live-lobby');

  // Play five questions.
  await btn(t, 'Start game').click();
  for (let i = 0; i < 5; i++) {
    await s1.getByText(`Question ${i + 1} of 5`).waitFor();
    await s2.getByText(`Question ${i + 1} of 5`).waitFor();
    if (i === 1) {
      // Refresh mid-question: the student rejoins the same seat.
      await s2.reload();
      await s2.getByText(`Question ${i + 1} of 5`).waitFor();
    }
    await s1.getByRole('button', { name: /^Answer A:/ }).click();
    await s1.getByText('Answer locked in').waitFor();
    assert(await s1.getByRole('button', { name: /^Answer B:/ }).isDisabled(), 'one answer only');
    await s2.getByRole('button', { name: /^Answer B:/ }).click();
    await t.getByText('2 of 2 answered').waitFor();
    if (i === 0) {
      await shot(t, '16-itcraft-live-host-question');
      await shot(s1, '19-student-question');
    }
    await btn(t, 'Reveal answer').click();
    await s1.locator('.live-feedback').waitFor();
    if (i === 0) await shot(s1, '20-student-feedback');
    await btn(t, 'Show leaderboard').click();
    await t.getByRole('heading', { name: 'Leaderboard' }).waitFor();
    await btn(t, i === 4 ? 'Finish game' : 'Next question').click();
  }
  await t.getByRole('heading', { name: 'Game complete' }).waitFor();
  await s1.getByRole('heading', { name: 'Game over' }).waitFor();

  // Server-side scores: every response is worth 0 or 100 (accuracy scoring).
  const report = await rpc(teacher, 'games', {}).then((g) => rpc(teacher, 'report', { game_id: g[0].id }));
  assert.equal(report.responses, 10);
  for (const p of report.responses_by_player)
    for (const a of p.answers) assert.equal(a.points, a.correct ? 100 : 0);
  await t.getByRole('link', { name: 'View full report' }).click();
  await t.getByRole('heading', { name: /results/ }).waitFor();
  await t.getByRole('button', { name: /Correct/ }).click();
  await shot(t, '21-itcraft-live-report');
  console.log('ITCraft Live teacher and student workflow passed');
} catch (e) {
  await shot(t, 'zz-failure').catch(() => undefined);
  throw e;
} finally {
  await browser.close();
}
