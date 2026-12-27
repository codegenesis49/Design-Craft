// The teacher workspace on PGlite: modelling, design tasks, pausing, model
// answers, private questions and their versions, reports and introductions.
//   node scripts/review/test-teacher-workspace.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { database, signUp, signUpTeacher, signInAnonymously, as } from './db.mjs';

const db = await database();
// These run twice without harm.
const dir = path.resolve(import.meta.dirname, '../../supabase/migrations');
for (const f of fs.readdirSync(dir).filter((f) => f.startsWith('20261230'))) await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
const one = async (sql, args = []) => Object.values((await db.query(sql, args)).rows[0])[0];
const rpc = (fn) => (who, action, payload = {}) => as(db, who, () => one(`select public.${fn}($1, $2)`, [action, JSON.stringify(payload)]));
const les = rpc('lessons'), live = rpc('lesson_live'), hw = rpc('homework'), intro = rpc('overview_admin');
const overview = (who, topic) => as(db, who, () => one('select public.topic_overview($1)', [topic]));
const ok = (name) => console.log('✓ ' + name);
const has = (x, word) => JSON.stringify(x).includes(word);

const admin = await signUp(db, 'admin@example.test', {}, true, { itcraft_admin: true, itcraft_role: 'teacher' });
const teacher = await signUpTeacher(db, 'teacher@example.test');
const other = await signUpTeacher(db, 'other@example.test');
const ada = await signUp(db, 'ada@example.test', { first_name: 'Ada', last_name: 'Bell' });
const ben = await signUp(db, 'ben@example.test', { first_name: 'Ben', last_name: 'Cole' });
const cat = await signUp(db, 'cat@example.test', { first_name: 'Cat', last_name: 'Dunn' });
const guest = await signInAnonymously(db);
const c = await hw(teacher, 'save_class', { name: '10A IT', qualification: 'ocr-j277' });
for (const p of [ada, ben]) await hw(p, 'join_class', { code: c.code });

// ------------------------------------------------------------------ access
const mineTables = ['demos', 'my_questions', 'my_question_versions', 'topic_overviews'];
for (const who of [null, guest, ada, teacher]) await as(db, who, async () => { for (const t of mineTables) await assert.rejects(db.query(`select * from lessons.${t}`), /permission denied/); });
for (const t of mineTables) assert.equal(await one(`select relrowsecurity from pg_class where oid = 'lessons.${t}'::regclass`), true, t);
for (const who of [guest, ada]) for (const a of ['desk', 'report', 'pupil', 'my_questions', 'my_question', 'save_my_question', 'copy_question', 'library_drafts']) await assert.rejects(les(who, a, { id: crypto.randomUUID() }), /Teacher access/, a);
await assert.rejects(les(null, 'desk'), /permission denied/);
ok('New tables are closed, and pupils and guests cannot use teacher actions');

// ---------------------------------------------- a new teacher sees no numbers
const empty = await les(other, 'desk');
for (const k of ['live', 'today', 'upcoming', 'sets', 'recent', 'opened', 'classes']) assert.deepEqual(empty[k], [], k);
assert.equal(empty.to_mark, 0);
const none = await les(other, 'report', { days: 90 });
for (const k of Object.keys(none)) assert.deepEqual(none[k], [], k);
ok('A new teacher’s dashboard and reports are empty, with nothing invented');

// ----------------------------------------------------- drafts, then published
assert.equal(await overview(ada, 'r050-ta1'), null);
assert.ok(!(await les(teacher, 'list')).some((l) => l.slug === 'r050-mind-maps'));
assert.deepEqual(await les(teacher, 'library_drafts'), []);
const [draft] = (await les(admin, 'library_drafts')).filter((l) => l.slug === 'r050-mind-maps');
assert.ok(draft);
await assert.rejects(les(teacher, 'get', { id: draft.id }), /not found/);
await assert.rejects(les(teacher, 'library_status', { id: draft.id, status: 'published' }), /Administrator/);
await assert.rejects(intro(teacher, 'status', { topic: 'r050-ta1', status: 'published' }), /Administrator/);
await db.query(`update qbank.questions set status = 'published' where id like 'ta1-%'`);
await les(admin, 'library_status', { id: draft.id, status: 'published' });
await intro(admin, 'status', { topic: 'r050-ta1', status: 'published' });
const page = await overview(null, 'r050-ta1');
assert.equal(page.title.length > 0 && page.body.sections.length, 5);
assert.ok(!has(page, '"answer"'));
ok('The introduction and lesson stay hidden until an administrator publishes them');

// ----------------------------------------- customising leaves the original be
const before = await les(admin, 'get', { id: draft.id });
const copy = await les(teacher, 'duplicate', { id: draft.id, kind: 'lesson', title: draft.title });
const mine = await les(teacher, 'get', { id: copy.id });
assert.equal(mine.list.length, 12);
assert.equal(mine.list.reduce((n, b) => n + Number(b.minutes), 0), 60);
await les(teacher, 'save', { id: copy.id, seen: mine.updated_at, title: 'My mind maps', kind: 'lesson', list: mine.list.slice(1) });
assert.deepEqual((await les(admin, 'get', { id: draft.id })).list, before.list);
await assert.rejects(les(teacher, 'save', { id: draft.id, seen: before.updated_at, title: 'Mine now', list: [] }), /./);
await assert.rejects(les(other, 'get', { id: copy.id }), /not found/);
ok('Customising a curriculum lesson makes a copy and leaves the original unchanged');

// ------------------------------------------------------- live: modelling
const s = await live(teacher, 'start', { lesson: draft.id, class_id: c.id });
for (const p of [ada, ben]) await live(p, 'join', { id: s.id });
const state = () => live(teacher, 'live', { id: s.id });
const go = async (type) => { const b = (await state()).blocks.find((x) => x.type === type); await live(teacher, 'go', { id: s.id, block: b.id }); return b; };
const see = (who) => live(who, 'state', { id: s.id });
const demo = await go('modelling');
assert.ok(demo.notes.design.example.nodes.length > 5);
assert.ok(!has(await see(ada), 'example'), 'the prepared example reached a pupil');
const art = { nodes: [{ id: 'n', type: 'x', position: { x: 0, y: 0 }, data: { label: 'YOUTHCLUB', kind: 'central' } }], edges: [] };
await live(teacher, 'demo', { id: s.id, block: demo.id, state: { on: false, tool: 'mindmap', art } });
assert.ok(!has(await see(ada), 'YOUTHCLUB'), 'a hidden model was sent');
await live(teacher, 'demo', { id: s.id, block: demo.id, state: { on: true, tool: 'mindmap', art } });
assert.ok(has(await see(ada), 'YOUTHCLUB'));
await assert.rejects(live(ada, 'demo', { id: s.id, block: demo.id, state: null }), /./);
await assert.rejects(live(other, 'demo', { id: s.id, block: demo.id, state: null }), /./);
ok('Modelling reaches pupils only while the teacher shows it, and never the prepared example');

// ------------------------------------------------- classwork, pause, answers
const work = await go('workbook');
const task = (await state()).items.find((i) => i.block === work.id);
assert.equal(task.kind, 'design');
const secret = 'Check that each sub-node';
assert.ok(has(task, secret));
const theirs = await see(ada);
assert.ok(theirs.block.items.length === 1 && !has(theirs, secret) && !has(theirs, '"key"'), 'the model answer reached a pupil early');
const given = { nodes: [{ id: 'a', type: 'x', position: { x: 0, y: 0 }, data: { label: 'ADAWORK', kind: 'central' } }], edges: [] };
await live(ada, 'save', { id: s.id, item: task.id, attempt: 1, response: given });
assert.ok(has((await state()).answers, 'ADAWORK'));
assert.ok(!has(await see(ben), 'ADAWORK'), 'one pupil saw another’s canvas');
await live(teacher, 'block', { id: s.id, block: work.id, op: 'pause' });
assert.equal((await see(ada)).block.paused, true);
// The last change has a few seconds to arrive, then nothing more is taken.
await db.query(`update lessons.session_blocks set paused_at = now() - interval '9 seconds' where id = $1`, [work.id]);
await assert.rejects(live(ada, 'save', { id: s.id, item: task.id, attempt: 1, response: given }), /paused/i);
await live(teacher, 'block', { id: s.id, block: work.id, op: 'unpause' });
await live(ada, 'submit', { id: s.id, item: task.id, attempt: 1, response: given });
await assert.rejects(live(cat, 'state', { id: s.id }), /./);
await live(teacher, 'item', { id: s.id, item: task.id, op: 'reveal' }).catch(() => live(teacher, 'item', { id: s.id, item: task.id, op: 'show' }));
assert.ok(has(await see(ben), secret), 'the model answer was released');
ok('Canvases are private to each pupil; pausing stops changes; the model answer waits for its release');

// ---------------------------------------------------------- set with a date
const due = new Date(Date.now() + 86400_000).toISOString();
const w = await live(teacher, 'assign', { lesson: draft.id, class_id: c.id, due, blocks: [before.list.find((b) => b.type === 'workbook').id], title: 'Food festival', assess: 'classwork' });
const set = await live(teacher, 'live', { id: w.id });
assert.equal(set.blocks.length, 1);
assert.equal(set.session.title, 'Food festival');
for (const p of [ada, ben]) assert.ok((await live(p, 'mine')).set.some((x) => x.id === w.id), 'the whole class sees it');
assert.ok(!(await live(cat, 'mine')).set?.some((x) => x.id === w.id));
await assert.rejects(live(teacher, 'assign', { lesson: draft.id, class_id: c.id, due, blocks: [crypto.randomUUID()] }), /at least one/);
await assert.rejects(live(other, 'assign', { lesson: draft.id, class_id: c.id, due }), /./);
ok('One activity can be set for a class with a date, and only that class sees it');

// ----------------------------------------------------------- private bank
const q = { kind: 'choice', prompt: 'FIRST WORDING', marks: 1, unit: 'j836-r050', topic: 'r050-ta1', spec: '1.1', content: { options: ['Main node', 'Sub-node'] }, answer: { answer: 0, why: 'It joins the central idea.' } };
const x = await les(teacher, 'save_my_question', { q, topic: 'r050-ta1' });
await assert.rejects(les(other, 'my_question', { id: x.id }), /not in your bank/);
await assert.rejects(les(admin, 'my_question', { id: x.id }), /not in your bank/);
await assert.rejects(les(other, 'save_my_question', { id: x.id, q }), /not in your bank/);
assert.deepEqual(await les(other, 'my_questions'), []);
const a1 = await les(teacher, 'save', { title: 'Quiz', kind: 'assessment', assess: 'quiz', list: [{ type: 'quiz', title: 'Quiz', minutes: 5, tasks: [{ kind: 'mine', question: x.id, v: 1 }] }] });
assert.equal(a1.assess, 'quiz');
const run1 = await live(teacher, 'start', { lesson: a1.id, class_id: c.id, replace: true });
const i1 = (await live(teacher, 'live', { id: run1.id })).items[0];
for (const [p, r] of [[ada, 0], [ben, 1]]) { await live(p, 'join', { id: run1.id }); await live(p, 'submit', { id: run1.id, item: i1.id, attempt: 1, response: { value: String(r) } }); }
await live(teacher, 'mark', { id: run1.id, marks: [[ada, 1], [ben, 0]].map(([user, marks]) => ({ item: i1.id, user, attempt: 1, auto: true, marks })) });
const v2 = await les(teacher, 'save_my_question', { id: x.id, q: { ...q, prompt: 'SECOND WORDING', answer: { answer: 1, why: 'Sub-nodes add detail.' } } });
assert.equal(v2.version, 2);
const after = await live(teacher, 'live', { id: run1.id });
assert.equal(after.items[0].body.prompt, 'FIRST WORDING');
assert.deepEqual(after.answers.map((z) => z.auto).sort(), [0, 1]);
assert.equal((await les(teacher, 'my_question', { id: x.id, v: 1 })).q.prompt, 'FIRST WORDING');
await assert.rejects(les(other, 'save', { title: 'Stolen', kind: 'assessment', assess: 'quiz', list: [{ type: 'quiz', title: 'Q', tasks: [{ kind: 'mine', question: x.id, v: 1 }] }] }).then((l) => live(other, 'start', { lesson: l.id })).then(async (z) => { if (!(await live(other, 'live', { id: z.id })).items.length) throw new Error('left out'); }), /./);
const copied = await les(teacher, 'copy_question', { question: 'ta1-mm-choose' });
assert.equal(copied.copied_from, 'ta1-mm-choose');
ok('Private questions stay private, and a later edit does not change earlier results');

// ------------------------------------------------------- desk and reports
const desk = await les(teacher, 'desk');
assert.ok(desk.sets.some((z) => z.title === 'Food festival' && z.expected === 2 && z.finished === 0));
assert.ok(desk.recent.some((z) => z.name.startsWith('Ada')));
assert.ok(desk.to_mark >= 1);
const rep = await les(teacher, 'report', { class_id: c.id, days: 30 });
const t11 = rep.topics.find((t) => t.spec === '1.1');
assert.deepEqual([t11.rate, t11.answers, t11.pupils], [0.5, 2, 2]);
assert.ok(rep.marking.some((m) => m.session === s.id && m.waiting === 1));
assert.deepEqual(rep.pupils.map((p) => p.name).sort(), ['Ada Bell', 'Ben Cole']);
assert.ok(rep.questions.some((z) => z.mine && z.prompt === 'SECOND WORDING' || z.prompt === 'FIRST WORDING'));
await assert.rejects(les(other, 'report', { class_id: c.id }), /./);
await assert.rejects(les(other, 'pupil', { class_id: c.id, id: ada }), /./);
await assert.rejects(les(teacher, 'pupil', { class_id: c.id, id: cat }), /not found/i);
assert.equal((await les(teacher, 'pupil', { class_id: c.id, id: ada })).topics[0].rate, 1);
assert.ok(!has(await les(other, 'desk'), 'Ada'));
ok('Reports count real answers, and only the class’s own teacher sees them');

const tpl = await les(teacher, 'duplicate', { id: a1.id, kind: 'template', title: 'Quiz' });
assert.equal(tpl.assess, 'quiz');
const back = await les(teacher, 'duplicate', { id: tpl.id, kind: 'assessment', title: 'Again' });
assert.deepEqual([back.kind, back.assess], ['assessment', 'quiz']);
ok('An assessment can be saved as a template and used again');
console.log('All teacher workspace checks passed');
process.exit(0);
