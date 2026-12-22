// Digital Whiteboard server rules on PGlite: run with
//   node scripts/review/test-whiteboard.mjs
import assert from 'node:assert/strict';
import { database, signUp, signUpTeacher, as } from './db.mjs';
const db = await database();
const teacher = await signUpTeacher(db, 't@example.test');
const other = await signUpTeacher(db, 'o@example.test');
const learner = await signUp(db, 'l@example.test', {});
const call = (action, payload = {}) =>
  db
    .query('select public.whiteboard($1, $2) v', [
      action,
      JSON.stringify(payload),
    ])
    .then((r) => r.rows[0].v);
const fails = (promise, pattern) => assert.rejects(promise, pattern);
const T = (fn) => as(db, teacher, fn);
const P = (fn) => as(db, null, fn);

// Signed-out visitors cannot host; tables are not reachable directly.
// (Confirmed learners and anonymous guests may host capped sessions: see
// test-security.mjs.)
await P(() => fails(call('create_session', {}), /guest session or sign in/));
await P(() =>
  fails(db.query('select * from whiteboard.sessions'), /permission denied/),
);
await P(() =>
  fails(db.query('select * from whiteboard.answer_keys'), /permission denied/),
);
await P(() =>
  fails(db.query('select whiteboard.purge()'), /permission denied/),
);

const created = await T(() =>
  call('create_session', {
    title: 'Year 11 Computer Science',
    topic: 'Network protocols',
    visibility: 'submitted',
  }),
);
assert.match(created.code, /^\d{6}$/);
const id = created.id;
await as(db, other, () => fails(call('teacher_state', { id }), /not found/));

// Joining.
await P(async () =>
  assert.match((await call('join', { code: '000000', name: 'Ada' })).join_error, /Check the code/),
);
const ada = await P(() => call('join', { code: created.code, name: 'Ada' }));
const bo = await P(() => call('join', { code: created.code, name: 'Bo' }));
await P(() =>
  fails(
    call('join', { code: created.code, name: 'ada' }),
    /already uses that name/,
  ),
);
await P(() =>
  fails(call('join', { code: created.code, name: 'x' }), /2 to 24/),
);
assert.equal(ada.status, 'active');
assert.ok(ada.token.length >= 32);

// Quick Whiteboard: a blank board is open immediately.
let st = await P(() => call('pupil_state', { token: ada.token }));
assert.equal(st.round.question, null);
const quick = st.round.id;
await P(() =>
  call('save', { token: ada.token, round_id: quick, content: 'draft words' }),
);
let ts = await T(() => call('teacher_state', { id }));
let a = ts.round.responses.find(
  (r) => r.participant_id === ts.participants.find((p) => p.name === 'Ada').id,
);
assert.equal(a.content, null, 'drafts are not shown outside Live Writing');
assert.equal(a.writing, true);
await P(() =>
  call('submit', { token: ada.token, round_id: quick, content: 'final words' }),
);
// A repeated click is accepted once.
await P(() =>
  call('submit', { token: ada.token, round_id: quick, content: 'final words' }),
);
await P(() =>
  fails(
    call('submit', { token: ada.token, round_id: quick, content: 'changed' }),
    /already been submitted/,
  ),
);
ts = await T(() => call('teacher_state', { id }));
a = ts.round.responses.find((r) => r.status === 'submitted');
assert.equal(a.content, 'final words');
assert.equal(ts.round.responses.length, 1);

// Draft questions stay private; answer keys stay private until reveal.
const q1 = await T(() =>
  call('save_question', {
    id,
    text: 'Which TCP/IP layer handles IP addressing?',
    model_answer: 'Network (Internet) layer',
    explanation: 'It routes packets.',
  }),
);
st = await P(() => call('pupil_state', { token: bo.token }));
assert.equal(
  st.round.id,
  quick,
  'a saved draft does not change the pupil board',
);
assert.ok(!JSON.stringify(st).includes('TCP/IP'));
await T(() => call('publish', { id, question_id: q1.question_id }));
st = await P(() => call('pupil_state', { token: bo.token }));
assert.equal(
  st.round.question.text,
  'Which TCP/IP layer handles IP addressing?',
);
assert.equal(st.round.answer, null);
assert.ok(!JSON.stringify(st).includes('Internet layer'));
// The old round is closed: stale submissions are refused.
await P(() =>
  fails(
    call('submit', { token: bo.token, round_id: quick, content: 'late' }),
    /moved on/,
  ),
);
const r1 = st.round.id;
await P(() =>
  call('submit', { token: bo.token, round_id: r1, content: 'Transport layer' }),
);
// Pupils never see each other's answers.
st = await P(() => call('pupil_state', { token: ada.token }));
assert.ok(!JSON.stringify(st).includes('Transport layer'));

// Lock: no edits; unlock: edits allowed again.
await T(() => call('lock', { id }));
await P(() =>
  fails(
    call('save', { token: ada.token, round_id: r1, content: 'x' }),
    /locked/,
  ),
);
await T(() => call('unlock', { id }));
await P(() =>
  call('save', { token: ada.token, round_id: r1, content: 'Network' }),
);

// Feedback is private to its pupil; revision keeps the original.
ts = await T(() => call('teacher_state', { id }));
const boId = ts.participants.find((p) => p.name === 'Bo').id;
const boResp = ts.round.responses.find((r) => r.participant_id === boId);
await T(() =>
  call('feedback', {
    response_id: boResp.id,
    comment: 'Think about where IP addresses are used.',
    assessment: 'incorrect',
  }),
);
await T(() =>
  call('request_revision', {
    response_id: boResp.id,
    note: 'Which layer routes packets?',
  }),
);
st = await P(() => call('pupil_state', { token: bo.token }));
assert.equal(st.round.response.attempt, 2);
assert.equal(st.round.response.original, 'Transport layer');
assert.equal(
  st.round.feedback[0].comment,
  'Think about where IP addresses are used.',
);
assert.ok(
  !JSON.stringify(st).includes('incorrect'),
  'assessment labels stay with the teacher',
);
const adaSt = await P(() => call('pupil_state', { token: ada.token }));
assert.ok(
  !JSON.stringify(adaSt).includes('Think about'),
  'other pupils never get feedback',
);
await P(() =>
  call('submit', { token: bo.token, round_id: r1, content: 'Network layer' }),
);
ts = await T(() => call('teacher_state', { id }));
assert.deepEqual(
  ts.round.responses
    .filter((r) => r.participant_id === boId)
    .map((r) => r.content),
  ['Transport layer', 'Network layer'],
);

// Teacher-controlled reveal.
await T(() => call('reveal', { id }));
st = await P(() => call('pupil_state', { token: bo.token }));
assert.equal(st.round.answer.model_answer, 'Network (Internet) layer');
assert.equal(st.round.answer.explanation, 'It routes packets.');

// Individual follow-up reaches only its recipient.
const adaId = ts.participants.find((p) => p.name === 'Ada').id;
const fu = await T(() =>
  call('followup', {
    id,
    participant_ids: [adaId],
    text: 'Which address does a router inspect?',
  }),
);
st = await P(() => call('pupil_state', { token: ada.token }));
assert.equal(st.followups.length, 1);
assert.equal(
  st.followups[0].question.text,
  'Which address does a router inspect?',
);
st = await P(() => call('pupil_state', { token: bo.token }));
assert.equal(st.followups.length, 0);
await P(() =>
  fails(
    call('submit', { token: bo.token, round_id: fu.round_id, content: 'IP' }),
    /moved on/,
  ),
);
await P(() =>
  call('submit', {
    token: ada.token,
    round_id: fu.round_id,
    content: 'The destination IP address',
  }),
);

// Clear boards: a new round, history kept.
await T(() => call('clear', { id }));
st = await P(() => call('pupil_state', { token: bo.token }));
assert.notEqual(st.round.id, r1);
assert.equal(st.round.response, null);
assert.equal(
  st.round.question.text,
  'Which TCP/IP layer handles IP addressing?',
);
assert.equal(st.round.answer, null, 'a new round starts unrevealed');

// Show Me: hidden until shown, even to the teacher's grid.
await T(() => call('update_session', { id, visibility: 'show_me' }));
await T(() => call('quick', { id }));
st = await P(() => call('pupil_state', { token: ada.token }));
await P(() =>
  call('submit', {
    token: ada.token,
    round_id: st.round.id,
    content: 'secret',
  }),
);
ts = await T(() => call('teacher_state', { id }));
assert.equal(ts.round.responses_visible, false);
assert.equal(ts.round.responses[0].content, null);
assert.equal(ts.round.responses[0].status, 'submitted');
await T(() => call('show', { id }));
ts = await T(() => call('teacher_state', { id }));
assert.equal(ts.round.responses[0].content, 'secret');

// Live Writing shows drafts.
await T(() => call('update_session', { id, visibility: 'live' }));
await T(() => call('quick', { id }));
st = await P(() => call('pupil_state', { token: bo.token }));
await P(() =>
  call('save', { token: bo.token, round_id: st.round.id, content: 'typing…' }),
);
ts = await T(() => call('teacher_state', { id }));
assert.equal(ts.round.responses[0].content, 'typing…');

// Individual reveal policy.
await T(() => call('update_session', { id, reveal_policy: 'individual' }));
const q2 = await T(() =>
  call('save_question', {
    id,
    text: 'What does SMTP stand for?',
    model_answer: 'Simple Mail Transfer Protocol',
    publish: true,
  }),
);
assert.ok(q2.question_id);
st = await P(() => call('pupil_state', { token: ada.token }));
assert.equal(st.round.answer, null);
await P(() =>
  call('submit', {
    token: ada.token,
    round_id: st.round.id,
    content: 'Simple mail transfer protocol',
  }),
);
st = await P(() => call('pupil_state', { token: ada.token }));
assert.equal(st.round.answer.model_answer, 'Simple Mail Transfer Protocol');
st = await P(() => call('pupil_state', { token: bo.token }));
assert.equal(st.round.answer, null, 'only the pupil who submitted gets it');

// Reveal after all submit.
await T(() => call('update_session', { id, reveal_policy: 'all_submitted' }));
await T(() => call('clear', { id }));
st = await P(() => call('pupil_state', { token: ada.token }));
await P(() =>
  call('submit', { token: ada.token, round_id: st.round.id, content: 'a' }),
);
st = await P(() => call('pupil_state', { token: ada.token }));
assert.equal(st.round.answer, null);
await P(() =>
  call('submit', { token: bo.token, round_id: st.round.id, content: 'b' }),
);
st = await P(() => call('pupil_state', { token: ada.token }));
assert.equal(st.round.answer.model_answer, 'Simple Mail Transfer Protocol');

// Approval, rename, remove, lock.
await T(() => call('update_session', { id, approval_required: true }));
const cy = await P(() => call('join', { code: created.code, name: 'Cy' }));
assert.equal(cy.status, 'pending');
st = await P(() => call('pupil_state', { token: cy.token }));
assert.equal(st.round, null);
await P(() =>
  fails(
    call('save', { token: cy.token, round_id: ts.round.id, content: 'x' }),
    /Wait for your teacher/,
  ),
);
ts = await T(() => call('teacher_state', { id }));
const cyId = ts.participants.find((p) => p.name === 'Cy').id;
await T(() => call('participant', { id, participant_id: cyId, op: 'approve' }));
await T(() =>
  call('participant', { id, participant_id: cyId, op: 'rename', name: 'Cy R' }),
);
st = await P(() => call('pupil_state', { token: cy.token }));
assert.equal(st.membership, 'active');
assert.equal(st.name, 'Cy R');
await T(() => call('participant', { id, participant_id: cyId, op: 'remove' }));
await P(() =>
  fails(
    call('pupil_state', { token: cy.token }),
    /no longer in this whiteboard/,
  ),
);
await T(() => call('update_session', { id, join_locked: true }));
await P(() =>
  fails(call('join', { code: created.code, name: 'Dee' }), /locked/),
);
await as(db, other, () => fails(call('lock', { id }), /not found/));

// Projection: anonymous by default.
ts = await T(() => call('teacher_state', { id }));
await T(() =>
  call('project', { id, response_ids: ts.round.responses.map((r) => r.id) }),
);
const proj = await T(() => call('projection', { id }));
assert.deepEqual(
  proj.responses.map((r) => r.label),
  ['Response A', 'Response B'],
);
assert.ok(!JSON.stringify(proj).match(/Ada|"Bo"/));

// Report keeps every round, original and revised answers.
const rep = await T(() => call('report', { id }));
assert.ok(rep.rounds.length >= 6);
assert.ok(JSON.stringify(rep).includes('Transport layer'));

// End: pupils lose access to boards; the code stops working.
await T(() => call('end', { id }));
await P(() =>
  call('join', { code: created.code, name: 'Eve' }).then((v) => assert.match(v.join_error, /Check the code/)),
);
st = await P(() => call('pupil_state', { token: ada.token }));
assert.equal(st.status, 'ended');
assert.equal(st.round, null);
await P(() =>
  fails(
    call('submit', {
      token: ada.token,
      round_id: rep.rounds.at(-1).id,
      content: 'x',
    }),
    /ended/,
  ),
);

// Expired sessions refuse joins.
const s2 = await T(() => call('create_session', {}));
await db.query(
  "update whiteboard.sessions set expires_at = now() - interval '1 minute' where id = $1",
  [s2.id],
);
await P(async () => assert.match((await call('join', { code: s2.code, name: 'Late' })).join_error, /ended/));

// A signed-in pupil rejoining keeps the same board.
const s3 = await T(() => call('create_session', {}));
const j1 = await as(db, learner, () =>
  call('join', { code: s3.code, name: 'Lee' }),
);
const j2 = await as(db, learner, () =>
  call('join', { code: s3.code, name: 'Lee' }),
);
assert.notEqual(j1.token, j2.token);
await P(() => fails(call('pupil_state', { token: j1.token }), /no longer/));
assert.equal(
  (await P(() => call('pupil_state', { token: j2.token }))).name,
  'Lee',
);

// Live view is the default for new sessions.
assert.equal(
  (await T(() => call('teacher_state', { id: s3.id }))).session.visibility,
  'live',
);

// Multiple choice: options public, keys and per-option feedback private until reveal.
const s4 = await T(() => call('create_session', { reveal_policy: 'teacher' }));
const mA = await P(() => call('join', { code: s4.code, name: 'Mo' }));
const mB = await P(() => call('join', { code: s4.code, name: 'Nia' }));
await T(() =>
  fails(
    call('save_question', {
      id: s4.id,
      text: 'Q',
      type: 'multiple_choice',
      options: [{ text: 'only one' }],
    }),
    /2 to 6/,
  ),
);
await T(() =>
  call('save_question', {
    id: s4.id,
    publish: true,
    type: 'multiple_choice',
    text: 'What does DNS do?',
    model_answer: 'Resolves domain names to IP addresses',
    options: [
      {
        text: 'Assigns IP addresses',
        feedback: 'That is DHCP. DNS looks up addresses.',
      },
      {
        text: 'Resolves domain names to IP addresses',
        correct: true,
        feedback: 'Correct.',
      },
      { text: 'Encrypts traffic', feedback: 'Encryption is TLS, not DNS.' },
    ],
  }),
);
let ms = await P(() => call('pupil_state', { token: mA.token }));
assert.deepEqual(ms.round.question.options, [
  'Assigns IP addresses',
  'Resolves domain names to IP addresses',
  'Encrypts traffic',
]);
assert.ok(
  !JSON.stringify(ms).match(/DHCP|correct_options|"correct"/),
  'keys hidden before reveal',
);
await P(() =>
  fails(
    call('submit', { token: mA.token, round_id: ms.round.id }),
    /Choose one/,
  ),
);
await P(() =>
  fails(
    call('submit', { token: mA.token, round_id: ms.round.id, choice: 9 }),
    /Choose one/,
  ),
);
await P(() =>
  call('save', { token: mA.token, round_id: ms.round.id, choice: 2 }),
);
await P(() =>
  call('submit', { token: mA.token, round_id: ms.round.id, choice: 0 }),
);
await P(() =>
  call('submit', { token: mB.token, round_id: ms.round.id, choice: 1 }),
);
let mt = await T(() => call('teacher_state', { id: s4.id }));
const byChoice = Object.fromEntries(
  mt.round.responses.map((r) => [r.choice, r]),
);
assert.equal(byChoice[0].auto_correct, false);
assert.equal(byChoice[0].content, 'Assigns IP addresses');
assert.equal(byChoice[1].auto_correct, true);
assert.equal(
  mt.round.question.option_keys[0].feedback,
  'That is DHCP. DNS looks up addresses.',
);
await T(() => call('reveal', { id: s4.id }));
ms = await P(() => call('pupil_state', { token: mA.token }));
assert.deepEqual(ms.round.answer.correct_options, [1]);
assert.equal(ms.round.answer.choice_correct, false);
assert.equal(
  ms.round.answer.choice_feedback,
  'That is DHCP. DNS looks up addresses.',
);
assert.ok(
  !JSON.stringify(ms).includes('Encryption is TLS'),
  'only the chosen option feedback is sent',
);
// A published question keeps its options.
const pub = mt.questions[0];
await T(() =>
  fails(
    call('save_question', {
      id: s4.id,
      question_id: pub.id,
      text: 'x',
      type: 'multiple_choice',
      options: [{ text: 'a' }, { text: 'b' }],
    }),
    /keeps its options/,
  ),
);

// Sharing the display to pupils: chosen board, anonymous, live drafts included.
await T(() => call('clear', { id: s4.id }));
await T(() =>
  call('save_question', { id: s4.id, publish: true, text: 'Explain DNS.' }),
);
ms = await P(() => call('pupil_state', { token: mB.token }));
assert.equal(ms.display, null);
await P(() =>
  call('save', {
    token: mB.token,
    round_id: ms.round.id,
    content: 'It finds the IP for a name',
  }),
);
mt = await T(() => call('teacher_state', { id: s4.id }));
assert.equal(
  mt.round.responses[0].content,
  'It finds the IP for a name',
  'live board visible before submit',
);
await T(() =>
  call('project', {
    id: s4.id,
    response_ids: [mt.round.responses[0].id],
    share: true,
  }),
);
ms = await P(() => call('pupil_state', { token: mA.token }));
assert.equal(ms.display.responses[0].label, 'Response A');
assert.equal(ms.display.responses[0].content, 'It finds the IP for a name');
assert.equal(ms.display.code, undefined);
assert.ok(!JSON.stringify(ms.display).includes('Nia'));

// Timer and extension challenge.
await P(() =>
  fails(
    db.query("select whiteboard.core('sessions', '{}')"),
    /permission denied/,
  ),
);
await P(() =>
  fails(call('timer', { id: s4.id, op: 'start', seconds: 60 }), /./),
);
await T(() =>
  fails(call('timer', { id: s4.id, op: 'start', seconds: 2 }), /between/),
);
await T(() => call('timer', { id: s4.id, op: 'start', seconds: 60 }));
ms = await P(() => call('pupil_state', { token: mA.token }));
assert.equal(ms.round.timer.seconds, 60);
assert.ok(ms.round.timer.ends_at && ms.round.timer.server_time);
assert.equal(ms.display.round.timer.seconds, 60, 'timer on the display');
mt = await T(() => call('teacher_state', { id: s4.id }));
const end1 = new Date(mt.round.timer.ends_at).getTime();
await T(() => call('timer', { id: s4.id, op: 'add', seconds: 30 }));
mt = await T(() => call('teacher_state', { id: s4.id }));
assert.ok(new Date(mt.round.timer.ends_at).getTime() >= end1 + 29000);
await T(() =>
  fails(call('extension', { id: s4.id, text: 'Go further' }), /finished/),
);
await P(() =>
  call('submit', {
    token: mA.token,
    round_id: ms.round.id,
    content: 'DNS turns names into IP addresses',
  }),
);
// The timer runs out, then Nia submits late.
await db.query(
  "update whiteboard.rounds set timer_ends_at = (select max(submitted_at) from whiteboard.responses where round_id = $1) + interval '1 millisecond' where id = $1",
  [ms.round.id],
);
// Without this pause the next answer could land inside that millisecond.
await new Promise((done) => setTimeout(done, 25));
await P(() =>
  call('submit', {
    token: mB.token,
    round_id: ms.round.id,
    content: 'It finds the IP for a name',
  }),
);
const ext = await T(() =>
  call('extension', {
    id: s4.id,
    text: 'Explain why DNS results are cached.',
  }),
);
assert.equal(ext.count, 1, 'only pupils who finished in time');
ms = await P(() => call('pupil_state', { token: mA.token }));
assert.equal(ms.followups.length, 1);
assert.equal(ms.followups[0].question.origin, 'extension');
assert.equal(
  ms.round.question.text,
  'Explain DNS.',
  'original stays alongside',
);
const late = await P(() => call('pupil_state', { token: mB.token }));
assert.equal(late.followups.length, 0, 'late finisher gets no challenge');
mt = await T(() => call('teacher_state', { id: s4.id }));
assert.equal(mt.followups[0].question.origin, 'extension');
assert.ok(
  !mt.questions.some((q) => q.text.includes('cached')),
  'extension is not listed as a prepared question',
);
await T(() => call('timer', { id: s4.id, op: 'stop' }));
mt = await T(() => call('teacher_state', { id: s4.id }));
assert.equal(mt.round.timer, null);

// Retention purge.
await db.query(
  "update whiteboard.sessions set ended_at = now() - interval '40 days' where id = $1",
  [id],
);
assert.equal((await db.query('select whiteboard.purge() n')).rows[0].n, 1);
console.log('Digital Whiteboard rules: all checks passed');
