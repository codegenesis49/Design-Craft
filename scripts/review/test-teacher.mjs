import assert from 'node:assert/strict';
import { database, signUp, as } from './db.mjs';
const db = await database();
const teacher = await signUp(db, 't@example.test', { account_type: 'teacher', display_name: 'Ms T' });
const learner = await signUp(db, 'l@example.test', { account_type: 'independent_learner' });
const unverified = await signUp(db, 'u@example.test', { account_type: 'teacher' }, false);
const q = (sql, p) => db.query(sql, p).then((r) => r.rows);
await as(db, teacher, async () => {
  assert.equal((await q('select public.is_teacher() v'))[0].v, true);
  assert.equal((await q('select account_type from public.profiles'))[0].account_type, 'teacher');
  await assert.rejects(q("update public.profiles set account_type='teacher'"));
});
await as(db, learner, async () => {
  assert.equal((await q('select public.is_teacher() v'))[0].v, false);
  assert.equal((await q('select * from public.profiles')).length, 1, 'reads only own profile');
  await assert.rejects(q("update public.profiles set account_type='teacher' where id=$1", [learner]));
  await assert.rejects(q("insert into public.profiles(id, account_type) values ($1,'teacher')", [learner]));
  assert.equal((await q("select public.request_teacher_access('School','') v"))[0].v, 'pending');
  assert.equal((await q('select public.is_teacher() v'))[0].v, false, 'request does not promote');
});
// Editing user_metadata later never changes the role.
await db.query(`update auth.users set raw_user_meta_data='{"account_type":"teacher"}' where id=$1`, [learner]);
await as(db, learner, async () =>
  assert.equal((await q('select public.is_teacher() v'))[0].v, false));
await as(db, unverified, async () =>
  assert.equal((await q('select public.is_teacher() v'))[0].v, false, 'unverified email'));
await as(db, null, async () => {
  await assert.rejects(q('select public.is_teacher()'));
  await assert.rejects(q('select * from public.profiles'));
});
console.log('Teacher profiles, RLS and onboarding checks passed');
