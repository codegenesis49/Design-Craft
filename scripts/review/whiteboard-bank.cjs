// Browser check of asking question-bank questions on the Digital Whiteboard,
// against the real database functions: one teacher, one pupil, the projector
// and a guest host.
//   node scripts/review/question-bank-server.mjs 54399 &
//   VITE_SUPABASE_URL=http://localhost:54399 VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_x npx vite --port 4260 &
//   CHROME=... SHOTS=dir node scripts/review/whiteboard-bank.cjs
const { chromium } = require(process.env.PW ?? 'playwright-core');
const assert = require('node:assert/strict');
const BASE = process.env.BASE ?? 'http://localhost:4260/#';
const API = process.env.API ?? 'http://localhost:54399';
const SHOTS = process.env.SHOTS;
const errors = [];
const ok = (s) => console.log('✓ ' + s);
const button = (p, name) => p.getByRole('button', { name, exact: true }).first();
const sql = async (q) => {
  const out = await (await fetch(API + '/sql', { method: 'POST', body: q })).json();
  if (out?.message) throw new Error(out.message);
  return out;
};
async function rpc(role, fn, action, payload = {}) {
  const r = await fetch(`${API}/rest/v1/rpc/${fn}`, { method: 'POST', headers: role ? { authorization: 'Bearer ' + role } : {}, body: JSON.stringify({ action, payload }) });
  const out = await r.json();
  if (!r.ok) throw new Error(`${action}: ${out.message}`);
  return out;
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] });
  async function person(role, viewport = { width: 1360, height: 900 }) {
    const ctx = await browser.newContext({ viewport });
    if (role) {
      const session = await (await fetch(API + '/session?as=' + role)).text();
      await ctx.addInitScript(([k, v]) => location.protocol === 'about:' || localStorage.setItem(k, v), ['sb-localhost-auth-token', session]);
    }
    const p = await ctx.newPage();
    p.setDefaultTimeout(10000);
    p.on('pageerror', (e) => errors.push(`${role}: ${e.message}`));
    p.on('response', async (r) => r.status() >= 400 && !/websocket/.test(r.url()) && errors.push(`${role}: ${r.url().split('/').pop()} ${(await r.text().catch(() => '')).slice(0, 200)}`));
    p.on('dialog', (d) => d.accept());
    return p;
  }
  const shot = (p, name) => SHOTS && p.screenshot({ path: `${SHOTS}/${name}.png` });
  const fits = async (p, name) => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), name + ' is wider than the screen');

  const s = await rpc('teacher', 'whiteboard', 'create_session', { title: 'Bank check' });
  const code = s.code ?? (await sql(`select join_code as code from whiteboard.sessions where id = '${s.id}'`))[0].code;
  const t = await person('teacher');
  await t.goto(`${BASE}/teacher/whiteboard/host/${s.id}`);
  await button(t, 'New question').waitFor();

  // Every board-friendly question in the bank converts and passes the server's limits.
  const all = await t.evaluate(async ([api]) => {
    const { fromBank, BOARD_KINDS } = await import('/src/whiteboard/bank.ts');
    const call = async (action, payload) => (await fetch(api + '/rest/v1/rpc/lessons', { method: 'POST', headers: { authorization: 'Bearer teacher' }, body: JSON.stringify({ action, payload }) })).json();
    const { questions } = await call('bank', {});
    const out = { good: 0, refused: [], odd: [] };
    for (const q of questions.filter((x) => BOARD_KINDS.includes(x.kind))) {
      const r = fromBank(await call('question', { id: q.id }));
      if (typeof r === 'string') out.refused.push(`${q.id}: ${r}`);
      else {
        out.good++;
        const right = r.options.filter((o) => o.correct).length;
        if ((r.type === 'multiple_choice' ? right !== 1 : !r.model_answer && !r.explanation) || /\[\[|undefined|\[object/.test(JSON.stringify(r))) out.odd.push(q.id);
      }
    }
    return out;
  }, [API]);
  assert.deepEqual(all.odd, []);
  assert.ok(all.refused.every((x) => /picture/.test(x)), all.refused.join('\n'));
  ok(`${all.good} bank questions fit a whiteboard; ${all.refused.length} need a picture and say so`);

  const pupil = await person(null, { width: 390, height: 844 });
  await pupil.goto(`${BASE}/whiteboard/join?code=${code}`);
  const codeBox = pupil.getByLabel(/code/i).first();
  if (await codeBox.isVisible().catch(() => false)) await codeBox.fill(String(code));
  await pupil.getByLabel(/name/i).first().fill('Ada');
  await pupil.getByRole('button', { name: /join/i }).last().click();
  await pupil.getByRole('heading', { name: /Listen to your teacher/ }).waitFor();

  // Multiple choice, straight to pupils.
  await button(t, 'New question').click();
  await t.getByRole('radio', { name: 'Question bank' }).click();
  await t.locator('.wb-bank-filters select').nth(0).waitFor();
  await t.locator('.wb-bank-filters select').nth(0).selectOption('j277-p1');
  await t.locator('.wb-bank-filters select').nth(2).selectOption('choice');
  await shot(t, '01-bank-list');
  await t.locator('.wb-bank-item').first().click();
  await t.locator('.wb-bank-preview .wb-chip.correct').waitFor();
  await shot(t, '02-bank-choice');
  const asked = await t.locator('.wb-bank-text').innerText();
  await t.locator('.wb-bank-preview').getByRole('button', { name: 'Publish to pupils now' }).click();
  await pupil.getByRole('radiogroup', { name: 'Answer options' }).waitFor();
  assert.equal((await pupil.locator('.wb-question').innerText()).trim(), asked.trim());
  assert.ok(!(await pupil.content()).includes('Model answer'));
  const [key] = await sql(`select k.option_keys, k.explanation from whiteboard.answer_keys k join whiteboard.questions q on q.id = k.question_id where q.session_id = '${s.id}'`);
  const right = key.option_keys.findIndex((k) => k.correct);
  await pupil.getByRole('radio').nth(right).click();
  await pupil.getByRole('button', { name: 'Show my answer' }).click();
  await t.getByText(/auto/).first().waitFor();
  ok('a choice question reaches the pupil without its answer and is marked');
  await button(t, 'Reveal answer').click();
  if (key.explanation) await pupil.getByText(key.explanation).first().waitFor();
  await shot(pupil, '03-pupil-choice');
  ok('the bank’s explanation shows after the reveal');

  // Written with a scenario; the unit is remembered.
  await button(t, 'New question').click();
  await t.getByRole('radio', { name: 'Question bank' }).click();
  assert.equal(await t.locator('.wb-bank-filters select').nth(0).inputValue(), 'j277-p1');
  assert.ok(await t.getByText('Already in this session').first().isVisible());
  await t.locator('.wb-bank-filters select').nth(0).selectOption('j836-r050');
  await t.locator('.wb-bank-filters select').nth(2).selectOption('written');
  await t.locator('.wb-bank-item', { hasText: 'With a scenario' }).first().click();
  await t.locator('.wb-bank-preview .wb-context').waitFor();
  await shot(t, '04-bank-scenario');
  await t.locator('.wb-bank-preview').getByRole('button', { name: 'Publish to pupils now' }).click();
  await pupil.locator('.wb-question .wb-context').waitFor();
  await fits(pupil, 'pupil question');
  await shot(pupil, '05-pupil-scenario');
  const screen = await person('teacher', { width: 1600, height: 900 });
  await screen.goto(`${BASE}/teacher/whiteboard/project/${s.id}`);
  await screen.locator('.wb-projector-q .wb-context').waitFor();
  await shot(screen, '06-projector-scenario');
  await shot(t, '07-host-scenario');
  ok('a written question shows its scenario on every screen');

  // A long answer opens at full size, all of it readable, and follows the pupil.
  await rpc(null, 'whiteboard', 'join', { code: String(code), name: 'Bo' });
  const long = Array.from({ length: 14 }, (_, i) => `Point ${i + 1}: the app has a small screen, so buttons are larger.`).join('\n');
  await pupil.getByLabel('Your answer').fill(long);
  await t.getByRole('button', { name: "Open Ada's whiteboard" }).click();
  const big = t.locator('.wb-screen-answer').first();
  await big.getByText(/Point 14/).waitFor();
  const fit = await big.evaluate((e) => ({ width: e.clientWidth, cut: e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1 }));
  assert.ok(fit.width > 800 && !fit.cut, JSON.stringify(fit));
  await pupil.getByLabel('Your answer').fill(long + '\nOne more thing.');
  await big.getByText(/One more thing/).waitFor();
  await button(pupil, 'Show my answer').click();
  await t.getByLabel('Private feedback to Ada').waitFor();
  await shot(t, '09-open-board');
  await button(t, 'Use dark mode').evaluate((b) => b.click());
  await t.waitForTimeout(300); // colours fade
  await shot(t, '10-open-board-dark');
  await button(t, 'Use light mode').evaluate((b) => b.click());
  await t.waitForTimeout(300);
  await t.setViewportSize({ width: 390, height: 844 });
  await fits(t, 'open board on a phone');
  assert.ok(await t.locator('.wb-dialog').evaluate((d) => d.scrollWidth <= d.clientWidth + 1), 'the open board scrolls sideways');
  await shot(t, '11-open-board-phone');
  await t.setViewportSize({ width: 1360, height: 900 });
  await button(t, 'Next pupil').click();
  await t.getByRole('dialog', { name: "Bo's whiteboard" }).getByText('No answer yet.').waitFor();
  await t.keyboard.press('Escape');
  await t.getByRole('dialog').waitFor({ state: 'detached' });
  ok('a long answer opens full size, live, and Escape closes it');
  await shot(t, '12-host');
  await button(t, 'More').click();
  await shot(t, '13-more');
  await t.keyboard.press('Escape');
  await button(t, 'Show to class').click();
  await shot(t, '14-show-to-class');
  await t.getByRole('dialog').getByRole('button', { name: 'Close' }).click();

  // Change it first, then keep it for later.
  await button(t, 'New question').click();
  await t.getByRole('radio', { name: 'Question bank' }).click();
  await t.locator('.wb-bank-filters select').nth(2).selectOption('');
  await t.getByLabel('Search').fill('ram');
  await t.locator('.wb-bank-item').first().click();
  await t.getByRole('button', { name: 'Change it first' }).click();
  const box = t.getByRole('textbox', { name: 'Question', exact: true });
  assert.ok((await box.inputValue()).length > 5);
  await box.fill('My version of the question?');
  await t.getByRole('button', { name: 'Save for later' }).click();
  await t.getByText('Prepared questions (not visible to pupils)').waitFor();
  assert.ok(await t.locator('.wb-qlist').first().getByText('My version of the question?').isVisible());
  assert.equal(await pupil.getByText('My version of the question?').count(), 0);
  ok('a bank question can be changed and kept for later');
  await t.getByRole('radio', { name: 'Question bank' }).click();
  await t.getByLabel('Search').fill('zzzz');
  await t.getByText('No questions match').waitFor();
  await t.getByLabel('Search').fill('cpu');
  await t.setViewportSize({ width: 390, height: 844 });
  await t.locator('.wb-bank-item').first().click();
  await t.locator('.wb-bank-preview').waitFor();
  await fits(t, 'bank on a phone');
  assert.ok(await t.locator('.wb-dialog').evaluate((d) => d.scrollWidth <= d.clientWidth + 1), 'the dialog scrolls sideways');
  await shot(t, '08-bank-phone');
  ok('the bank fits a phone');

  assert.deepEqual(errors, []);

  // Bank answers are for teachers.
  await assert.rejects(rpc('pupil', 'lessons', 'bank'));
  await assert.rejects(rpc(null, 'lessons', 'question', { id: 'fm-13a' }));
  ok('pupils and visitors are refused the bank');
  await browser.close();
})().catch((e) => { console.error(e, errors); process.exit(1); });
