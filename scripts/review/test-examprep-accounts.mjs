// ExamPrep with accounts: what a visitor and a guest are refused by the
// database, the daily limit, and the work it must never interrupt.
//   node scripts/review/test-examprep-accounts.mjs
import assert from 'node:assert/strict';
import { as, database, signInAnonymously, signUp, signUpTeacher } from './db.mjs';

const db = await database();
const [pupil, other, teacher] = [await signUp(db, 'pupil@example.test'), await signUp(db, 'other@example.test'), await signUpTeacher(db, 'teacher@example.test')];
const guest = await signInAnonymously(db), unverified = await signUp(db, 'new@example.test', {}, false);
const rows = async (sql, args = []) => (await db.query(sql, args)).rows;
const one = async (sql, args = []) => Object.values((await rows(sql, args))[0])[0];
const call = (uid, fn, action, payload = {}) => as(db, uid, () => one(`select public.${fn}($1, $2)`, [action, JSON.stringify(payload)]));
const get = (uid, list, original = false) => as(db, uid, () => one('select public.examprep_questions($1, $2)', [list, original]));
const ok = (t) => console.log('✓ ' + t);

// Publish every lesson page, as on the live site.
await db.exec(`update lessons.topic_pages set status = 'published'; update qbank.questions q set status = 'published' where status = 'draft' and exists (select 1 from lessons.topic_pages g where q.id = any (lessons.page_questions(g.body)))`);
const all = (await rows(`select id from qbank.questions where status = 'published' and visibility = 'practice' order by id`)).map((r) => r.id);
const inLessons = new Set((await rows('select distinct unnest(lessons.page_questions(body)) id from lessons.topic_pages')).map((r) => r.id));
const everything = async (uid, ids = all) => {
  const got = new Set();
  for (let i = 0; i < ids.length; i += 80) for (const original of [false, true]) for (const q of (await get(uid, ids.slice(i, i + 80), original)).questions) got.add(q.id);
  return got;
};
const catalogue = await as(db, null, () => one('select public.examprep_catalogue(null)'));
assert.equal(catalogue.open, false);
const dash = new Set(catalogue.questions.filter((q) => q.sample).map((q) => q.id));
assert.ok(dash.size >= 40 && dash.size <= 17 * 4, 'Cache Dash set: ' + dash.size);
assert.ok(catalogue.questions.filter((q) => q.sample).every((q) => ['choice', 'match', 'categorise'].includes(q.kind) && !q.scenario));

const free = [...new Set([...dash, ...all.filter((id) => inLessons.has(id))])].sort();
for (const uid of [null, guest, unverified]) assert.deepEqual([...(await everything(uid))].sort(), free);
ok(`without an account: ${dash.size} Cache Dash questions and ${all.filter((id) => inLessons.has(id)).length} inside lessons, out of ${all.length}; the same for everyone, however often they ask`);
await db.exec('update qbank.settings set lesson_questions = false');
assert.deepEqual([...(await everything(guest))].sort(), [...dash].sort());
await db.exec('update qbank.settings set lesson_questions = true');
ok('the lesson questions close with one setting');

const cards = (uid) => as(db, uid, () => one('select count(*)::int from public.examprep_flashcards'));
for (const uid of [null, guest, unverified]) assert.equal(await cards(uid), 0);
assert.ok((await cards(pupil)) > 400);
assert.equal(await cards(teacher), await cards(pupil));
ok('flashcards open for accounts only');
for (const uid of [null, guest]) for (const [fn, action] of [['examprep_quick', 'list'], ['examprep_secure', 'start'], ['examprep_cards', 'get'], ['paper_export', 'papers']])
  await assert.rejects(call(uid, fn, action, { paper: 'mock-02' }), fn);
for (const uid of [null, guest, pupil]) await assert.rejects(as(db, uid, () => db.query('update qbank.settings set open_access = true')));
ok('tests, protected papers, saved cards, exports and the switch stay closed to visitors and guests');

// ---- the daily limit
const locked = all.filter((id) => !free.includes(id));
await get(pupil, free.slice(0, 80));
assert.equal(await one('select count(*)::int from qbank.opened where user_id = $1', [pupil]), 0);
assert.equal((await everything(pupil, locked)).size, 150);
let r = await get(pupil, locked.slice(-80));
assert.equal(r.limited, true);
assert.equal((await get(pupil, locked.slice(0, 80))).questions.length, 80, 'opened today, so still open');
for (let i = 0; i < free.length; i += 80) { r = await get(pupil, free.slice(i, i + 80)); assert.equal(r.questions.length, Math.min(80, free.length - i)); assert.equal(r.limited, false); }
ok('a student opens 150 different questions a day; lesson and Cache Dash questions never count or stop');
await assert.rejects(call(pupil, 'examprep_quick', 'versions', { questions: [{ id: locked.at(-1), v: 1 }] }), /limit/);
await call(pupil, 'examprep_quick', 'versions', { questions: [{ id: locked[0], v: 1 }] });
assert.equal((await get(other, locked.slice(0, 80))).questions.length, 80);
ok('looking back at old tests is no way round it, and one student never uses up another\'s');
assert.equal((await everything(teacher)).size, all.length);
ok('a teacher has no limit');
await db.exec(`update qbank.opened set day = day - 1 where user_id = '${pupil}'`);
assert.equal((await get(pupil, locked.slice(-80))).limited, false);
await everything(pupil, locked);
ok('the next day starts again');

// ---- work a teacher sets, for a student who has used up the day
const uses = await rows(`select n.nspname || '.' || p.proname f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where p.prosrc ~ 'insert into qbank.opened|examprep_questions\\(' order by 1`);
assert.deepEqual(uses.map((x) => x.f), ['public.examprep_questions', 'public.examprep_quick']);
ok('only ExamPrep practice counts towards the limit; homework, assessments, live lessons, live quizzes and protected papers never read it');
await db.exec('update qbank.settings set open_access = true');
assert.equal((await everything(null)).size, all.length);
assert.ok((await cards(null)) > 400);
ok('the switch opens everything again');
process.exit(0);
