// Quick Marks history, terminology, diagrams, lesson pages and their access
// rules on PGlite (every migration):
//   node scripts/review/test-quick-marks.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { database, signUp, signUpTeacher, signInAnonymously, as } from './db.mjs';

const db = await database(undefined, '202612(2[89]|3)');
const one = async (sql, args = []) => Object.values((await db.query(sql, args)).rows[0])[0];
const ok = (name) => console.log('✓ ' + name);
const call = (fn, action, payload = {}) => one(`select public.${fn}($1, $2)`, [action, JSON.stringify(payload)]);
const pupil = await signUp(db, 'pupil@example.test');
const other = await signUp(db, 'other@example.test');
const teacher = await signUpTeacher(db, 'teacher@example.test');
const guest = await signInAnonymously(db);
const admin = await signUp(db, 'admin@example.test', {}, true, { itcraft_admin: true });
const quick = (who, a, p) => as(db, who, () => call('examprep_quick', a, p));
const learn = (who, a, p) => as(db, who, () => call('learning_admin', a, p));
const bank = (a, p) => as(db, admin, () => call('question_admin', a, p));
const refused = (job, what) => assert.rejects(job, (e) => !what || what.test(e.message));

// ---------------------------------------------------------------- drafts
const count = (sql) => one(`select count(*)::int from ${sql}`);
assert.equal(await count(`qbank.questions where id like 'qm-%' and status = 'draft'`), 90);
assert.equal(await count(`qbank.questions where id like 'qm-%' and status <> 'draft'`), 0);
assert.equal(await count(`qbank.terms where status <> 'draft'`), 0);
assert.equal(await count(`lessons.topic_pages where unit_id = 'j836-r050' and status <> 'draft'`), 0);
const visible = async (who) => as(db, who, () => one('select public.examprep_learning()'));
assert.deepEqual((await visible(null)).terms, []);
const cat = await as(db, null, () => one('select public.examprep_catalogue(null)'));
assert.ok(!cat.questions.some((q) => q.id.startsWith('qm-')));
assert.equal(cat.questions.length, 482);
ok('all 90 questions, every term and every R050 page arrive as drafts nobody can see; the 482 live questions are unchanged');

// Applying the content again adds nothing and replaces nothing.
const file = path.resolve(import.meta.dirname, '../../supabase/migrations');
await db.query(`update qbank.terms set definition = 'Corrected.' where id = 'user-testing'`);
for (const f of fs.readdirSync(file).filter((f) => f.includes('quick_marks'))) await db.exec(fs.readFileSync(path.join(file, f), 'utf8'));
assert.equal(await one(`select definition from qbank.terms where id = 'user-testing'`), 'Corrected.');
assert.equal(await count(`qbank.questions where id like 'qm-%'`), 90);
ok('both migrations can run twice without replacing an edit');

// --------------------------------------------------------------- publishing
const ids = (await db.query(`select id from qbank.questions where id like 'qm-%'`)).rows.map((r) => r.id);
for (const id of ids) assert.deepEqual((await bank('question', { id })).problems ?? [], [], id);
await bank('set_status', { entity: 'question', ids, status: 'published' });
assert.equal(await count(`qbank.questions where id like 'qm-%' and status = 'published'`), 90);
const after = await as(db, null, () => one('select public.examprep_catalogue(null)'));
const six = after.questions.find((q) => q.id === 'qm-hci-areas');
assert.deepEqual(six.replaces, ['r050-hci-uses', 'og-2.1-link']);
assert.ok(!JSON.stringify(after).includes('tyre pressure'), 'wording in the catalogue');
ok('all 90 pass the publishing checks; the six-mark HCI question names the ones it replaces, and those stay in the bank');

const terms = await learn(admin, 'terms', { course: 'j836-r050' });
assert.ok(terms.length >= 139);
assert.equal((await learn(admin, 'set_term_status', { ids: terms.map((t) => t.id), status: 'published' })).changed, terms.length);
const seen = await visible(null);
assert.equal(seen.terms.length, terms.length);
assert.ok(!('status' in seen.terms[0]));
const pages = await learn(admin, 'pages', { course: 'j836-r050' });
assert.equal(pages.length, 27);
assert.ok(pages.every((p) => p.page), 'every point has a page');
assert.deepEqual(pages.flatMap((p) => p.broken), []);
await learn(admin, 'set_page_status', { ids: pages.map((p) => p.unit + '/' + p.spec), status: 'published' });
ok('terms and pages can be published together; every point has a page and no question opens a missing section');

// ----------------------------------------------------------------- editing
const term = terms.find((t) => t.id === 'mind-map');
const now = (await learn(admin, 'terms', { course: 'j836-r050' })).find((t) => t.id === 'mind-map');
const saved = await learn(admin, 'save_term', { term: { ...now, status: undefined, definition: 'A new wording.' }, expected: now.version });
assert.equal(saved.status, 'published', 'saving without a status keeps it');
await refused(learn(admin, 'save_term', { term, expected: term.version }), /Someone else changed/);
assert.equal((await visible(pupil)).terms.find((t) => t.id === 'mind-map').definition, 'A new wording.');
const hist = await bank('history', { entity: 'term', id: 'mind-map' });
assert.equal(hist[0].action, 'edited');
const pic = (await learn(admin, 'diagrams')).find((d) => d.name === 'mm-library');
assert.deepEqual(pic.questions, ['qm-mm-types']);
for (const svg of ['<svg><script>alert(1)</script></svg>', '<svg onload="x()"></svg>', '<svg><image href="https://x.test/a.png"/></svg>', '<svg><foreignObject/></svg>'])
  await refused(learn(admin, 'save_diagram', { diagram: { ...pic, svg }, expected: pic.version }), /without scripts/);
await learn(admin, 'save_diagram', { diagram: { ...pic, title: 'Better title' }, expected: pic.version });
const page = await learn(admin, 'page', { unit: 'j836-r050', spec: '1.1' });
await refused(learn(admin, 'save_page', { page: { ...page, body: { ...page.body, sections: [] } }, expected: page.version }), /at least one section/);
await learn(admin, 'save_page', { page: { ...page, title: 'Design tools for planning' }, expected: page.version });
ok('edits reach pupils at once, are kept in the history, and refuse old copies, empty pages and unsafe drawings');

for (const who of [null, guest, pupil, teacher]) await refused(learn(who, 'terms', {}));
for (const table of ['qbank.terms', 'qbank.diagrams', 'qbank.quick_sessions', 'lessons.topic_pages'])
  for (const who of [null, pupil, teacher]) await refused(as(db, who, () => db.query(`select * from ${table}`)));
ok('only an administrator can manage content, and nobody can read the tables directly');

// ----------------------------------------------------------------- history
const t0 = '2027-01-05T10:00:00.000Z';
const session = (id, o = {}) => ({
  id, course: 'j836-r050', title: 'Mixed topics', filters: { source: 'mixed', size: 20 }, startedAt: t0, updatedAt: t0, status: 'open', seconds: 0, index: 0,
  questions: [{ id: 'qm-mm-types', v: 1, max: 3, topic: 'r050-ta1', subtopic: 'ta1-mind', spec: '1.1' }, { id: 'qm-test-kinds', v: 1, max: 6, topic: 'r050-ta3', subtopic: 'ta3-testing', spec: '3.5.3' }], ...o,
});
await quick(pupil, 'save', { session: session('aaaaaaaa-1') });
const mid = session('aaaaaaaa-1', { updatedAt: '2027-01-05T10:05:00.000Z', index: 1 });
mid.questions[0] = { ...mid.questions[0], value: { A: 'Library' }, score: 1, help: ['hint'] };
await quick(pupil, 'save', { session: mid });
assert.equal((await quick(pupil, 'save', { session: session('aaaaaaaa-1') })).saved, false, 'an older copy');
const end = { ...mid, status: 'finished', finishedAt: '2027-01-05T10:09:00.000Z', updatedAt: '2027-01-05T10:09:00.000Z', seconds: 540 };
await quick(pupil, 'save', { session: end });
assert.equal((await quick(pupil, 'save', { session: { ...end, updatedAt: '2027-02-01T10:00:00.000Z', title: 'Changed' } })).saved, false);
await quick(pupil, 'save', { session: session('bbbbbbbb-2', { startedAt: '2027-01-06T10:00:00.000Z', updatedAt: '2027-01-06T10:00:00.000Z' }) });
const list = await quick(pupil, 'list');
assert.deepEqual(list.map((x) => [x.id, x.status]), [['bbbbbbbb-2', 'open'], ['aaaaaaaa-1', 'finished']]);
const [got] = await quick(pupil, 'get', { ids: ['aaaaaaaa-1'] });
assert.deepEqual(got, end, 'comes back exactly as it was saved');
assert.deepEqual((await db.query(`select score, max_score, questions from qbank.quick_sessions where id = 'aaaaaaaa-1'`)).rows, [{ score: 1, max_score: 9, questions: 2 }]);
ok('a test is kept with its questions, versions, answers, help and times; a finished one never changes and a new one starts blank');

assert.deepEqual(await quick(other, 'list'), []);
assert.deepEqual(await quick(other, 'get', { ids: ['aaaaaaaa-1'] }), []);
assert.deepEqual(await quick(teacher, 'list'), []);
for (const who of [null, guest]) await refused(quick(who, 'list'));
await refused(quick(pupil, 'save', { session: { id: 'x' } }));
ok('each pupil sees only their own tests; visitors and guests are refused');

// A question edited after the test can still be shown as it was asked.
const v = (await bank('question', { id: 'qm-test-kinds' })).version;
const q = await bank('question', { id: 'qm-test-kinds' });
await bank('save_question', { question: { ...q, prompt: 'New wording of the testing question.' }, expected: v });
const [was] = await quick(pupil, 'versions', { questions: [{ id: 'qm-test-kinds', v }] });
assert.equal(was.prompt, q.prompt);
assert.equal(was.version, v);
const draft = await one(`select id from qbank.questions where status = 'draft' limit 1`);
assert.deepEqual(await quick(pupil, 'versions', { questions: [{ id: draft, v: 1 }] }), [], 'a draft is not given out');
ok('an old test can show a question as it was asked, but never a draft');

await db.query('delete from auth.users where id = $1', [pupil]);
assert.equal(await count('qbank.quick_sessions'), 0);
ok('deleting an account deletes its tests');
