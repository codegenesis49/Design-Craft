// ExamPrep results, analytics and leaderboard access rules on PGlite (every
// migration):  node scripts/review/test-examprep-results.mjs
import assert from 'node:assert/strict';
import { database, signUp, signUpTeacher, signInAnonymously, as } from './db.mjs';

const db = await database();
const ok = (name) => console.log('✓ ' + name);
const call = async (who, fn, action, payload = {}) =>
  as(db, who, async () => (await db.query(`select public.${fn}($1, $2) as out`, [action, JSON.stringify(payload)])).rows[0].out);
const res = (who, a, p) => call(who, 'examprep_results', a, p);
const refused = (job, what) => assert.rejects(job, (e) => what.test(e.message), String(what));

const teacher = await signUpTeacher(db, 't@example.test');
const other = await signUpTeacher(db, 't2@example.test');
const guest = await signInAnonymously(db);
const make = (i, first, last) => signUp(db, `p${i}@example.test`, { first_name: first, last_name: last });
const names = [['Ada', 'Lovelace'], ['Alan', 'Turing'], ['Grace', 'Hopper'], ['Tim', 'Lee'], ['Joan', 'Clarke'], ['Mary', 'Jackson'], ['Karen', 'Jones'], ['Hedy', 'Lamarr']];
const p = [];
for (const [i, n] of names.entries()) p.push(await make(i, ...n));
const outsider = await make(99, 'Out', 'Sider');
const group = await call(teacher, 'homework', 'save_class', { name: '11B', qualification: 'ocr-j836' });
for (const x of p) await call(x, 'homework', 'join_class', { code: group.code });

const q = (await db.query(`select id, marks, kind, topic_id from qbank.questions where status = 'published' and unit_id = 'j836-r050' and kind not in ('written','practical') order by id limit 40`)).rows;
const written = (await db.query(`select id, marks from qbank.questions where unit_id = 'j836-r050' and kind = 'written' limit 1`)).rows[0];
const now = Date.now();
const ago = (days, extra = 0) => new Date(now - days * 86400000 + extra).toISOString();
const a = (x, score, at, more = {}) => ({ q: x.id, at, score, auto: true, support: 'reduced', mode: 'practice', ...more });

// ---------------------------------------------------------------- saving
await refused(as(db, null, () => db.query(`select public.examprep_results('mine')`)), /permission denied/);
await refused(res(guest, 'mine'), /Sign in/);
for (const t of ['answers', 'paper_results']) await refused(as(db, p[0], () => db.query('select * from qbank.' + t)), /permission denied/);
ok('visitors and guests are refused, and the tables cannot be read directly');

const first = a(q[0], 0, ago(0, -60000));
assert.equal((await res(p[0], 'save', { answers: [first, a(q[0], q[0].marks, ago(0)), a(q[1], 999, ago(0)), a(written, written.marks, ago(0)), { ...first, q: 'no-such-question' }] })).saved, 4);
assert.equal((await res(p[0], 'save', { answers: [first] })).saved, 0);
let mine = await res(p[0], 'mine');
assert.equal(mine.questions, 3);
assert.equal(mine.score, q[1].marks);            // the retry adds nothing, 999 is capped
assert.equal(mine.marks, q[0].marks + q[1].marks); // the written answer is not counted
assert.equal(mine.self_marked, 1);
assert.equal(mine.weeks.length, 8);
assert.equal(mine.weeks[7].questions, 3);
assert.equal(mine.weeks[7].marks, q[0].marks + q[1].marks);
const specOf = Object.fromEntries((await db.query(`select id, spec_ref from qbank.questions where id = any($1)`, [[q[0].id, q[1].id]])).rows.map((r) => [r.id, r.spec_ref]));
const points = [...new Set(Object.values(specOf))].map((c) => mine.specs.find((s) => s.code === c));
assert.equal(points.reduce((n, s) => n + s.score, 0), q[0].marks + q[1].marks); // latest answers: the retry counts here
assert.ok(mine.specs.some((s) => s.tried === 0 && s.questions > 0));
assert.ok((await res(p[0], 'mine', { course: 'j277' })).specs.length > 10);
ok('first answers count once, marks are capped, self-marked work is listed but not counted');

await res(p[1], 'save', { answers: [a(q[2], q[2].marks, new Date(now + 9e8).toISOString()), a(q[3], q[3].marks, ago(0), { support: 'full' })] });
mine = await res(p[1], 'mine');
assert.ok(Date.parse(mine.last_at) <= Date.now() + 1000);
assert.equal(mine.score, q[2].marks);
await refused(res(p[1], 'save', { answers: Array(501).fill(first) }), /500/);
ok('a fast clock cannot put work in the future, full support adds no marks, big requests are refused');

const paper = (await db.query(`select id from qbank.papers where course_id = 'j836-r050' limit 1`)).rows[0].id;
await res(p[0], 'save', { papers: [{ paper, at: ago(1), mode: 'exam', score: 40, max: 55, pending: 3 }, { paper, at: ago(2), mode: 'exam', score: 80, max: 55 }] });
assert.equal((await res(p[0], 'mine')).papers.length, 1);
ok('full papers are kept');

// ----------------------------------------------------------- teachers
const seen = await res(teacher, 'class', { class: group.id });
assert.equal(seen.pupils.length, 8);
assert.equal(seen.pupils.find((x) => x.id === p[0]).name, 'Ada Lovelace');
assert.equal(seen.topics.length, 6);
await refused(res(other, 'class', { class: group.id }), /not found/i);
await refused(res(p[0], 'class', { class: group.id }), /Teacher access/);
await refused(res(p[0], 'pupil', { class: group.id, pupil: p[1] }), /Teacher access/);
await refused(res(teacher, 'pupil', { class: group.id, pupil: outsider }), /not in this class/);
await refused(res(other, 'show_board', { class: group.id, show: false }), /not found/i);
assert.equal((await res(teacher, 'pupil', { class: group.id, pupil: p[0] })).name, 'Ada Lovelace');
ok('a teacher sees their own pupils only, and pupils never see each other’s results');

// -------------------------------------------------------- leaderboard
await db.query('delete from qbank.answers');
// p7 best ... p0 worst, all with different totals
for (const [i, x] of p.entries()) await res(x, 'save', { answers: q.slice(0, (i + 1) * 4).map((y) => a(y, y.marks, ago(0))) });
await res(p[0], 'save', { answers: q.slice(20).map((y) => a(y, y.marks, ago(60))) });
let board = (await res(p[0], 'boards', { period: 'week' }))[0];
assert.equal(board.rows.length, 4); // the top half of eight
assert.deepEqual(board.rows.map((r) => r.place), [1, 2, 3, 4]);
assert.equal(board.rows[0].name, 'Hedy L.');
assert.equal(board.me.place, 8);
assert.ok(board.me.next > 0);
assert.ok(!JSON.stringify(board).includes('Lamarr') && !JSON.stringify(board).includes(p[7]));
assert.ok((await res(p[0], 'boards', { period: 'all' }))[0].me.score > board.me.score);
ok('classmates see short names, the top half and their own place; older work counts only for all time');

await res(p[7], 'hide_name', { class: group.id, hide: true });
assert.equal((await res(p[0], 'boards', { period: 'week' }))[0].rows[0].name, 'A classmate');
assert.equal((await res(p[7], 'boards', { period: 'week' }))[0].rows[0].name, 'Hedy L.');
board = (await res(teacher, 'class', { class: group.id, period: 'week' })).board;
assert.equal(board.rows.length, 8);
assert.equal(board.rows[0].name, 'Hedy Lamarr');
await res(teacher, 'show_board', { class: group.id, show: false });
assert.deepEqual(await res(p[0], 'boards', {}), []);
assert.deepEqual(await res(outsider, 'boards', {}), []);
ok('a pupil can hide their name and a teacher can switch the leaderboard off');

await call(teacher, 'homework', 'remove_pupil', { id: group.id, pupil: p[0] });
await refused(res(teacher, 'pupil', { class: group.id, pupil: p[0] }), /not in this class/);
await db.query(`update qbank.answers set at = now() - interval '3 years' where user_id = $1`, [p[1]]);
await db.query('select qbank.purge_results()');
assert.equal((await res(p[1], 'mine')).questions, 0);
ok('leaving a class ends the teacher’s access, and old marks are deleted');
process.exit(0);
