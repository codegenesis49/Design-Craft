// Teacher role, profiles and onboarding on PGlite: node scripts/review/test-teacher.mjs
import assert from 'node:assert/strict';
import { database, signUp, signUpTeacher, as } from './db.mjs';
const db = await database();
const approved = await signUpTeacher(db, 't@example.test', { display_name: 'Ms T' });
const selfChosen = await signUp(db, 's@example.test', { account_type: 'teacher' });
const learner = await signUp(db, 'l@example.test', { account_type: 'independent_learner' });
const unverified = await signUp(db, 'u@example.test', { account_type: 'teacher' }, false, { itcraft_role: 'teacher' });
const q = (sql, p) => db.query(sql, p).then((r) => r.rows);
await as(db, approved, async () => {
  assert.equal((await q('select public.is_teacher() v'))[0].v, true, 'administrator-approved teacher');
  await assert.rejects(q("update public.profiles set account_type='teacher'"));
});
// Choosing "teacher" on the sign-up form is client-controlled metadata: it
// files a pending request and never grants the role by itself.
await as(db, selfChosen, async () => {
  assert.equal((await q('select public.is_teacher() v'))[0].v, false, 'self-chosen teacher is not a teacher');
  assert.equal((await q('select account_type from public.profiles'))[0].account_type, 'independent_learner');
  assert.equal((await q('select status from public.teacher_access_requests'))[0].status, 'pending');
});
await as(db, learner, async () => {
  assert.equal((await q('select public.is_teacher() v'))[0].v, false);
  assert.equal((await q('select * from public.profiles')).length, 1, 'reads only own profile');
  assert.equal((await q('select * from public.teacher_access_requests')).length, 0);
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
// Approval: an administrator grants the protected role.
await db.query(`update auth.users set raw_app_meta_data = raw_app_meta_data || '{"itcraft_role":"teacher"}' where id=$1`, [selfChosen]);
await as(db, selfChosen, async () =>
  assert.equal((await q("select public.request_teacher_access('','') v"))[0].v, 'approved'));
await as(db, null, async () => {
  await assert.rejects(q('select public.is_teacher()'));
  await assert.rejects(q('select * from public.profiles'));
});
console.log('Teacher role, profiles, RLS and onboarding checks passed');
