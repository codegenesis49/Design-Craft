// Security review checks on PGlite (all migrations): node scripts/review/test-security.mjs
import assert from 'node:assert/strict';
import { database, signUp, signUpTeacher, signInAnonymously, as } from './db.mjs';
const db = await database();
const teacher = await signUpTeacher(db, 't@example.test');
const learner = await signUp(db, 'l@example.test');
const unconfirmed = await signUp(db, 'u@example.test', {}, false);
const guest = await signInAnonymously(db);
const guest2 = await signInAnonymously(db);
const wb = (action, payload = {}) =>
  db.query('select public.whiteboard($1, $2) v', [action, JSON.stringify(payload)]).then((r) => r.rows[0].v);
const live = (action, payload = {}) =>
  db.query('select public.itcraft_live($1, $2) v', [action, JSON.stringify(payload)]).then((r) => r.rows[0].v);
const count = (sql) => db.query(sql).then((r) => r.rows[0].n);

// Guest hosting: an anonymous user can host a capped session they own.
const g = await as(db, guest, () => wb('create_session', { title: 'Guest', retention_days: 365, expires_hours: 24, participant_limit: 100 }));
const row = (await db.query('select retention_days, participant_limit, extract(epoch from expires_at - now())::int as life from whiteboard.sessions where id=$1', [g.id])).rows[0];
assert.equal(row.retention_days, 1, 'guest retention capped');
assert.equal(row.participant_limit, 40, 'guest class size capped');
assert.ok(row.life <= 4 * 3600, 'guest session capped at 4 hours');
await as(db, guest, () => wb('teacher_state', { id: g.id }));
await as(db, guest2, () => assert.rejects(wb('teacher_state', { id: g.id }), /not found/));
await as(db, teacher, () => assert.rejects(wb('teacher_state', { id: g.id }), /not found/));
await as(db, null, () => assert.rejects(wb('create_session', {}), /guest session or sign in/));
await as(db, unconfirmed, () => assert.rejects(wb('create_session', {}), /guest session or sign in/));
// Teachers keep their full limits.
const t = await as(db, teacher, () => wb('create_session', { retention_days: 30, participant_limit: 60 }));
assert.equal((await db.query('select participant_limit from whiteboard.sessions where id=$1', [t.id])).rows[0].participant_limit, 60);
// Guests and learners stay out of teacher-only tools.
await as(db, guest, () => assert.rejects(live('create_game', { title: 'x' })));
await as(db, learner, () => assert.rejects(live('create_game', { title: 'x' })));
await as(db, guest, async () =>
  assert.equal((await db.query('select public.is_teacher() v')).rows[0].v, false));

// Failed joins return join_error and the attempt row is kept for the rate limit.
await db.exec(`set request.headers = '{"x-forwarded-for":"192.0.2.10"}'`);
await as(db, null, async () => {
  assert.match((await wb('join', { code: '000000', name: 'Ada' })).join_error, /Check the code/);
  assert.match((await live('join', { pin: '000000', nickname: 'Ada' })).join_error, /Check the game PIN/);
});
assert.equal(await count("select count(*)::int n from whiteboard.join_attempts where not ok"), 1);
assert.equal(await count("select count(*)::int n from itcraft_live.join_attempts where not ok"), 1);

// Private helpers are not callable by clients.
for (const role of ['anon', 'authenticated']) {
  const { rows } = await db.query(`
    select p.oid::regprocedure::text fn from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('whiteboard', 'itcraft_live') and has_function_privilege($1, p.oid, 'execute')`, [role]);
  assert.deepEqual(rows, [], role + ' can execute a private helper');
}
console.log('Security review checks passed: guest host caps and ownership, teacher-only tools, failed joins logged, helpers revoked');
