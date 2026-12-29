// supabase/optional/rollback_class_registration.sql puts every function back,
// keeps the data, and both migrations can be run again afterwards.
//   node scripts/review/test-class-rollback.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { database, signUp, signUpTeacher, as } from './db.mjs';

const at = (f) => fs.readFileSync(path.resolve(import.meta.dirname, '../../supabase', f), 'utf8');
const NEW = ['migrations/20270101090000_class_registration.sql', 'migrations/20270101090100_exam_assignments.sql'].map(at);
const db = await database(undefined, '^2027');
const defs = async () => Object.fromEntries((await db.query(`select p.oid::regprocedure::text n, regexp_replace(p.prosrc, '\\r', '', 'g') d from pg_proc p join pg_namespace s on s.oid = p.pronamespace
  where s.nspname in ('public', 'labs', 'homework', 'lessons', 'qbank') and p.prolang <> (select oid from pg_language where lanname = 'c')`)).rows.map((x) => [x.n, x.d]));
const hw = (who, action, p = {}) => as(db, who, async () => (await db.query('select public.homework($1, $2) v', [action, JSON.stringify(p)])).rows[0].v);
const before = await defs();
for (const f of NEW) await db.exec(f);
const t = await signUpTeacher(db, 't@example.test'), a = await signUp(db, 'a@example.test', { first_name: 'Ada', last_name: 'Bell' }), b = await signUp(db, 'b@example.test', { first_name: 'Ben', last_name: 'Cole' });
const c = await hw(t, 'save_class', { name: '7A', qualification: 'ocr-j277' });
await hw(a, 'join_class', { code: c.code });
await as(db, t, () => db.query(`select public.classroom('decide', $1)`, [JSON.stringify({ id: c.id, students: [a], decision: 'approve' })]));
await hw(b, 'join_class', { code: c.code });
const status = async () => (await db.query('select user_id, status from classroom.memberships')).rows.reduce((o, x) => ({ ...o, [x.user_id === a ? 'a' : 'b']: x.status }), {});
assert.deepEqual(await status(), { a: 'approved', b: 'pending' });

await db.exec(at('optional/rollback_class_registration.sql'));
const after = await defs();
for (const n of Object.keys(before)) assert.equal(after[n], before[n], n + ' is back as it was');
const [old] = await hw(t, 'classes');
assert.deepEqual(old.pupils.map((x) => x.name), ['Ada Bell'], 'a waiting student is still not in the class');
await assert.rejects(as(db, t, () => db.query(`select public.classroom('me', '{}')`)), /permission denied/);
console.log('✓ Every changed function is back as it was, and nobody waiting got in');
await hw(b, 'join_class', { code: c.code }); // the earlier site lets anyone with the code in
for (const f of NEW) await db.exec(f);
assert.deepEqual(await status(), { a: 'approved', b: 'approved' });
assert.equal((await as(db, t, () => db.query(`select public.classroom('class', $1) v`, [JSON.stringify({ id: c.id })]))).rows[0].v.students.length, 2);
console.log('✓ Both migrations can be run again afterwards');
