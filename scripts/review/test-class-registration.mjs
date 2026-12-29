// Class registration on PGlite: memberships, approval, managed accounts, reset
// codes, limits, and every older route into a class.
//   node scripts/review/test-class-registration.mjs
// Real passwords and sessions are tested by test-classroom-accounts.mjs, which
// runs Supabase Auth itself.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { database, signUp, signUpTeacher, signInAnonymously, as } from './db.mjs';

const file = path.resolve(import.meta.dirname, '../../supabase/migrations/20270101090000_class_registration.sql');

// ------------------------------------------- applying it to a class in use
{
  const db = await database(undefined, '^2027');
  const t = await signUpTeacher(db, 't@example.test');
  const a = await signUp(db, 'a@example.test', { first_name: 'Ada', last_name: 'Bell' });
  const hw = (who, action, payload = {}) => as(db, who, async () => (await db.query('select public.homework($1, $2) v', [action, JSON.stringify(payload)])).rows[0].v);
  const c = await hw(t, 'save_class', { name: 'Existing', qualification: 'ocr-j277' });
  await hw(a, 'join_class', { code: c.code });
  const joined = (await db.query('select joined_at from labs.class_members')).rows[0].joined_at;
  await db.exec(fs.readFileSync(file, 'utf8'));
  await db.exec(fs.readFileSync(file, 'utf8')); // twice is safe
  const [now] = await hw(t, 'classes');
  assert.equal(now.approval, 'automatic', 'a class from before keeps letting students in');
  assert.equal(now.open, true);
  assert.deepEqual(now.pupils.map((x) => x.name), ['Ada Bell'], 'nobody registers again');
  const row = (await db.query('select status, joined_at from classroom.memberships')).rows;
  assert.equal(row.length, 1);
  assert.equal(row[0].status, 'approved');
  assert.deepEqual(row[0].joined_at, joined);
  assert.equal((await hw(t, 'save_class', { name: 'New', qualification: 'ocr-j277' })).approval, 'manual', 'new classes start with teacher approval');
  console.log('✓ Existing classes and students carry on as before; new classes start with teacher approval');
}

const db = await database(undefined, null, true);
const ok = (name) => console.log('✓ ' + name);
const q = async (sql, args = []) => (await db.query(sql, args)).rows;
const rpc = (fn) => (who, action, payload = {}) =>
  as(db, who, async () => (await db.query(`select public.${fn}($1, $2) v`, [action, JSON.stringify(payload)])).rows[0].v);
const cls = rpc('classroom');
const hw = rpc('homework');
const labs = rpc('labs');
const lessons = rpc('lessons');
const live = rpc('lesson_live');
const results = rpc('examprep_results');
const svc = async (action, payload = {}) => {
  await db.exec('set role service_role');
  try { return (await db.query('select public.classroom_service($1, $2) v', [action, JSON.stringify({ address: '10.0.0.1', ...payload })])).rows[0].v; }
  finally { await db.exec('reset role'); }
};
const soon = (days) => new Date(Date.now() + days * 86400000).toISOString();
const status = async (c, s) => (await q('select status from classroom.memberships where class_id = $1 and user_id = $2', [c, s]))[0]?.status;
const inClass = async (c, s) => (await q('select 1 from labs.class_members where class_id = $1 and user_id = $2', [c, s])).length === 1;

const teacher = await signUpTeacher(db, 'teacher@example.test');
const other = await signUpTeacher(db, 'other@example.test');
const guest = await signInAnonymously(db);
// What the Edge Function does: an Auth account, then a place in the class.
let made = 0;
async function register(code, first, last) {
  const may = await svc('can_register', { code });
  if (may.error) return may;
  const user = await signUp(db, `${++made}@students.itcraftlab.invalid`, { first_name: first, last_name: last });
  return { user, ...(await svc('register', { code, user })) };
}

// ------------------------------------------------------------------ access
const tables = (await q(`select tablename t from pg_tables where schemaname = 'classroom'`)).map((r) => r.t);
assert.equal(tables.length, 7);
for (const who of [null, guest, teacher])
  await as(db, who, async () => {
    for (const t of tables) await assert.rejects(db.query(`select * from classroom.${t}`), /permission denied/);
    await assert.rejects(db.query(`select classroom.place(gen_random_uuid(), gen_random_uuid(), 'approved', null)`), /permission denied/);
    await assert.rejects(db.query(`select public.classroom_service('find', '{}')`), /permission denied/);
    await assert.rejects(db.query(`select lessons.live_v4('mine', '{}')`), /permission denied/);
  });
for (const who of [null, guest]) await assert.rejects(cls(who, 'class', {}), /Sign in first|Teacher access|Class not found/);
ok('Tables, the status function and the account service are closed to browsers');

// ---------------------------------------------------- registering and approval
const a = await hw(teacher, 'save_class', { name: '10A', qualification: 'ocr-j836' });
const b = await hw(teacher, 'save_class', { name: '10B', qualification: 'ocr-j836' });
const theirs = await hw(other, 'save_class', { name: 'Theirs', qualification: 'ocr-j277' });
await cls(teacher, 'save_settings', { id: b.id, approval: 'automatic' });
assert.deepEqual(await cls(null, 'peek', { code: a.code.toLowerCase() }), { name: '10A', approval: 'manual' });
assert.match((await cls(null, 'peek', { code: 'NOPE22' })).join_error, /No class uses/);

const james = await register(a.code, 'James', 'Smith');
assert.match(james.login_id, /^james\.smith\.\d{3}$/);
assert.equal(james.status, 'pending');
const mia = await register(b.code, 'Mia', "O'Neil-Żuk");
assert.match(mia.login_id, /^mia\.oneilzuk\.\d{3}$/);
assert.equal(mia.status, 'approved');
assert.equal(await inClass(b.id, mia.user), true);
ok('Registration gives a login ID; automatic classes admit at once, manual ones wait');

// ------------------------------------- a waiting student sees nothing private
const set = await hw(teacher, 'create', { title: 'Private', class_id: a.id, questions: (await q(`select q.id from qbank.questions q join qbank.question_types t on t.kind=q.kind where q.status='published' and q.visibility='practice' and t.protectable and q.kind<>'practical' and q.unit_id like 'j836%' order by q.id limit 3`)).map((r) => r.id), expires_at: soon(3), feedback: 'on_submit' });
const [bankQ] = (await q(`select q.id from qbank.questions q where lessons.usable(q) and q.kind = 'choice' order by q.id limit 1`));
const lesson = await lessons(teacher, 'save', { title: 'Task', kind: 'assessment', assess: 'homework', unit: 'j836-r050', specs: [], list: [
  { type: 'exam_question', title: 'Q', minutes: 5, content: {}, notes: {}, settings: {}, tasks: [{ kind: 'bank', question: bankQ.id }] }] });
const work = await live(teacher, 'assign', { lesson: lesson.id, class_id: a.id, due: soon(5) });
assert.deepEqual((await hw(james.user, 'me')).work, []);
assert.deepEqual((await hw(james.user, 'me')).classes, []);
assert.deepEqual((await live(james.user, 'mine')).set, []);
assert.deepEqual(await results(james.user, 'boards', {}), []);
assert.equal((await hw(james.user, 'open', { code: set.code })).join_status, 'pending');
await assert.rejects(hw(james.user, 'open', { id: set.id }), /not found/);
await assert.rejects(live(james.user, 'state', { id: work.id }), /cannot open/);
assert.match((await live(james.user, 'join', { id: work.id })).join_error, /cannot open/);
assert.equal((await hw(james.user, 'join_class', { code: a.code })).status, 'pending');
assert.equal((await q('select count(*)::int n from classroom.memberships where class_id = $1', [a.id]))[0].n, 1, 'no second request');
// Straight into the table, as some future function might try.
await assert.rejects(db.query(`insert into labs.class_members (class_id, user_id, display_name) values ($1, $2, 'x')`, [a.id, james.user]), /not approved/);
// Asking for approval of oneself.
for (const [action, extra] of [['decide', { students: [james.user], decision: 'approve' }], ['set_status', { student: james.user, to: 'restore' }], ['save_settings', { approval: 'automatic', approve_waiting: true }], ['class', {}], ['reset_code', { student: james.user }]])
  await assert.rejects(cls(james.user, action, { id: a.id, ...extra }), /Teacher access/);
await assert.rejects(as(db, james.user, () => db.query(`select public.request_teacher_access('x', 'y')`)), /student account/);
await assert.rejects(hw(james.user, 'set_name', { first_name: 'Else', last_name: 'Body' }), /Ask your teacher/);
ok('A waiting student gets no homework, set work, class list or board, and cannot approve themselves');

// ---------------------------------------------------------------- deciding
assert.deepEqual(await cls(teacher, 'waiting'), { [a.id]: 1 });
for (const action of ['class', 'student', 'save_settings', 'new_code', 'decide', 'set_status', 'edit_name', 'reset_code'])
  await assert.rejects(cls(other, action, { id: a.id, student: james.user, students: [james.user], decision: 'approve', to: 'block' }), /Class not found/, action);
assert.equal((await cls(teacher, 'decide', { id: a.id, students: [james.user], decision: 'approve' })).changed, 1);
assert.equal((await cls(teacher, 'decide', { id: a.id, students: [james.user], decision: 'reject' })).changed, 0, 'only waiting requests can be decided');
assert.deepEqual((await hw(james.user, 'me')).work.map((w) => w.title), ['Private']);
assert.deepEqual((await live(james.user, 'mine')).set.map((w) => w.title), ['Task']);
const rory = await register(a.code, 'Rory', 'Vale');
await cls(teacher, 'decide', { id: a.id, students: [rory.user], decision: 'reject' });
assert.equal(await status(a.id, rory.user), 'rejected');
assert.equal((await q('select count(*)::int n from auth.users where id = $1', [rory.user]))[0].n, 1, 'the account stays');
await assert.rejects(hw(rory.user, 'open', { code: set.code }), /not in this class/);
// Switching to automatic leaves waiting students waiting, unless asked.
const p1 = await register(a.code, 'Pia', 'One');
const p2 = await register(a.code, 'Pat', 'Two');
await cls(teacher, 'save_settings', { id: a.id, approval: 'automatic' });
assert.equal(await status(a.id, p1.user), 'pending');
assert.equal((await hw(rory.user, 'join_class', { code: a.code })).status, 'pending', 'a rejected student still needs the teacher');
await cls(teacher, 'decide', { id: a.id, students: [rory.user], decision: 'reject' });
assert.equal((await cls(teacher, 'save_settings', { id: a.id, approval: 'automatic', approve_waiting: true })).pending, 0);
assert.equal(await inClass(a.id, p2.user), true);
ok('Teachers approve and reject only their own requests; automatic approval never sweeps up waiting ones unasked');

// --------------------------------------------- suspend, restore, remove, block
const started = await hw(james.user, 'open', { code: set.code });
await hw(james.user, 'save', { attempt: started.attempt, position: 1, response: { text: 'mouse' } });
const before = (await q('select joined_at from labs.class_members where class_id = $1 and user_id = $2', [a.id, james.user]))[0].joined_at;
await results(james.user, 'hide_name', { class: a.id, hide: true });
const shut = async () => {
  assert.equal(await inClass(a.id, james.user), false);
  assert.deepEqual((await hw(james.user, 'me')).work, []);
  assert.deepEqual((await live(james.user, 'mine')).set, []);
  await assert.rejects(hw(james.user, 'open', { code: set.code }), /paused|not in this class/);
  await assert.rejects(hw(james.user, 'open', { id: set.id }), /paused|not in this class/);
  await assert.rejects(hw(james.user, 'save', { attempt: started.attempt, position: 1, response: {} }), /not in this class/);
  await assert.rejects(hw(james.user, 'submit', { attempt: started.attempt }), /not in this class/);
  for (const action of ['state', 'begin', 'again', 'review', 'seat']) await assert.rejects(live(james.user, action, { id: work.id }), /cannot open/, action);
  assert.equal((await hw(teacher, 'results', { id: set.id })).pupils.find((x) => x.id === james.user).responses['1'].response.text, 'mouse', 'the work is kept');
};
await cls(teacher, 'set_status', { id: a.id, student: james.user, to: 'suspend' });
await shut();
assert.match((await hw(james.user, 'join_class', { code: a.code })).join_error, /paused/);
await hw(james.user, 'leave_class', { id: a.id });
assert.equal(await status(a.id, james.user), 'suspended', 'leaving does not clear a suspension');
await cls(teacher, 'set_status', { id: a.id, student: james.user, to: 'restore' });
const back = (await q('select joined_at, hide_name from labs.class_members where class_id = $1 and user_id = $2', [a.id, james.user]))[0];
assert.deepEqual(back.joined_at, before);
assert.equal(back.hide_name, true);
assert.equal((await hw(james.user, 'open', { code: set.code })).responses['1'].response.text, 'mouse');
// In two classes: removing from one leaves the other.
assert.equal((await hw(james.user, 'join_class', { code: b.code })).status, 'approved');
await hw(teacher, 'remove_pupil', { id: a.id, pupil: james.user }); // the older button, too
assert.equal(await status(a.id, james.user), 'removed');
await shut();
assert.equal(await inClass(b.id, james.user), true);
assert.equal((await hw(james.user, 'join_class', { code: a.code })).status, 'pending', 'no way straight back in, though the class is automatic');
await cls(teacher, 'set_status', { id: a.id, student: james.user, to: 'block' });
assert.match((await hw(james.user, 'join_class', { code: a.code })).join_error, /cannot join/);
assert.match((await labs(james.user, 'join_class', { code: a.code })).join_error, /cannot join/);
await assert.rejects(hw(james.user, 'open', { code: set.code }), /not in this class/);
await cls(teacher, 'set_status', { id: a.id, student: james.user, to: 'unblock' });
assert.equal(await status(a.id, james.user), 'removed');
await assert.rejects(cls(teacher, 'set_status', { id: a.id, student: james.user, to: 'suspend' }), /has changed/);
await cls(teacher, 'set_status', { id: a.id, student: james.user, to: 'restore' });
assert.equal(await inClass(a.id, james.user), true);
ok('Suspending, removing and blocking cut access at once, keep the work, and leave other classes alone');

// -------------------------------------------------- closed, expired, new code
await cls(teacher, 'save_settings', { id: a.id, open: false });
assert.match((await register(a.code, 'Late', 'Comer')).error, /not taking new students/);
assert.match((await cls(null, 'peek', { code: a.code })).join_error, /not taking new students/);
assert.match((await hw(mia.user, 'join_class', { code: a.code })).join_error, /not taking new students/);
assert.match((await labs(mia.user, 'join_class', { code: a.code })).join_error, /not taking new students/);
await assert.rejects(hw(mia.user, 'open', { code: set.code }), /not taking new students/);
assert.equal((await q('select count(*)::int n from homework.attempts where user_id = $1', [mia.user]))[0].n, 0);
await assert.rejects(cls(teacher, 'save_settings', { id: a.id, expires_at: soon(-1) }), /future/);
await cls(teacher, 'save_settings', { id: a.id, open: true, expires_at: soon(1) });
await db.query(`update labs.classes set invite_expires_at = now() - interval '1 minute' where id = $1`, [a.id]);
assert.match((await register(a.code, 'Late', 'Comer')).error, /expired/);
assert.match((await hw(mia.user, 'join_class', { code: a.code })).join_error, /expired/);
await assert.rejects(hw(mia.user, 'open', { code: set.code }), /expired/);
const fresh = await cls(teacher, 'new_code', { id: a.id });
assert.notEqual(fresh.code, a.code);
assert.equal(fresh.expires_at, null);
assert.match((await register(a.code, 'Late', 'Comer')).error, /no longer in use/);
assert.match((await cls(null, 'peek', { code: a.code })).join_error, /no longer in use/);
assert.equal(await inClass(a.id, james.user), true, 'approved students are not affected');
assert.equal((await register(fresh.code, 'Late', 'Comer')).status, 'approved');
ok('Closed classes, expired invitations and replaced codes refuse every route; students already in are unaffected');

// ------------------------------------------------------- signing in, by name
const twin = await register(fresh.code, 'james', 'SMITH');
assert.notEqual(twin.login_id, james.login_id);
const find = (p) => svc('find', p);
assert.deepEqual((await find({ login_id: ` ${james.login_id.toUpperCase()} ` })).accounts.map((x) => x.id), [james.user]);
assert.deepEqual((await find({ code: a.code, first_name: 'James', last_name: ' smith' })).accounts.map((x) => x.id).sort(), [james.user, twin.user].sort(), 'the old code still finds the class');
assert.equal((await find({ code: b.code, first_name: 'Mia', last_name: 'ONeil Zuk' })).accounts.length, 1, 'accents and apostrophes do not matter');
assert.deepEqual((await find({ code: a.code, first_name: 'No', last_name: 'Body' })).accounts, []);
const adult = await signUp(db, 'adult@example.test', { first_name: 'Ann', last_name: 'Email' });
await hw(adult, 'join_class', { code: b.code });
assert.deepEqual((await find({ code: b.code, first_name: 'Ann', last_name: 'Email' })).accounts, [], 'accounts with an email sign in with it');
// Ten wrong passwords, whether or not the student exists, and then a wait.
for (const who of [{ login_id: mia.login_id }, { login_id: 'nobody.here.111' }]) {
  for (let i = 0; i < 10; i++) assert.ok((await find(who)).accounts);
  assert.equal((await find(who)).limited, true);
}
// A right password takes its try back.
for (let i = 0; i < 15; i++) await svc('signed_in', { user: twin.user, tries: (await find({ login_id: twin.login_id })).tries });
assert.ok((await find({ login_id: twin.login_id })).accounts);
ok('Sign-in finds students by login ID or class code and name, and limits guesses the same for real and made-up names');

// --------------------------------------------------------- names and resets
await cls(teacher, 'edit_name', { id: a.id, student: james.user, first_name: 'Jim', last_name: 'Smith' });
assert.ok((await hw(teacher, 'classes')).find((x) => x.id === a.id).pupils.some((x) => x.name === 'Jim Smith'));
assert.equal((await q('select login_id from classroom.accounts where user_id = $1', [james.user]))[0].login_id, james.login_id, 'the login ID stays');
for (const action of ['edit_name', 'reset_code']) await assert.rejects(cls(teacher, action, { id: b.id, student: adult, first_name: 'A', last_name: 'B' }), /own account/);
// James joins another teacher's class: that teacher cannot take over the account.
await cls(other, 'save_settings', { id: theirs.id, approval: 'automatic' });
await hw(james.user, 'join_class', { code: theirs.code });
for (const action of ['edit_name', 'reset_code']) await assert.rejects(cls(other, action, { id: theirs.id, student: james.user, first_name: 'A', last_name: 'B' }), /another teacher/);
assert.equal((await cls(other, 'class', { id: theirs.id })).students[0].managed, 'other');
await assert.rejects(cls(other, 'reset_code', { id: theirs.id, student: mia.user }), /not in this class/);
const r1 = await cls(teacher, 'reset_code', { id: a.id, student: james.user });
const r2 = await cls(teacher, 'reset_code', { id: a.id, student: james.user });
assert.match(r2.code, /^[A-Z2-9]{8}$/);
assert.ok((await svc('redeem', { code: r1.code })).error, 'a newer code replaces the older one');
const used = await svc('redeem', { code: `${r2.code.slice(0, 4)}-${r2.code.slice(4).toLowerCase()}` });
assert.equal(used.id, james.user);
assert.ok((await svc('redeem', { code: r2.code })).error, 'once only');
await svc('unredeem', { reset: used.reset });
assert.equal((await svc('redeem', { code: r2.code })).id, james.user, 'given back when the password was refused');
await svc('redeemed', { reset: used.reset });
const r3 = await cls(teacher, 'reset_code', { id: a.id, student: james.user });
await db.query(`update classroom.reset_codes set expires_at = now() - interval '1 second' where used_at is null`);
assert.ok((await svc('redeem', { code: r3.code })).error, 'expired');
for (let i = 0; i < 60; i++) await svc('redeem', { code: 'ZZZZZZZZ', address: '10.9.9.9' });
assert.equal((await svc('redeem', { code: 'ZZZZZZZZ', address: '10.9.9.9' })).limited, true);
ok('Only the managing teacher corrects names and gives reset codes, which are short-lived and work once');

// ------------------------------------------------------------------- limits
for (let i = 0; i < 150; i++) await cls(guest, 'peek', { code: 'AAAAAA' });
assert.match((await cls(guest, 'peek', { code: fresh.code })).join_error, /Too many/);
await db.query('delete from classroom.tries');

// -------------------------------------------------- the record, and its limits
const kinds = (await cls(teacher, 'student', { id: a.id, student: james.user })).history.map((e) => e.kind);
for (const k of ['registered', 'requested', 'approved', 'suspended', 'restored', 'removed', 'blocked', 'unblocked', 'name_changed', 'reset_code', 'password_reset'])
  assert.ok(kinds.includes(k), k);
const everything = JSON.stringify([await q('select * from classroom.events'), await q('select * from classroom.reset_codes'), await q('select * from classroom.tries')]);
for (const secret of [r1.code, r2.code, r3.code, 'Smith', 'smith', '10.0.0.1', 'invalid']) assert.ok(!everything.includes(secret), secret);
ok('The audit trail records each step without codes, names or addresses');

// ----------------------------------------------------------- set work for some
const some = await live(teacher, 'assign', { lesson: lesson.id, class_id: b.id, due: soon(5) });
await db.query('update lessons.sessions set students = $1 where id = $2', [[mia.user], some.id]);
await assert.rejects(live(james.user, 'state', { id: some.id }), /cannot open/);
assert.ok((await live(mia.user, 'state', { id: some.id })).title);
const mine = (await cls(mia.user, 'assigned')).find((x) => x.id === some.id);
assert.deepEqual([mine.kind, mine.status, mine.done, mine.teacher, mine.result], ['assessment', 'new', 0, (await q('select homework.name_of($1) n', [teacher]))[0].n, null]);
assert.ok(!(await cls(james.user, 'assigned')).some((x) => x.id === some.id));
ok('The list of assigned work shows each student only their own');

// ----------------------------------------- deleting a class or an account
await hw(teacher, 'delete_class', { id: b.id });
assert.equal((await find({ login_id: mia.login_id, address: 'x' })).limited ?? false, false);
await db.query('delete from auth.users where id = $1', [twin.user]);
assert.equal((await q('select count(*)::int n from classroom.accounts where user_id = $1', [twin.user]))[0].n, 0);
await db.query('select classroom.purge()');
ok('Accounts outlive a deleted class, and deleting an account clears its records');
console.log('Class registration: all checks passed');
