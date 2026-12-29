// ExamPrep papers and Quick Marks questions as assigned work, and what the
// teacher sees of each student, on PGlite.
//   node scripts/review/test-exam-assignments.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { database, signUp, signUpTeacher, as } from './db.mjs';

const db = await database();
await db.exec(fs.readFileSync(path.resolve(import.meta.dirname, '../../supabase/migrations/20270101090100_exam_assignments.sql'), 'utf8')); // twice is safe
const ok = (name) => console.log('✓ ' + name);
const q = async (sql, args = []) => (await db.query(sql, args)).rows;
const rpc = (fn) => (who, action, payload = {}) => as(db, who, async () => (await db.query(`select public.${fn}($1, $2) v`, [action, JSON.stringify(payload)])).rows[0].v);
const [hw, lessons, live, results, quick] = ['homework', 'lessons', 'lesson_live', 'examprep_results', 'examprep_quick'].map(rpc);
const papers = (who) => as(db, who, async () => (await db.query('select public.exam_papers() v')).rows[0].v);
const soon = (days) => new Date(Date.now() + days * 86400000).toISOString();

const teacher = await signUpTeacher(db, 't@example.test');
const other = await signUpTeacher(db, 'o@example.test');
const names = ['Ada Bell', 'Ben Cole', 'Cy Dunn'];
const [ada, ben, cy] = await Promise.all(names.map((n) => signUp(db, n[0] + '@example.test', { first_name: n.split(' ')[0], last_name: n.split(' ')[1] })));
const mk = async (name, ...who) => { const c = await hw(teacher, 'save_class', { name, qualification: 'ocr-j277' }); for (const w of who) await hw(w, 'join_class', { code: c.code }); return c; };
const a = await mk('10A', ada, ben);
const b = await mk('10B', cy);

// ---------------------------------------------------------------- papers
const list = await papers(teacher);
const live_ids = (await q(`select id from qbank.papers where status = 'published' and visibility = 'practice'`)).map((x) => x.id);
assert.ok(list.length && list.every((p) => live_ids.includes(p.id) && p.questions.length));
assert.ok(!list.some((p) => p.course === 'ocr-j277'), 'no J277 paper is made up');
for (const p of list) assert.equal(p.questions.length + p.left_out, (await q('select count(*)::int n from qbank.paper_questions where paper_id = $1', [p.id]))[0].n, 'nothing is dropped without saying');
await db.query(`update qbank.papers set status = 'draft' where id = $1`, [list[0].id]);
assert.equal((await papers(teacher)).length, list.length - 1, 'a draft is not offered');
await db.query(`update qbank.papers set status = 'published' where id = $1`, [list[0].id]);
await assert.rejects(papers(ada), /eacher/);
await assert.rejects(papers(null), /permission denied|eacher|sign/i);
ok(`Only the ${list.length} published papers can be assigned, and questions left out are counted`);

const paper = list[0];
const save = (title, questions, delivery, assess = 'mock') => lessons(teacher, 'save', { title, kind: 'assessment', assess, unit: 'j836-r050', specs: [], delivery, list: [
  { type: 'exam_question', title, minutes: 30, content: {}, notes: {}, settings: {}, tasks: questions.map((question) => ({ kind: 'bank', question })) }] });
const mock = await save('Paper', paper.questions, { mode: 'set', time_limit: 60, conditions: 'exam', hints: true, feedback: 'on_submit', paper: paper.id });
assert.deepEqual(mock.delivery, { mode: 'set', time_limit: 60, conditions: 'exam', hints: false, feedback: 'teacher', resubmit: false, paper: paper.id });
assert.equal((await save('Made up', paper.questions.slice(0, 2), { paper: 'j277-made-up' })).delivery.paper, undefined);

// ------------------------------------------------------- chosen students
await assert.rejects(live(teacher, 'assign', { lesson: mock.id, delivery: mock.delivery, classes: [{ class_id: a.id, due: soon(3), students: [cy] }] }), /in this class/);
await assert.rejects(live(teacher, 'assign', { lesson: mock.id, delivery: mock.delivery, classes: [{ class_id: a.id, due: soon(3), students: [] }] }), /in this class/);
assert.equal((await q('select count(*)::int n from lessons.sessions'))[0].n, 0, 'a refused assignment leaves nothing behind');
const set = await live(teacher, 'assign', { lesson: mock.id, delivery: mock.delivery, assess: 'mock', classes: [{ class_id: a.id, due: soon(3), students: [ada] }, { class_id: b.id, due: soon(3) }] });
const [sa, sb] = set.ids;
assert.deepEqual((await live(ada, 'mine')).set.map((x) => x.id), [sa]);
assert.deepEqual((await live(ben, 'mine')).set, []);
assert.deepEqual((await live(cy, 'mine')).set.map((x) => x.id), [sb]);
for (const [who, id] of [[ben, sa], [cy, sa], [ada, sb]]) await assert.rejects(live(who, 'state', { id }), /cannot open/);
ok('A paper goes to one whole class and to one chosen student of another; nobody else can open it');

// -------------------------------------------------------- taking a paper
await live(ada, 'begin', { id: sa });
assert.equal((await results(teacher, 'pupil', { class: a.id, pupil: ada, course: paper.course, period: 'all' })).set[0].begun, true, 'opening a paper shows as started');
assert.equal((await results(teacher, 'pupil', { class: b.id, pupil: cy, course: paper.course, period: 'all' })).set[0].begun, false);
let st = await live(ada, 'state', { id: sa });
const items = st.workbooks.flatMap((w) => w.items);
assert.equal(items.length, paper.questions.length);
assert.equal(st.try.conditions, 'exam');
assert.ok(items.every((i) => !i.extra.help && !i.extra.hints && !('hints' in i.body)));
assert.ok(!JSON.stringify(items.map((i) => i.body)).includes('"points"'), 'no mark scheme before results are out');
for (const i of items.slice(0, -1)) await live(ada, 'submit', { id: sa, item: i.id, attempt: 1, response: { value: 1 } });
await live(ada, 'save', { id: sa, item: items.at(-1).id, attempt: 1, response: { value: 0 } });
await assert.rejects(live(ada, 'submit', { id: sa, item: items[0].id, attempt: 1, response: { value: 0 } }));
st = await live(ada, 'state', { id: sa });
assert.equal(st.workbooks.flatMap((w) => w.items).at(-1).answers[0].response.value, 0, 'saved work comes back on another device');
const course = paper.course;
const page = (who, pupil, period = 'all') => results(who, 'pupil', { class: a.id, pupil, course, period });
let mine = (await page(teacher, ada)).set;
assert.equal(mine.length, 1);
assert.deepEqual([mine[0].paper, mine[0].conditions, mine[0].tasks, mine[0].sent, mine[0].done], [true, 'exam', items.length, items.length - 1, false]);
await live(ada, 'submit', { id: sa, item: items.at(-1).id, attempt: 1, response: { value: 0 } });
ok('Under exam conditions there are no hints, answers cannot change, and unfinished work is kept');

// ----------------------------------------------------------- its results
await live(teacher, 'mark', { id: sa, marks: [{ item: items[0].id, user: ada, attempt: 1, marks: 1 }] });
mine = (await page(teacher, ada)).set;
assert.equal(mine[0].done, true);
assert.equal(mine[0].score, 1);
assert.equal(mine[0].items.length, items.length);
assert.equal(mine[0].waiting, items.filter((i) => i.marks > 0).length - 1);
assert.ok(mine[0].items.every((i) => i.prompt && i.max > 0));
assert.deepEqual((await page(teacher, ben)).set, [], 'work set for someone else is not missing work');
await assert.rejects(page(other, ada));
await assert.rejects(page(ben, ada));
await assert.rejects(live(other, 'mark', { id: sa, marks: [] }));
await assert.rejects(results(teacher, 'pupil', { class: a.id, pupil: cy, course, period: 'all' }), /not in this class/);
ok('The teacher sees every question of a submitted paper; other teachers and students are refused');

// --------------------------------------------------------- hints on and off
const hinted = (await q(`select id from qbank.questions x where cardinality(hints) > 0 and lessons.usable(x) limit 1`))[0]?.id;
assert.ok(hinted);
const small = await save('Quick', [hinted], { mode: 'set', hints: true, feedback: 'on_submit' }, 'quiz');
const [sq] = (await live(teacher, 'assign', { lesson: small.id, delivery: small.delivery, assess: 'quiz', classes: [{ class_id: a.id, due: soon(3) }] })).ids;
let one = (await live(ben, 'state', { id: sq })).workbooks[0].items[0];
assert.ok(one.extra.hints.length > 0);
await live(ben, 'submit', { id: sq, item: one.id, attempt: 1, response: { value: 0, hints: 1 } });
let set1 = (await page(teacher, ben)).set[0];
assert.deepEqual([set1.kind, set1.hints, set1.items[0].hints, set1.paper], ['quiz', 1, 1, false]);
await lessons(teacher, 'reset_dates', { id: sq, due: soon(4), delivery: { hints: null, conditions: 'normal' } });
one = (await live(ada, 'state', { id: sq })).workbooks[0].items[0];
assert.equal(one.extra.hints, undefined);
await lessons(teacher, 'reset_dates', { id: sq, due: soon(4), delivery: { conditions: 'guided', hints: true } });
assert.equal((await q('select settings ->> $2 s from lessons.session_blocks where session_id = $1', [sq, 'support']))[0].s, 'full');
ok('Bank hints are given only when the teacher allows them, and their use is reported');

// -------------------------------------------------- independent practice
const bankQ = (await q(`select x.id, x.version, x.topic_id, x.subtopic_id, x.spec_ref from qbank.questions x join qbank.units u on u.id = x.unit_id where u.course_id = $1 and x.status = 'published' limit 1`, [course]))[0];
const now = new Date().toISOString();
await quick(ben, 'save', { session: { v: 1, id: 'cccccccc-1', title: 'Mixed test', course, status: 'finished', startedAt: now, updatedAt: now, finishedAt: now, index: 0, seconds: 95,
  questions: [{ id: bankQ.id, v: bankQ.version, max: 2, topic: bankQ.topic_id, subtopic: bankQ.subtopic_id, spec: bankQ.spec_ref, value: 0, score: 1, help: ['hint'], seconds: 95 }] } });
await quick(ben, 'save', { session: { v: 1, id: 'dddddddd-1', title: 'Second test', course, status: 'open', startedAt: now, updatedAt: now, index: 0, seconds: 5, questions: [{ id: bankQ.id, v: bankQ.version, max: 2, topic: bankQ.topic_id }] } });
await db.query(`update qbank.quick_sessions set body = body || '{"seconds":"bad"}' where id = 'dddddddd-1'`);
const p = (await page(teacher, ben, 'today')).practice;
assert.deepEqual([p.finished, p.open, p.seconds, p.helped], [1, 1, 95, 1]);
const cls = await results(teacher, 'class', { class: a.id, course, period: 'week' });
const row = (id) => (cls.pupils ?? cls.rows).find((x) => (x.id ?? x.user) === id);
assert.equal(row(ben).practice.finished, 1);
assert.deepEqual([row(ada).set.set, row(ada).set.done, row(ben).set.set, row(ben).set.done], [2, 1, 1, 1]);
await q(`update qbank.quick_sessions set updated_at = now() - interval '2 days' where user_id = $1`, [ben]);
assert.equal((await page(teacher, ben, 'today')).practice.finished, 0);
assert.equal((await page(teacher, ben, 'all')).practice.finished, 1);
assert.deepEqual((await results(teacher, 'class', { class: a.id, course: 'j277', period: 'all' })).other, [course], 'work in the other course is pointed out');
assert.deepEqual(cls.other, []);
ok('Independent practice and assigned work are counted apart, for today, this week, this month and all time');

// ---------------------------------------------------- leaving and pausing
const cls2 = rpc('classroom');
await cls2(teacher, 'set_status', { id: a.id, student: ben, to: 'suspend' });
assert.equal((await page(teacher, ben)).practice.finished, 1, 'a suspended student can still be reviewed');
await assert.rejects(live(ben, 'state', { id: sq }), /cannot open/);
await cls2(teacher, 'set_status', { id: a.id, student: ben, to: 'restore' });
await cls2(teacher, 'set_status', { id: a.id, student: ada, to: 'remove' });
await assert.rejects(page(teacher, ada), /not in this class/);
assert.ok((await q('select count(*)::int n from lessons.answers where user_id = $1', [ada]))[0].n > 0, 'removing keeps the work');
ok('Practice is private again once a student is removed; the work they handed in is kept');
console.log('Exam assignments: all checks passed');
