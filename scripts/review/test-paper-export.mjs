// Who may print what: the paper export function on the real migrations.
//   node scripts/review/test-paper-export.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { database, signUp, signUpTeacher, as } from './db.mjs';

const db = await database();
await db.exec(fs.readFileSync(path.resolve(import.meta.dirname, '../../supabase/migrations/20270102090000_paper_export.sql'), 'utf8')); // twice is safe
const ok = (name) => console.log('✓ ' + name);
const q = async (sql, args = []) => (await db.query(sql, args)).rows;
const rpc = (fn) => (who, action, payload = {}) => as(db, who, async () => (await db.query(`select public.${fn}($1, $2) v`, [action, JSON.stringify(payload)])).rows[0].v);
const [paper, lessons] = ['paper_export', 'lessons'].map(rpc);
const teacher = await signUpTeacher(db, 't@example.test');
const other = await signUpTeacher(db, 'o@example.test');
const admin = await signUpTeacher(db, 'a@example.test');
await db.query(`update auth.users set raw_app_meta_data = raw_app_meta_data || '{"itcraft_admin":"true"}' where id = $1`, [admin]);
const pupil = await signUp(db, 'p@example.test', { first_name: 'Ada', last_name: 'Bell' });

for (const [action, load] of [['papers'], ['paper', { id: 'gep1' }], ['questions', { list: [{ id: 'gep1-01a' }] }], ['settings'], ['rules']]) {
  await assert.rejects(paper(pupil, action, load), /Teacher access/);
  await assert.rejects(paper(null, action, load), /permission denied|Teacher access/);
}
for (const t of ['qbank.export_rules', 'lessons.paper_settings']) for (const who of [pupil, teacher, null]) await assert.rejects(as(db, who, () => db.query(`select * from ${t}`)), /permission denied/);
ok('Students and visitors cannot reach papers, answers or settings');

const list = await paper(teacher, 'papers');
assert.deepEqual(list.map((x) => x.id).sort(), (await q(`select id from qbank.papers where status = 'published' and visibility = 'practice' order by id`)).map((x) => x.id));
for (const { id } of list) {
  const x = await paper(teacher, 'paper', { id }), ids = x.paper.sections.flatMap((s) => s.items.map((i) => i.id));
  assert.equal(x.questions.length, new Set(ids).size, id + ': every question comes with it');
  const need = new Set([...x.questions.map((r) => r.scenario), ...x.paper.sections.map((s) => s.context)].filter(Boolean)), have = new Set(x.scenarios.map((s) => s.id));
  for (const s of need) assert.ok(have.has(s), id + ' scenario ' + s);
  assert.ok(x.questions.every((r) => r.answer !== undefined && r.provenance === undefined));
  assert.ok(x.unit.title && x.unit.course);
}
ok(`All ${list.length} published papers come whole: questions, answers and scenarios`);

const secret = (await q(`select id from qbank.papers where visibility = 'protected'`))[0].id, draft = (await q(`select id from qbank.papers where status = 'draft' and visibility = 'practice'`))[0].id;
await assert.rejects(paper(teacher, 'paper', { id: draft }), /not available/);
await db.query(`update qbank.papers set status = 'published' where id = $1`, [secret]);
await assert.rejects(paper(teacher, 'paper', { id: secret }), /not available/);
await assert.rejects(paper(teacher, 'set_rule', { entity: 'paper', id: secret, allow: true }), /Administrator/);
await db.query(`update qbank.papers set feedback_released_at = now() where id = $1`, [secret]);
assert.ok((await paper(teacher, 'papers')).some((x) => x.id === secret), 'released');
await paper(admin, 'set_rule', { entity: 'paper', id: 'gep1', allow: false, reason: 'Copyright' });
assert.ok(!(await paper(teacher, 'papers')).some((x) => x.id === 'gep1'));
await assert.rejects(paper(teacher, 'paper', { id: 'gep1' }), /not available/);
await paper(admin, 'set_rule', { entity: 'paper', id: 'gep1', allow: true });
const one = (await paper(teacher, 'paper', { id: 'gep1' })).questions[0].id;
await paper(admin, 'set_rule', { entity: 'question', id: one, allow: false });
assert.ok(!(await paper(teacher, 'paper', { id: 'gep1' })).questions.some((x) => x.id === one));
assert.equal((await paper(teacher, 'questions', { list: [{ id: one }] })).questions.length, 0);
await paper(admin, 'set_rule', { entity: 'question', id: one, allow: true });
await assert.rejects(paper(admin, 'set_rule', { entity: 'paper', id: 'nope', allow: true }), /Choose/);
ok('Drafts and protected papers stay back until released, and a paper or question can be held back');

const hidden = (await q(`select id from qbank.questions where visibility = 'protected' limit 1`))[0].id, unready = (await q(`select id from qbank.questions where status = 'draft' and visibility = 'practice' limit 1`))[0].id;
assert.equal((await paper(teacher, 'questions', { list: [{ id: hidden }, { id: unready }] })).questions.length, 0);
const before = (await q('select prompt, version from qbank.questions where id = $1', [one]))[0];
await db.query(`update qbank.questions set prompt = 'Changed later?' where id = $1`, [one]);
const now = (await paper(teacher, 'questions', { list: [{ id: one }] })).questions[0], then = (await paper(teacher, 'questions', { list: [{ id: one, v: before.version }] })).questions[0];
assert.equal(now.prompt, 'Changed later?'); assert.equal(then.prompt, before.prompt); assert.equal(then.latest, now.version);
ok('A saved paper keeps the version of a question it was made with');

const mine = await lessons(teacher, 'copy_question', { question: one });
const got = await paper(teacher, 'questions', { list: [{ id: mine.id, mine: true, v: 1 }] });
assert.equal(got.mine.length, 1); assert.equal(got.mine[0].id, mine.id);
assert.equal((await paper(other, 'questions', { list: [{ id: mine.id, mine: true }] })).mine.length, 0);
ok("A teacher's own questions print for that teacher only");

const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
await paper(teacher, 'save_settings', { look: { school: 'A school', size: 12 }, logo: png });
assert.deepEqual(await paper(teacher, 'settings'), { look: { school: 'A school', size: 12 }, logo: png });
assert.deepEqual(await paper(other, 'settings'), { look: {}, logo: null });
await paper(teacher, 'save_settings', { look: { size: 14 } });
assert.equal((await paper(teacher, 'settings')).logo, png, 'saving the look keeps the logo');
for (const logo of ['https://example.test/a.png', 'data:image/svg+xml;base64,PHN2Zz4=', 'data:image/png;base64,PHN2ZyBvbmxvYWQ9', png + '"><script>']) await assert.rejects(paper(teacher, 'save_settings', { logo }), /PNG or JPEG/);
await paper(teacher, 'save_settings', { logo: '' }); assert.equal((await paper(teacher, 'settings')).logo, null);
await assert.rejects(paper(teacher, 'save_settings', { look: { x: 'y'.repeat(20000) } }), /could not be saved/);
ok('Settings are kept per teacher, and only a real PNG or JPEG is taken as a logo');
process.exit(0);
