// The teacher workflow on PGlite: the timetable, one assessment for several
// classes, delivery settings and attempts, saved games, retrieval sources,
// reports and exports, and the rules on who may see what.
//   node scripts/review/test-teacher-workflow.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { database, signUp, signUpTeacher, signInAnonymously, as } from './db.mjs';

const db = await database();
// It runs twice without harm.
const dir = path.resolve(import.meta.dirname, '../../supabase/migrations');
for (const f of fs.readdirSync(dir).filter((f) => f.startsWith('20261231'))) await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
const one = async (sql, args = []) => Object.values((await db.query(sql, args)).rows[0])[0];
const rpc = (fn) => (who, action, payload = {}) => as(db, who, () => one(`select public.${fn}($1, $2)`, [action, JSON.stringify(payload)]));
const les = rpc('lessons'), live = rpc('lesson_live'), hw = rpc('homework'), game = rpc('itcraft_live');
const ok = (name) => console.log('✓ ' + name);
const day = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'Europe/London' });
const at = (n) => new Date(Date.now() + n * 864e5).toISOString();

const teacher = await signUpTeacher(db, 'teacher@example.test');
const other = await signUpTeacher(db, 'other@example.test');
const ada = await signUp(db, 'ada@example.test', { first_name: 'Ada', last_name: 'Bell' });
const ben = await signUp(db, 'ben@example.test', { first_name: 'Ben', last_name: 'Cole' });
const cat = await signUp(db, 'cat@example.test', { first_name: 'Cat', last_name: 'Dunn' });
const guest = await signInAnonymously(db);
const A = await hw(teacher, 'save_class', { name: '10A IT', qualification: 'ocr-j836' });
const B = await hw(teacher, 'save_class', { name: '10B IT', qualification: 'ocr-j836' });
const O = await hw(other, 'save_class', { name: 'Other', qualification: 'ocr-j836' });
for (const p of [ada, ben]) await hw(p, 'join_class', { code: A.code });
await hw(cat, 'join_class', { code: B.code });
await db.query(`update qbank.questions set status = 'published' where id like 'ta1-%'`);

// ------------------------------------------------------------------ access
for (const t of ['timetable', 'tries', 'past_tries', 'games', 'recents']) {
  assert.equal(await one(`select relrowsecurity from pg_class where oid = 'lessons.${t}'::regclass`), true, t);
  for (const who of [null, guest, ada, teacher]) await as(db, who, () => assert.rejects(db.query(`select * from lessons.${t}`), /permission denied/));
}
for (const who of [guest, ada]) for (const a of ['schedule', 'schedule_save', 'assigned', 'results', 'sources', 'games', 'game_save', 'game_host', 'class_home', 'report', 'desk'])
  await assert.rejects(les(who, a, { id: crypto.randomUUID() }), /Teacher access/, a);
await assert.rejects(les(null, 'schedule'), /permission denied/);
const leaks = await db.query(`select p.oid::regprocedure::text as f from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'lessons' and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))`);
assert.deepEqual(leaks.rows, []);
ok('New tables and helpers are closed, and pupils and guests cannot use teacher actions');

// ----------------------------------------------------- lesson with details
const bank = await les(teacher, 'pick', { mode: 'topic', unit: 'j836-r050', subtopics: ['ta1-mind'], count: 5 });
assert.ok(bank.questions.length >= 3 && bank.questions.every((q) => q.subtopic === 'ta1-mind'));
const two = await les(teacher, 'pick', { mode: 'topic', unit: 'j836-r050', subtopics: ['ta1-mind', 'ta1-flow'], count: 20 });
assert.deepEqual([...new Set(two.questions.map((q) => q.subtopic))].sort(), ['ta1-flow', 'ta1-mind']);
const block = (type, title, minutes, tasks = [], settings = {}) => ({ id: crypto.randomUUID(), type, title, instructions: '', minutes, content: {}, tasks, notes: { teacher: 'Teacher only' }, settings });
const ask = (qs) => qs.map((q) => ({ id: crypto.randomUUID(), kind: 'bank', question: q.id }));
const lesson = await les(teacher, 'save', {
  title: 'Design tools: mind maps', kind: 'lesson', unit: 'j836-r050', specs: ['1.1'], minutes: 50, year_group: 'Year 10',
  details: { topics: ['r050-ta1', 'made-up'], subtopics: ['ta1-mind', 'nope'], objectives: ['Explain what a mind map is for'], criteria: ['I can name its parts'], junk: 1 },
  list: [block('do_now', 'Do Now', 5, ask(bank.questions.slice(0, 1)), { autostart: true }), block('modelling', 'Introduction', 25), block('plenary', 'Plenary', 5)],
});
const got = await les(teacher, 'get', { id: lesson.id });
assert.deepEqual(got.details, { topics: ['r050-ta1'], subtopics: ['ta1-mind'], objectives: ['Explain what a mind map is for'], criteria: ['I can name its parts'] });
// A page from the old site saves without details and keeps them.
await les(teacher, 'save', { id: lesson.id, seen: got.updated_at, title: got.title, kind: 'lesson', unit: got.unit, specs: got.specs, minutes: 50, list: got.list });
assert.deepEqual((await les(teacher, 'get', { id: lesson.id })).details, got.details);
const twin = await les(teacher, 'duplicate', { id: lesson.id, kind: 'lesson', title: 'Design tools for 10B' });
assert.deepEqual((await les(teacher, 'get', { id: twin.id })).details, got.details);
ok('A lesson keeps its topics, objectives and success criteria, and a copy has its own');

// --------------------------------------------------------------- timetable
await assert.rejects(les(teacher, 'schedule_save', { lesson_id: lesson.id, classes: [O.id], date: day(0) }), /./);
await assert.rejects(les(other, 'schedule_save', { lesson_id: lesson.id, classes: [O.id], date: day(0) }), /not found/);
await assert.rejects(les(teacher, 'schedule_save', { lesson_id: lesson.id, classes: [], date: day(0) }), /class/);
await assert.rejects(les(teacher, 'schedule_save', { lesson_id: lesson.id, classes: [A.id] }), /date/);
const slots = await les(teacher, 'schedule_save', { lesson_id: lesson.id, classes: [A.id, B.id], date: day(0), period: 'P3' });
assert.equal(slots.ids.length, 2);
const plan = (extra = {}) => les(teacher, 'schedule', { from: day(-7), to: day(30), ...extra });
let rows = await plan({ class_id: A.id });
assert.equal(rows.length, 1);
assert.deepEqual([rows[0].period, rows[0].ready, rows[0].status, rows[0].class], ['P3', true, 'planned', '10A IT']);
assert.deepEqual(await les(other, 'schedule', { from: day(-7), to: day(30) }), []);
await les(teacher, 'schedule_save', { id: slots.ids[1], date: day(3), period: 'P1' });
assert.equal((await plan({ class_id: B.id }))[0].date, day(3));
await assert.rejects(les(other, 'schedule_save', { id: slots.ids[1], date: day(4) }), /timetable/);
await les(other, 'schedule_remove', { id: slots.ids[1] });
assert.equal((await plan()).length, 2);
ok('One lesson is scheduled for two classes, moved for one, and no one else can touch it');

// ---------------------------------------- delivery: skip, reorder, finish
const s = await live(teacher, 'start', { lesson: lesson.id, class_id: A.id, timetable: slots.ids[0] });
for (const p of [ada, ben]) await live(p, 'join', { id: s.id });
let now = await live(teacher, 'live', { id: s.id });
assert.equal((await plan({ class_id: A.id }))[0].live, true);
const ids = now.blocks.map((b) => b.id);
await assert.rejects(live(teacher, 'block', { id: s.id, block: ids[0], op: 'skip' }), /Move to another/);
await live(teacher, 'block', { id: s.id, block: ids[1], op: 'skip' });
let seen = await live(ada, 'state', { id: s.id });
assert.deepEqual([seen.step, seen.steps], [1, 2]);
await live(teacher, 'block', { id: s.id, block: ids[1], op: 'unskip' });
await live(teacher, 'reorder', { id: s.id, order: [ids[0], ids[2], ids[1]] });
await assert.rejects(live(teacher, 'reorder', { id: s.id, order: [ids[0]] }), /changed/);
await assert.rejects(live(other, 'reorder', { id: s.id, order: ids }), /./);
assert.deepEqual((await live(teacher, 'live', { id: s.id })).blocks.map((b) => b.id), [ids[0], ids[2], ids[1]]);
assert.deepEqual((await les(teacher, 'get', { id: lesson.id })).list.map((b) => b.type), ['do_now', 'modelling', 'plenary']);
assert.ok(!JSON.stringify(await live(ada, 'state', { id: s.id })).includes('Teacher only'));
const item = now.items[0];
await live(ada, 'submit', { id: s.id, item: item.id, attempt: 1, response: 0 });
await live(teacher, 'end', { id: s.id });
assert.equal((await plan({ class_id: A.id }))[0].status, 'done');
ok('Activities are skipped and reordered for one class only, and the timetable shows it was taught');

// ------------------------------------------------ one assessment, two classes
const choice = (await les(teacher, 'pick', { mode: 'topic', unit: 'j836-r050', topics: ['r050-ta1'], kinds: ['choice'], count: 6 })).questions;
assert.ok(choice.length >= 4);
const test = await les(teacher, 'save', { title: 'TA1 test', kind: 'assessment', assess: 'test', unit: 'j836-r050', specs: ['1.1'], minutes: 20, list: [block('exam_question', 'Questions', 20, ask(choice))],
  delivery: { time_limit: 30, attempts: 2, shuffle_answers: true, late_days: 2, feedback: 'on_submit', nonsense: 9 } });
assert.deepEqual(test.delivery, { time_limit: 30, attempts: 2, shuffle_answers: true, late_days: 2, feedback: 'on_submit' });
await assert.rejects(live(teacher, 'assign', { lesson: test.id, classes: [{ class_id: O.id, due: at(2) }] }), /./);
await assert.rejects(live(teacher, 'assign', { lesson: test.id, classes: [{ class_id: A.id, due: at(2), opens: at(3) }] }), /before it is due/);
const set = await live(teacher, 'assign', { lesson: test.id, classes: [{ class_id: A.id, due: at(2) }, { class_id: B.id, due: at(5), opens: at(1) }] });
assert.equal(set.ids.length, 2);
let work = await les(teacher, 'assigned');
assert.equal(work.filter((w) => w.title === 'TA1 test').length, 2);
assert.deepEqual(work.find((w) => w.id === set.ids[0]).topics, ['r050-ta1']);
assert.deepEqual(await les(other, 'assigned'), []);
// The first closes two days after it is due.
const row = work.find((w) => w.id === set.ids[0]);
assert.equal(Math.round((new Date(row.work_until) - new Date(row.due_at)) / 864e5), 2);
// Changing the original leaves what was set alone.
const orig = await les(teacher, 'get', { id: test.id });
await les(teacher, 'save', { id: test.id, seen: orig.updated_at, title: 'TA1 test, changed', kind: 'assessment', assess: 'test', list: [{ ...orig.list[0], tasks: orig.list[0].tasks.slice(0, 1) }] });
assert.equal((await les(teacher, 'results', { session: set.ids[0] })).tasks.length, choice.length);
ok('One assessment is set for two classes with their own dates, and later edits leave both alone');

// ------------------------------------------------------- timed attempts
const see = (who, id = set.ids[0]) => live(who, 'state', { id });
seen = await see(cat, set.ids[1]);
assert.equal(seen.try.open, false);
assert.deepEqual(seen.workbooks, []);
assert.equal(seen.tasks, choice.length);
await assert.rejects(live(cat, 'begin', { id: set.ids[1] }), /not open yet/);
await assert.rejects(live(cat, 'state', { id: set.ids[0] }), /./);
seen = await see(ada);
assert.deepEqual([seen.try.started, seen.try.limit, seen.workbooks.length], [false, 30, 0]);
await live(ada, 'begin', { id: set.ids[0] });
const before = seen.stamp;
seen = await live(ada, 'state', { id: set.ids[0], stamp: before });
assert.equal(seen.workbooks[0].items.length, choice.length);
assert.ok(!('title' in (await live(ada, 'state', { id: set.ids[0], stamp: seen.stamp }))));
const items = seen.workbooks[0].items;
await assert.rejects(live(ben, 'save', { id: set.ids[0], item: items[0].id, attempt: 1, response: 1 }), /time is up/);
await assert.rejects(live(ada, 'again', { id: set.ids[0] }), /Hand in/);
for (const i of items) await live(ada, 'submit', { id: set.ids[0], item: i.id, attempt: 1, response: 1 });
await live(teacher, 'mark', { id: set.ids[0], marks: items.map((i) => ({ item: i.id, user: ada, attempt: 1, auto: true, marks: 0 })) });
let res = await les(teacher, 'results', { session: set.ids[0] });
assert.deepEqual(res.people.map((p) => [p.name, p.done]), [['Ada Bell', choice.length], ['Ben Cole', 0]]);
await live(ada, 'again', { id: set.ids[0] });
await assert.rejects(live(ada, 'again', { id: set.ids[0] }), /all your attempts/);
seen = await see(ada);
assert.equal(seen.try.n, 2);
const past = await live(teacher, 'past', { id: set.ids[0] });
assert.equal(past[0].answers.length, choice.length);
await live(ada, 'save', { id: set.ids[0], item: items[0].id, attempt: 1, response: 0 });
await db.query(`update lessons.tries set started_at = now() - interval '31 minutes'`);
seen = await see(ada);
assert.equal(seen.try.over, true);
assert.equal(seen.workbooks[0].can_edit, false);
await assert.rejects(live(ada, 'save', { id: set.ids[0], item: items[1].id, attempt: 1, response: 0 }), /time is up/);
res = await les(teacher, 'results', { session: set.ids[0] });
assert.equal(res.people[0].done, 1);
assert.equal(res.people[0].tries, 2);
ok('A timed attempt hides its questions until it starts, hands itself in, and keeps the one before');

// ---------------------------------------------------- dates, archive, late
await assert.rejects(les(other, 'reset_dates', { id: set.ids[0], due: at(4) }), /./);
const moved = await les(teacher, 'reset_dates', { id: set.ids[0], due: at(4), delivery: { late_days: 0, resubmit: false } });
assert.equal(moved.work_until, moved.due_at);
assert.equal(moved.delivery.time_limit, 30);
await les(teacher, 'archive_work', { id: set.ids[1] });
assert.equal((await les(teacher, 'assigned')).some((w) => w.id === set.ids[1]), false);
assert.equal((await les(teacher, 'assigned', { archived: true })).length, 1);
const home = await les(teacher, 'save', { title: 'Homework', kind: 'assessment', assess: 'homework', unit: 'j836-r050', specs: ['1.1'], list: [block('exam_question', 'Questions', 10, ask(choice.slice(0, 2)))] });
const hset = await live(teacher, 'assign', { lesson: home.id, class_id: A.id, due: at(1), delivery: { late_days: 3, resubmit: false } });
const hw1 = (await see(ben, hset.id)).workbooks[0].items[0];
await live(ben, 'submit', { id: hset.id, item: hw1.id, attempt: 1, response: 0 });
await assert.rejects(live(ben, 'submit', { id: hset.id, item: hw1.id, attempt: 1, response: 1 }), /cannot change/);
await db.query(`update lessons.sessions set due_at = now() - interval '1 hour' where id = $1`, [hset.id]);
await db.query(`update lessons.answers set submitted_at = now() - interval '2 hours' where user_id = $1 and session_id = $2`, [ben, hset.id]);
await live(ada, 'submit', { id: hset.id, item: hw1.id, attempt: 1, response: 0 });
assert.equal((await les(teacher, 'assigned')).find((w) => w.id === hset.id).late, 1);
assert.equal((await live(ada, 'mine')).set.length, 2);
await live(teacher, 'mark', { id: hset.id, marks: [ada, ben].map((user) => ({ item: hw1.id, user, attempt: 1, auto: true, marks: 0 })) });
ok('Deadlines move, late work is counted, handed-in work stays as it was, and work is archived');

// ------------------------------------------------------------------- games
await assert.rejects(les(teacher, 'game_save', { title: 'No', questions: [] }), /between 1 and 60/);
const written = (await les(teacher, 'bank', { unit: 'j836-r050' })).find?.((q) => q.kind === 'written');
if (written) await assert.rejects(les(teacher, 'game_save', { title: 'No', questions: [{ kind: 'bank', question: written.id }] }), /two to four choices/);
const g = await les(teacher, 'game_save', { title: 'Mind map race', questions: ask(choice), settings: { time_limit: 20, scoring: 'speed' } });
assert.equal((await les(other, 'games')).length, 0);
await assert.rejects(les(other, 'game_host', { id: g.id }), /not found/);
const copies = () => one(`select count(*)::int from itcraft_live.questions where bank_ref is not null`);
const n = await copies();
const h1 = await les(teacher, 'game_host', { id: g.id });
const h2 = await les(teacher, 'game_host', { id: g.id });
assert.notEqual(h1.pin, h2.pin);
assert.equal(await copies(), n);
assert.equal(await one(`select count(*)::int from itcraft_live.game_questions where game_id = $1`, [h1.id]), choice.length);
const listed = await game(teacher, 'questions', {}).catch(() => null);
if (listed) assert.ok(!JSON.stringify(listed).includes('bank_ref'));
const party = await les(teacher, 'save', { title: 'With a game', kind: 'lesson', list: [{ ...block('game', 'Mind map race', 10), content: { game: { id: g.id, title: g.title } } }] });
const ps = await live(teacher, 'start', { lesson: party.id, class_id: A.id });
await live(ada, 'join', { id: ps.id });
const pb = (await live(teacher, 'live', { id: ps.id })).blocks[0];
const h3 = await les(teacher, 'game_host', { id: g.id, session: ps.id, block: pb.id });
assert.equal((await live(ada, 'state', { id: ps.id })).block.content.game.pin, h3.pin);
await live(teacher, 'end', { id: ps.id });
ok('A saved game is hosted again and again, and pupils in a lesson get its PIN');

// ------------------------------------------- retrieval, reports, dashboard
const src = await les(teacher, 'sources', { class_id: A.id });
const taught = src.taught.find((x) => x.title === 'Design tools: mind maps');
assert.deepEqual(taught.subtopics, ['ta1-mind']);
assert.ok(src.assessments.every((x) => x.weak.length > 0 || x.rate >= 0.7));
await assert.rejects(les(teacher, 'sources', { class_id: O.id }), /./);
const all = await les(teacher, 'report', { days: 90 });
assert.ok(all.topics.length > 0 && all.subtopics.length > 0);
const just = await les(teacher, 'report', { from: day(-1), to: day(0), session: set.ids[0], class_id: A.id });
assert.equal(just.work.length, 1);
assert.deepEqual((await les(teacher, 'report', { from: day(-1), unit: 'j277-p1' })).topics, []);
assert.deepEqual((await les(teacher, 'report', { from: day(-9), to: day(-5) })).work, []);
assert.deepEqual((await les(other, 'report', { from: day(-9) })).work, []);
await les(teacher, 'seen', { kind: 'game', path: '/teacher/games?open=1', title: 'Mind map race' });
await les(teacher, 'seen', { kind: 'game', path: 'https://bad.example', title: 'x' });
const desk = await les(teacher, 'desk');
assert.ok(desk.recents.some((r) => r.title === 'Mind map race') && !JSON.stringify(desk.recents).includes('bad.example'));
assert.equal(desk.schedule.length >= 1, true);
assert.ok(desk.missing.every((m) => m.missing > 0));
const empty = await les(other, 'desk');
for (const k of ['schedule', 'missing', 'reteach', 'recents']) assert.deepEqual(empty[k], [], k);
const room = await les(teacher, 'class_home', { id: A.id });
assert.equal(room.lessons.length, 2);
await assert.rejects(les(other, 'class_home', { id: A.id }), /./);
ok('Starters, reports, the dashboard and the class page use only real records of the teacher’s own classes');

console.log('\nAll teacher workflow checks passed.');
process.exit(0);
