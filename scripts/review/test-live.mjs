import assert from 'node:assert/strict';
import { database, signUp, signUpTeacher, as } from './db.mjs';
const db = await database();
const teacher = await signUpTeacher(db, 't@example.test');
const other = await signUpTeacher(db, 'o@example.test');
const learner = await signUp(db, 'l@example.test', {});
const call = (action, payload = {}) =>
  db.query('select public.itcraft_live($1, $2) v', [action, JSON.stringify(payload)]).then((r) => r.rows[0].v);
const fails = (promise, pattern) => assert.rejects(promise, pattern);

// Content: drafts are not usable until reviewed.
await as(db, teacher, async () => {
  const catalog = await call('catalog');
  assert.equal(catalog.qualifications.find((q) => q.id === 'ocr-j277').published, 0);
  assert(catalog.topics.some((t) => t.code === '1.3.1'));
  await fails(call('create_game', { topic_ids: ['j277-1.3.1'], count: 5 }), /No published questions/);
  const drafts = await call('questions', { topic_ids: ['j277-1.3.1'] });
  assert.equal(drafts.length, 0, 'platform drafts are hidden from ordinary teachers');
});
// A content admin reviews platform questions.
await db.query('insert into itcraft_live.content_admins values ($1)', [other]);
let platform;
await as(db, other, async () => {
  platform = await call('questions', { topic_ids: ['j277-1.3.1'] });
  assert.equal(platform.length, 9);
  for (const q of platform.slice(0, 6)) await call('publish_question', { id: q.id });
});
await as(db, teacher, async () => {
  const visible = await call('questions', { topic_ids: ['j277-1.3.1'] });
  assert.equal(visible.length, 6);
  await fails(call('publish_question', { id: platform[7].id }), /Question not found|content reviewer/);
  // Own question: draft, then publish.
  const mine = await call('save_question', {
    topic_id: 'j277-2.4', kind: 'multiple_choice', difficulty: 'foundation',
    text: 'What does NOT 0 give?', options: ['1', '0'], correct: 0, explanation: 'NOT reverses the input.',
  });
  assert.equal(mine.published, false);
  await call('publish_question', { id: mine.id });
  await fails(call('save_question', { topic_id: 'nope', text: 'x', options: ['a'], correct: 0 }), /valid topic/);
  const imported = await call('import_questions', { rows: [
    { topic_id: 'j277-2.4', kind: 'true_false', text: 'AND outputs 1 when both inputs are 1.', correct: 0 },
    { topic_id: 'j277-2.4', kind: 'multiple_choice', text: 'Broken row', options: ['a', 'b'], correct: 5 },
  ] });
  assert.equal(imported.imported, 1);
  assert.equal(imported.errors[0].row, 2);
  await fails(call('create_game', { topic_ids: ['j277-1.3.1'], count: 10 }), /Only 6 published/);
});
await as(db, learner, async () => {
  await fails(call('create_game', { topic_ids: ['j277-1.3.1'], count: 5 }), /Teacher access/);
  await fails(call('questions'), /Teacher access/);
});

// Hosting and playing.
let game;
await as(db, teacher, async () => {
  game = await call('create_game', { title: 'Networks', topic_ids: ['j277-1.3.1'], count: 5, time_limit: 20, scoring: 'accuracy' });
  assert.match(game.pin, /^\d{6}$/);
});
let ada, bo;
await as(db, null, async () => {
  assert.match((await call('join', { pin: '000000', nickname: 'Ada' })).join_error, /not found/);
  ada = await call('join', { pin: game.pin, nickname: 'Ada' });
  bo = await call('join', { pin: game.pin, nickname: 'Bo Star' });
  await fails(call('join', { pin: game.pin, nickname: 'ada' }), /already taken/);
  await fails(call('join', { pin: game.pin, nickname: '<script>' }), /fictional nickname/);
  const s = await call('player_state', { token: ada.token });
  assert.equal(s.state, 'lobby');
  await fails(call('player_state', { token: 'forged' }), /ended|removed/);
  await fails(call('host_state', { game_id: game.id }), /Teacher access/);
});
await as(db, other, async () => fails(call('host_state', { game_id: game.id }), /Game not found/));
let host;
await as(db, teacher, async () => {
  host = await call('host_state', { game_id: game.id });
  assert.equal(host.players.length, 2);
  host = await call('next', { game_id: game.id });
  assert.equal(host.state, 'question_open');
  assert.equal(typeof host.question.correct, 'number');
});
const correct = host.question.correct;
await as(db, null, async () => {
  const s = await call('player_state', { token: ada.token });
  assert.equal(s.question.correct, undefined, 'answer hidden while open');
  assert.equal(s.question.explanation, undefined);
  await call('answer', { token: ada.token, position: 0, choice: correct });
  await fails(call('answer', { token: ada.token, position: 0, choice: correct }), /already answered/);
  await call('answer', { token: bo.token, position: 0, choice: (correct + 1) % s.question.options.length });
  await fails(call('answer', { token: bo.token, position: 1, choice: 0 }), /closed/);
});
await as(db, teacher, async () => {
  host = await call('host_state', { game_id: game.id });
  assert.equal(host.answers, 2);
  host = await call('reveal', { game_id: game.id });
  assert.equal(host.state, 'answer_revealed');
});
await as(db, null, async () => {
  await fails(call('answer', { token: ada.token, position: 0, choice: 0 }), /closed/);
  const s = await call('player_state', { token: ada.token });
  assert.equal(s.question.correct, correct);
  assert.equal(s.answer.correct, true);
  assert.equal(s.answer.points, 100);
  assert.equal(s.score, 100);
  assert.equal(s.leaderboard, null, 'student leaderboard hidden until the teacher shares it');
  const b = await call('player_state', { token: bo.token });
  assert.equal(b.answer.correct, false);
  assert.equal(b.score, 0);
});
// Server-side deadline: an expired question rejects answers.
await as(db, teacher, async () => {
  host = await call('next', { game_id: game.id });
  await call('remove_player', { game_id: game.id, participant_id: bo.participant_id });
});
await db.query("update itcraft_live.games set question_deadline = now() - interval '5 seconds' where id = $1", [game.id]);
await as(db, null, async () => {
  await fails(call('answer', { token: ada.token, position: 1, choice: 0 }), /closed|Time is up/);
  await fails(call('player_state', { token: bo.token }), /removed/);
});
await as(db, teacher, async () => {
  host = await call('host_state', { game_id: game.id });
  assert.equal(host.state, 'question_closed', 'deadline closes the question');
  assert.equal(host.players.length, 1);
  await call('end', { game_id: game.id });
  const report = await call('report', { game_id: game.id });
  assert.equal(report.participants, 1);
  assert.equal(report.questions[0].attempted, 1);
  assert.equal(report.questions[0].correct_count, 1);
  const games = await call('games');
  assert.equal(games[0].state, 'completed');
});
await as(db, null, async () => assert.match((await call('join', { pin: game.pin, nickname: 'Late' })).join_error, /not found|ended/));
// Direct table access is refused for client roles.
await as(db, learner, async () => fails(db.query('select * from itcraft_live.questions'), /permission denied/));
await as(db, null, async () => fails(db.query('select * from itcraft_live.participants'), /permission denied/));
// Teachers can review platform drafts and adopt a published copy into their own bank.
const third = await signUpTeacher(db, 'r@example.test');
await as(db, third, async () => {
  const drafts = await call('questions', { topic_ids: ['j277-1.3.1'], include_drafts: true });
  const draft = drafts.find((q) => !q.published);
  assert(draft && draft.platform);
  await fails(call('publish_question', { id: draft.id }), /content reviewer/);
  const copy = await call('adopt_question', { id: draft.id });
  assert.equal(copy.published, true);
  assert.equal(copy.mine, true);
  await fails(call('adopt_question', { id: draft.id }), /already in your bank/);
});
await as(db, learner, async () => {
  await fails(call('questions', { include_drafts: true }), /Teacher access/);
});
console.log('ITCraft Live: content review, hosting, joining, hidden answers, server scoring, deadlines, isolation passed');

// Characters: chosen while waiting, visible to the teacher, fixed once started.
{
  const look = { c: 3, h: 4, a: 2, f: 1, m: 5 };
  let g2, cy, di;
  await as(db, teacher, async () => {
    g2 = await call('create_game', { title: 'Characters', topic_ids: ['j277-1.3.1'], count: 5, time_limit: 20 });
  });
  await as(db, null, async () => {
    cy = await call('join', { pin: g2.pin, nickname: 'Cy', look });
    di = await call('join', { pin: g2.pin, nickname: 'Di', look: { c: '<b>' } });
    assert.deepEqual((await call('player_state', { token: cy.token })).look, look);
    assert.equal((await call('player_state', { token: di.token })).look, null, 'a bad look is dropped, not stored');
    await call('set_look', { token: di.token, look: { ...look, c: 9, extra: 'x' } });
    assert.deepEqual((await call('player_state', { token: di.token })).look, { ...look, c: 9 });
    for (const bad of [null, {}, { ...look, c: 64 }, { ...look, c: -1 }, { ...look, c: 1.5 }, { ...look, c: '1' }])
      await fails(call('set_look', { token: di.token, look: bad }), /from the list/);
    await fails(call('set_look', { token: 'forged', look }), /ended|removed/);
  });
  let right;
  await as(db, teacher, async () => {
    const h = await call('host_state', { game_id: g2.id });
    assert.deepEqual(h.leaderboard.map((x) => x.look.c).sort(), [3, 9]);
    right = (await call('next', { game_id: g2.id })).question.correct;
  });
  await as(db, null, async () => {
    await fails(call('set_look', { token: cy.token, look }), /game has started/);
    await call('answer', { token: cy.token, position: 0, choice: right });
    const s = await call('player_state', { token: cy.token });
    assert.deepEqual([s.score, s.correct], [0, 0], 'the score does not give the answer away');
  });
  await as(db, teacher, async () => call('reveal', { game_id: g2.id }));
  await as(db, null, async () => {
    const s = await call('player_state', { token: cy.token });
    assert.deepEqual([s.score, s.correct], [100, 1]);
  });
}
console.log('Characters and held scores passed');
