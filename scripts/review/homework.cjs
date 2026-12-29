// Browser check of homework links and pupil accounts, against the real
// database functions.
//   node scripts/review/question-bank-server.mjs 54399 &
//   VITE_SUPABASE_URL=http://localhost:54399 VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_x npx vite --port 4260 &
//   CHROME=... SHOTS=dir node scripts/review/homework.cjs
const { chromium } = require(process.env.PW ?? 'playwright-core');
const assert = require('node:assert/strict');
const BASE = process.env.BASE ?? 'http://localhost:4260/#';
const API = process.env.API ?? 'http://localhost:54399';
const SHOTS = process.env.SHOTS;
const PASSWORD = 'a-test-password';

(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const errors = [];
  async function person(role, viewport = { width: 1360, height: 900 }) {
    const ctx = await b.newContext({ viewport });
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
    if (role) {
      const session = await (await fetch(API + '/session?as=' + role)).text();
      await ctx.addInitScript(([k, v]) => localStorage.getItem(k) || localStorage.setItem(k, v), ['sb-localhost-auth-token', session]);
    }
    const p = await ctx.newPage();
    p.setDefaultTimeout(8000);
    p.on('pageerror', (e) => errors.push(`${role}: ${e.message}`));
    p.on('dialog', (d) => d.accept());
    return p;
  }
  // Signed-in pages scroll inside the layout, so a taller window shows more.
  async function shot(p, name) {
    if (!SHOTS) return;
    const size = p.viewportSize();
    if (size.width > 600) await p.setViewportSize({ width: size.width, height: 1500 });
    await p.screenshot({ path: `${SHOTS}/${name}.png` });
    await p.setViewportSize(size);
  }
  const ok = (s) => console.log('✓ ' + s);
  const sql = (q) => fetch(API + '/sql', { method: 'POST', body: q }).then((r) => r.json());
  const button = (p, name) => p.getByRole('button', { name });
  const link = (p, name) => p.getByRole('link', { name });
  const fits = async (p, name) =>
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), name + ' is wider than the screen');

  // ---- teacher: a class and a homework link
  const t = await person('teacher');
  await t.goto(BASE + '/teacher/classes?new');
  await t.getByLabel('Class name').fill('11B Computing');
  await button(t, 'Create class').click();
  await t.locator('.cr-share .cr-code').waitFor();
  const classCode = await t.locator('.cr-share .cr-code').innerText();
  const [cls] = await sql(`select id from labs.classes where name = '11B Computing'`);
  await t.goto(BASE + '/teacher/assignments/new?class=' + cls.id);
  await t.getByLabel('Title').fill('Week 3: data and testing');
  await t.getByLabel('Instructions').fill('Answer every question in full sentences.');
  await button(t, '3 days').click();
  await t.getByText('2 days 23 hours left').waitFor();
  await shot(t, '02a-set-expiry');
  const boxes = t.getByRole('group', { name: 'Questions' });
  await boxes.getByRole('checkbox').first().waitFor();
  const kinds = {};
  for (const kind of ['Multiple choice', 'Short answer', 'Written response']) {
    await t.getByRole('searchbox', { name: 'Search' }).fill(kind);
    const row = boxes.locator('label').filter({ hasText: ` · ${kind} · ` }).first();
    kinds[kind] = (await row.locator('b').innerText()).slice(0, 60);
    await row.click();
  }
  await t.getByRole('searchbox', { name: 'Search' }).fill('');
  await t.locator('.hw-pick').last().locator('label').filter({ hasText: 'SystemsCraft' }).first().click();
  await shot(t, '02-create-homework');
  await button(t, 'Create link').click();
  await t.getByText('Your link is ready').waitFor();
  const hwLink = await t.getByLabel('Homework link').inputValue();
  assert.match(hwLink, /#\/h\/[A-Z0-9]+$/);
  await shot(t, '03-homework-link');
  ok('teacher makes a class and a homework link that expires in 3 days');

  // ---- a new pupil opens the link with no account
  const p = await person(null);
  await p.goto(hwLink);
  await p.getByRole('heading', { name: 'Week 3: data and testing' }).waitFor();
  assert.equal(await p.getByText(kinds['Multiple choice']).count(), 0);
  await shot(p, '04-pupil-opens-link');
  await link(p, 'Use an email address').click();
  await p.getByLabel('First name').fill('Ada');
  await p.getByLabel('Last name').fill('Obi');
  await p.getByLabel('Email').fill('ada@example.test');
  await p.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await p.getByLabel('Confirm password').fill(PASSWORD);
  await shot(p, '05-pupil-account');
  await button(p, 'Create account').click();
  await p.getByText('Check your inbox').waitFor();
  await fetch(API + '/confirm?email=ada@example.test');
  await p.goto(BASE + '/login');
  await p.getByLabel('Email').fill('ada@example.test');
  await p.getByLabel('Password').fill(PASSWORD);
  await p.locator('form').getByRole('button', { name: 'Sign in' }).click();
  await p.getByRole('heading', { name: 'Week 3: data and testing' }).waitFor();
  ok('a pupil signs up with email, first and last name, confirms, and lands back on the homework');

  await button(p, 'Open homework').click();
  await button(p, 'Start questions').click();
  await p.locator('.ep-player, .ep-q-number, [class*=ep-]').first().waitFor();
  await shot(p, '06-pupil-question');
  // Three questions: one of each kind, in the order they were chosen.
  await p.locator('input[type=radio], [role=radio], .ep-option').first().click();
  await button(p, /^Next/).first().click();
  await p.locator('main input[type=text], main input:not([type]), main textarea').first().fill('not an accepted answer');
  await button(p, /^Next/).first().click();
  await p.locator('main textarea').first().fill('Because validation checks that data is sensible and follows the rules.');
  await button(p, 'Review and hand in').last().click();
  await p.getByText('3 of 3 answered').waitFor();
  await p.getByText('All answers saved').waitFor();
  await p.reload();
  await button(p, 'Open homework').click();
  await p.getByText('3 of 3 answered').waitFor();
  ok('answers save as the pupil works and are there after a reload');

  await button(p, 'Start').click();
  await button(p, 'Back to homework').waitFor();
  await shot(p, '07-pupil-lab');
  await p.getByRole('button', { name: /^Check/ }).first().click();
  await p.waitForTimeout(1200);
  await button(p, 'Back to homework').click();
  await button(p, 'Open again').waitFor();
  await shot(p, '08-pupil-overview');
  await button(p, 'Hand in my work').click();
  await button(p, 'Yes, hand in').click();
  await p.getByText(/^Handed in/).first().waitFor();
  await p.getByText('Your marks and the answers appear here after').waitFor();
  assert.equal(await p.getByText('Mark scheme').count(), 0);
  ok('the pupil does a lab, hands in, and sees no answers before the link expires');

  // ---- teacher marks by name
  await t.reload();
  await t.getByRole('rowheader', { name: 'Ada Obi' }).waitFor();
  await t.getByText(/2 answers to mark|1 answer to mark/).waitFor();
  await shot(t, '09-teacher-results');
  await button(t, "View Ada Obi's work").click();
  await t.getByRole('heading', { name: 'Ada Obi' }).waitFor();
  const written = t.locator('.hw-answer').nth(2);
  await written.getByLabel(/Marks out of/).fill('2');
  await written.getByLabel(/Comment/).fill('Good start. Give an example.');
  await written.getByRole('button', { name: 'Save mark' }).click();
  await t.getByText('Mark saved.').waitFor();
  await shot(t, '10-teacher-marking');
  await button(t, 'All pupils').click();
  await button(t, 'Release marks and answers').click();
  await t.getByText('Marks and answers released').waitFor();
  ok('the teacher sees Ada Obi by name, marks the written answer and releases the marks');

  await button(p, 'Check for marks').click();
  await p.getByText('Good start. Give an example.').waitFor();
  await shot(p, '11-pupil-marks');
  await p.goto(BASE + '/dashboard');
  await p.getByText('Completed and past work (1)').click();
  await p.getByRole('listitem').filter({ hasText: 'Week 3: data and testing' }).first().waitFor();
  await shot(p, '12-pupil-dashboard');
  ok('the pupil sees marks and comments, and their class on the dashboard');

  // ---- whiteboard with an account
  const wb = (action, payload) => fetch(API + '/rest/v1/rpc/whiteboard', {
    method: 'POST', headers: { authorization: 'Bearer teacher' }, body: JSON.stringify({ action, payload }),
  }).then((r) => r.json());
  const made = await wb('create_session', { title: 'Networks starter', class_name: '11B', topic: 'Topologies' });
  const [{ code: wbCode }] = await sql(`select code from whiteboard.sessions where id = '${made.id}'`);
  await wb('quick', { id: made.id });
  const guest = await person(null);
  await guest.goto(BASE + '/whiteboard/join?code=' + wbCode);
  await guest.getByText('You can join without an account').waitFor();
  await p.goto(BASE + '/whiteboard/join?code=' + wbCode);
  assert.equal(await p.getByLabel('Your name').inputValue(), 'Ada Obi');
  await p.getByText('saved to your dashboard').waitFor();
  await shot(p, '13-whiteboard-join');
  await button(p, 'Join').click();
  await p.getByLabel('Your answer').fill('A star topology uses one central switch.');
  await button(p, 'Show my answer').click();
  await p.getByText('Your answer has been submitted').waitFor();
  await p.goto(BASE + '/dashboard/whiteboards');
  await link(p, /Networks starter/).click();
  await p.getByText('A star topology uses one central switch.').waitFor();
  await shot(p, '13b-pupil-whiteboard');
  ok('a signed-in pupil joins a whiteboard with their name and finds it on their dashboard; guests can still join');

  // ---- expiry
  await t.goto(BASE + '/teacher/assignments/new');
  await t.getByLabel('Title').fill('Quick quiz');
  await boxes.getByRole('checkbox').first().click();
  await button(t, 'Create link').click();
  await t.getByText('Your link is ready').waitFor();
  const quick = await t.getByLabel('Homework link').inputValue();
  await p.goto(quick);
  await button(p, 'Open homework').click();
  await button(p, 'Start questions').waitFor();
  await sql(`update homework.sets set expires_at = now() + interval '9 seconds' where title = 'Quick quiz'`);
  await p.reload();
  await button(p, 'Open homework').click();
  await button(p, 'Start questions').click();
  await p.getByText('The link expired, so your saved answers were handed in.').waitFor({ timeout: 20000 });
  const late = await person('pupil');
  await late.goto(quick);
  await late.getByText('This link expired').waitFor();
  await button(late, 'See my work').click();
  await late.getByLabel('First name').fill('Ben');
  await late.getByLabel('Last name').fill('Eze');
  await button(late, 'Save name').click();
  await late.getByText('work can no longer be handed in').waitFor();
  await shot(late, '14-expired-link');
  ok('an open page hands in by itself at the expiry, and nobody can start afterwards');

  // ---- class link, small screen
  const m = await person('pupil', { width: 390, height: 800 });
  await m.goto(BASE + '/dashboard/class?code=' + classCode);
  await m.getByText('You have joined 11B Computing').waitFor();
  for (const path of ['/dashboard/class', '/dashboard', '/dashboard/homework', new URL(hwLink).hash.slice(1)]) {
    await m.goto(BASE + path);
    await m.waitForTimeout(500);
    await fits(m, path);
  }
  await button(m, 'Open homework').click();
  await fits(m, 'homework overview');
  await shot(m, '15-phone-homework');
  await t.setViewportSize({ width: 390, height: 800 });
  for (const path of ['/teacher/classes', '/teacher/assignments', '/teacher/assignments/new']) {
    await t.goto(BASE + path);
    await t.waitForTimeout(600);
    await fits(t, path);
  }
  await t.setViewportSize({ width: 1360, height: 900 });
  await t.goto(BASE + '/teacher/classes/' + cls.id + '/students');
  await t.getByText('Ben Eze').first().waitFor();
  await shot(t, '01-classes');
  await t.goto(BASE + '/teacher/assignments');
  await t.getByText('Week 3: data and testing').waitFor();
  await shot(t, '16-homework-list');
  await t.goto(BASE + '/teacher/dashboard');
  await t.getByRole('heading', { name: 'Requires attention' }).waitFor();
  await shot(t, '17-teacher-dashboard');
  await p.goto(BASE + '/dashboard');
  await p.getByText('Networks starter').waitFor();
  await shot(p, '12-pupil-dashboard');
  const v = await person(null);
  await v.goto(BASE + '/dashboard/class?code=' + classCode);
  await v.getByLabel('First name').waitFor();
  assert.equal(await v.getByLabel(/Class code/).inputValue(), classCode);
  ok('a class link joins the class, or offers a pupil account first; pages fit a phone');

  assert.deepEqual(errors, []);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
