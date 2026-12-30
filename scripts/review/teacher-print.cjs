// Only teachers can print or export questions: students and visitors get no
// button, no page at the teachers' addresses, nothing from the browser's own
// Print command, and a refusal from the server.
// Start the same two servers as question-bank.cjs, with a fresh database.
const { chromium } = require(process.env.PW ?? 'playwright-core');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const BASE = process.env.BASE ?? 'http://localhost:4260/#';
const API = process.env.API ?? 'http://localhost:54399';

(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const paper = async (p) => execFileSync('pdftotext', ['-', '-'], { input: await p.pdf() }).toString();
  const buttons = (p) => p.locator('button, a').filter({ hasText: /\b(print|export|download|word|pdf)\b/i }).allInnerTexts();
  await fetch(API + '/rest/v1/rpc/learning_admin', { method: 'POST', headers: { authorization: 'Bearer admin' }, body: JSON.stringify({ action: 'set_page_status', payload: { ids: ['j836-r050/6.1'], status: 'published' } }) });
  for (const role of ['pupil', null, 'teacher']) {
    const staff = role === 'teacher', who = role ?? 'visitor';
    const ctx = await b.newContext({ viewport: { width: 1366, height: 900 } });
    if (role) {
      const session = await (await fetch(API + '/session?as=' + role)).text();
      await ctx.addInitScript(([k, v]) => localStorage.setItem(k, v), ['sb-localhost-auth-token', session]);
    }
    const p = await ctx.newPage(); p.setDefaultTimeout(15000);
    for (const [path, ready] of [['/examprep/practice?topic=r050-ta4', '.ep-q-prompt'], ['/curriculum/j836-r050/6.1', '.ls-read'], ['/examprep/flashcards', 'button.primary'], ['/examprep/mocks', 'h1'], ['/examprep/quick', 'h1']]) {
      await p.goto(BASE + path); await p.locator(role || !/practice|flashcards|mocks|quick/.test(path) ? ready : '.ep-empty h2').first().waitFor(); await p.waitForTimeout(700);
      const text = await paper(p);
      if (staff) assert.doesNotMatch(text, /Printing is for teachers/, path);
      else {
        assert.equal(text.trim().replace(/\s+/g, ' '), 'Printing is for teachers. Ask your teacher if you need a paper copy.', who + path);
        assert.deepEqual(await buttons(p), [], who + path);
      }
      if (staff && path.startsWith('/curriculum')) assert.ok((await buttons(p)).some((t) => /Print/.test(t)));
    }
    for (const path of ['/teacher/papers/cards?course=j836-r050', '/teacher/papers/gep1', '/teacher/papers/questions?ids=x', '/teacher/assessments/new']) {
      await p.goto(BASE + path); await p.waitForTimeout(1500);
      const at = p.url().split('#')[1];
      if (staff) assert.ok(at.startsWith(path.split('?')[0]), at);
      else assert.ok(!at.startsWith('/teacher'), who + ' reached ' + at);
    }
    await p.goto(BASE + '/evidence/mindmap'); await p.waitForTimeout(1000);
    assert.doesNotMatch(await paper(p), /Printing is for teachers/);
    const r = await fetch(API + '/rest/v1/rpc/paper_export', { method: 'POST', headers: { authorization: 'Bearer ' + (role ?? '') }, body: JSON.stringify({ action: 'papers', payload: {} }) });
    assert.equal(r.ok, staff, who + ' server');
    console.log('✓ ' + who + (staff ? ' can print and export' : ' cannot print or export; own designs still print'));
    await ctx.close();
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
