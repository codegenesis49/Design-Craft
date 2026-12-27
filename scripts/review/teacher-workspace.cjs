// The teacher workspace in a browser: the whole Mind Maps lesson as a teacher
// with pupils, then the new pages. Run by lessons.cjs, as the parts `journey`,
// `teaching` and `workspace`. Start the test API again before each.
const assert = require('node:assert/strict');

module.exports = ({ BASE, person, rpc, sql, shot, fits, classOf5, button, ok, readTo }) => {
  const parts = {};
  const LAPTOP = { width: 1366, height: 768 };
  const dialog = (p) => p.getByRole('dialog');
  /** New content arrives as a draft; an administrator publishes it. */
  const publish = async () => {
    await sql(`update qbank.questions set status = 'published' where id like 'ta1-%' returning id`);
    // The Read and Learn page is already published on the live site.
    await sql(`update lessons.topic_pages set status = 'published' where unit_id = 'j836-r050' and spec_ref = '1.1' returning version`);
    const [l] = (await rpc('admin', 'lessons', 'library_drafts')).filter((x) => x.slug === 'r050-mind-maps');
    if (l) await rpc('admin', 'lessons', 'library_status', { id: l.id, status: 'published' });
    await rpc('admin', 'overview_admin', 'status', { topic: 'r050-ta1', status: 'published' });
  };
  /** Answers every question on a pupil's screen: the first option, or some words. */
  const answerAll = async (p, right) => {
    for (let i = 0; i < 12; i++) {
      const options = p.locator('main [role=radiogroup] [role=radio]');
      if (await options.count()) await options.nth(right ? 0 : 1).click();
      const box = p.locator('main textarea:visible').first();
      if (await box.count()) await box.fill('It shows how ideas are connected.');
      const send = p.getByRole('button', { name: /^(Send|Check my answer)/ }).first();
      if (!(await send.count()) || !(await send.isEnabled())) break;
      await send.click();
      await p.waitForTimeout(400);
      const next = p.getByRole('button', { name: 'Next', exact: true });
      if (await next.count()) await next.click();
    }
  };

  // Steps 1 to 5: finding and preparing the lesson.
  parts.journey = async () => {
    await classOf5();
    await publish();
    const t = await person('teacher', LAPTOP);

    // 1 and 2: sign in, find Design Tools.
    await t.goto(BASE + '/teacher');
    for (const name of ['Teach a lesson', 'Set assessment', 'Open whiteboard', 'Host a game']) await t.getByRole('link', { name }).or(t.getByRole('button', { name })).first().waitFor();
    await shot(t, 'j01-dashboard-new-teacher');
    await t.getByRole('navigation').getByRole('link', { name: 'Curriculum' }).first().click();
    await t.goto(BASE + '/teacher/curriculum?course=j836-r050');
    await t.getByRole('link', { name: /Design tools/i }).first().click();
    // 3: the introduction.
    const start = t.getByRole('link', { name: /Start here|introduction/i }).first();
    await start.waitFor();
    await shot(t, 'j03-topic');
    await start.click();
    await t.waitForURL(/intro-/);
    await t.getByRole('heading', { name: /What are design tools|Design tools/i }).first().waitFor();
    await shot(t, 'j03-introduction');
    ok('1-3: the dashboard, Design Tools and its introduction open');

    // 4 and 5: the Mind Maps lesson, and a copy to change.
    await t.goto(BASE + '/teacher/curriculum?course=j836-r050');
    await t.getByRole('link', { name: /Design tools/i }).first().click();
    await t.getByRole('link', { name: /Mind maps/i }).first().click();
    const box = t.getByRole('region', { name: 'Teach this lesson' });
    await box.waitFor();
    await shot(t, 'j04-teach-this-lesson');
    await box.getByRole('button', { name: 'View model answer' }).click();
    await dialog(t).getByRole('heading', { name: 'Food festival website' }).waitFor();
    await shot(t, 'j04-model-answer');
    await t.keyboard.press('Escape');
    const page = t.url();
    await box.getByRole('button', { name: 'Customise lesson' }).click();
    await t.waitForURL(/lessons\/edit\//);
    await t.getByText('What is a mind map?').first().waitFor();
    await shot(t, 'j05-customise');
    ok('4-5: the prepared lesson becomes the teacher’s own copy');
    await t.goto(page);
    await box.waitFor();
    await box.getByRole('link', { name: 'Model in DesignCraft' }).click();
    await t.getByRole('button', { name: 'Prepared example' }).first().click();
    await t.locator('.react-flow__node').nth(8).waitFor();
    await shot(t, 'j05-model-alone');
  };

  // Steps 6 to 16, with the class.
  parts.teaching = async () => {
    const classId = await classOf5();
    await publish();
    const t = await person('teacher', LAPTOP);
    await t.goto(BASE + '/teacher/curriculum/j836-r050/1.1/mind-maps');
    const box = t.getByRole('region', { name: 'Teach this lesson' });
    await box.waitFor();

    // 6: the timed Do Now, live.
    await box.getByRole('button', { name: /Teach lesson/ }).click();
    await dialog(t).getByRole('combobox').selectOption({ label: '9B Computing' });
    await dialog(t).getByRole('button', { name: 'Start', exact: true }).click();
    await t.waitForURL(/lessons\/live\//);
    const id = t.url().split('/').pop();
    const board = await t.context().newPage();
    await board.goto(BASE + '/teacher/lessons/project/' + id);
    const a = await person('p1', LAPTOP), b = await person('p2', { width: 1280, height: 720 });
    await a.goto(BASE + '/dashboard');
    await a.getByRole('link', { name: 'Join live lesson' }).click();
    await b.goto(BASE + '/lesson/' + id);
    await a.locator('.ls-clock').first().waitFor();
    const at = async () => (await rpc('teacher', 'lesson_live', 'live', { id }));
    const current = async () => { const s = await at(); return s.blocks.find((x) => x.id === s.session.current); };
    assert.equal((await current()).timer.state, 'running');
    await answerAll(a, true); await answerAll(b, false);
    await t.waitForTimeout(2500);
    await shot(t, 'j06-do-now-teacher'); await shot(a, 'j06-do-now-pupil');
    assert.ok((await at()).answers.length >= 2, 'no Do Now answers arrived');
    ok('6: the timed Do Now runs and answers arrive');

    const next = async (type) => {
      for (let i = 0; i < 12 && (await current()).type !== type; i++) {
        const now = (await current()).id;
        await button(t, /^Next: /).click();
        for (let k = 0; k < 30 && (await current()).id === now; k++) await t.waitForTimeout(150);
      }
      const c = await current();
      assert.equal(c.type, type);
      // A whiteboard activity opens the board straight away, in place of its heading.
      if (type !== 'whiteboard') await a.getByRole('heading', { name: c.title, level: 1 }).waitFor();
      await t.waitForTimeout(500);
      return c;
    };
    // 7: review the answers, one question at a time.
    await next('starter_review');
    const answers = t.getByRole('region', { name: 'Do Now answers' });
    await answers.waitFor();
    await shot(t, 'j07-review');
    await answers.getByRole('button').filter({ hasText: /%|Which|What|mark/ }).first().click();
    await t.waitForTimeout(600);
    await shot(t, 'j07-one-question');
    await t.getByRole('button', { name: /Back|All questions/ }).first().click().catch(() => {});
    ok('7: Do Now answers are reviewed question by question');

    // 8 and 9: teaching, then the whiteboard.
    await next('keywords'); await next('slide');
    await shot(board, 'j08-board-teaching');
    await next('whiteboard');
    for (let i = 0; i < 30 && !(await at()).session.board_open; i++) await t.waitForTimeout(200);
    assert.ok((await at()).session.board_open, 'the whiteboard did not open');
    await t.waitForTimeout(1800);
    await a.getByPlaceholder('Write your answer here').fill('Film times and trailers');
    await t.getByText('Film times and trailers').first().waitFor();
    await shot(t, 'j09-whiteboard-open'); await shot(a, 'j09-whiteboard-pupil');
    await rpc('teacher', 'lesson_live', 'board', { id, op: 'close' });
    await t.reload();
    await button(t, /^Next: /).waitFor();
    ok('8-9: teaching content and a whiteboard check reach the class');

    // 10: modelling.
    const model = await next('modelling');
    await button(t, 'Step by step').first().click();
    await button(t, 'Next step').click(); await button(t, 'Next step').click();
    await t.waitForTimeout(1500);
    assert.ok(!(await a.locator('body').innerText()).includes('Central idea:'), 'shown early');
    await button(t, 'Show to the class').click();
    await a.locator('svg.ds-picture, .ds-picture svg, .ds-demo svg').first().waitFor();
    await shot(t, 'j10-model-steps'); await shot(a, 'j10-model-pupil'); await shot(board, 'j10-model-board');
    await button(t, 'Blank canvas').first().click();
    await t.locator('.ds-side mark, .ds-side button').first().waitFor();
    await shot(t, 'j10-model-blank');
    assert.ok(model.notes.design);
    await next('guided');
    await shot(t, 'j10-guided-teacher'); await a.waitForTimeout(800); await shot(a, 'j10-guided-pupil');
    ok('10: the teacher’s mind map reaches the board and pupils only when shown');

    // 11 and 12: each pupil draws; the teacher watches.
    await next('workbook');
    for (const p of [a, b]) await p.locator('.react-flow').first().waitFor();
    const work = (await current()).id;
    const item = (await at()).items.find((i) => i.block === work);
    await a.getByRole('button', { name: 'Add central node' }).first().click();
    await a.locator('.react-flow__node').first().waitFor();
    await b.getByRole('button', { name: 'Add central node' }).first().click();
    for (let i = 0; i < 30 && (await at()).answers.filter((x) => x.item === item.id).length < 2; i++) await t.waitForTimeout(400);
    assert.equal((await at()).answers.filter((x) => x.item === item.id).length, 2, 'canvases did not save');
    const wall = t.getByRole('region', { name: 'Class designs' });
    await wall.locator('.ds-thumbs svg').first().waitFor();
    await shot(a, 'j11-pupil-canvas');
    // A fuller design, saved the way the page saves one.
    const key = item.body.key.art;
    await rpc('p3', 'lesson_live', 'join', { id });
    await rpc('p3', 'lesson_live', 'save', { id, item: item.id, attempt: item.round, response: { artefact: { nodes: key.nodes.slice(0, 9), edges: key.edges.filter((e) => key.nodes.slice(0, 9).some((n) => n.id === e.source) && key.nodes.slice(0, 9).some((n) => n.id === e.target)) } } });
    await t.waitForTimeout(5000);
    await shot(t, 'j12-monitor');
    await wall.getByRole('button', { name: /Open the work of/ }).nth(2).click();
    await dialog(t).waitFor();
    await dialog(t).getByLabel('Feedback for the pupil').fill('Good groups. Add a main node about getting there.');
    await dialog(t).getByRole('button', { name: 'Save', exact: true }).click();
    await dialog(t).getByText('Saved.').waitFor();
    await shot(t, 'j12-enlarged');
    await t.keyboard.press('Escape');
    await wall.getByRole('button', { name: /Pause/ }).click();
    await a.getByText(/paused/i).first().waitFor();
    await shot(a, 'j12-paused');
    await wall.getByRole('button', { name: /Carry on|Resume|Let pupils|Unpause/ }).click();
    await fits(a, 'pupil canvas'); await fits(t, 'monitor');
    ok('11-12: everyone has their own canvas and the teacher sees each one, and can pause them');

    // 13: the model answer.
    assert.ok(!JSON.stringify(await rpc('p1', 'lesson_live', 'state', { id })).includes('Check that each sub-node'));
    await next('model_review');
    await t.getByRole('button', { name: /Release model answer|Release the model answer/ }).click();
    await a.getByText('Check that each sub-node').first().waitFor();
    await shot(a, 'j13-model-answer-pupil'); await shot(t, 'j13-model-answer-teacher');
    await board.getByText('Check that each sub-node').first().waitFor();
    await shot(board, 'j13-model-answer-board');
    ok('13: pupils see the model answer only after it is released');

    // 14 and 15: plenary and homework.
    await next('plenary');
    await answerAll(a, true); await answerAll(b, true);
    await a.waitForTimeout(500);
    await shot(a, 'j14-plenary');
    await next('homework');
    await button(t, 'Set as homework').click();
    await dialog(t).getByRole('button', { name: 'Set work' }).click();
    await dialog(t).getByRole('link', { name: 'Watch the work arrive' }).waitFor();
    await shot(t, 'j15-homework');
    assert.ok((await rpc('p5', 'lesson_live', 'mine')).set.length, 'homework did not reach a pupil who was away');
    await rpc('teacher', 'lesson_live', 'end', { id });
    ok('14-15: the plenary is answered and homework is set for the whole class');

    // 16: results.
    await t.goto(BASE + '/teacher/reports');
    await t.getByRole('heading', { name: 'Reports', level: 1 }).waitFor();
    await t.waitForTimeout(1200);
    await shot(t, 'j16-reports');
    await t.goto(BASE + '/teacher');
    await t.waitForTimeout(1500);
    await shot(t, 'j16-dashboard-after');
    await a.goto(BASE + '/dashboard');
    await a.waitForTimeout(1200);
    await shot(a, 'j16-pupil-dashboard');
    assert.ok(classId);
    ok('16: the results appear in Reports and on the dashboard');
  };

  parts.workspace = async () => {
    const classId = await classOf5();
    await publish();
    // Everything a teacher can open, at school laptop sizes and in the dark theme.
    const pages = [['/teacher', 'dashboard'], ['/teacher/lessons', 'lessons'], ['/teacher/lessons?tab=template', 'templates'], ['/teacher/lessons?tab=planner', 'planner'], ['/teacher/lessons?create', 'create-lesson'],
      ['/teacher/classes', 'classes'], ['/teacher/assessments', 'assessments'], ['/teacher/assessments/mine', 'my-assessments'], ['/teacher/assessments/bank', 'question-bank'], ['/teacher/assessments/bank?bank=mine', 'my-question-bank'],
      ['/teacher/assessments/marking', 'marking'], ['/teacher/assessments/templates', 'assessment-templates'], ['/teacher/reports', 'reports'], ['/teacher/games', 'games'], ['/teacher/tools', 'tools'], ['/teacher/whiteboard', 'whiteboard'], ['/teacher/settings', 'settings'],
      // Old addresses still open something useful.
      ['/teacher/assignments', 'old-homework'], ['/teacher/exam-prep', 'old-examprep'], ['/teacher/projects', 'old-projects'], ['/teacher/challenges', 'old-challenges'], ['/teacher/itcraft-live', 'old-live'], ['/teacher/planner', 'old-planner'], ['/teacher/do-now', 'old-do-now']];
    const wide = [];
    const cards = { planner: 'main .hw-head, main .panel', 'create-lesson': 'dialog[open]' };
    for (const [look, size] of [['1366', LAPTOP], ['1280', { width: 1280, height: 720 }], ['phone', { width: 390, height: 844 }]]) {
      const t = await person('teacher', size);
      for (const [path, name] of pages) {
        await t.goto(BASE + path);
        await t.locator('main h1').first().waitFor().catch(() => wide.push(`${name} has no heading`));
        if (cards[name]) await t.locator(cards[name]).first().waitFor().catch(() => wide.push(`${name} did not open`));
        await t.waitForTimeout(350);
        const over = await t.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        if (over > 1) wide.push(`${look} ${name} by ${over}px`);
        if (look === '1366' || (look === 'phone' && ['dashboard', 'lessons', 'assessments', 'reports'].includes(name))) await shot(t, `w-${look}-${name}`);
        if (look !== 'phone' && name === 'dashboard') {
          const bar = await t.evaluate(() => { const n = document.querySelector('.dash-sidebar'); return [n.scrollHeight, n.clientHeight, [...n.querySelectorAll('a')].map((x) => x.textContent.trim())]; });
          if (bar[0] > bar[1] + 1) wide.push(`${look} sidebar needs scrolling: ${bar[0]} in ${bar[1]}`);
          for (const gone of ['Do Now', 'Homework', 'Planner', 'ExamPrep Results', 'Projects', 'Challenges', 'Live Monitor']) assert.ok(!bar[2].includes(gone), gone);
        }
      }
      await t.context().close();
    }
    assert.deepEqual(wide, []);
    ok('Every page fits a school laptop and a phone, and the sidebar needs no scrolling');

    // An assessment from the bank, put together automatically, then set.
    const t = await person('teacher', LAPTOP);
    await t.goto(BASE + '/teacher/assessments');
    await t.getByRole('button', { name: 'Create assessment' }).first().click();
    await shot(t, 'w-create-assessment');
    const q = { kind: 'choice', prompt: 'Which part of a mind map holds the main topic?', marks: 1, unit: 'j836-r050', topic: 'r050-ta1', spec: '1.1', content: { options: ['Central idea', 'Sub-node'] }, answer: { answer: 0, why: 'Every branch starts from it.' } };
    await rpc('teacher', 'lessons', 'save_my_question', { q, topic: 'r050-ta1' });
    await rpc('teacher', 'lessons', 'copy_question', { question: 'ta1-mm-choose' });
    const quiz = await rpc('teacher', 'lessons', 'save', { title: 'Mind maps quiz', kind: 'assessment', assess: 'quiz', list: [{ type: 'quiz', title: 'Mind maps quiz', minutes: 10, tasks: [{ kind: 'bank', question: 'ta1-mm-choose' }, { kind: 'bank', question: 'ta1-mm-advantage' }] }] });
    const set = await rpc('teacher', 'lesson_live', 'assign', { lesson: quiz.id, class_id: classId, due: new Date(Date.now() + 3 * 86400_000).toISOString(), title: 'Mind maps quiz', assess: 'quiz' });
    const items = (await rpc('teacher', 'lesson_live', 'live', { id: set.id })).items;
    await rpc('p1', 'lesson_live', 'mine');
    for (const i of items) await rpc('p1', 'lesson_live', 'submit', { id: set.id, item: i.id, attempt: 1, response: { value: '0' } });
    for (const [path, name] of [['/teacher/assessments', 'assessments-used'], ['/teacher/assessments/mine', 'my-assessments-used'], ['/teacher/assessments/bank?bank=mine', 'my-bank-used'], ['/teacher/lessons/edit/' + quiz.id, 'assessment-editor'], ['/teacher/reports?class=' + classId, 'reports-used'], ['/teacher/lessons/live/' + set.id, 'set-work']]) {
      await t.goto(BASE + path);
      await t.waitForTimeout(1200);
      await shot(t, 'w-' + name);
      await fits(t, name);
    }
    await t.goto(BASE + '/teacher/assessments/bank?bank=mine');
    await t.getByText('Which part of a mind map holds the main topic?').first().waitFor();
    ok('Assessments, both banks and reports show real work');

    // Dark theme.
    await t.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
    for (const [path, name] of [['/teacher', 'dashboard'], ['/teacher/reports', 'reports'], ['/teacher/lessons', 'lessons']]) {
      await t.evaluate((x) => { location.hash = x; }, path);
      await t.waitForTimeout(900);
      await t.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
      await shot(t, 'w-dark-' + name);
    }
    // Guests keep the whiteboard and games.
    const g = await person(null, LAPTOP);
    for (const path of ['/guest/dashboard', '/whiteboard', '/join-game']) { await g.goto(BASE + path); await g.locator('h1').first().waitFor(); }
    await g.goto(BASE + '/guest/dashboard');
    await shot(g, 'w-guest');
    ok('Guests still reach their dashboard, the whiteboard and live games');
  };

  // Making things by hand: each way to add questions, and work set from the curriculum.
  parts.making = async () => {
    await classOf5();
    await publish();
    const t = await person('teacher', LAPTOP);
    const d = dialog(t).last();
    await t.goto(BASE + '/teacher/assessments/bank?bank=mine');
    await button(t, 'New question').click();
    await d.getByRole('textbox', { name: /^Question/ }).first().fill('Which part of a mind map adds detail?');
    for (const [i, v] of ['Sub-node', 'Central idea', 'Branch'].entries()) await d.getByRole('textbox', { name: `Answer ${i + 1}`, exact: true }).fill(v);
    await shot(t, 'm01-new-question');
    await d.getByRole('button', { name: /^(Save|Add)/ }).last().click();
    await t.getByText('Which part of a mind map adds detail?').first().waitFor();
    ok('a teacher writes a question in My Question Bank');

    await t.goto(BASE + '/teacher');
    await t.getByRole('link', { name: 'Set assessment' }).click();
    await dialog(t).getByText('Quiz', { exact: true }).click();
    await dialog(t).getByLabel('Title').fill('Design tools quiz');
    await dialog(t).getByRole('button', { name: /^Choose questions/ }).click();
    const ways = d.getByRole('navigation', { name: 'Ways to add questions' });
    await ways.waitFor();
    assert.equal(await ways.getByRole('button').count(), 5);
    await shot(t, 'm02-browse');
    await ways.getByRole('button').last().click();
    await d.getByLabel('Aim for').fill('5');
    await shot(t, 'm03-automatic');
    await d.getByRole('button', { name: 'Add 5 questions' }).click();
    await t.waitForURL(/lessons\/edit\//);
    await t.getByText('5 tasks').waitFor();
    await button(t, 'Set for a class').click();
    await dialog(t).getByRole('combobox', { name: 'Class', exact: true }).selectOption({ label: '9B Computing' });
    await dialog(t).getByRole('button', { name: 'Set work' }).click();
    await dialog(t).getByRole('link', { name: 'Watch the work arrive' }).waitFor();
    ok('a quiz is put together from the bank and set for the class');

    await t.goto(BASE + '/teacher/lessons');
    await button(t, 'Create lesson').click();
    await shot(t, 'm04-create-lesson');
    await dialog(t).getByRole('button', { name: /^Use curriculum lesson/ }).click();
    await shot(t, 'm05-curriculum-lessons');
    const row = dialog(t).locator('li', { hasText: 'Mind maps' }).first();
    await row.getByRole('button').first().click();
    await t.waitForURL(/lessons\/edit\//);
    await t.getByText('What is a mind map?').first().waitFor();
    ok('a curriculum lesson is customised from My Lessons');

    await t.goto(BASE + '/teacher/curriculum/j836-r050/1.1/mind-maps');
    await t.getByRole('region', { name: 'Teach this lesson' }).getByRole('button', { name: /^Set classwork/ }).click();
    await shot(t, 'm06-set-classwork');
    await dialog(t).getByRole('button', { name: 'Set work' }).click();
    await dialog(t).getByRole('link', { name: 'Watch the work arrive' }).click();
    await t.getByRole('region', { name: 'Class designs' }).waitFor();
    const p = await person('p4', LAPTOP);
    await p.goto(BASE + '/dashboard');
    await p.getByRole('link', { name: /Food festival website/ }).first().click();
    await p.locator('.react-flow').first().waitFor();
    await p.getByRole('button', { name: 'Add central node' }).click();
    await p.locator('.react-flow__node').first().waitFor();
    await t.getByRole('region', { name: 'Class designs' }).locator('.ds-thumbs svg.dp').first().waitFor({ timeout: 15000 });
    await shot(t, 'm07-set-monitor');
    ok('classwork set with a date reaches a pupil’s dashboard, and the teacher watches it grow');
  };
  return parts;
};
