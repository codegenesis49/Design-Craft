// ExamPrep needs an account: what a visitor, a guest, a student, a student who
// has used up the day and a teacher see. Set-up as in question-bank.cjs, with a
// fresh database.
const { chromium } = require(process.env.PW ?? 'playwright-core');
const assert = require('node:assert/strict');
const BASE = process.env.BASE ?? 'http://localhost:4260/#';
const API = process.env.API ?? 'http://localhost:54399';
const ok = (s) => console.log('✓ ' + s);
const sql = async (q) => (await fetch(API + '/sql', { method: 'POST', body: q })).json();

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  await sql(`update lessons.topic_pages set status = 'published'`);
  await sql(`update qbank.questions q set status = 'published' where exists (select 1 from lessons.topic_pages g where q.id = any (lessons.page_questions(g.body)))`);
  const inLesson = (await sql(`select unnest(lessons.page_questions(body)) id from lessons.topic_pages where unit_id = 'j836-r050' and spec_ref = '1.1'`)).map((r) => r.id);
  assert.ok(inLesson.length);
  async function person(role) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
    if (role && role !== 'guest') {
      const session = await (await fetch(API + '/session?as=' + role)).text();
      await ctx.addInitScript(([k, v]) => localStorage.setItem(k, v), ['sb-localhost-auth-token', session]);
    }
    const p = await ctx.newPage(); p.setDefaultTimeout(15000);
    p.on('pageerror', (e) => errors.push(role + ': ' + e.message));
    p.got = new Set(); p.cards = 0;
    p.on('response', async (r) => {
      if (r.request().method() === 'OPTIONS') return;
      if (r.url().includes('/rpc/examprep_questions')) for (const q of JSON.parse(await r.text()).questions) p.got.add(q.id);
      if (r.url().includes('/examprep_flashcards')) p.cards += JSON.parse(await r.text()).length;
    });
    if (role === 'guest') {
      await p.goto(BASE + '/register'); await p.getByText('guest', { exact: false }).first().waitFor();
      await p.goto(BASE + '/guest/dashboard'); await p.getByRole('heading', { level: 1 }).waitFor();
    }
    return p;
  }
  const learn = async (p, says = '.ls-check-ask') => {
    for (let i = 0; i < 12 && !(await p.locator('details.ls-check').count()); i++) { await p.locator('.ls-turn a[rel=next]').click(); await p.waitForTimeout(300); }
    await p.locator('details.ls-check summary').first().click(); await p.locator(says).first().waitFor();
  };
  const go = async (p, path) => { await p.goto(BASE + path); await p.waitForTimeout(500); };
  const LOCKED = ['/examprep/practice?topic=r050-ta4', '/examprep/practice?course=j277&topic=1.1', '/examprep/practical', '/examprep/quick', '/examprep/mocks', '/examprep/mocks/gep1', '/examprep/flashcards',
    '/examprep/flashcards/study?set=all', '/examprep/spec/j277/flashcards', '/examprep/spec/j277/flashcards/study', '/examprep/secure/mock-02'];
  const race = async (p) => {
    await go(p, '/cache-dash');
    await p.getByRole('button', { name: 'Play' }).click();
    await p.waitForFunction(() => window.__dash?.game.phase === 'run');
  };
  for (const role of [null, 'guest']) {
    const who = role ?? 'visitor', p = await person(role);
    for (const path of LOCKED) {
      await go(p, path);
      await p.getByRole('heading', { name: 'Sign in to carry on' }).waitFor();
      assert.equal(await p.locator('.ep-q-prompt, .ep-flash-card').count(), 0, path);
      assert.ok(await p.getByRole('link', { name: 'Join with a class code' }).isVisible());
    }
    assert.equal(p.got.size, 0); assert.equal(p.cards, 0);
    ok(`${who}: practice, tests, papers and flashcards ask for an account, and nothing was sent`);
    for (const path of ['/examprep', '/examprep/spec/j836-r050', '/examprep/spec/j277', '/examprep/topics/r050-ta4', '/examprep/technique', '/examprep/technique/extended', '/examprep/revision', '/examprep/progress']) {
      await go(p, path); await p.locator('#ep-main h1').first().waitFor();
    }
    ok(`${who}: topic lists, exam technique and revision notes still open`);
    const fixed = new Set((await sql('select qbank.sample() id')).map((r) => r.id));
    await go(p, '/cache-dash');
    const options = await p.locator('.cd-field select option').allInnerTexts();
    console.log('   topics: ' + options.join(' | '));
    assert.ok(options.length >= 7, 'topics in Cache Dash');
    for (let i = 0; i < options.length; i++) {
      await go(p, '/cache-dash'); await p.locator('.cd-field select').selectOption({ index: i });
      await p.getByRole('button', { name: 'Play' }).click();
      await p.waitForFunction(() => window.__dash?.game.phase === 'run');
      await p.reload();
    }
    assert.ok([...p.got].every((id) => fixed.has(id)));
    ok(`${who}: Cache Dash plays every topic, from ${p.got.size} questions`);
    await go(p, (role ? '/guest' : '') + '/curriculum/j836-r050/1.1/wireframes?at=wireframe'); await p.locator('.ls-read').first().waitFor();
    await learn(p, 'text=You can read the whole lesson without an account.'); assert.equal(await p.locator('.ls-check-ask').count(), 0);
    const more = p.getByRole('button', { name: 'Try some questions' });
    if (await more.count()) { await more.click(); await p.getByText('Practice questions need a student account').waitFor(); }
    ok(`${who}: lesson pages open; the questions inside them and extra practice ask for an account`);
    for (const path of ['/join-game', '/whiteboard/join', '/labs', '/games', '/systemscraft', '/codecraft', '/sqlcraft']) { await go(p, path); assert.equal(await p.getByRole('heading', { name: 'Sign in to carry on' }).count(), 0, path); assert.ok(!p.url().includes('/login'), path); }
    ok(`${who}: live quiz, whiteboard and labs open`);
    await p.context().close();
  }

  const s = await person('pupil');
  await go(s, '/examprep/practice?topic=r050-ta4'); await s.locator('.ep-q-prompt').waitFor();
  await go(s, '/examprep/flashcards'); await s.locator('button.primary').first().waitFor(); assert.ok(s.cards > 100);
  await go(s, '/examprep/mocks/gep1'); await s.getByRole('button', { name: /Start the paper/ }).click(); await s.waitForURL(/gep1\/sit/);
  await go(s, '/curriculum/j836-r050/1.1/wireframes?at=wireframe'); await learn(s);
  ok('student: practice, flashcards, papers and lesson questions open');
  // The day runs out in the middle of that paper.
  await sql(`insert into qbank.opened (user_id, day, question_id) select u.id, current_date, q.id from auth.users u, (select id from qbank.questions where topic_id = 'r050-ta5' or status = 'draft' or topic_id like '2.%' order by id limit 150) q where u.email in ('pupil@example.test', 'p1@example.test') on conflict do nothing`);
  await go(s, '/examprep/mocks/gep1/sit'); await s.locator('.ep-q-prompt').waitFor();
  ok('student: a paper already started carries on after the limit');
  await go(s, '/examprep/practice?topic=r050-ta3'); await s.getByText(/today’s limit of 150/).waitFor();
  await race(s);
  await go(s, '/curriculum/j836-r050/1.1/wireframes?at=wireframe'); await learn(s);
  ok('student past the limit: practice says so; a lesson question opened earlier today still works; Cache Dash still plays');

  const t = await person('teacher');
  await go(t, '/examprep/practice?topic=r050-ta4'); await t.locator('.ep-q-prompt').waitFor();
  await go(t, '/examprep/flashcards'); await t.locator('button.primary').first().waitFor();
  await go(t, '/teacher/papers/cards?course=j836-r050&topic=r050-ta4'); await t.waitForTimeout(2500); assert.ok(t.cards > 200);
  await go(t, '/teacher/curriculum/j836-r050/1.1/wireframes?at=wireframe'); await learn(t);
  ok('teacher: everything opens, and flashcards still print');
  assert.deepEqual(errors, []);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
