// End-to-end check of Digital Whiteboard in real browsers: one teacher and
// four pupils in separate browser contexts. Supabase RPC calls are answered by
// a throwaway PostgreSQL database running the real migrations, so the server
// rules are exercised. Real-time messages are unavailable here, so this also
// checks the polling fallback.
//   PGURL=postgres://postgres@localhost:5499/postgres CHROME=/usr/bin/google-chrome \
//     node scripts/review/whiteboard.mjs        (dev server on port 4260)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import { chromium } from 'playwright-core';

const SHOTS = process.env.SHOTS || '/tmp/shots/whiteboard';
fs.mkdirSync(SHOTS, { recursive: true });
const url = process.env.URL || 'http://localhost:4260/#/';

// ---------------------------------------------------------------- database
const admin = new pg.Client({ connectionString: process.env.PGURL });
await admin.connect();
const dbName = 'wb_e2e_' + Date.now();
await admin.query(`create database ${dbName}`);
const dbUrl = new URL(process.env.PGURL);
dbUrl.pathname = '/' + dbName;
const pool = new pg.Pool({ connectionString: dbUrl.href, max: 20 });
pool.on('error', () => {}); // connections closed during clean-up
await pool.query(`
  create extension if not exists pgcrypto;
  do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
  do $$ begin create role anon; exception when duplicate_object then null; end $$;
  do $$ begin create role service_role; exception when duplicate_object then null; end $$;
  create schema auth; create schema extensions;
  create table auth.users(id uuid primary key default gen_random_uuid(), email text,
    email_confirmed_at timestamptz, is_anonymous boolean not null default false,
    created_at timestamptz not null default now(), raw_app_meta_data jsonb default '{}'::jsonb,
    raw_user_meta_data jsonb default '{}'::jsonb);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
  create function auth.role() returns text language sql stable as
    $$ select coalesce(nullif(current_setting('app.role', true), ''), 'anon') $$;
`);
const dir = path.resolve(import.meta.dirname, '../../supabase/migrations');
for (const f of fs
  .readdirSync(dir)
  .filter((f) => f.endsWith('.sql'))
  .sort())
  await pool.query(fs.readFileSync(path.join(dir, f), 'utf8'));
const teacher = (
  await pool.query(
    `insert into auth.users(email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data)
     values ('teacher@example.test', now(), '{"itcraft_role":"teacher"}', '{"account_type":"teacher","display_name":"Test Teacher"}') returning id`,
  )
).rows[0].id;
async function rpc(uid, action, payload) {
  const c = await pool.connect();
  try {
    await c.query('begin');
    await c.query(
      `select set_config('app.uid', $1, true), set_config('app.role', $2, true)`,
      [uid ?? '', uid ? 'authenticated' : 'anon'],
    );
    await c.query(`set local role ${uid ? 'authenticated' : 'anon'}`);
    const v = (
      await c.query('select public.whiteboard($1, $2) v', [
        action,
        JSON.stringify(payload ?? {}),
      ])
    ).rows[0].v;
    await c.query('commit');
    return v;
  } catch (e) {
    await c.query('rollback');
    throw e;
  } finally {
    c.release();
  }
}

// ---------------------------------------------------------------- browsers
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox'],
});
async function context(asTeacher, viewport = { width: 1440, height: 900 }) {
  const ctx = await browser.newContext({ viewport });
  await ctx.route('https://fixture.invalid/**', async (route) => {
    const req = route.request();
    const auth = req.headers()['authorization'] || '';
    const uid = asTeacher && auth.includes('dev.local.token') ? teacher : null;
    if (req.url().includes('/rest/v1/profiles'))
      return route.fulfill({
        status: 200,
        json: asTeacher ? { account_type: 'teacher' } : null,
      });
    if (!req.url().includes('/rpc/whiteboard')) return route.abort();
    const { action, payload } = req.postDataJSON();
    try {
      const data = await rpc(uid, action, payload);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(data),
      });
    } catch (e) {
      await route.fulfill({
        status: 400,
        json: {
          message: e.message,
          code: e.code === 'P0001' ? 'P0001' : 'XX000',
        },
      });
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
  page.setDefaultTimeout(10000);
  page.on('dialog', (d) => d.accept());
  return page;
}
const btn = (p, name) => p.getByRole('button', { name, exact: true }).first();
// The "More" and "Timer" lists, the class screen settings, and closing a dialog.
const menu = async (p, list, item) => {
  await btn(p, list).click();
  await p.locator('.wb-menu-list').getByRole('button', { name: item }).click();
};
const closeDialog = (p) =>
  p.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
const shot = (p, name) =>
  p
    .screenshot({ path: `${SHOTS}/${name}.png` })
    .then(() => console.log('shot', name));
const frame = (t, name) =>
  t.locator('.wb-frame', {
    has: t.locator('header strong', { hasText: new RegExp('^' + name + '$') }),
  });

try {
  // Homepage and landing page.
  const visitor = await context(false);
  await visitor.goto(url);
  await visitor
    .getByRole('link', { name: 'Whiteboards', exact: true })
    .waitFor();
  assert.equal(
    await visitor.locator('.tool-grid').getByText('Whiteboards').count(),
    0,
    'Whiteboards is only in the header, not the tool grid',
  );
  assert.equal(
    await visitor.getByText('Think. Respond. Discuss. Improve.').count(),
    0,
    'old banner removed',
  );
  await shot(visitor, '01-homepage-whiteboards');
  await visitor.getByRole('link', { name: 'Whiteboards', exact: true }).click();
  await visitor
    .getByRole('heading', { name: 'Digital Whiteboard', level: 1 })
    .waitFor();
  await shot(visitor, '02-landing');

  // Pupils cannot open teacher screens by URL.
  await visitor.goto(
    url + 'teacher/whiteboard/host/00000000-0000-0000-0000-000000000000',
  );
  await visitor.waitForURL(/#\/login/);

  // Teacher creates a session from the dashboard.
  const t = await context(true);
  await t.goto(url + 'teacher/dashboard');
  await t.getByRole('link', { name: 'Digital Whiteboard' }).first().click();
  await t.getByRole('heading', { name: /Create whiteboard/ }).waitFor();
  await t.getByLabel(/Session title/).fill('Year 11 Computer Science');
  await t.getByText('More options').click();
  await t.getByLabel('Topic').fill('Network protocols and TCP/IP layering');
  await shot(t, '03-create');
  await btn(t, 'Create and open').click();
  await t.locator('.wb-code strong').waitFor();
  const code = (await t.locator('.wb-code strong').innerText()).replace(
    /\D/g,
    '',
  );
  assert.match(code, /^\d{6}$/);
  await btn(t, 'Invite pupils').click();
  await t.locator('.wb-qr svg').waitFor();
  await shot(t, '04-join-instructions');
  await t.getByRole('dialog').getByRole('button', { name: 'Close' }).click();

  // Pupils join (one on a phone-sized screen).
  async function join(name, viewport) {
    const p = await context(false, viewport);
    await p.goto(url);
    await p
      .getByRole('link', { name: 'Whiteboards', exact: true })
      .first()
      .click();
    await p
      .getByRole('link', { name: /Join whiteboard/ })
      .first()
      .click();
    await p.getByLabel('Code').fill(code);
    await p.getByLabel('Your name').fill(name);
    await btn(p, 'Join').click();
    await p.getByLabel('Your answer').waitFor();
    return p;
  }
  const bad = await context(false);
  await bad.goto(url + 'whiteboard/join');
  await bad.getByLabel('Code').fill('123 456');
  await bad.getByLabel('Your name').fill('Zed');
  await btn(bad, 'Join').click();
  await bad.getByText(/No active whiteboard uses that code/).waitFor();
  {
    // The join card's boxes stay inside the card (phone and desktop).
    const card = await bad.locator('.wb-card').boundingBox();
    for (const el of await bad
      .locator('.wb-card input, .wb-card button')
      .all()) {
      const b = await el.boundingBox();
      assert.ok(
        b.x >= card.x && b.x + b.width <= card.x + card.width + 0.5,
        'join card control overflows',
      );
    }
    await shot(bad, '04b-join-card');
  }
  const ada = await join('Ada L');
  const bo = await join('Bo K', { width: 390, height: 800 });
  const cy = await join('Cy P');
  await bad.getByLabel('Code').fill(code);
  await bad.getByLabel('Your name').fill('ada l');
  await btn(bad, 'Join').click();
  await bad.getByText(/already uses that name/).waitFor();
  const dee = await join('Dee R');

  // Quick whiteboard: a blank board is already open.
  await ada.getByText('Listen to your teacher').waitFor();
  await shot(bo, '05-pupil-blank-board-phone');
  await ada.getByLabel('Your answer').fill('TCP splits data into packets');
  await bo.getByLabel('Your answer').fill('IP addresses packets');
  await btn(ada, 'Show my answer').click();
  await ada
    .getByText('Your answer has been submitted. Wait for your teacher')
    .waitFor();
  await btn(bo, 'Show my answer').click();
  await bo.getByText('Your answer has been submitted').waitFor();
  await frame(t, 'Ada L').getByText('TCP splits data into packets').waitFor();
  await frame(t, 'Bo K').getByText('IP addresses packets').waitFor();
  await t.getByText('2/4').waitFor();
  await shot(t, '06-teacher-quick-whiteboard');

  // Teacher-published question with a protected model answer.
  await btn(t, 'New question').click();
  await t
    .getByLabel('Question', { exact: true })
    .fill('Which TCP/IP layer is responsible for IP addressing and routing?');
  await t
    .getByLabel(/Model answer/)
    .fill('The Network layer, also known as the Internet layer.');
  await t
    .getByLabel(/Explanation/)
    .fill(
      'The Network layer uses IP addresses to identify source and destination devices and routes packets between networks.',
    );
  await shot(t, '07-question-editor');
  await btn(t, 'Publish to pupils now').click();
  for (const p of [ada, bo, cy, dee])
    await p.getByRole('heading', { name: /Which TCP\/IP layer/ }).waitFor();
  assert.equal(
    await ada.getByText('Internet layer').count(),
    0,
    'model answer not on pupil screens',
  );
  await ada.getByLabel('Your answer').fill('The Network layer');
  await bo.getByLabel('Your answer').fill('The Transport layer');
  await cy.getByLabel('Your answer').fill('Internet layer');
  await Promise.all([
    btn(ada, 'Show my answer').click(),
    btn(bo, 'Show my answer').click(),
    btn(cy, 'Show my answer').click(),
  ]);
  await t.getByText('3/4').waitFor();
  await shot(t, '08-teacher-grid-question');

  // Private feedback and a revision request for Bo.
  await frame(t, 'Bo K')
    .getByRole('button', { name: /Bo K's whiteboard/ })
    .click();
  await btn(t, 'Incorrect').click();
  await t
    .getByLabel('Private feedback to Bo K')
    .fill('Which layer deals with IP addresses?');
  await btn(t, 'Send feedback').click();
  await t.getByText('Feedback sent privately.').first().waitFor();
  await t
    .getByLabel('Request a revision')
    .fill('Think about routing between networks.');
  await btn(t, 'Ask to improve answer').click();
  await bo.getByText('Improve your answer:').waitFor();
  await bo.getByText('Which layer deals with IP addresses?').waitFor();
  assert.equal(
    await ada.getByText('Which layer deals with IP addresses?').count(),
    0,
    'feedback is private',
  );
  assert.equal(
    await bo.getByText('Incorrect').count(),
    0,
    'assessment label stays private',
  );
  await shot(bo, '09-pupil-feedback-revision-phone');
  await bo
    .getByLabel('Your answer')
    .fill(
      'The Network (Internet) layer, because it routes packets using IP addresses',
    );
  await btn(bo, 'Show my answer').click();
  await t
    .locator('.wb-kicker', { hasText: 'Revised answer 1 · submitted' })
    .waitFor();
  await t.locator('.wb-kicker', { hasText: 'Original answer' }).waitFor();
  await shot(t, '10-teacher-original-vs-revised');
  await closeDialog(t);

  // Lock boards: Dee cannot type.
  await menu(t, 'More', 'Lock boards');
  await dee.getByText('Boards are locked').waitFor();
  assert.equal(
    await dee.getByLabel('Your answer').getAttribute('readonly'),
    '',
  );
  await menu(t, 'More', 'Unlock boards');
  await dee.getByText('Boards are locked').waitFor({ state: 'detached' });

  // Teacher-controlled reveal.
  await btn(t, 'Reveal answer').click();
  for (const p of [ada, bo, dee])
    await p
      .getByText('The Network layer, also known as the Internet layer.')
      .waitFor();
  await shot(ada, '11-pupil-model-answer');

  // Individual follow-up only reaches Cy.
  await frame(t, 'Cy P').getByRole('checkbox').check();
  await btn(t, 'Ask a follow-up').click();
  await t
    .locator('#wb-followup')
    .fill(
      'Which type of address does a router inspect when forwarding an IP packet?',
    );
  await btn(t, 'Send follow-up').click();
  await cy.getByText('Your teacher asked you').waitFor();
  await ada.waitForTimeout(3500);
  assert.equal(
    await ada.getByText('Your teacher asked you').count(),
    0,
    'follow-up is private',
  );
  await cy
    .locator('.wb-board-card.followup')
    .getByLabel('Your answer')
    .fill('The destination IP address');
  await cy
    .locator('.wb-board-card.followup')
    .getByRole('button', { name: 'Show my answer' })
    .click();
  await t
    .locator('.wb-followup-card')
    .getByText('The destination IP address')
    .waitFor();
  await shot(t, '12-teacher-followup');

  // Anonymous projection.
  await frame(t, 'Ada L')
    .getByRole('button', { name: /Ada L's whiteboard/ })
    .click();
  await btn(t, 'Add to class screen').click();
  await btn(t, 'Take off class screen').waitFor();
  await closeDialog(t);
  await frame(t, 'Cy P')
    .getByRole('button', { name: /Cy P's whiteboard/ })
    .click();
  await btn(t, 'Add to class screen').click();
  await btn(t, 'Take off class screen').waitFor();
  await closeDialog(t);
  const proj = await t.context().newPage();
  await proj.goto(
    url + 'teacher/whiteboard/project/' + t.url().split('/').pop(),
  );
  await proj.getByText('Response A').waitFor();
  await proj.getByText('Response B').waitFor();
  assert.equal(
    await proj.getByText('Ada L').count(),
    0,
    'names hidden on the display',
  );
  await shot(proj, '13-projector-compare');
  await proj.close();

  // Refresh restores the pupil's board.
  await bo.reload();
  await bo.getByText('Your answer has been submitted').waitFor();
  await bo
    .getByText('The Network layer, also known as the Internet layer.')
    .waitFor();

  // Show Me mode: answers hidden until shown; a draft survives refresh.
  await btn(t, 'Session settings').click();
  await t.getByLabel('What you see').selectOption('show_me');
  await t.getByText('Saved. Applies from the next board.').waitFor();
  await t.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await btn(t, 'Quick whiteboard').click();
  await dee.getByText('Listen to your teacher').waitFor();
  await dee.getByLabel('Your answer').fill('Packet switching');
  await dee.waitForTimeout(1800);
  await dee.reload();
  await dee.getByLabel('Your answer').waitFor();
  assert.equal(
    await dee.getByLabel('Your answer').inputValue(),
    'Packet switching',
  );
  await btn(dee, 'Show my answer').click();
  await frame(t, 'Dee R').getByText('Hidden until you show answers').waitFor();
  await btn(t, 'Show answers').click();
  await frame(t, 'Dee R').getByText('Packet switching').waitFor();

  // A full class: 30 more pupils join and answer at once (server calls).
  const answers = [
    'A router connects different networks',
    'It connects computers together',
    'Forwards packets using IP addresses',
    'A switch and a router are the same',
  ];
  const extra = await Promise.all(
    Array.from({ length: 30 }, (_, i) =>
      rpc(null, 'join', { code, name: 'Pupil ' + (i + 1) }),
    ),
  );
  const round = (await rpc(null, 'pupil_state', { token: extra[0].token }))
    .round.id;
  await Promise.all(
    extra.slice(0, 26).map((x, i) =>
      rpc(null, 'submit', {
        token: x.token,
        round_id: round,
        content: answers[i % 4],
      }),
    ),
  );
  await t.getByText('27/34').waitFor();
  await shot(t, '15-teacher-full-class');
  await btn(t, 'Use dark mode').click();
  await t.getByLabel('Layout').selectOption('6');
  await t.waitForTimeout(400);
  await shot(t, '16-teacher-full-class-dark-6-columns');
  await btn(t, 'Use light mode').click();
  await t.getByLabel('Layout').selectOption('auto');

  // Multiple choice with an explanation per option, live boards, a pupil's
  // live board on the display, and the display shared to pupils' screens.
  await btn(t, 'Session settings').click();
  await t.getByLabel('What you see').selectOption('live');
  await t.getByText('Saved. Applies from the next board.').waitFor();
  await t.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await btn(t, 'New question').click();
  await t.getByRole('radio', { name: 'Multiple choice' }).click();
  await t
    .getByLabel('Question', { exact: true })
    .fill('Which device forwards packets between different networks?');
  await t.getByLabel('Option A', { exact: true }).fill('Switch');
  await t.getByLabel('Option B', { exact: true }).fill('Router');
  await btn(t, 'Add option').click();
  await t.getByLabel('Option C', { exact: true }).fill('Hub');
  await t.locator('.wb-options tbody tr').nth(1).getByLabel('Correct').check();
  await t
    .getByLabel('Explanation for option A')
    .fill('A switch connects devices on the same network using MAC addresses.');
  await t
    .getByLabel('Explanation for option B')
    .fill(
      'Yes. A router reads the destination IP address and forwards packets between networks.',
    );
  await t
    .getByLabel('Explanation for option C')
    .fill('A hub only repeats signals to every device on one network.');
  await shot(t, '17-mcq-editor');
  await btn(t, 'Publish to pupils now').click();
  for (const p of [ada, bo, cy, dee])
    await p.getByRole('heading', { name: /Which device forwards/ }).waitFor();
  assert.equal(
    await ada.getByText(/reads the destination IP/).count(),
    0,
    'explanations hidden before reveal',
  );
  await ada.getByRole('radio', { name: /Router/ }).click();
  await bo.getByRole('radio', { name: /Switch/ }).click();
  await cy.getByRole('radio', { name: /Hub/ }).click();
  // Live view: the teacher sees choices before they are submitted.
  await frame(t, 'Cy P')
    .locator('.wb-frame-choice', { hasText: 'Hub' })
    .waitFor();
  await frame(t, 'Cy P')
    .getByRole('button', { name: /Cy P's whiteboard/ })
    .click();
  await btn(t, 'Add to class screen').click();
  await btn(t, 'Take off class screen').waitFor();
  await shot(t, '18a-teacher-open-board-mcq');
  await closeDialog(t);
  await btn(t, 'Show to class').click();
  await shot(t, '18b-show-to-class');
  await btn(t, 'Show on pupils’ screens').click();
  await t
    .getByText('Your class screen is now on every pupil’s device.')
    .waitFor();
  await closeDialog(t);
  await btn(t, 'Showing to class').waitFor();
  const shared = ada.locator('.wb-shared');
  await shared
    .getByText('Which device forwards packets between different networks?')
    .waitFor();
  await shared.getByText('Response A').waitFor();
  await shared.getByText('Hub').first().waitFor();
  assert.equal(
    await shared.getByText('Cy P').count(),
    0,
    'shared display is anonymous',
  );
  await Promise.all([
    btn(ada, 'Show my answer').click(),
    btn(bo, 'Show my answer').click(),
  ]);
  await frame(t, 'Ada L').getByText('Correct (auto)').waitFor();
  await frame(t, 'Bo K').getByText('Incorrect (auto)').waitFor();
  await shot(t, '18-teacher-mcq-live');
  await shot(ada, '19-pupil-shared-display');
  await btn(t, 'Showing to class').click();
  await t.getByLabel('Include the model answer once revealed').click();
  await closeDialog(t);
  await btn(t, 'Reveal answer').click();
  await ada
    .locator('.wb-board-card')
    .getByText('Correct', { exact: true })
    .waitFor();
  await ada.getByText(/reads the destination IP address/).waitFor();
  await bo.getByText(/Not quite. The correct answer is B/).waitFor();
  await bo.getByText(/connects devices on the same network/).waitFor();
  assert.equal(
    await bo.getByText(/reads the destination IP address/).count(),
    0,
    "only the chosen option's explanation",
  );
  await bo.locator('.wb-shared .wb-display-count').first().waitFor();
  await shot(bo, '20-pupil-mcq-feedback-phone');
  await btn(t, 'Showing to class').click();
  await btn(t, 'Stop showing').click();
  await closeDialog(t);
  await ada.locator('.wb-shared').waitFor({ state: 'detached' });

  // Timer on every screen, red once it runs out, and an extension challenge
  // for pupils who finished in time, shown beside their answer.
  await btn(t, 'Quick whiteboard').click();
  await ada.getByText('Listen to your teacher').waitFor();
  await menu(t, 'Timer', '1 minute');
  await t.getByText('Timer started on every screen.').waitFor();
  for (const p of [ada, bo, cy]) await p.locator('.wb-countdown').waitFor();
  await btn(t, '+30s').click();
  await ada.locator('.wb-countdown', { hasText: /^1:[23]/ }).waitFor();
  await ada.getByLabel('Your answer').fill('A router joins networks');
  await bo.getByLabel('Your answer').fill('It forwards packets');
  await Promise.all([
    btn(ada, 'Show my answer').click(),
    btn(bo, 'Show my answer').click(),
  ]);
  await t.getByText('2/34').waitFor();
  await shot(t, '21-teacher-timer');
  // The timer runs out.
  await pool.query(
    "with r as (select current_round_id id from whiteboard.sessions where status = 'active' order by created_at desc limit 1) update whiteboard.rounds set timer_ends_at = (select max(submitted_at) from whiteboard.responses where round_id = (select id from r)) + interval '1 millisecond' where id = (select id from r)",
  );
  await cy.locator('.wb-countdown.over', { hasText: "Time's up" }).waitFor();
  await t.locator('.wb-countdown.over').waitFor();
  await shot(cy, '22-pupil-time-up');
  await cy
    .locator('.wb-split-main')
    .getByLabel('Your answer')
    .fill('Late answer');
  await cy
    .locator('.wb-split-main')
    .getByRole('button', { name: 'Show my answer' })
    .click();
  await t.getByText('3/34').waitFor();
  await menu(t, 'More', /early finishers \(2\)/);
  await t
    .getByLabel('Extension challenge question')
    .fill('Explain how a router decides where to send a packet.');
  await btn(t, 'Send extension challenge').click();
  await ada.getByText('Extension challenge: you finished in time!').waitFor();
  await ada.locator('.wb-split.two').waitFor();
  await ada.locator('.wb-split-main').getByLabel('Your answer').waitFor();
  await bo.getByText('Extension challenge: you finished in time!').waitFor();
  await cy.waitForTimeout(3500);
  assert.equal(
    await cy.getByText('Extension challenge').count(),
    0,
    'late finisher gets no extension',
  );
  await t.getByText('Extension', { exact: true }).first().waitFor();
  await shot(ada, '23-pupil-extension-side-by-side');
  await btn(t, 'Stop timer').click();
  await ada.locator('.wb-countdown').waitFor({ state: 'detached' });

  // Remove a pupil: they lose access.
  await frame(t, 'Dee R')
    .getByRole('button', { name: /Dee R's whiteboard/ })
    .click();
  await t.getByText('Rename or remove').click();
  await btn(t, 'Remove from session').click();
  await dee.getByText(/Join again with the code/).waitFor();

  // End the session.
  await btn(t, 'End session').click();
  for (const p of [ada, bo, cy])
    await p.getByRole('heading', { name: 'Session ended' }).waitFor();
  await btn(t, 'View report').click();
  await t
    .getByText('Revision asked: Think about routing between networks.')
    .waitFor();
  await t.getByText('The Transport layer').waitFor();
  await shot(t, '14-session-report');
  await bad.goto(url + 'whiteboard/join');
  console.log('Digital Whiteboard browser check passed');
} finally {
  await browser.close();
  await pool.end();
  await admin.query(`drop database ${dbName} with (force)`);
  await admin.end();
}
