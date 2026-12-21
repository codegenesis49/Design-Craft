// Teacher-assigned ExamPrep exams on PGlite (all migrations):
//   node scripts/review/test-examprep.mjs
import assert from 'node:assert/strict';
import { database, signUp, signUpTeacher, signInAnonymously, as } from './db.mjs';

const db = await database();
const teacher = await signUpTeacher(db, 't@example.test');
const otherTeacher = await signUpTeacher(db, 't2@example.test');
const selfChosen = await signUp(db, 'fake@example.test', { account_type: 'teacher' });
const unconfirmed = await signUp(db, 'u@example.test', {}, false);
const pupil = await signInAnonymously(db);
const pupil2 = await signInAnonymously(db);
const ep = (action, payload = {}) =>
  db.query('select public.examprep($1, $2) v', [action, JSON.stringify(payload)]).then((r) => r.rows[0].v);

const items = [
  { ref: 'tl-a01', kind: 'choice', marks: 1, content: { prompt: 'Which plan…', options: ['Wireframe', 'Flowchart', 'Mind map'] }, key: { answer: 0 } },
  { ref: 'mm-classify', kind: 'categorise', marks: 4, content: { prompt: 'Sort', cards: ['a', 'b', 'c', 'd'] }, key: { cards: [0, 1, 1, 0] } },
  { ref: 'gep1-1b', kind: 'label', marks: 2, content: { prompt: 'Label A and B' }, key: { labels: { A: ['central idea'], B: ['sub-node', 'sub node'] } } },
  { ref: 'gep1-16', kind: 'written', marks: 9, content: { prompt: 'Discuss…' }, key: { levels: ['…'] } },
];

// Only an approved teacher can create an exam.
await as(db, selfChosen, () => assert.rejects(ep('create', { title: 'x', items }), /Teacher access/));
await as(db, pupil, () => assert.rejects(ep('create', { title: 'x', items }), /Teacher access/));
await as(db, null, () => assert.rejects(ep('create', { title: 'x', items }), /permission denied/));
const exam = await as(db, teacher, () => ep('create', { title: 'R050 mock', minutes: 90, items }));
assert.equal(exam.questions, 4);
assert.match(exam.code, /^\d{6}$/);

// No client can read the tables or keys directly.
for (const role of [pupil, teacher])
  await as(db, role, () => assert.rejects(db.query('select * from examprep.keys'), /permission denied/));

// Draft exams cannot be joined.
await as(db, pupil, async () => assert.match((await ep('join', { code: exam.code, name: 'Ada' })).join_error, /No open exam/));
await as(db, otherTeacher, () => assert.rejects(ep('set_status', { id: exam.id, status: 'open' }), /not found/));
await as(db, teacher, () => ep('set_status', { id: exam.id, status: 'open' }));

// Unconfirmed accounts and sessionless callers cannot join.
await as(db, unconfirmed, () => assert.rejects(ep('join', { code: exam.code }), /guest session or sign in/));

const { attempt } = await as(db, pupil, () => ep('join', { code: exam.code, name: 'Ada' }));
const { attempt: attempt2 } = await as(db, pupil2, () => ep('join', { code: exam.code, name: 'Grace' }));
// Joining again resumes the same attempt.
assert.equal((await as(db, pupil, () => ep('join', { code: exam.code, name: 'Ada' }))).attempt, attempt);

// The paper has questions but no keys.
const paper = await as(db, pupil, () => ep('paper', { attempt }));
assert.equal(paper.items.length, 4);
assert.ok(!JSON.stringify(paper).includes('"key"'), 'no answer keys in the paper');
assert.ok(!JSON.stringify(paper).includes('central idea'), 'no label answers in the paper');
assert.ok(paper.ends_at, 'timed exam has a deadline');

// A pupil cannot open or write to another pupil's attempt.
await as(db, pupil2, () => assert.rejects(ep('paper', { attempt }), /Attempt not found/));
await as(db, pupil2, () => assert.rejects(ep('save', { attempt, position: 1, response: { value: 0 } }), /Attempt not found/));

await as(db, pupil, async () => {
  await ep('save', { attempt, position: 1, response: { value: 0 } });
  await ep('save', { attempt, position: 2, response: { value: { 0: 0, 1: 1, 2: 0, 3: 0 } } });
  await ep('save', { attempt, position: 3, response: { value: { A: 'Central Idea', B: 'main node' } } });
  await ep('save', { attempt, position: 4, response: { value: { text: 'Smart lockers…' } } });
  await assert.rejects(ep('save', { attempt, position: 99, response: {} }), /Question not found/);
  await ep('submit', { attempt });
  // No changes after submission.
  await assert.rejects(ep('save', { attempt, position: 1, response: { value: 2 } }), /finished/);
  // Nothing is shown before release.
  assert.deepEqual(await ep('my_result', { attempt }), { released: false });
});

// Server marks the fixed-answer kinds; the written answer waits for the teacher.
const marks = Object.fromEntries(
  (await db.query('select position, auto_marks from examprep.responses where attempt_id = $1', [attempt])).rows.map((r) => [r.position, r.auto_marks]),
);
assert.deepEqual(marks, { 1: 1, 2: 3, 3: 1, 4: null });

// Deadline: an attempt past time + grace is closed and refuses answers.
await db.query(`update examprep.attempts set started_at = now() - interval '95 minutes' where id = $1`, [attempt2]);
await as(db, pupil2, () => assert.rejects(ep('save', { attempt: attempt2, position: 1, response: { value: 0 } }), /finished/));
// Extra time granted by the teacher reopens the window.
await as(db, otherTeacher, () => assert.rejects(ep('extra_time', { attempt: attempt2, minutes: 30 }), /not found/));
await as(db, teacher, () => ep('extra_time', { attempt: attempt2, minutes: 30 }));
await as(db, pupil2, () => ep('save', { attempt: attempt2, position: 1, response: { value: 1 } }));

// Teacher marks written work (in range only), then releases.
await as(db, teacher, async () => {
  await assert.rejects(ep('mark', { attempt, position: 4, marks: 12 }), /out of range/);
  await ep('mark', { attempt, position: 4, marks: 6, comment: 'Good use of the scenario.' });
  const r = await ep('results', { id: exam.id });
  assert.equal(r.attempts.length, 2);
  assert.equal(r.items[0].key.answer, 0, 'teacher sees keys');
  await ep('release', { id: exam.id });
});
await as(db, otherTeacher, () => assert.rejects(ep('results', { id: exam.id }), /not found/));

const result = await as(db, pupil, () => ep('my_result', { attempt }));
assert.equal(result.released, true);
assert.deepEqual(result.items.map((i) => i.awarded), [1, 3, 1, 6]);
assert.equal(result.items[3].comment, 'Good use of the scenario.');
// Release closed every open attempt (pupil2 was still in progress).
assert.ok((await db.query('select submitted_at from examprep.attempts where id = $1', [attempt2])).rows[0].submitted_at);
const late = await as(db, pupil2, () => ep('my_result', { attempt: attempt2 }));
assert.equal(late.items[0].awarded, 0, 'wrong choice scores 0');

// Failed join codes are rate limited per user.
await as(db, pupil2, async () => {
  for (let i = 0; i < 10; i++) await ep('join', { code: '00000' + (i % 10) });
  await assert.rejects(ep('join', { code: exam.code }), /Too many attempts/);
});

// Helpers are not callable by clients.
for (const role of ['anon', 'authenticated']) {
  const { rows } = await db.query(
    `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'examprep' and has_function_privilege($1, p.oid, 'execute')`, [role]);
  assert.deepEqual(rows, [], role + ' cannot run examprep helpers');
}
await as(db, pupil, () => assert.rejects(db.query('select * from examprep.attempts'), /permission denied/));

// Tick-two and draw-a-line items are marked on the server.
const am = async (kind, marks, key, value) =>
  (await db.query('select examprep.auto_mark($1, $2, $3, $4) as m', [kind, marks, key, { value }])).rows[0].m;
assert.equal(await am('multi', 2, { answers: [0, 2] }, [2, 0]), 2);
assert.equal(await am('multi', 2, { answers: [0, 2] }, [0, 1]), 1);
assert.equal(await am('multi', 2, { answers: [0, 2] }, [0, 1, 2]), 0, 'extra ticks score 0');
assert.equal(await am('multi', 2, { answers: [0, 2] }, [0, 0]), 1, 'a repeated tick counts once');
assert.equal(await am('match', 3, { pairs: [2, 0, 1] }, { 0: 2, 1: 0, 2: 0 }), 2);

// Round 3: classification policies, distractors, many-to-one lines, short answers.
const per = { cards: [0, 0, 0, 1, 1], policy: 'per-category' };
assert.equal(await am('categorise', 2, per, { 0: 0, 1: 0, 2: 0, 3: 1, 4: 1 }), 2);
assert.equal(await am('categorise', 2, per, { 0: 0, 1: 0, 2: 0, 3: 0, 4: 1 }), 0, 'one misplaced card spoils both groups');
const dis = { cards: [0, 1, 2, -1], policy: 'per-category' };
assert.equal(await am('categorise', 3, dis, { 0: 0, 1: 1, 2: 2 }), 3);
assert.equal(await am('categorise', 3, dis, { 0: 0, 1: 1, 2: 2, 3: 0 }), 2, 'a placed distractor spoils its group');
assert.equal(await am('categorise', 3, { cards: [0, 1, 2, -1], policy: 'per-card' }, { 0: 0, 1: 1, 2: 2, 3: 1 }), 2);
assert.equal(await am('match', 5, { pairs: [0, 1, 0, 1, 0] }, { 0: 0, 1: 1, 2: 0, 3: 1, 4: 0 }), 5, 'many-to-one');
const sk = { accept: [['interview'], ['questionnaire'], ['network attached storage'], ['two factor authentication']] };
assert.equal(await am('short', 2, sk, { answers: ['Interviews', 'questionnaires.'] }), 2, 'plurals');
assert.equal(await am('short', 2, sk, { answers: ['NAS', '2FA'] }), 2, 'abbreviations');
assert.equal(await am('short', 2, sk, { answers: ['interview', 'Interviews'] }), 1, 'no repeat credit');
assert.equal(await am('short', 2, sk, { answers: ['interview', 'a long answer about interviews'] }), null, 'unmatched goes to the teacher');
const canon = async (s) => (await db.query('select examprep.canon($1) c', [s])).rows[0].c;
assert.equal(await canon('Firewalls!'), 'firewall');
assert.equal(await canon('Viruses'), 'virus');

// Flashcard progress: confirmed accounts only, own rows only.
const cards = (action, payload = {}) =>
  db.query('select public.examprep_cards($1, $2) v', [action, JSON.stringify(payload)]).then((r) => r.rows[0].v);
const learner = await signUp(db, 'learner@example.test');
const learner2 = await signUp(db, 'learner2@example.test');
await as(db, pupil, () => assert.rejects(cards('get'), /confirmed account/));
await as(db, null, () => assert.rejects(cards('get'), /permission denied|confirmed account/));
await as(db, learner, () => cards('save', { cards: { 'fc-worm@1': { box: 2 } } }));
assert.deepEqual(await as(db, learner, () => cards('get')), { 'fc-worm@1': { box: 2 } });
assert.deepEqual(await as(db, learner2, () => cards('get')), {}, 'no other learner sees it');
await as(db, learner, () => assert.rejects(cards('save', { cards: { 'bad id': {} } }), /check/));
await as(db, learner, () => assert.rejects(db.query('select * from examprep.card_progress'), /permission denied/));

console.log('test-examprep: all checks passed');
