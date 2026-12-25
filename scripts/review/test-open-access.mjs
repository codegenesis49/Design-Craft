// ExamPrep without an account: what the switch opens, and what stays closed.
//   node scripts/review/test-open-access.mjs
import assert from 'node:assert/strict';
import { as, database, signUp } from './db.mjs';

const db = await database();
const pupil = await signUp(db, 'pupil@example.org');
const admin = await signUp(db, 'admin@example.org', {}, true, { itcraft_admin: true });
const one = async (sql, args = []) => Object.values((await db.query(sql, args)).rows[0])[0];
const ids = (await db.query(`select id from qbank.questions where status = 'published' and visibility = 'practice' order by id limit 240`)).rows.map((r) => r.id);
const draft = await one(`select id from qbank.questions where status = 'draft' limit 1`);
const get = (uid, list) => as(db, uid, () => one('select public.examprep_questions($1)', [list]));
const catalogue = (known = null) => as(db, null, () => one('select public.examprep_catalogue($1)', [known]));
const ok = (t) => console.log('✓ ' + t);

let c = await catalogue();
assert.equal(c.open, true);
assert.ok(c.questions.every((q) => q.sample));
assert.equal((await get(null, ids.slice(0, 80))).questions.length, 80);
assert.equal((await get(null, [draft])).questions.length, 0);
ok('a visitor opens every published question, and no draft');

for (let i = 0; i < 240; i += 80) assert.equal((await get(pupil, ids.slice(i, i + 80))).questions.length, 80);
ok('a pupil can open more than 150 in a day');

for (const uid of [null, pupil]) await assert.rejects(as(db, uid, () => db.query('select public.examprep_access(false)')));
await assert.rejects(as(db, pupil, () => db.query('update qbank.settings set open_access = false')));
await assert.rejects(as(db, null, () => db.query(`select public.examprep_secure('start', '{"paper":"mock-02"}')`)));
ok('only an administrator can use the switch, and protected papers still need an account');

assert.deepEqual(await as(db, admin, () => one('select public.examprep_access(false)')), { open: false });
const before = c.stamp;
c = await catalogue(before);
assert.equal(c.unchanged, undefined);
assert.equal(c.open, false);
const topics = new Set(c.questions.map((q) => q.unit + q.topic)).size;
assert.ok(c.questions.filter((q) => q.sample).length <= topics * 3);
assert.ok((await get(null, ids.slice(0, 80))).questions.length < 80);
const second = await signUp(db, 'second@example.org');
let opened = 0;
for (let i = 0; i < 240; i += 80) opened += (await get(second, ids.slice(i, i + 80))).questions.length;
assert.equal(opened, 150);
ok('switched off: the free sample and the 150 a day are back, and browsers fetch the new list');
process.exit(0);
