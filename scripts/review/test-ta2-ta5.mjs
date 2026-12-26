// Topics 2 to 5 and the repairs to existing questions, on PGlite with every migration:
//   node scripts/review/test-ta2-ta5.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { database, signUp, as } from './db.mjs';

const db = await database();
const one = async (sql, args = []) => Object.values((await db.query(sql, args)).rows[0])[0];
const all = async (sql) => (await db.query(sql)).rows;
const ok = (name) => console.log('✓ ' + name);
const admin = await signUp(db, 'admin@example.test', {}, true, { itcraft_admin: true });
const call = (fn, action, payload) => as(db, admin, () => one(`select public.${fn}($1, $2)`, [action, JSON.stringify(payload)]));

const fresh = await all(`select id, status, family_id from qbank.questions where id ~ '^ta[2-5]-'`);
assert.equal(fresh.length, 83);
assert.ok(fresh.every((q) => q.status === 'draft'));
assert.equal(await one(`select count(*)::int from lessons.topic_pages where unit_id = 'j836-r050' and spec_ref ~ '^[2-5]' and status = 'draft' and body ->> 'continuous' = 'true'`), 24);
ok('24 lessons and 83 questions arrive as drafts');

for (const { id } of fresh) assert.deepEqual((await call('question_admin', 'question', { id })).problems ?? [], [], id);
const touched = (await all(`select q.id from qbank.questions q where q.version > 1`)).map((r) => r.id);
// Some older questions never had a model answer. That is not new.
for (const id of touched) assert.deepEqual(((await call('question_admin', 'question', { id })).problems ?? []).filter((p) => p !== 'Add a model answer.'), [], id);
ok(`the new questions and the ${touched.length} changed ones pass the publishing checks`);

const q = async (id) => (await all(`select * from qbank.questions where id = '${id}'`))[0];
assert.match((await q('cn-22')).prompt, /^Elm Tree Surgery is a doctors’ surgery\. It stores[^]+\n\nWhich two are responsibilities/);
assert.match((await q('sr-14a')).prompt, /^ReadWell is an app[^]+touchscreen kiosk/);
assert.ok(!JSON.stringify((await q('os-13a')).accepted).includes('mouse'));
assert.ok(!JSON.stringify((await q('gep1-9')).accepted).includes('scareware'));
assert.deepEqual((await q('rev-9')).answer.rows[0][1].bank, ['Two-factor authentication']);
assert.equal((await q('bl-11c')).kind, 'written');
assert.match((await q('gep1-14a')).prompt, /distribution channel/);
assert.equal((await q('tl-a06')).spec_ref, '5.5');
assert.ok((await all(`select prompt from qbank.questions where prompt like '%R050 section%' and topic_id ~ 'ta[2-5]'`)).length === 0);
ok('organisations are introduced, and the marking corrections are in place');

// ta4hw-9b was reworded on the live site before these migrations.
const loose = (await all(`select id, prompt from qbank.questions where topic_id ~ 'ta[2-5]' and scenario_id is not null`)).filter((x) => x.prompt.length < 60 && x.id !== 'ta4hw-9b');
assert.deepEqual(loose, []);
const alone = await all(`select id from qbank.questions where unit_id = 'j836-r050' and topic_id ~ 'ta[2-5]' and family_id is null and id ~ '^ta[2-5]-'`);
console.log('  no similar question:', alone.map((x) => x.id).join(' '));
const missing = await one(`select count(*)::int from qbank.families f where id like 'r050.%' and not exists (select 1 from qbank.questions where family_id = f.id)`);
assert.equal(missing, 0);
assert.equal((await q('se-12a')).family_id, (await q('cn-19a')).family_id);
ok('similar questions share a family');

const before = await one(`select md5(string_agg(q::text, '' order by id)) from (select id, prompt, content, answer, accepted, version, family_id from qbank.questions) q`);
const dir = path.resolve(import.meta.dirname, '../../supabase/migrations');
for (const f of fs.readdirSync(dir).filter((f) => f.startsWith('20261229'))) await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
assert.equal(await one(`select md5(string_agg(q::text, '' order by id)) from (select id, prompt, content, answer, accepted, version, family_id from qbank.questions) q`), before);
ok('running the migrations twice changes nothing');
