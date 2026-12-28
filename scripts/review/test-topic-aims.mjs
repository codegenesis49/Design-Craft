// Lesson aims on PGlite: every topic has them, who may read and change them,
// earlier wording is kept, and a lesson keeps its key questions.
//   node scripts/review/test-topic-aims.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { database, signUp, signUpTeacher, signInAnonymously, as } from './db.mjs';

const db = await database();
const one = async (sql, args = []) => Object.values((await db.query(sql, args)).rows[0])[0];
const read = (who) => as(db, who, () => one('select public.topic_aims()'));
const save = (who, list) => as(db, who, () => one('select public.topic_aims_save($1)', [JSON.stringify(list)]));
const ok = (name) => console.log('✓ ' + name);
const teacher = await signUpTeacher(db, 'teacher@example.test');
const admin = await signUpTeacher(db, 'admin@example.test');
await db.query(`update auth.users set raw_app_meta_data = raw_app_meta_data || '{"itcraft_admin": "true"}' where email = 'admin@example.test'`);
const pupil = await signUp(db, 'ada@example.test', { first_name: 'Ada', last_name: 'Bell' });
const guest = await signInAnonymously(db);

const rows = await read(teacher);
const gaps = await one(`select coalesce(string_agg(x, ', '), '') from (select 't|' || id x from qbank.topics union all select 's|' || unit_id || '|' || code from qbank.spec_refs where not (unit_id = 'j836-r050' and code = '1.1')) p where not exists (select 1 from lessons.topic_aims a where a.id = p.x)`);
assert.equal(gaps, '');
const seeded = (fs.readFileSync(path.resolve(import.meta.dirname, '../content/curriculum/topic-aims.txt'), 'utf8').match(/^\[/gm)).length;
assert.equal(rows.length, seeded);
for (const r of rows) for (const k of ['objectives', 'criteria', 'questions']) assert.ok(r[k].length >= 2 && r[k].every((x) => x.length < 200), r.id + k);
ok(`${rows.length} rows: every topic and point has objectives, criteria and questions`);

for (const who of [pupil, guest]) await assert.rejects(read(who), /Teacher access/);
await assert.rejects(read(null), /permission denied/);
const mind = rows.find((r) => r.id === 'b|ta1-mind'), change = { ...mind, questions: ['Why draw it?'] };
for (const who of [teacher, pupil, guest]) await assert.rejects(save(who, [change]), /Administrator access/);
for (const who of [teacher, admin, pupil, guest, null]) for (const t of ['topic_aims', 'topic_aims_history']) await as(db, who, () => assert.rejects(db.query(`select * from lessons.${t}`), /permission denied/));
ok('Teachers read, only administrators change, and the tables are closed');

const after = (await save(admin, [change])).find((r) => r.id === mind.id);
assert.deepEqual([after.questions, after.version, after.objectives], [['Why draw it?'], 2, mind.objectives]);
await assert.rejects(save(admin, [change]), /Someone else changed/);
const flow = rows.find((r) => r.id === 'b|ta1-flow');
await assert.rejects(save(admin, [{ ...flow, questions: ['New'] }, { ...after, criteria: [] }]), /1 to 12 lines/);
assert.deepEqual((await read(teacher)).find((r) => r.id === flow.id), flow);
await assert.rejects(save(admin, [{ ...flow, id: 't|nope' }]), /no topic called/);
await assert.rejects(save(admin, []), /nothing to save/);
// Changed with SQL, as an assistant connected to the database would.
await db.query(`update lessons.topic_aims set objectives = array['Changed in SQL'] where id = 'b|ta1-mind'`);
assert.equal(await one(`select version from lessons.topic_aims where id = 'b|ta1-mind'`), 3);
const kept = (await db.query(`select version, objectives, key_questions from lessons.topic_aims_history where aim_id = 'b|ta1-mind' order by version`)).rows;
assert.deepEqual(kept.map((k) => k.version), [1, 2]);
assert.deepEqual(kept[0].key_questions, mind.questions);
ok('All or nothing, no overwriting, and earlier wording is kept');

const sql = fs.readFileSync(path.resolve(import.meta.dirname, '../../supabase/migrations/20261231090200_topic_aims.sql'), 'utf8');
await db.exec(sql);
assert.deepEqual((await read(teacher)).find((r) => r.id === mind.id).objectives, ['Changed in SQL']);
ok('Running the migration again never replaces an edit');

const les = (action, payload) => as(db, teacher, () => one('select public.lessons($1, $2)', [action, JSON.stringify(payload)]));
const l = await les('save', { title: 'Mind maps', kind: 'lesson', unit: 'j836-r050', specs: ['1.1'], minutes: 50, details: { subtopics: ['ta1-mind'], objectives: mind.objectives, criteria: mind.criteria, key_questions: mind.questions }, list: [] });
assert.deepEqual((await les('get', { id: l.id })).details.key_questions, mind.questions);
ok('A lesson keeps its own key questions');
await db.close?.();
