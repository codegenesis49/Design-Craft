const { chromium } = require('playwright-core');
const { PGlite } = require('@electric-sql/pglite');
const fs = require('node:fs'),
  assert = require('node:assert/strict');
(async () => {
  const db = new PGlite();
  await db.exec(
    'create role authenticated;create role anon;create schema auth;create table auth.users(id uuid primary key,email_confirmed_at timestamptz,raw_app_meta_data jsonb);create function auth.uid() returns uuid language sql as $$select current_setting(\'app.uid\')::uuid$$; insert into auth.users select gen_random_uuid(),now(),\'{"itcraft_role":"teacher"}\'::jsonb;',
  );
  await db.exec(fs.readFileSync('supabase/optional/classroom.sql', 'utf8'));
  const [{ id }] = (await db.query('select id from auth.users')).rows;
  await db.exec("set app.uid='" + id + "'");
  const call = async (action, payload = {}) =>
    (
      await db.query('select public.itcraft_classroom($1,$2) as value', [
        action,
        JSON.stringify(payload),
      ])
    ).rows[0].value;
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/chromium',
    env: { ...process.env, XDG_CONFIG_HOME: '/tmp/itcraft-browser-config' },
  });
  let p;
  try {
    const make = async (teacher) => {
      const page = await browser.newPage({
        viewport: { width: 1366, height: 768 },
      });
      page.on('pageerror', (e) => console.log('error', e.message));
      await page.route('https://fixture.invalid/**', async (route) => {
        if (!route.request().url().includes('itcraft_classroom'))
          return route.abort();
        const { action, payload } = route.request().postDataJSON();
        try {
          const data = await call(action, payload);
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify(data),
          });
        } catch (e) {
          console.log(e.message);
          await route.fulfill({
            status: 400,
            json: { message: e.message, code: 'P0001' },
          });
        }
      });
      if (teacher)
        await page.addInitScript(
          (id) =>
            localStorage.setItem(
              'sb-fixture-auth-token',
              JSON.stringify({
                access_token: 'dev.local.token',
                refresh_token: 'fixture-only',
                expires_at: Math.round(Date.now() / 1000) + 6000,
                token_type: 'bearer',
                user: {
                  id,
                  email: 'example@example.invalid',
                  email_confirmed_at: new Date().toISOString(),
                  app_metadata: { itcraft_role: 'teacher' },
                  user_metadata: { display_name: 'Test Teacher' },
                },
              }),
            ),
          id,
        );
      page.setDefaultTimeout(6000);
      return page;
    };
    async function shot(name) {
      for (const [width, height] of [
        [1366, 768],
        [1440, 900],
      ]) {
        await p.setViewportSize({ width, height });
        await p.waitForTimeout(220);
        await p.evaluate(() => {
          if (!document.querySelector('#fixture')) {
            const note = document.createElement('div');
            note.id = 'fixture';
            note.style =
              'position:fixed;bottom:4px;right:8px;padding:5px 12px;color:white;background:#334155;border-radius:6px;z-index:100';
            note.textContent = 'Development demo · isolated PostgreSQL';
            document.body.append(note);
          }
        });
        await p.screenshot({
          path: '/tmp/shots/' + width + '-' + name + '.png',
        });
      }
      console.log(name);
    }
    const base = 'http://localhost:4261/#/',
      btn = (name) => p.getByRole('button', { name, exact: true }).first(),
      link = (name) => p.getByRole('link', { name, exact: true }).first();
    const teacher = await make(true);
    p = teacher;
    await p.goto(base + 'dashboard');
    await btn('Create class').waitFor();
    await btn('Create class').click();
    await p.getByLabel('Class name').fill('SQL workshop');
    await p.getByLabel('Subject').fill('Computer Science');
    await p.getByLabel(/Year group/).fill('Year 11');
    await p
      .locator('dialog')
      .getByRole('button', { name: 'Create class' })
      .click();
    await btn('Copy code').waitFor();
    await shot('09-class-demo');
    const code = (await call('snapshot')).classes[0].code;
    await link('Assign work').click();
    await btn('SQL Challenges').click();
    await btn('Assign').click();
    await p
      .locator('textarea')
      .fill(
        'Explore the music database. Run your query before submitting your answer.',
      );
    await shot('10-assign-demo');
    await btn('Publish assignment').click();
    await p
      .getByText(/8 tasks/)
      .first()
      .waitFor();
    const student = await make(false);
    p = student;
    await p.goto(base + 'join-class?code=' + code);
    await p.getByLabel('Fictional nickname').fill('Maple');
    await btn('Join class').click();
    await btn('Open dashboard').click();
    await link('Start · All fields').waitFor();
    await shot('06-student-demo');
    await link('Start · All fields').click();
    const editor = p.getByLabel('Write your SQL');
    await editor.click();
    await p.keyboard.insertText('SELECT * FROM tblMusic;');
    await btn('Submit answer').click();
    await p.getByText('Challenge complete.').waitFor();
    await p.waitForTimeout(300);
    assert.equal((await call('snapshot')).progress.length, 1);
    p = teacher;
    await link('Dashboard').click();
    await btn('Refresh').count();
    await p.reload();
    await btn('Create class').waitFor();
    await shot('07-teacher-demo');
    await link('My Classes').click();
    await shot('08-classes-demo');
    await link('Live Monitor').click();
    await p.locator('a').filter({ hasText: '8 tasks' }).click();
    await p.getByText('Maple').waitFor();
    await shot('11-live-demo');
    await btn('Maple').click();
    await p.getByText('SELECT * FROM tblMusic;').waitFor();
    console.log('PASS');
  } catch (e) {
    console.log(e.message, (await p.locator('body').innerText()).slice(0, 500));
    process.exitCode = 1;
  } finally {
    await browser.close();
    await db.close();
  }
})();
