// Browser check of joining a class without an email address, teacher approval
// and class management, against real Supabase Auth and the real functions.
//   node scripts/review/supabase-local.mjs 54390 &      (wait for "ready")
//   VITE_SUPABASE_URL=http://localhost:54390 VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_x npx vite --port 4261 &
//   CHROME=... SHOTS=dir node scripts/review/class-registration.cjs
const { chromium } = require(process.env.PW ?? 'playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const BASE = process.env.BASE ?? 'http://localhost:4261/#';
const API = process.env.API ?? 'http://localhost:54390';
const SHOTS = process.env.SHOTS;
const ONLY = process.env.ONLY;
const PASSWORD = 'seven purple otters';

(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const errors = [];
  async function person(name, viewport = { width: 1360, height: 900 }) {
    const ctx = await b.newContext({ viewport, acceptDownloads: true });
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
    const p = await ctx.newPage();
    p.setDefaultTimeout(12000);
    p.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
    p.on('dialog', (d) => d.accept());
    return p;
  }
  async function shot(p, name, tall = 1400) {
    if (!SHOTS) return;
    const size = p.viewportSize();
    if (size.width > 600) await p.setViewportSize({ width: size.width, height: tall });
    await p.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
    await p.setViewportSize(size);
  }
  const ok = (s) => console.log('✓ ' + s);
  const sql = (q) => fetch(API + '/sql', { method: 'POST', body: q }).then((r) => r.json());
  const button = (p, name, exact) => p.getByRole('button', { name, exact });
  const link = (p, name) => p.getByRole('link', { name });
  const field = (p, name) => p.getByLabel(name, { exact: true });
  const go = async (p, path) => { await p.goto(BASE + path); };
  const fits = async (p, name) => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), name + ' is wider than the screen');
  const noAlias = async (p, where) => assert.ok(!/itcraftlab\.invalid/.test(await p.content()), 'internal address shown on ' + where);
  async function signIn(p, email) {
    await go(p, '/login');
    await button(p, 'Email address').click();
    await p.getByLabel('Email', { exact: true }).fill(email);
    await field(p, 'Password').fill('correct horse battery');
    await button(p, 'Sign in', true).click();
  }
  async function join(p, code, first, last, password = PASSWORD) {
    await go(p, '/join/' + code);
    await field(p, 'First name').fill(first);
    await field(p, 'Last name').fill(last);
    await field(p, 'Choose a password').fill(password);
    await field(p, 'Type the password again').fill(password);
    await button(p, 'Join class').click();
  }

  for (const q of ['delete from labs.classes', `delete from auth.users where email like '%.invalid'`, 'delete from classroom.tries']) await sql(q);

  // ---- teacher makes a class: manual approval is the default
  const t = await person('teacher');
  await signIn(t, 'teacher@example.test');
  await t.waitForURL(/teacher\/dashboard/);
  await go(t, '/teacher/classes?new');
  await field(t, 'Class name').fill('7A Computing');
  await button(t, 'Create class').click();
  await t.waitForURL(/settings$/);
  assert.ok(await t.getByRole('radio', { name: /Manual approval/ }).isChecked());
  await t.getByText('Students can join your class immediately using your invitation link or class code.').waitFor();
  await t.getByText('Students must be approved by you before they can access your class content.').waitFor();
  const code = await t.locator('.cr-share .cr-code').innerText();
  assert.ok((await t.locator('.cr-link').innerText()).endsWith('#/join/' + code));
  const [cls] = await sql(`select id from labs.classes where name = '7A Computing'`);
  const [qr] = await Promise.all([t.waitForEvent('download'), button(t, 'Download QR code').click()]);
  assert.match(qr.suggestedFilename(), /7A-Computing.*\.png$/);
  assert.ok(fs.statSync(await qr.path()).size > 1000);
  await shot(t, '01-class-settings');
  ok('New classes start with manual approval, and show a code, link and QR code');

  // ---- a student registers from the link, on a phone
  const s = await person('James', { width: 390, height: 844 });
  await go(s, '/join/' + code);
  await s.getByText('You are joining 7A Computing.').waitFor();
  assert.equal(await field(s, 'Class code').inputValue(), code);
  assert.equal(await s.getByLabel(/email/i).count(), 0, 'no email box');
  await fits(s, 'Join a class');
  await shot(s, '02-join-phone');
  await join(s, code, 'James', 'Smith');
  await s.getByText('Your registration has been submitted.').waitFor();
  await s.getByText('You are waiting for your teacher to approve your request to join this class.').waitFor();
  await s.getByText('Waiting for approval').waitFor();
  const loginId = await s.locator('.login-id output').innerText();
  assert.match(loginId, /^james\.smith\.\d+$/);
  await s.getByRole('main').getByRole('button', { name: 'Sign out' }).waitFor();
  await noAlias(s, 'the waiting page');
  await fits(s, 'Waiting page');
  await shot(s, '03-waiting-phone');
  // Public revision is open; the class is not.
  await link(s, 'revise and practise on your own').click();
  await s.getByText('Your registration has been submitted.').waitFor();
  await go(s, '/joined');
  ok('Registration needs no email, shows the login ID, and waits for the teacher');

  // ---- more students, then the teacher decides
  const m = await person('Mia'), z = await person('Zed');
  await join(m, code, 'Mia', 'Khan');
  await m.getByText('Your registration has been submitted.').waitFor();
  await join(z, code, 'Zed', 'Unknown');
  await z.getByText('Your registration has been submitted.').waitFor();
  await go(t, '/teacher/classes');
  await t.getByText('3 waiting to join').waitFor();
  await t.reload();
  await t.locator('.desktop-sidebar .nav-count', { hasText: '3' }).waitFor();
  await shot(t, '04-my-classes', 700);
  await go(t, `/teacher/classes/${cls.id}/requests`);
  await t.getByText('3 students waiting').waitFor();
  await shot(t, '05-joining-requests', 800);
  await field(t, 'Search by name').fill('zed');
  assert.equal(await t.locator('.cr-table tbody tr').count(), 1);
  await t.getByLabel('Select all students shown').check();
  await button(t, 'Reject selected').click();
  await t.getByText('Zed Unknown rejected.').waitFor();
  await field(t, 'Search by name').fill('');
  await t.getByLabel('Select all students shown').check();
  await button(t, 'Approve selected (2)').click();
  await t.getByText('Nobody is waiting.').waitFor();
  await s.getByText('You are in 7A Computing').waitFor({ timeout: 15000 });
  await z.getByText('Your request was not approved').waitFor({ timeout: 15000 });
  await shot(s, '06-approved-phone');
  await link(s, 'Go to your dashboard').click();
  await s.getByText('Assigned by your teacher').waitFor();
  await noAlias(s, 'the dashboard');
  await shot(s, '07-dashboard-phone');
  ok('The teacher approves and rejects in bulk, and waiting pages change by themselves');

  // ---- settings, sign out, sign in two ways
  await go(s, '/dashboard/settings');
  await s.getByText(loginId).waitFor();
  await noAlias(s, 'settings');
  await fits(s, 'Settings');
  await shot(s, '08-settings-phone');
  const s2 = await person('James elsewhere');
  await go(s2, '/login?with=class');
  await field(s2, 'Login ID').fill(loginId);
  await field(s2, 'Password').fill('wrong password');
  await button(s2, 'Sign in', true).click();
  await s2.getByText(/We could not sign you in/).waitFor();
  await shot(s2, '09-sign-in', 900);
  await button(s2, 'I do not know my login ID').click();
  await field(s2, 'Class code').fill(code.toLowerCase());
  await field(s2, 'First name').fill(' james ');
  await field(s2, 'Last name').fill('SMITH');
  await field(s2, 'Password').fill(PASSWORD);
  await button(s2, 'Sign in', true).click();
  await s2.getByRole('heading', { name: 'Welcome, James!' }).waitFor();
  await shot(s2, '10-dashboard', 1700);
  ok('Signing in works with the login ID, or class code and name, on another computer');

  // ---- student management
  await go(t, `/teacher/classes/${cls.id}/students`);
  await t.getByText(loginId).waitFor();
  const act = async (name, what) => { await button(t, 'Actions for ' + name).click(); await t.locator('.cr-menu').getByRole('button', { name: what }).click(); };
  await button(t, 'Actions for James Smith').click();
  await shot(t, '11-students', 800);
  await button(t, 'Actions for James Smith').click();
  await act('James Smith', 'View student profile');
  await t.getByText('You can give a reset code').waitFor();
  await noAlias(t, 'the student profile');
  await shot(t, '12-profile', 800);
  await button(t, 'Close').click();
  await act('Mia Khan', 'Edit name');
  await field(t, 'Last name').fill('Kahn');
  await button(t, 'Save', true).click();
  await t.getByText('Mia Kahn').waitFor();
  await act('James Smith', 'Reset classroom password');
  await button(t, 'Make a reset code').click();
  const reset = (await t.locator('dialog .cr-code').innerText()).replace(/Reset code|\s/g, '');
  await shot(t, '13-reset-code', 800);
  await button(t, 'Done').click();
  const s3 = await person('James resets', { width: 390, height: 844 });
  await go(s3, '/reset-code');
  await field(s3, 'Reset code').fill(reset.toLowerCase());
  await field(s3, 'New password').fill('nine yellow badgers');
  await field(s3, 'Type the new password again').fill('nine yellow badgers');
  await shot(s3, '14-use-reset-code');
  await button(s3, 'Save new password').click();
  await s3.getByText('Password changed').waitFor();
  await button(s3, 'Go to your dashboard').click();
  await s3.getByRole('heading', { name: 'Welcome, James!' }).waitFor();
  ok('The teacher corrects a name and gives a reset code; the student chooses a new password');

  await act('Mia Kahn', 'Suspend access');
  await t.getByText(/cannot open 7A Computing's work/).waitFor();
  await shot(t, '15-suspend', 800);
  await t.locator('dialog').getByRole('button', { name: 'Suspend access' }).click();
  await t.getByText('Mia Kahn: access suspended.').waitFor();
  await go(m, '/dashboard/class');
  await m.getByText('Your place in this class is paused.').waitFor();
  await act('Mia Kahn', 'Restore access');
  await t.getByText('Mia Kahn is back in the class.').waitFor();
  await act('Mia Kahn', 'Remove from class');
  await t.locator('dialog').getByRole('button', { name: 'Remove from class' }).click();
  await t.getByText('Mia Kahn: removed from the class.').waitFor();
  await m.reload();
  await m.getByText('You have not joined a class yet.').waitFor();
  await field(m, 'Class code from your teacher').fill(code);
  await button(m, 'Join class').click();
  await m.getByText(/Your request to join 7A Computing has been sent/).waitFor();
  await go(t, `/teacher/classes/${cls.id}/requests`);
  await button(t, 'Approve Mia Kahn').click();
  ok('Suspending, restoring, removing and asking again work from both sides');

  // ---- automatic approval, asking about those waiting; new code; closed
  await join(await person('Ola'), code, 'Ola', 'Late');
  await t.waitForTimeout(500);
  await go(t, `/teacher/classes/${cls.id}/settings`);
  await t.reload();
  await t.getByRole('radio', { name: /Automatic approval/ }).click();
  await t.getByText('Approve students who are waiting?').waitFor();
  await shot(t, '16-automatic', 900);
  await button(t, 'Leave them waiting').click();
  await t.getByText(/still waiting for you/).waitFor();
  assert.equal((await sql(`select status from classroom.memberships m join public.profiles p on p.id = m.user_id where p.first_name = 'Ola'`))[0].status, 'pending');
  const a = await person('Ann');
  await join(a, code, 'Ann', 'Quick');
  await a.getByText('You are in 7A Computing').waitFor();
  await button(t, 'New code and link').click();
  await t.getByText('New code and link ready.').waitFor();
  const code2 = await t.locator('.cr-share .cr-code').innerText();
  assert.notEqual(code2, code);
  const late = await person('Late', { width: 768, height: 1024 });
  await go(late, '/join/' + code);
  await late.getByText('This invitation is no longer in use.').waitFor();
  assert.ok(await button(late, 'Join class').isDisabled());
  await t.getByRole('radio', { name: /Closed/ }).click();
  await t.getByText(/Registration is closed. Students/).waitFor();
  await go(late, '/join/' + code2);
  await late.getByText('This class is not taking new students at the moment.').waitFor();
  await shot(late, '17-closed-tablet');
  ok('Automatic approval, a new code and closed registration behave as described');

  // ---- an account with an email joins too; keyboard only
  await t.getByRole('radio', { name: /Open/ }).click();
  const e = await person('Indy');
  await signIn(e, 'independent@example.test');
  await e.getByRole('heading', { name: 'Welcome, Indy!' }).waitFor();
  await go(e, '/join/' + code2);
  await e.getByText('You are signed in as Indy Learner').waitFor();
  await e.keyboard.press('Tab');
  await button(e, 'Join class').focus();
  await e.keyboard.press('Enter');
  await e.getByText('You are in 7A Computing').waitFor();
  assert.equal(await e.locator('.login-id').count(), 0, 'email accounts have no login ID');
  ok('An existing email account joins with the same link');

  // ---- dark
  for (const [p, path, name] of [[t, `/teacher/classes/${cls.id}/settings`, '18-settings-dark'], [s2, '/dashboard', '19-dashboard-dark']]) {
    await p.evaluate(() => localStorage.setItem('itcraft.theme', JSON.stringify('dark')));
    await go(p, path);
    await p.reload();
    await p.waitForTimeout(1200);
    await shot(p, name);
  }
  const dark = await person('dark');
  await go(dark, '/join/' + code2);
  await dark.evaluate(() => localStorage.setItem('itcraft.theme', JSON.stringify('dark')));
  await dark.reload();
  await dark.getByText('You are joining 7A Computing.').waitFor();
  await shot(dark, '20-join-dark', 900);
  const g = await person('guest');
  await go(g, '/login');
  await link(g, 'Continue as guest').click();
  await g.getByText('What would you like to learn?').waitFor();
  ok('Guests still explore without an account');

  assert.deepEqual(errors, []);
  await b.close();
  console.log('Class registration in the browser: all checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
