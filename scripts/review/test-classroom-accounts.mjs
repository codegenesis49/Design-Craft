// Email-free accounts against the real Supabase Auth server, a real PostgreSQL
// database and the Edge Function (see supabase-local.mjs for what it needs):
//   DENO=... GOTRUE=... node scripts/review/test-classroom-accounts.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { start } from './supabase-local.mjs';

const s = await start(Number(process.env.PORT_BASE ?? 54290));
const ok = (name) => console.log('✓ ' + name);
try {
  // Each client is a different computer.
  const computer = () => createClient(s.url, s.key, { auth: { persistSession: false, autoRefreshToken: false } });
  const ask = async (body, address = '10.1.1.1') => {
    const r = await fetch(s.url + '/functions/v1/classroom', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': address }, body: JSON.stringify(body) });
    return { status: r.status, ...(await r.json()) };
  };
  const rpc = async (client, fn, action, payload = {}) => {
    const { data, error } = await client.rpc(fn, { action, payload });
    if (error) throw new Error(error.message);
    return data;
  };
  const signedIn = async (session) => {
    const c = computer();
    const { error } = await c.auth.setSession(session);
    assert.equal(error, null);
    return c;
  };
  const sql = async (q, args) => (await s.pool.query(q, args)).rows;
  const PASS = 'violet-tractor-moon';

  await s.person('teacher@example.test', PASS, { first_name: 'Tess', last_name: 'Teacher' }, { itcraft_role: 'teacher' });
  await s.person('other@example.test', PASS, { first_name: 'Otto', last_name: 'Other' }, { itcraft_role: 'teacher' });
  const teacher = computer();
  assert.equal((await teacher.auth.signInWithPassword({ email: 'teacher@example.test', password: PASS })).error, null);
  const other = computer();
  await other.auth.signInWithPassword({ email: 'other@example.test', password: PASS });
  const manual = await rpc(teacher, 'homework', 'save_class', { name: '10A', qualification: 'ocr-j277' });
  const auto = await rpc(teacher, 'homework', 'save_class', { name: '10B', qualification: 'ocr-j277' });
  await rpc(teacher, 'classroom', 'save_settings', { id: auto.id, approval: 'automatic' });
  const row = async (cls, name) => (await rpc(teacher, 'classroom', 'class', { id: cls.id })).students.find((x) => x.name === name);

  // 1 and 3. Registration without an email, waiting for approval.
  const james = await ask({ action: 'register', code: manual.code, first_name: 'James', last_name: 'Smith', password: PASS });
  assert.equal(james.status, 'pending');
  assert.match(james.login_id, /^james\.smith\.\d{3}$/);
  const pc = await signedIn(james.session);
  const [account] = await sql(`select u.*, a.login_id from classroom.accounts a join auth.users u on u.id = a.user_id`);
  assert.match(account.email, /^[0-9a-f-]{36}@students\.itcraftlab\.invalid$/);
  assert.ok(account.email_confirmed_at);
  assert.doesNotMatch(account.email, /james|smith/i);
  assert.equal(s.mail.length, 0, 'no email is sent');
  assert.deepEqual((await rpc(pc, 'homework', 'me')).classes, []);
  assert.equal((await rpc(pc, 'classroom', 'me')).classes[0].status, 'pending');
  await rpc(teacher, 'classroom', 'decide', { id: manual.id, students: [account.id], decision: 'approve' });
  assert.deepEqual((await rpc(pc, 'homework', 'me')).classes.map((c) => c.name), ['10A']);
  ok('1, 3: registration without an email address, then approval by the teacher');

  // 2. Automatic approval.
  const mia = await ask({ action: 'register', code: auto.code.toLowerCase(), first_name: 'Mia', last_name: 'Jones', password: PASS });
  assert.equal(mia.status, 'approved');
  assert.deepEqual((await rpc(await signedIn(mia.session), 'homework', 'me')).classes.map((c) => c.name), ['10B']);
  ok('2: automatic approval');

  // 6, 14. Another computer, by login ID and by class code and name; wrong passwords.
  const byId = await ask({ action: 'sign_in', login_id: james.login_id.toUpperCase(), password: PASS });
  assert.equal((await (await signedIn(byId.session)).auth.getUser()).data.user.id, account.id);
  const byName = await ask({ action: 'sign_in', code: manual.code, first_name: ' james', last_name: 'SMITH', password: PASS });
  assert.equal(byName.login_id, james.login_id);
  const wrong = await ask({ action: 'sign_in', login_id: james.login_id, password: 'not-the-password' });
  const nobody = await ask({ action: 'sign_in', login_id: 'nobody.at.all.123', password: 'not-the-password' });
  const strangerName = await ask({ action: 'sign_in', code: manual.code, first_name: 'No', last_name: 'Body', password: 'not-the-password' });
  assert.equal(wrong.status, 401);
  assert.deepEqual(wrong, nobody);
  assert.deepEqual(wrong, strangerName);
  ok('6, 14: sign-in on another computer; a wrong password and an unknown student get the same answer');

  // 5. Two students with one name. Different passwords, then the same one.
  const second = await ask({ action: 'register', code: manual.code, first_name: 'James', last_name: 'Smith', password: 'copper-window-lake' });
  assert.notEqual(second.login_id, james.login_id);
  assert.equal((await ask({ action: 'sign_in', code: manual.code, first_name: 'James', last_name: 'Smith', password: 'copper-window-lake' })).login_id, second.login_id);
  assert.equal((await ask({ action: 'sign_in', code: manual.code, first_name: 'James', last_name: 'Smith', password: PASS })).login_id, james.login_id);
  const third = await ask({ action: 'register', code: manual.code, first_name: 'James', last_name: 'Smith', password: PASS });
  const unclear = await ask({ action: 'sign_in', code: manual.code, first_name: 'James', last_name: 'Smith', password: PASS });
  assert.equal(unclear.status, 401);
  assert.match(unclear.error, /login ID/);
  assert.equal((await ask({ action: 'sign_in', login_id: third.login_id, password: PASS })).login_id, third.login_id);
  ok('5: students with the same name are told apart, by login ID when their passwords match too');

  // Bad details make nothing.
  const count = async () => (await sql('select count(*)::int n from auth.users'))[0].n;
  const n = await count();
  for (const [bad, field] of [
    [{ password: 'short' }, 'password'], [{ password: 'password1' }, 'password'], [{ password: 'JamesBrown' }, 'password'], [{ password: 'x'.repeat(80) }, 'password'],
    [{ first_name: '  ' }, 'first_name'], [{ last_name: '123' }, 'last_name'], [{ code: 'ZZZZZZ' }, 'code'], [{ code: '' }, 'code'],
  ]) {
    const r = await ask({ action: 'register', code: manual.code, first_name: 'James', last_name: 'Brown', password: PASS, ...bad });
    assert.equal(r.field, field, JSON.stringify(bad));
  }
  assert.equal(await count(), n);

  // 8, 9, 10. Closed, expired, replaced.
  await rpc(teacher, 'classroom', 'save_settings', { id: auto.id, open: false });
  assert.match((await ask({ action: 'register', code: auto.code, first_name: 'A', last_name: 'B', password: PASS })).error, /not taking new students/);
  await rpc(teacher, 'classroom', 'save_settings', { id: auto.id, open: true });
  await sql(`update labs.classes set invite_expires_at = now() - interval '1 minute' where id = $1`, [auto.id]);
  assert.match((await ask({ action: 'register', code: auto.code, first_name: 'A', last_name: 'B', password: PASS })).error, /expired/);
  const renewed = await rpc(teacher, 'classroom', 'new_code', { id: auto.id });
  assert.match((await ask({ action: 'register', code: auto.code, first_name: 'A', last_name: 'B', password: PASS })).error, /no longer in use/);
  assert.equal((await ask({ action: 'sign_in', code: auto.code, first_name: 'Mia', last_name: 'Jones', password: PASS })).login_id, mia.login_id, 'the code Mia remembers still signs her in');
  assert.equal((await ask({ action: 'sign_in', code: renewed.code, first_name: 'Mia', last_name: 'Jones', password: PASS })).login_id, mia.login_id);
  assert.equal(await count(), n);
  ok('8, 9, 10: closed, expired and replaced invitations make no account; a new code locks nobody out');

  // 7. A forgotten password.
  await assert.rejects(rpc(other, 'classroom', 'reset_code', { id: manual.id, student: account.id }), /Class not found/);
  const { code } = await rpc(teacher, 'classroom', 'reset_code', { id: manual.id, student: account.id });
  assert.equal((await ask({ action: 'reset', code, password: 'short' })).field, 'password', 'a weak password does not use the code up');
  const fresh = await ask({ action: 'reset', code: code.toLowerCase(), password: 'orange-lantern-fox' });
  assert.equal(fresh.login_id, james.login_id);
  assert.ok(fresh.session);
  assert.match((await ask({ action: 'reset', code, password: 'another-good-one' })).error, /not right, or it has run out/);
  assert.equal((await ask({ action: 'sign_in', login_id: james.login_id, password: PASS })).status, 401, 'the old password has gone');
  assert.equal((await ask({ action: 'sign_in', login_id: james.login_id, password: 'orange-lantern-fox' })).login_id, james.login_id);
  const refreshed = await pc.auth.refreshSession();
  assert.ok(refreshed.error, 'sessions from before the reset have ended');
  assert.equal((await pc.auth.getUser()).error !== null, true);
  ok('7: a reset code works once, ends old sessions and only comes from the managing teacher');

  // A student can also change their own password while signed in.
  const mine = await signedIn(fresh.session);
  assert.equal((await mine.auth.updateUser({ password: 'maple-kettle-star' })).error, null);
  assert.equal(s.mail.length, 0);

  // 11, 12. Access follows the teacher's choice while the student stays signed in.
  for (const [to, sees] of [['suspend', 0], ['restore', 1], ['remove', 0], ['restore', 1], ['block', 0]]) {
    await rpc(teacher, 'classroom', 'set_status', { id: manual.id, student: account.id, to });
    assert.equal((await rpc(mine, 'homework', 'me')).classes.length, sees, to);
  }
  assert.ok((await ask({ action: 'sign_in', login_id: james.login_id, password: 'maple-kettle-star' })).session, 'the account itself is never deleted');
  ok('11, 12: suspend, restore, remove and block take effect at once in a session already open');

  // 13. More classes with one account.
  const joined = await rpc(mine, 'classroom', 'join', { code: renewed.code });
  assert.equal(joined.status, 'approved');
  assert.deepEqual((await rpc(mine, 'homework', 'me')).classes.map((c) => c.name), ['10B']);
  ok('13: the same account joins another class');

  // Nobody can become someone else by asking.
  const forged = await (await fetch(s.url + '/rest/v1/rpc/classroom_service', { method: 'POST', headers: { apikey: s.key, authorization: 'Bearer ' + fresh.session.access_token, 'content-type': 'application/json' }, body: '{"action":"find","payload":{"login_id":"x"}}' })).json();
  assert.match(forged.message, /permission denied/);
  await assert.rejects(rpc(mine, 'classroom', 'class', { id: manual.id }), /Teacher access|Class not found/);

  // 21, 22. The other ways in are as they were.
  const visitor = computer();
  const signUp = await visitor.auth.signUp({ email: 'indy@example.test', password: PASS, options: { data: { first_name: 'Indy', last_name: 'Learner' } } });
  assert.equal(signUp.error, null);
  assert.equal(signUp.data.session, null, 'email accounts still confirm their address');
  assert.equal(s.mail.length, 1);
  assert.equal((await visitor.auth.signInWithPassword({ email: 'indy@example.test', password: PASS })).error.code, 'email_not_confirmed');
  assert.ok((await computer().auth.signInAnonymously()).data.session, 'guests still work');
  assert.equal((await ask({ action: 'sign_in', login_id: 'teacher@example.test', password: PASS })).status, 401, 'a teacher signs in with their email, not here');
  ok('21, 22: teachers, independent learners and guests sign in as before; email confirmation is still on');

  // A whole class behind one school address registers and signs in together.
  const names = Array.from({ length: 32 }, (_, i) => 'Pupil' + String.fromCharCode(65 + (i % 26)) + (i > 25 ? 'x' : ''));
  const all = await Promise.all(names.map((f) => ask({ action: 'register', code: renewed.code, first_name: f, last_name: 'Class', password: PASS }, '10.2.2.2')));
  assert.deepEqual([...new Set(all.map((x) => x.status))], ['approved'], JSON.stringify(all.find((x) => x.error)));
  assert.equal(new Set(all.map((x) => x.login_id)).size, 32);
  ok('32 students register at the same moment from one school address');

  // Ten wrong passwords for one student, then a wait.
  let last;
  for (let i = 0; i < 11; i++) last = await ask({ action: 'sign_in', login_id: mia.login_id, password: 'guess-number-' + i }, '10.3.3.3');
  assert.equal(last.status, 429);
  ok('Guessing one student\'s password is stopped after ten tries');

  // Secrets: not in the database, not in any log.
  const tables = (await sql(`select schemaname || '.' || tablename t from pg_tables where schemaname in ('public', 'classroom', 'labs', 'homework')`)).map((r) => r.t);
  let stored = '';
  for (const t of tables) stored += JSON.stringify(await sql(`select * from ${t}`));
  const users = JSON.stringify(await sql('select * from auth.users'));
  for (const secret of [PASS, 'orange-lantern-fox', 'maple-kettle-star', code, 'guess-number-3']) {
    assert.ok(!stored.includes(secret), 'tables: ' + secret);
    assert.ok(!users.includes(secret), 'auth: ' + secret);
    assert.ok(!s.fn.log.includes(secret), 'function log: ' + secret);
    assert.ok(!s.auth.log.includes(secret), 'auth log: ' + secret);
  }
  ok('Passwords and reset codes are in no table and no log');
  console.log('Classroom accounts: all checks passed');
} finally {
  await s.stop();
}
