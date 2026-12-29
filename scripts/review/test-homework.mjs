// Homework links, classes and pupil accounts on PGlite (every migration, this
// one twice):   node scripts/review/test-homework.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { database, signUp, signUpTeacher, signInAnonymously, as } from './db.mjs';

const db = await database();
// Class registration changes functions made here, so it follows again.
for (const file of ['20261222110000_homework.sql', '20270101090000_class_registration.sql'])
  await db.exec(fs.readFileSync(path.resolve(import.meta.dirname, '../../supabase/migrations', file), 'utf8'));
await db.exec(`alter table labs.classes alter column approval set default 'automatic'`);
const one = async (sql, args = []) => Object.values((await db.query(sql, args)).rows[0])[0];
const hw = (who, action, payload = {}) =>
  as(db, who, () => one('select public.homework($1, $2)', [action, JSON.stringify(payload)]));
const wbd = (who, action, payload = {}) =>
  as(db, who, () => one('select public.whiteboard($1, $2)', [action, JSON.stringify(payload)]));
const ok = (name) => console.log('✓ ' + name);
const soon = (min) => new Date(Date.now() + min * 60000).toISOString();
const expire = (id) => db.query(`update homework.sets set expires_at = now() - interval '1 second' where id = $1`, [id]);

const teacher = await signUpTeacher(db, 'teacher@example.test');
const other = await signUpTeacher(db, 'other@example.test');
const ada = await signUp(db, 'ada@example.test', { first_name: 'Ada', last_name: 'Bell' });
const ben = await signUp(db, 'ben@example.test', { first_name: ' Ben ', last_name: 'Cole' });
const old = await signUp(db, 'old@example.test', { display_name: 'oldie' });
const unverified = await signUp(db, 'new@example.test', { first_name: 'N', last_name: 'V' }, false);
const guest = await signInAnonymously(db);

// ------------------------------------------------------------------ access
const tables = (await db.query(`select tablename from pg_tables where schemaname = 'homework'`)).rows.map((r) => r.tablename);
assert.equal(tables.length, 5);
for (const who of [null, guest, ada, teacher])
  await as(db, who, async () => {
    for (const t of tables) await assert.rejects(db.query(`select * from homework.${t}`), /permission denied/);
    await assert.rejects(db.query(`select homework.settle(gen_random_uuid())`), /permission denied/);
  });
for (const who of [guest, ada, unverified])
  for (const action of ['classes', 'save_class', 'bank', 'create', 'list', 'results', 'update', 'release', 'mark', 'delete'])
    await assert.rejects(hw(who, action, { id: crypto.randomUUID() }), /Teacher access/, action);
for (const action of ['me', 'list', 'open', 'create']) await assert.rejects(hw(null, action), /Sign in first/);
for (const who of [guest, unverified])
  for (const action of ['me', 'open', 'join_class', 'set_name', 'whiteboard', 'save'])
    await assert.rejects(hw(who, action), /Sign in with your pupil account/, action);
ok('Tables are closed; guests, unverified accounts and pupils cannot use teacher actions');

assert.deepEqual((await db.query('select first_name, last_name, display_name from public.profiles where id = $1', [ben])).rows[0],
  { first_name: 'Ben', last_name: 'Cole', display_name: 'Ben Cole' });

// ----------------------------------------------------------------- classes
const c = await hw(teacher, 'save_class', { name: '11B Computing', qualification: 'ocr-j277' });
assert.match(c.code, /^[A-Z2-9]{6}$/);
await assert.rejects(hw(other, 'remove_pupil', { id: c.id, pupil: ada }), /Class not found/);
await assert.rejects(hw(old, 'join_class', { code: c.code }), /first name and last name/);
await hw(old, 'set_name', { first_name: 'Olu', last_name: 'Dee' });
assert.equal((await hw(old, 'join_class', { code: c.code.toLowerCase() })).name, '11B Computing');
assert.equal((await hw(ada, 'join_class', { code: 'WRONG1' })).join_error, 'Check the code. No class uses that code.');
for (let i = 0; i < 9; i++) await hw(ada, 'join_class', { code: 'WRONG1' });
assert.match((await hw(ada, 'join_class', { code: c.code })).join_error, /Too many/);
await db.query('delete from homework.code_attempts');
await hw(ada, 'join_class', { code: c.code });
assert.deepEqual((await hw(teacher, 'classes'))[0].pupils.map((p) => p.name), ['Ada Bell', 'Olu Dee']);
assert.deepEqual((await hw(ada, 'me')).classes.map((x) => x.name), ['11B Computing']);
await assert.rejects(as(db, guest, () => one(`select public.labs('join_class', $1)`, [JSON.stringify({ code: c.code, name: 'x' })])), /pupil account/);
await hw(old, 'leave_class', { id: c.id });
ok('Pupils join a class with their account and real name; wrong codes are limited');

// ---------------------------------------------------------------- homework
const bank = await hw(teacher, 'bank');
assert.ok(bank.questions.length > 300 && bank.papers.length > 0 && bank.activities.length === 22 && bank.courses.length === 3); // R050, J277 and KS3
assert.ok(!bank.questions.some((q) => /hierarchy|design task/i.test(q.kind)));
const kinds = (await db.query(`select distinct on (kind) id, kind from qbank.questions
  where status = 'published' and kind not in ('hierarchy', 'practical') order by kind, id`)).rows;
assert.equal(kinds.length, 8);
const base = { title: 'Week 3', class_id: c.id, questions: kinds.map((k) => k.id), activities: [{ id: 'logic.streetlight', version: 1 }, { id: 'iot.greenhouse', version: 2 }] };
await assert.rejects(hw(teacher, 'create', { ...base, expires_at: soon(-5) }), /future/);
await assert.rejects(hw(teacher, 'create', { ...base, expires_at: soon(60), questions: ['nope'] }), /no longer available/);
await assert.rejects(hw(teacher, 'create', { title: 'x', expires_at: soon(60) }), /at least one/);
await assert.rejects(hw(other, 'create', { ...base, expires_at: soon(60) }), /Class not found/);
const h = await hw(teacher, 'create', { ...base, expires_at: soon(60) });
assert.match(h.code, /^[A-Z2-9]{16}$/);
assert.deepEqual(Object.keys(await hw(null, 'peek', { code: h.code })).sort(), ['expired', 'expires_at', 'kind', 'server_time', 'title']);
assert.equal(await hw(null, 'peek', { code: 'NOPE' }), null);
assert.equal((await hw(ada, 'me')).work[0].status, 'new');
ok('A teacher sets homework from the bank and labs; a visitor with the link sees only its title and expiry');

const paper = await hw(ben, 'open', { code: h.code });
assert.equal(paper.items.length, 10);
const secret = (q) => ['answer', 'accepted', 'model', 'points', 'misconceptions', 'hints', 'improve', 'tags'].filter((k) => k in q);
for (const i of paper.items.filter((i) => i.kind === 'question')) assert.deepEqual(secret(i.body), [], i.body.id);
assert.ok((await hw(teacher, 'classes'))[0].pupils.some((p) => p.name === 'Ben Cole'), 'the link adds the pupil to its class');
await assert.rejects(hw(old, 'open', { id: (await hw(teacher, 'list'))[0].id }), /not found/);
await assert.rejects(hw(ada, 'save', { attempt: paper.attempt, position: 1, response: { value: 1 } }), /not found/);
await hw(ben, 'save', { attempt: paper.attempt, position: 1, response: { value: 1 } });
await hw(ben, 'save', { attempt: paper.attempt, position: 10, response: { artefact: {}, result: { score: 99 } } });
const wire = { artefact: { circuit: { nodes: [], wires: [] }, tested: [] }, result: { score: 4 } };
await hw(ben, 'save', { attempt: paper.attempt, position: 9, response: wire });
let r = await hw(teacher, 'results', { id: h.id });
let b = r.pupils.find((p) => p.name === 'Ben Cole');
assert.ok(b.responses['9'].auto_marks < 4, 'a claimed LogicCraft score is marked again on the server');
assert.equal(b.responses['10'].auto_marks, r.items[9].marks, 'other labs cannot exceed the marks available');
assert.equal(r.pupils.find((p) => p.name === 'Ada Bell').attempt, null, 'class members who have not started are listed');
await assert.rejects(hw(other, 'results', { id: h.id }), /not found/);
await assert.rejects(hw(teacher, 'mark', { id: h.id, marks: [{ attempt: paper.attempt, position: 1, marks: 0 }] }), /not handed in/);
const done = await hw(ben, 'submit', { attempt: paper.attempt });
assert.equal(done.results, false);
for (const i of done.items.filter((i) => i.kind === 'question')) assert.deepEqual(secret(i.body), []);
await assert.rejects(hw(ben, 'save', { attempt: paper.attempt, position: 1, response: {} }), /handed in/);
ok('Answers stay on the server while pupils work and after they hand in; pupils reach only their own work');

// ------------------------------------------------------------------ expiry
const mine = await hw(ada, 'open', { id: h.id });
await hw(ada, 'save', { attempt: mine.attempt, position: 1, response: { value: 0 } });
await expire(h.id);
await assert.rejects(hw(ada, 'save', { attempt: mine.attempt, position: 1, response: { value: 2 } }), /expired/);
await assert.rejects(hw(ada, 'submit', { attempt: mine.attempt }), /expired/);
await assert.rejects(hw(old, 'open', { code: h.code }), /expired/);
let work = (await hw(ada, 'me')).work[0];
assert.deepEqual([work.status, work.auto_submitted, work.results], ['submitted', true, true]);
await hw(teacher, 'update', { id: h.id, expires_at: soon(30) });
work = (await hw(ada, 'me')).work[0];
assert.deepEqual([work.status, work.results], ['started', false], 'more time reopens unfinished work');
assert.equal((await hw(ben, 'me')).work[0].status, 'submitted', 'work handed in by the pupil stays handed in');
await hw(ada, 'save', { attempt: mine.attempt, position: 1, response: { value: 2 } });
await expire(h.id);
const seen = await hw(ada, 'open', { id: h.id });
assert.ok('answer' in seen.items[0].body, 'answers appear after the expiry');
await hw(teacher, 'update', { id: h.id, expires_at: soon(30) });
assert.equal((await hw(ada, 'me')).work[0].status, 'submitted', 'a pupil who saw the answers cannot carry on');
await hw(teacher, 'update', { id: h.id, expires_at: soon(-999) });
assert.equal((await hw(teacher, 'list'))[0].expired, true);
ok('After the expiry nothing can be started, saved or handed in; saved work is handed in automatically; a teacher can give more time');

// ------------------------------------------------------------------- marks
await assert.rejects(hw(teacher, 'mark', { id: h.id, marks: [{ attempt: mine.attempt, position: 1, marks: 50 }] }), /out of range/);
await hw(teacher, 'mark', { id: h.id, marks: [{ attempt: mine.attempt, position: 1, marks: 0, auto: true }, { attempt: mine.attempt, position: 8, marks: 1, comment: 'Good point' }] });
await hw(teacher, 'mark', { id: h.id, marks: [{ attempt: mine.attempt, position: 1, marks: 1 }] });
work = (await hw(ada, 'me')).work[0];
assert.deepEqual(work.result, { score: 2, waiting: 0 });
assert.equal((await hw(ada, 'open', { id: h.id })).responses['8'].comment, 'Good point');
const held = await hw(teacher, 'create', { title: 'Held', kind: 'assignment', questions: [kinds[0].id], expires_at: soon(60), feedback: 'on_release' });
const t = await hw(old, 'open', { code: held.code });
await hw(old, 'submit', { attempt: t.attempt });
await expire(held.id);
assert.equal((await hw(old, 'open', { id: held.id })).results, false);
await hw(teacher, 'release', { id: held.id });
assert.equal((await hw(old, 'open', { id: held.id })).results, true);
const code2 = (await hw(teacher, 'new_link', { id: held.id })).code;
assert.equal(await hw(null, 'peek', { code: held.code }), null);
assert.ok(await hw(null, 'peek', { code: code2 }));
const whole = await hw(teacher, 'create', { title: 'Paper', paper: bank.papers[0].id, expires_at: soon(60) });
const sat = await hw(ada, 'open', { code: whole.code });
assert.ok(sat.items.length > 5 && sat.paper && sat.scenarios.length);
ok('Teacher marks win over automatic marks; results can be held until released; whole papers work');

// Editing the bank later does not change homework already set.
await db.query(`update qbank.questions set prompt = 'Changed' where id = $1`, [kinds[0].id]);
assert.ok(!JSON.stringify(await hw(old, 'open', { id: held.id })).includes('"Changed"'));

// ------------------------------------------------------------- whiteboards
const wb = await wbd(teacher, 'create_session', { title: 'Networks starter', class_name: '11B' });
await db.exec(`set request.headers = '{"x-forwarded-for":"1.1.1.1"}'`);
const seat = await wbd(ada, 'join', { code: wb.code, name: 'Ada Bell' });
const guestSeat = await wbd(null, 'join', { code: wb.code, name: 'Guesty' });
const state = await wbd(ada, 'pupil_state', { token: seat.token });
await wbd(ada, 'submit', { token: seat.token, round_id: state.round.id, content: 'A router joins networks' });
await wbd(null, 'submit', { token: guestSeat.token, round_id: state.round.id, content: 'guest answer' });
await wbd(ada, 'leave', { token: seat.token });
const boards = (await hw(ada, 'me')).whiteboards;
assert.deepEqual([boards.length, boards[0].title, boards[0].answers], [1, 'Networks starter', 1]);
const board = await hw(ada, 'whiteboard', { id: boards[0].id });
assert.equal(board.rounds[0].response.content, 'A router joins networks');
assert.ok(!JSON.stringify(board).includes('guest answer'));
await assert.rejects(hw(ben, 'whiteboard', { id: boards[0].id }), /not found/);
ok('A signed-in pupil sees their own whiteboard answers later, and nobody else’s; guests can still join');

// ---------------------------------------------------------------- deleting
await hw(teacher, 'delete_class', { id: c.id });
assert.equal((await hw(teacher, 'results', { id: h.id })).pupils.length, 2, 'work survives its class');
await db.query('delete from auth.users where id = $1', [ada]);
assert.equal(await one('select count(*)::int from homework.attempts where user_id = $1', [ada]), 0);
await db.query(`update homework.sets set expires_at = now() - interval '13 months' where id = $1`, [held.id]);
await db.query('select homework.purge()');
assert.equal(await one('select count(*)::int from homework.sets where id = $1', [held.id]), 0);
ok('Deleting an account deletes its work; old homework is purged after a year');
