// Browser check of ExamPrep results on the dashboards and the leaderboard,
// against the real database functions. Restart the server before each run.
//   node scripts/review/question-bank-server.mjs 54399 &
//   VITE_SUPABASE_URL=http://localhost:54399 VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_x npx vite --port 4260 &
//   CHROME=... SHOTS=dir node scripts/review/examprep-results.cjs
const { chromium } = require(process.env.PW ?? 'playwright-core');
const assert = require('node:assert/strict');
const BASE = process.env.BASE ?? 'http://localhost:4260/#';
const API = process.env.API ?? 'http://localhost:54399';
const SHOTS = process.env.SHOTS;

(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const errors = [];
  const ok = (s) => console.log('✓ ' + s);
  const sql = async (q) => (await fetch(API + '/sql', { method: 'POST', body: q })).json();
  const rpc = async (role, fn, action, payload = {}) => {
    const r = await (await fetch(`${API}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { authorization: 'Bearer ' + role }, body: JSON.stringify({ action, payload }) })).json();
    assert.ok(!r?.message, r?.message);
    return r;
  };
  async function person(role, viewport = { width: 1440, height: 900 }) {
    const ctx = await b.newContext({ viewport });
    const session = await (await fetch(API + '/session?as=' + role)).text();
    await ctx.addInitScript(([k, v]) => localStorage.getItem(k) || localStorage.setItem(k, v), ['sb-localhost-auth-token', session]);
    const p = await ctx.newPage();
    p.setDefaultTimeout(12000);
    p.on('pageerror', (e) => errors.push(`${role}: ${e.message}`));
    return p;
  }
  // Signed-in pages scroll inside the layout, so a taller window shows more.
  async function shot(p, name, height) {
    if (!SHOTS) return;
    const size = p.viewportSize();
    await p.setViewportSize({ width: size.width, height });
    await p.waitForTimeout(300);
    await p.screenshot({ path: `${SHOTS}/${name}.png` });
    await p.setViewportSize(size);
  }
  const fits = async (p, name) => assert.ok(await p.evaluate(() => {
    const m = document.querySelector('.dash-layout main');
    return document.documentElement.scrollWidth <= innerWidth + 1 && m.scrollWidth <= m.clientWidth + 1;
  }), name + ' is wider than the screen');

  // ---- before there is a class
  const t = await person('teacher');
  await t.goto(BASE + '/teacher/dashboard');
  await t.getByText('Create a class and share its join code').waitFor();
  ok('a teacher with no class is told what to do');

  // ---- a class of pretend pupils with several weeks of practice
  const group = await rpc('teacher', 'homework', 'save_class', { name: '11B Computing', qualification: 'ocr-j836' });
  const more = ['Mary Jackson', 'Karen Jones', 'Hedy Lamarr', 'Joan Clarke', 'Mae Jemison', 'Radia Perlman', 'Dennis Ritchie'];
  for (const n of more) {
    const [first, last] = n.split(' ');
    await sql(`with u as (insert into auth.users(email, email_confirmed_at, raw_user_meta_data) values ('${last}@example.test', now(), '{"first_name":"${first}","last_name":"${last}"}') returning id) select id from u`);
    await sql(`insert into labs.class_members (class_id, user_id, display_name) select '${group.id}', id, '${n}' from auth.users where email = '${last}@example.test'`);
  }
  for (let i = 1; i <= 5; i++) await rpc('p' + i, 'homework', 'join_class', { code: group.code });
  await sql(`select setseed(0.42)`);
  await sql(`insert into qbank.answers (user_id, question_id, made_at, at, score, max_score, auto, support)
    select x.uid, x.id, x.at, x.at, floor(x.marks * least(1, x.skill + random() * 0.6))::int, x.marks, x.kind not in ('written','practical'), 'reduced'
      from (select m.uid, m.skill, q.id, q.marks, q.kind, now() - random() * interval '45 days' * random() as at
              from (select user_id uid, 0.28 + 0.06 * row_number() over (order by user_id) skill, 0.08 + 0.035 * row_number() over (order by md5(user_id::text)) keen from labs.class_members) m
              cross join qbank.questions q
             where q.unit_id = 'j836-r050' and q.status = 'published' and random() < m.keen) x
     where x.uid <> (select id from auth.users where email = 'p1@example.test')`);

  // ---- a pupil answers questions in ExamPrep
  const p = await person('p1');
  await p.goto(BASE + '/dashboard');
  await p.getByText('Answer some ExamPrep questions').waitFor();
  await p.goto(BASE + '/examprep/practice?topic=r050-ta1&kind=choice');
  for (let i = 0; i < 4; i++) {
    await p.locator('input[type=radio], [role=radio], .ep-option').first().click();
    await p.getByRole('button', { name: /^Check/ }).first().click();
    await p.getByRole('button', { name: /^Next/ }).first().click();
  }
  await p.waitForTimeout(3600);
  const saved = await sql(`select count(*)::int n, bool_and(auto) auto from qbank.answers a join auth.users u on u.id = a.user_id where u.email = 'p1@example.test'`);
  assert.deepEqual(saved, [{ n: 4, auto: true }]);
  ok('answers given in ExamPrep reach the pupil’s account by themselves');

  await p.goto(BASE + '/dashboard');
  await p.getByRole('heading', { name: 'My ExamPrep results' }).waitFor();
  const mine = p.locator('.er-home');
  await mine.getByText('4 questions').waitFor();
  await mine.getByRole('heading', { name: 'Class leaderboard' }).waitFor();
  await mine.locator('.er-board li').first().waitFor();
  assert.ok(!/Lamarr|Perlman|Ritchie/.test(await mine.innerText()));
  await p.getByRole('button', { name: 'All time' }).click();
  await p.waitForTimeout(400);
  assert.ok((await mine.locator('.er-board li').count()) <= 7);
  await fits(p, 'student dashboard');
  ok('the pupil sees their own results and a leaderboard with short names');

  const p2 = await person('p3');
  await p2.goto(BASE + '/dashboard/progress');
  await p2.getByText('days practised').waitFor();
  // The ExamPrep page: a plan and results, not a link.
  await sql(`insert into qbank.quick_sessions (user_id, id, course_id, status, score, max_score, questions, started_at, finished_at, updated_at, body) select id, 'sample-0001', 'j836-r050', 'finished', 14, 20, 10, now() - interval '9 days', now() - interval '9 days', now(), '{"title":"TA4 Cyber-security and legislation"}' from auth.users where email = 'p3@example.test'`);
  await p2.getByRole('link', { name: 'ExamPrep', exact: true }).first().click();
  await p2.getByRole('heading', { name: 'What to revise next' }).waitFor();
  for (const h of ['Marks over time', 'Strengths', 'Points to work on', 'Marks by topic', 'Quick Marks tests', 'Full papers', 'Latest answers']) await p2.getByRole('heading', { name: h }).waitFor();
  assert.equal(await p2.locator('.er-plan > li').count(), 3);
  await fits(p2, 'pupil ExamPrep page');
  await shot(p2, '5-pupil-examprep', 2300);
  await p2.getByLabel('Course').selectOption('j277');
  await p2.getByText('Your progress will appear here').waitFor();
  await shot(p2, '9-pupil-examprep-new', 900);
  await p2.getByLabel('Course').selectOption('j836-r050');
  for (let i = 0; i < 3; i++) {
    await p2.locator('.er-plan .action.primary').nth(i).click();
    await p2.waitForURL(/\/examprep\//);
    await p2.getByText(/Question 1 of|Full practice papers|Quick Marks/).first().waitFor();
    assert.ok(!/not found|could not find/i.test(await p2.locator('body').innerText()));
    await p2.goBack();
    await p2.locator('.er-plan > li').first().waitFor();
  }
  ok('the ExamPrep page says what to revise next, shows progress, and every step opens');
  await p2.goto(BASE + '/dashboard');
  await p2.getByLabel('Hide my name from classmates').check();
  await p2.waitForTimeout(400);
  assert.equal((await sql(`select hide_name from labs.class_members m join auth.users u on u.id = m.user_id where u.email = 'p3@example.test'`))[0].hide_name, true);
  await p2.setViewportSize({ width: 1440, height: 1100 });
  await p2.locator('.er-home').evaluate((e) => e.scrollIntoView());
  await shot(p2, '4-pupil-dashboard', 1100);

  // ---- the teacher
  await t.reload();
  const box = t.locator('section.er');
  await box.getByRole('link', { name: 'Ada Lovelace' }).waitFor();
  await fits(t, 'teacher dashboard');
  await shot(t, '1-teacher-dashboard', 1500);
  await t.getByRole('link', { name: 'ExamPrep Results' }).first().click();
  await t.getByRole('heading', { level: 1, name: 'ExamPrep results' }).waitFor();
  await t.getByRole('button', { name: 'Marks', exact: true }).click();
  const percents = (await t.locator('.er tbody td:nth-child(3)').allInnerTexts()).map((x) => parseInt(x)).filter((x) => !Number.isNaN(x));
  assert.deepEqual(percents, [...percents].sort((x, y) => x - y));
  await shot(t, '2-teacher-results-page', 1100);
  await t.getByLabel('Period').selectOption('all');
  await t.getByRole('link', { name: 'Grace Hopper' }).click();
  await t.getByRole('heading', { name: 'Points to work on' }).waitFor();
  await t.getByRole('heading', { level: 1, name: 'Grace Hopper' }).waitFor();
  await fits(t, 'pupil page');
  await shot(t, '3-teacher-one-pupil', 1700);
  await t.getByRole('link', { name: 'All pupils' }).click();
  assert.equal(await t.getByLabel('Period').inputValue(), 'all');
  await t.getByLabel('Course').selectOption('j277');
  await t.getByRole('columnheader', { name: '2.5' }).waitFor();
  await fits(t, 'J277 table');
  ok('the teacher sees every pupil, sorts by marks, opens one pupil and changes course');
  await t.getByLabel(/Show the leaderboard to this class/).uncheck();
  await t.waitForTimeout(400);
  await p.reload();
  await p.getByText('Your class leaderboard appears here').waitFor();
  await t.getByLabel(/Show the leaderboard to this class/).check();
  ok('switching the leaderboard off hides it from pupils');

  // ---- phone and dark mode
  const ph = await person('teacher', { width: 390, height: 844 });
  await ph.goto(BASE + '/teacher/exam-prep');
  await ph.getByRole('link', { name: 'Ada Lovelace' }).waitFor();
  await fits(ph, 'phone teacher page');
  await shot(ph, '6-phone-teacher', 1700);
  const pp = await person('p1', { width: 390, height: 844 });
  await pp.goto(BASE + '/dashboard');
  await pp.locator('.er-board li').first().waitFor();
  await fits(pp, 'phone pupil dashboard');
  await pp.setViewportSize({ width: 390, height: 1700 });
  await pp.locator('#er-mine').evaluate((e) => e.scrollIntoView());
  await shot(pp, '7-phone-pupil', 1700);
  const p3 = await person('p3', { width: 390, height: 844 });
  await p3.goto(BASE + '/dashboard/exam-prep');
  await p3.locator('.er-line svg').waitFor();
  await fits(p3, 'phone pupil ExamPrep page');
  await shot(p3, '10-phone-pupil-examprep', 3600);
  await t.getByLabel('Course').selectOption('j836-r050');
  await t.getByRole('button', { name: 'Use dark mode' }).click();
  await t.getByRole('columnheader', { name: 'TA6' }).waitFor();
  await shot(t, '8-dark', 1100);
  await p2.goto(BASE + '/dashboard/exam-prep');
  await p2.getByRole('button', { name: 'Use dark mode' }).click();
  await p2.locator('.er-line svg').waitFor();
  await shot(p2, '11-dark-pupil-examprep', 1500);
  ok('phones and dark mode');
  assert.deepEqual(errors, []);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
