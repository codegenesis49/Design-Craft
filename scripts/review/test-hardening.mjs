// Permission checks for 20261222140000_security_hardening.sql, with made-up
// accounts in a throwaway database. No real project is contacted.
//   node scripts/review/test-hardening.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { as, database, signInAnonymously, signUp, signUpTeacher } from './db.mjs';

const db = await database();
const from = (h) => db.exec(`select set_config('request.headers', '${JSON.stringify(h)}', false)`);
const rpc = (uid, fn, action, payload = {}) =>
  as(db, uid, async () => (await db.query(`select public.${fn}($1, $2) v`, [action, payload])).rows[0].v);
const q = async (sql, args) => (await db.query(sql, args)).rows;
const teacher = await signUpTeacher(db, 'teacher@example.test');
const other = await signUpTeacher(db, 'other@example.test');
const pupil = await signUp(db, 'pupil@example.test');
const guest = await signInAnonymously(db);

// --- addresses --------------------------------------------------------------
const client = async (h) => (await from(h), (await q('select guard.client() v'))[0].v);
assert.equal(await client({ 'x-forwarded-for': '9.9.9.9, 192.0.2.1', 'cf-connecting-ip': '192.0.2.1' }), '192.0.2.1', 'a made-up first entry is ignored');
assert.equal(await client({ 'x-forwarded-for': '192.0.2.7, 10.0.0.1' }), '192.0.2.7');
assert.equal(await client({ 'cf-connecting-ip': '2001:db8:1:2:aaaa::1' }), await client({ 'cf-connecting-ip': '2001:db8:1:2:bbbb::9' }));
assert.equal(await client({ 'cf-connecting-ip': 'not an address' }), 'not an address');
await assert.rejects(as(db, pupil, () => db.query('select guard.client()')));

// --- a whole school behind one address ---------------------------------------
await from({ 'cf-connecting-ip': '198.51.100.4' });
const boards = [];
for (let i = 0; i < 4; i++) {
  const t = await signUpTeacher(db, `t${i}@example.test`);
  boards.push(await rpc(t, 'whiteboard', 'create_session', { title: 'Lesson', participant_limit: 100 }));
}
for (let i = 0; i < 300; i++) {
  const r = await rpc(null, 'whiteboard', 'join', { code: boards[i % 4].code, name: 'Pupil ' + i });
  assert.ok(r.token, `whiteboard pupil ${i + 1} of 300 joins`);
}
for (let i = 0; i < 149; i++) await rpc(null, 'whiteboard', 'join', { code: '000000', name: 'Typo' });
assert.ok((await rpc(null, 'whiteboard', 'join', { code: boards[0].code, name: 'After typos' })).token);
await rpc(null, 'whiteboard', 'join', { code: '000000', name: 'Typo' });
await assert.rejects(rpc(null, 'whiteboard', 'join', { code: boards[0].code, name: 'Guesser' }), /Too many attempts/);
await from({ 'cf-connecting-ip': '198.51.100.4', 'x-forwarded-for': '1.2.3.4' });
await assert.rejects(rpc(null, 'whiteboard', 'join', { code: boards[0].code, name: 'Guesser' }), /Too many attempts/, 'a made-up address does not reset the limit');
await from({ 'cf-connecting-ip': '198.51.100.5' });
assert.ok((await rpc(null, 'whiteboard', 'join', { code: boards[0].code, name: 'Other school' })).token);

const topics = await q('select id from itcraft_live.topics limit 1');
const live = await q(
  `insert into itcraft_live.games (host_id, title, pin, settings) values ($1, 'Quiz', '123456', '{"count":5,"topic":"x"}'), ($1, 'Quiz 2', '654321', '{"count":5}') returning id`,
  [teacher],
);
assert.ok(topics.length && live.length === 2);
for (let i = 0; i < 120; i++)
  assert.ok((await rpc(null, 'itcraft_live', 'join', { pin: i % 2 ? '123456' : '654321', nickname: 'Player ' + i })).token, `live player ${i + 1} of 120 joins`);
for (let i = 0; i < 150; i++) await rpc(null, 'itcraft_live', 'join', { pin: '000000', nickname: 'Typo' });
await assert.rejects(rpc(null, 'itcraft_live', 'join', { pin: '123456', nickname: 'Guesser' }), /Too many attempts/);

// --- guest hosts -------------------------------------------------------------
const mine = await rpc(guest, 'whiteboard', 'create_session', { title: 'Guest', participant_limit: 500 });
await rpc(guest, 'whiteboard', 'update_session', { id: mine.id, participant_limit: 100 });
assert.equal((await q('select participant_limit n from whiteboard.sessions where id = $1', [mine.id]))[0].n, 40, 'a guest stays at 40 pupils');
const theirs = await rpc(teacher, 'whiteboard', 'create_session', { title: 'Teacher' });
await rpc(teacher, 'whiteboard', 'update_session', { id: theirs.id, participant_limit: 100 });
assert.equal((await q('select participant_limit n from whiteboard.sessions where id = $1', [theirs.id]))[0].n, 100, 'a teacher can still have 100');
for (const action of ['teacher_state', 'update_session', 'end', 'delete_session', 'report'])
  for (const [who, id] of [[guest, theirs.id], [other, theirs.id], [teacher, mine.id], [pupil, theirs.id]])
    await assert.rejects(rpc(who, 'whiteboard', action, { id }), undefined, `${action} on someone else's session`);
await assert.rejects(rpc(guest, 'itcraft_live', 'create_game', {}), undefined, 'guests do not host ITCraft Live');
await assert.rejects(rpc(guest, 'homework', 'create_class', { name: 'X' }), undefined, 'guests have no permanent classes');
await assert.rejects(rpc(guest, 'question_admin', 'start'), undefined);

// --- roles -------------------------------------------------------------------
const ask = (uid) => as(db, uid, async () => (await db.query(`select public.request_teacher_access('School', '') v`)).rows[0].v);
const unverified = await signUp(db, 'new@example.test', { account_type: 'teacher', itcraft_role: 'teacher', itcraft_admin: true }, false);
await assert.rejects(ask(guest), /Verify your email/);
await assert.rejects(ask(unverified), /Verify your email/);
await assert.rejects(ask(null));
assert.equal(await ask(pupil), 'pending');
await db.query(`update public.teacher_access_requests set status = 'declined', reviewed_at = now() where user_id = $1`, [pupil]);
assert.equal(await ask(pupil), 'declined', 'a declined request cannot be reopened straight away');
await db.query(`update public.teacher_access_requests set reviewed_at = now() - interval '31 days' where user_id = $1`, [pupil]);
assert.equal(await ask(pupil), 'pending');
await assert.rejects(as(db, pupil, () => db.query(`update public.teacher_access_requests set status = 'approved'`)));
await assert.rejects(as(db, pupil, () => db.query(`update auth.users set raw_app_meta_data = '{"itcraft_role":"teacher"}'`)));
await db.query(`update auth.users set email_confirmed_at = now() where id = $1`, [unverified]);
await as(db, unverified, async () => {
  assert.equal((await db.query('select public.is_teacher() v')).rows[0].v, false, 'the sign-up form cannot grant a role');
  assert.equal((await db.query('select public.is_content_admin() v')).rows[0].v, false);
});

// --- answer keys -------------------------------------------------------------
// Results are released, the exam is opened again, and a pupil starts it.
const exam = await rpc(teacher, 'examprep', 'create', {
  title: 'Test', minutes: 60,
  items: [{ ref: 'x', kind: 'choice', marks: 1, content: { prompt: 'Which?', options: ['A', 'B'] }, key: { answer: 1 } }],
});
await rpc(teacher, 'examprep', 'set_status', { id: exam.id, status: 'open' });
await rpc(teacher, 'examprep', 'release', { id: exam.id });
await db.query(`update examprep.exams set status = 'open' where id = $1`, [exam.id]);
const sitting = await rpc(pupil, 'examprep', 'join', { code: exam.code, name: 'Ada' });
assert.deepEqual(await rpc(pupil, 'examprep', 'my_result', { attempt: sitting.attempt }), { released: false }, 'no key before handing in');
await rpc(pupil, 'examprep', 'submit', { attempt: sitting.attempt });
assert.equal((await rpc(pupil, 'examprep', 'my_result', { attempt: sitting.attempt })).items[0].key.answer, 1);
await assert.rejects(rpc(guest, 'examprep', 'my_result', { attempt: sitting.attempt }), /not found/);

// --- class codes ---------------------------------------------------------------
const klass = await rpc(teacher, 'labs', 'create_class', { name: '10A', qualification: 'ocr-j277' });
assert.ok((await rpc(pupil, 'labs', 'join_class', { code: klass.joinCode, name: 'Ada' })).id);
for (let i = 0; i < 10; i++) assert.match((await rpc(pupil, 'labs', 'join_class', { code: 'ZZZZZZ' })).join_error, /not recognised/);
assert.match((await rpc(pupil, 'labs', 'join_class', { code: klass.joinCode })).join_error, /Too many/);

// --- tables ------------------------------------------------------------------
const loose = await q(`select table_name, grantee, privilege_type from information_schema.role_table_grants
  where table_schema = 'public' and grantee in ('anon', 'authenticated') and privilege_type in ('TRUNCATE', 'TRIGGER', 'REFERENCES')`);
assert.deepEqual(loose, []);
const open = await q(`select n.nspname || '.' || c.relname t from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where c.relkind = 'r' and not c.relrowsecurity and n.nspname not in ('pg_catalog', 'information_schema', 'auth', 'extensions')`);
assert.deepEqual(open, [], 'every table has row level security');
const reach = await q(`select n.nspname, r.rolname from pg_namespace n cross join pg_roles r
  where r.rolname in ('anon', 'authenticated') and has_schema_privilege(r.rolname, n.nspname, 'usage')
    and n.nspname in ('whiteboard', 'itcraft_live', 'examprep', 'labs', 'qbank', 'homework', 'logicbank', 'guard', 'usage', 'classroom', 'lessons')`);
assert.deepEqual(reach, [], 'private schemas are closed to browsers');
const unsafe = await q(`select p.oid::regprocedure::text f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where p.prosecdef and n.nspname not in ('pg_catalog', 'information_schema')
    and not coalesce(p.proconfig::text ~ 'search_path=', false)`);
assert.deepEqual(unsafe, [], 'every SECURITY DEFINER function fixes its search_path');

// The migration can be run again without changing anything. (Class registration
// later adds a check to request_teacher_access, so that one is left out.)
const file = path.resolve(import.meta.dirname, '../../supabase/migrations/20261222140000_security_hardening.sql');
const hash = async () => (await q(`select md5(string_agg(md5(prosrc), '' order by oid)) h from pg_proc where pronamespace::regnamespace::text in ('public', 'whiteboard', 'guard') and proname <> 'request_teacher_access'`))[0].h;
const before = await hash();
await db.exec(fs.readFileSync(file, 'utf8'));
assert.equal(await hash(), before);
console.log('Security hardening: all checks passed');
