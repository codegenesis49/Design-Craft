// Choosing a topic fills in a lesson's aims, the curriculum list can be used,
// and an administrator improves the wording by hand and by paste.
// Start a fresh question-bank-server.mjs and the site first.
//   BASE='http://localhost:4272/#' API=http://localhost:54402 CHROME=… PW=… node scripts/review/lesson-aims.cjs
const { chromium } = require(process.env.PW || 'playwright');
const { BASE, API, SHOTS } = process.env;
const failed = [];
const check = (name, ok, seen = '') => { console.log(`${ok ? '✓' : '✗'} ${name} ${ok ? '' : seen}`); if (!ok) failed.push(name); };

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] });
  const open = async (role) => {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1, permissions: ['clipboard-read', 'clipboard-write'] });
    const session = await (await fetch(API + '/session?as=' + role)).text();
    await ctx.addInitScript((v) => localStorage.setItem('sb-localhost-auth-token', v), session);
    const p = await ctx.newPage();
    p.setDefaultTimeout(12000);
    p.on('pageerror', (e) => check(role + ': no page errors', false, e.message));
    p.on('dialog', (d) => d.accept());
    return p;
  };
  const shot = async (p, name) => { if (SHOTS) { await p.waitForTimeout(400); await p.screenshot({ path: `${SHOTS}/${name}.png` }); } };
  const t = await open('teacher');
  try {
    await t.goto(BASE + '/teacher/lessons/new?unit=j836-r050');
    const box = (name) => t.getByLabel(new RegExp('^' + name + ', one on each line'));
    const said = async (name) => (await box(name).inputValue()).split('\n').filter(Boolean);
    const topic = t.locator('.rt-topics details').filter({ hasText: 'Design tools' }).first();
    const tick = (name) => topic.locator('label', { hasText: name });
    await topic.locator('summary').click();
    await tick('Mind maps').click();
    await t.waitForFunction(() => [...document.querySelectorAll('.lf-aims textarea')].every((x) => x.value));
    check('mind maps fills all three boxes', (await said('Learning objectives')).includes('Explain what a mind map is used for') && (await said('Success criteria')).length === 3 && (await said('Key questions')).length === 3, String(await said('Key questions')));
    await t.locator('.lf-aims').evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await shot(t, 'plan-a-lesson');
    await box('Key questions').fill('My own question?');
    await tick('Mind maps').click();
    await tick('Flowcharts').click();
    await t.waitForTimeout(200);
    check('another topic changes the boxes', (await said('Learning objectives')).includes('Explain what a flowchart is used for') && !(await said('Learning objectives')).includes('Explain what a mind map is used for'));
    check('a box the teacher changed is left alone', (await said('Key questions')).join() === 'My own question?', String(await said('Key questions')));
    await t.getByRole('button', { name: /Use the suggested wording/ }).click();
    check('the suggested wording can be asked for', (await said('Key questions')).length === 3);
    await t.getByLabel('Title', { exact: true }).fill('Flowcharts');
    await t.getByRole('button', { name: /Create and plan activities/ }).click();
    await t.locator('.pl-about').getByText('Key questions').waitFor();
    check('the lesson plan shows them', await t.locator('.pl-about li').count() === 9);
    await t.getByRole('button', { name: /Add an activity|Add activity/ }).first().click();
    await t.getByRole('button', { name: /Curriculum content/ }).click();
    const list = t.locator('.ap .ls-pick');
    await list.locator('li').first().waitFor();
    const size = await list.boundingBox();
    check('the curriculum list has its full width', size.width > 300 && size.height > 100, JSON.stringify(size));
    await shot(t, 'curriculum-content');
    await list.locator('button').first().click();
    await t.locator('.ap-picks input').first().check();
    await t.getByRole('button', { name: /^Add 1 to the lesson/ }).click();
    // A Do Now goes into the empty Do Now that the lesson already has.
    await t.locator('.pl-list > li').first().getByRole('button', { name: /^\d+ questions?$/ }).waitFor();
    check('an activity from it is added', true);
    await t.goto(BASE + '/teacher/curriculum');
    const a = await open('admin');
    await a.goto(BASE + '/content-admin/aims?course=ocr-j836');
    await a.locator('.ca-list li').first().waitFor();
    await a.getByLabel('Topic').selectOption('r050-ta1');
    check('the editing page lists one topic', await a.locator('.ca-list li').count() === 5, String(await a.locator('.ca-list li').count()));
    await shot(a, 'lesson-aims');
    await a.getByRole('button', { name: 'Copy for ChatGPT' }).click();
    const text = await a.evaluate(() => navigator.clipboard.readText());
    check('the copy has the instructions and the topics', /British English/.test(text) && text.includes('[b|ta1-mind]'));
    await a.getByRole('button', { name: 'Paste improvements' }).click();
    await a.getByLabel('The whole reply').fill(text.slice(text.indexOf('[t|')).replace('How does a mind map help you to plan?', 'How could a mind map help you to plan a poster?'));
    await a.getByText('1 topic changes.').waitFor();
    await shot(a, 'paste-improvements');
    await a.getByRole('button', { name: 'Save these changes' }).click();
    await a.getByText(/^Saved/).waitFor();
    await a.locator('.ca-open', { hasText: 'Wireframes' }).click();
    await a.getByLabel('Key questions').fill('Why no colour?');
    await a.getByRole('button', { name: 'Save', exact: true }).click();
    await a.locator('dialog[open]').waitFor({ state: 'detached' });
    await t.goto(BASE + '/teacher/lessons/new?unit=j836-r050');
    await t.reload();
    await topic.locator('summary').click();
    await tick('Mind maps').click();
    await t.waitForTimeout(400);
    check('teachers get the new wording', (await said('Key questions')).includes('How could a mind map help you to plan a poster?'), String(await said('Key questions')));
  } catch (e) { check('finished', false, e.message); await t.screenshot({ path: '/tmp/failed.png' }); }
  await browser.close();
  process.exitCode = failed.length ? 1 : 0;
})();
