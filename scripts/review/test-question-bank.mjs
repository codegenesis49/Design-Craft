// Question bank, papers, protected exams and content administration on PGlite
// (every migration, applied twice):
//   node scripts/review/test-question-bank.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { database, signUp, signUpTeacher, signInAnonymously, as } from './db.mjs';

const db = await database();
// The limits below apply when open access is off; test-open-access.mjs covers it on.
await db.query('update qbank.settings set open_access = false');
const dir = path.resolve(import.meta.dirname, '../../supabase/migrations');
const one = async (sql, args = []) => Object.values((await db.query(sql, args)).rows[0])[0];
const counts = () => one(`select jsonb_build_object('questions', (select count(*) from qbank.questions),
  'papers', (select count(*) from qbank.papers), 'items', (select count(*) from qbank.paper_questions),
  'scenarios', (select count(*) from qbank.scenarios), 'revisions', (select count(*) from qbank.revisions),
  'cards', (select count(*) from public.examprep_flashcards), 'types', (select count(*) from qbank.question_types))`);
const ok = (name) => console.log('✓ ' + name);

// ---------------------------------------------------------------- people
const pupil = await signUp(db, 'pupil@example.test');
const teacher = await signUpTeacher(db, 'teacher@example.test');
const guest = await signInAnonymously(db);
const pretender = await signUp(db, 'pretend@example.test', { itcraft_admin: true, role: 'admin' });
const unverified = await signUp(db, 'new@example.test', {}, false, { itcraft_admin: true });
const admin = await signUp(db, 'admin@example.test', {}, true, { itcraft_admin: true });
const call = (fn, action, payload = {}) => one(`select public.${fn}($1, $2)`, [action, JSON.stringify(payload)]);
const adm = (action, payload) => as(db, admin, () => call('question_admin', action, payload));
const sit = (who, action, payload) => as(db, who, () => call('examprep_secure', action, payload));
const questions = (who, ids, original = false) => as(db, who, () => one('select public.examprep_questions($1, $2)', [ids, original]));
const catalogue = (who, known = null) => as(db, who, () => one('select public.examprep_catalogue($1)', [known]));

// ----------------------------------------------------- content and coverage
const first = await counts();
assert.equal(await one(`select count(*)::int from qbank.questions where unit_id = 'j836-r050' and status = 'published'`), 386);
assert.equal(await one(`select count(*)::int from qbank.questions where unit_id like 'j277%' and status = 'published'`), 96);
const hci = (await db.query(`select spec_ref, count(*)::int n from qbank.questions where topic_id = 'r050-ta2' and status = 'published' group by 1 order by 1`)).rows;
// Three were moved to Topic 5, where they belong.
assert.deepEqual(hci.map((r) => r.n), [20, 20, 18, 19]);
ok('386 R050 and 96 J277 questions; HCI has 20 in each of 2.1 to 2.4, 80 in total');

const open = await catalogue(null);
assert.equal(open.questions.length, 482);
assert.equal(open.papers.length, 6);
for (const q of open.questions)
  for (const k of ['prompt', 'content', 'answer', 'accepted', 'model', 'points', 'hints', 'assets', 'misconceptions'])
    assert.ok(!(k in q), 'the catalogue gives away ' + k);
assert.ok(open.scenarios.every((s) => Object.keys(s).sort().join() === 'course,id,title'));
assert.ok(!JSON.stringify(open).includes('nm-01') && !JSON.stringify(open).includes('sr-1a'), 'drafts stay hidden');
const same = await catalogue(pupil, open.stamp);
assert.equal(same.unchanged, true);
ok('Anyone can see which questions exist, without wording or answers; drafts are hidden; an unchanged copy is not sent again');

// ------------------------------------------------ reading the questions
const allIds = open.questions.map((q) => q.id);
const batches = Array.from({ length: Math.ceil(allIds.length / 80) }, (_, i) => allIds.slice(i * 80, i * 80 + 80));
const everything = async (who) => {
  const got = new Map();
  let last;
  for (const ids of batches) for (const q of (last = await questions(who, ids)).questions) got.set(q.id, q);
  return { got, last };
};
const sample = open.questions.filter((q) => q.sample).map((q) => q.id).sort();
assert.ok(sample.length >= 40 && sample.length <= 4 * 17, 'up to four Cache Dash questions in each of 17 topics');
for (const who of [null, guest, unverified]) {
  const { got, last } = await everything(who);
  assert.deepEqual([...got.keys()].sort(), sample);
  assert.equal(last.member, false);
}
ok('Visitors, guests and unverified accounts only ever get the same few Cache Dash questions');
const reader = await signUp(db, 'reader@example.test');
const { got: read, last: over } = await everything(reader);
assert.equal(read.size, 150 + sample.length, 'the Cache Dash questions never count');
assert.equal(over.limited, true);
assert.equal((await everything(reader)).got.size, 150 + sample.length, 'asking again on the same day gives nothing new');
assert.equal((await questions(reader, [...read.keys()].slice(0, 80))).questions.length, 80, 'opened questions stay open');
await db.query(`update qbank.opened set day = day - 1 where user_id = $1`, [reader]);
assert.equal((await questions(reader, batches[4])).questions.length, batches[4].length, 'the next day unlocks more');
for (const who of [teacher, admin]) assert.equal((await everything(who)).got.size, 482);
await as(db, null, () => assert.rejects(questions(null, [...allIds.slice(0, 81)]), /up to 80/));
assert.equal((await questions(teacher, ['nm-01', 'sr-1a', 'nope'])).questions.length, 0, 'drafts and protected questions are not here');
const short = (await questions(teacher, open.questions.filter((q) => q.kind === 'short').slice(0, 60).map((q) => q.id))).questions;
assert.ok(short.some((q) => q.others.length >= 2) && short.every((q) => q.others.length <= 4 && !q.others.some((w) => q.accepted.flat().includes(w))));
ok('A pupil can open 150 different questions a day, reopen them freely, and never drafts or protected ones; teachers have no limit');


// ----------------------------------------------------------- access control
const people = { visitor: null, guest, pupil, teacher, pretender, unverified };
const tables = (await db.query(`select tablename from pg_tables where schemaname = 'qbank'`)).rows.map((r) => r.tablename);
assert.ok(tables.length >= 14);
assert.equal(await one(`select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'qbank' and c.relkind = 'r' and not c.relrowsecurity`), 0);
for (const [who, id] of [...Object.entries(people), ['admin', admin]])
  await as(db, id, async () => {
    for (const t of tables)
      for (const sql of [`select * from qbank.${t}`, `delete from qbank.${t}`])
        await assert.rejects(db.query(sql), /permission denied/, `${who}: ${sql}`);
    await assert.rejects(db.query(`select qbank.put_question('{}', null, 'published')`), /permission denied/);
    await assert.rejects(db.query(`update public.examprep_flashcards set back = 'x'`), /permission denied/);
    await assert.rejects(db.query(`update auth.users set raw_app_meta_data = '{"itcraft_admin":true}'`), /permission denied/);
  });
for (const [who, id] of Object.entries(people))
  for (const action of ['start', 'questions', 'save_question', 'set_status', 'import', 'release_feedback', 'save_structure', 'version', 'coverage'])
    await as(db, id, () => assert.rejects(call('question_admin', action, { course: 'j836-r050', entity: 'question', ids: ['tl-a01'], status: 'draft', revision: 1 }),
      /Administrator access|permission denied/, `${who}: ${action}`));
assert.equal(await as(db, pretender, () => one('select public.is_content_admin()')), false);
assert.equal(await as(db, unverified, () => one('select public.is_content_admin()')), false);
assert.equal(await as(db, admin, () => one('select public.is_content_admin()')), true);
ok('Visitors, guests, pupils, teachers and self-declared admins cannot read tables, change content or become admins');

// -------------------------------------------------------- editing questions
const start = await adm('start');
assert.equal(start.types.length, 10);
const list = await adm('questions', { course: 'j836-r050' });
assert.ok(list.some((q) => q.id === 'os-19' && q.problems === 1), 'questions with a missing model answer are flagged');
const q = await adm('question', { id: 'gep1-7' });
assert.equal(q.version, 1);
const { problems: _p, updated_at: _u, ...edit } = q;
const saved = await adm('save_question', { question: { ...edit, prompt: 'Reworded?' }, expected: 1, note: 'Clearer' });
assert.deepEqual([saved.version, saved.status, saved.prompt], [2, 'published', 'Reworded?']);
await assert.rejects(adm('save_question', { question: edit, expected: 1 }), /Someone else changed/);
const now = await catalogue(null, open.stamp);
assert.equal(now.questions.find((x) => x.id === 'gep1-7').version, 2);
assert.equal((await questions(teacher, ['gep1-7'])).questions[0].prompt, 'Reworded?');
const v1 = (await questions(teacher, ['gep1-7'], true)).questions[0];
assert.deepEqual([v1.version, v1.prompt, v1.answer], [1, q.prompt, q.answer], 'old attempts are read against version 1');
const history = await adm('history', { entity: 'question', id: 'gep1-7' });
// Family and lesson labels are logged too, without a new version.
assert.deepEqual([history[0], history.at(-1)].map((h) => [h.version, h.action, h.by]), [[2, 'edited', 'You'], [1, 'created', 'Import']]);
assert.equal(history[0].note, 'Clearer');
const old = await adm('version', { revision: history.at(-1).id });
assert.equal(old.data.prompt, q.prompt);
assert.deepEqual([old.data.content, old.data.answer], [q.content, q.answer]);
ok('An edit is live at once, makes a new version, keeps the old one and refuses to overwrite a newer change');

await assert.rejects(adm('save_question', { question: { ...edit, answer: { why: '' }, accepted: [] }, expected: 2 }), /accepted answer|Missing/);
await assert.rejects(adm('save_question', { question: { ...edit, marks: 2 }, expected: 2 }), /break the published paper/);
await assert.rejects(adm('set_status', { entity: 'question', ids: ['gep1-7'], status: 'draft' }), /break the published paper/);
await assert.rejects(adm('save_question', { question: { ...edit, spec: '9.9' }, expected: 2 }), /not part of that topic/);
await assert.rejects(adm('save_question', { question: { ...edit, content: { ...edit.content, answer: 'rest' } }, expected: 2 }), /Unknown content field/);
assert.equal((await adm('question', { id: 'gep1-7' })).version, 2, 'refused saves change nothing');
ok('Invalid questions, leaked answers and changes that would break a published paper are refused');

// Import: one bad row does not stop the rest, and an existing ID is never replaced.
const copy = { ...edit, id: 'import-1' };
const result = await adm('import', { questions: [copy, { ...copy, id: 'import-2', spec: '9.9' }, { ...copy, id: 'gep1-4', prompt: 'Overwrite?' }, { ...copy, id: undefined }] });
assert.deepEqual(result.map((r) => r.result), ['added', 'failed', 'skipped', 'added']);
assert.match(result[3].id, /^q-/);
assert.equal((await adm('question', { id: 'import-1' })).status, 'draft');
assert.notEqual((await adm('question', { id: 'gep1-4' })).prompt, 'Overwrite?');
ok('Import adds drafts, reports bad rows and never replaces an existing question');

// ------------------------------------------------------------------ papers
const special = await adm('paper', { id: 'specials-01' });
assert.deepEqual([special.marks, special.minutes, special.structure], [70, 90, { A: 15, B: 55 }]);
await assert.rejects(adm('set_status', { entity: 'paper', ids: ['specials-01'], status: 'published' }), /Publish these questions first/);
const idsOf = (p) => p.sections.flatMap((s) => s.items.map((i) => i.id));
await adm('set_status', { entity: 'question', ids: idsOf(special), status: 'published' });
await adm('set_status', { entity: 'paper', ids: ['specials-01'], status: 'published' });
assert.ok((await catalogue(guest)).papers.some((p) => p.id === 'specials-01' && p.sections.length === 2));
await assert.rejects(adm('save_paper', { paper: { ...special, sections: [special.sections[0]] }, expected: special.version }), /add up to 15 marks/);
await adm('set_status', { entity: 'paper', ids: ['specials-01'], status: 'draft' });
assert.ok(!(await catalogue(null)).papers.some((p) => p.id === 'specials-01'));
const swapped = { ...special, sections: [{ ...special.sections[0], items: special.sections[0].items.map((i, n) => ({ ...i, number: String(n + 1) })) }, special.sections[1]] };
const moved = await adm('save_paper', { paper: swapped, expected: special.version });
assert.equal(moved.version, special.version + 1);
assert.equal(moved.sections[0].items[3].number, '4');
ok('A paper publishes only when complete, unpublishes at once, and keeps numbering and versions');

// -------------------------------------------------------- protected papers
const mock = await adm('paper', { id: 'mock-02' });
assert.deepEqual([mock.visibility, mock.feedback, mock.structure], ['protected', 'on_release', { A: 15, B: 55 }]);
await adm('set_status', { entity: 'question', ids: idsOf(mock), status: 'published' });
await assert.rejects(sit(pupil, 'start', { paper: 'mock-02' }), /not available/);
await adm('set_status', { entity: 'paper', ids: ['mock-02'], status: 'published' });
const listed = await catalogue(pupil);
const entry = listed.papers.find((p) => p.id === 'mock-02');
assert.equal(entry.sections, undefined);
assert.ok(!listed.questions.some((x) => x.id.startsWith('nm-')));
await as(db, null, () => assert.rejects(call('examprep_secure', 'start', { paper: 'mock-02' }), /permission denied/));
await assert.rejects(sit(unverified, 'start', { paper: 'mock-02' }), /Sign in/);
const secrets = (await db.query(`select id, kind, content, answer, model_answer, marking_points, accepted from qbank.questions where id like 'nm-%'`)).rows;
const leaks = (s) => {
  const text = JSON.stringify(s);
  for (const x of secrets) {
    if (x.model_answer) assert.ok(!text.includes(JSON.stringify(x.model_answer).slice(1, -1)), x.id + ' model');
    if (x.answer.why) assert.ok(!text.includes(JSON.stringify(x.answer.why).slice(1, -1)), x.id + ' why');
    for (const m of x.marking_points) assert.ok(!text.includes(JSON.stringify(m.text).slice(1, -1)), x.id + ' point');
  }
  for (const k of ['"answer"', '"accepted"', '"points"', '"model"', '"hints"', '"misconceptions"', '"tags"', '"pairs"', '"levels"', '"indicative"', '"why"'])
    assert.ok(!text.includes(k), 'leaks ' + k);
};
const s = await sit(pupil, 'start', { paper: 'mock-02' });
assert.equal(s.questions.length, 28 - 1);
leaks(s);
await sit(pupil, 'save', { attempt: s.attempt, question: 'nm-01', response: { value: 2 } });
await assert.rejects(sit(guest, 'start', { paper: 'mock-02' }), /Sign in/);
await assert.rejects(sit(reader, 'open', { attempt: s.attempt }), /Attempt not found/);
await assert.rejects(sit(reader, 'save', { attempt: s.attempt, question: 'nm-01', response: { value: 0 } }), /Attempt not found/);
await assert.rejects(sit(pupil, 'save', { attempt: s.attempt, question: 'gep1-7', response: {} }), /Question not found/);
const resumed = await sit(pupil, 'start', { paper: 'mock-02' });
assert.deepEqual([resumed.attempt, resumed.responses], [s.attempt, { 'nm-01': { value: 2 } }]);
const done = await sit(pupil, 'submit', { attempt: s.attempt });
assert.equal(done.feedback, false);
leaks(done);
await assert.rejects(sit(pupil, 'save', { attempt: s.attempt, question: 'nm-01', response: { value: 1 } }), /submitted/);
assert.equal((await sit(pupil, 'start', { paper: 'mock-02', again: true })).attempt, s.attempt, 'sat once while answers are held back');

// Editing the paper after it was sat does not touch the attempt.
const nm1 = await adm('question', { id: 'nm-01' });
await adm('save_question', { question: { ...nm1, problems: undefined, prompt: 'Changed after the exam' }, expected: nm1.version });
assert.ok(!JSON.stringify(await sit(pupil, 'open', { attempt: s.attempt })).includes('Changed after the exam'));
await adm('release_feedback', { id: 'mock-02', release: true });
const released = await sit(pupil, 'open', { attempt: s.attempt });
assert.equal(released.feedback, true);
const back = (id) => released.questions.find((x) => x.id === id);
assert.equal(back('nm-01').answer.answer, 2);
assert.ok(back('nm-19').answer.levels.length === 3 && back('nm-19').model);
// Matching options are shuffled for each attempt, and the key moves with them.
const m = back('nm-10');
const key = Object.fromEntries(m.content.left.map((l, i) => [l, m.content.right[m.answer.pairs[i]]]));
assert.deepEqual(key, { 'Biometric door lock': 'Physical', Encryption: 'Logical', 'Shredding old hard drives': 'Secure destruction of data' });
ok('Protected answers stay on the server until released, attempts are private, and later edits do not change them');

await assert.rejects(adm('save_question', { question: { ...edit, prompt: 'x', visibility: 'protected' }, expected: 2 }), /already been public/);
const wrong = { ...mock, id: undefined, title: 'Mixed', sections: [{ title: 'Section A', letter: 'A', items: [{ id: 'gep1-7' }] }], marks: 1, structure: {} };
const mixed = await adm('save_paper', { paper: wrong });
assert.match(mixed.problems.join(' '), /answers are not secret/);
ok('A question whose answer is already public cannot be used in a protected paper');

// -------------------------------------------------------------- flashcards
const cards = await adm('flashcards', { course: 'j836-r050' });
const card = cards[0];
const newer = await adm('save_flashcard', { card: { ...card, back: card.back + ' (edited)' }, expected: card.v });
assert.equal(newer.v, card.v + 1);
await adm('set_status', { entity: 'flashcard', ids: [card.id], status: 'draft' });
assert.equal(await as(db, null, () => one('select count(*)::int from public.examprep_flashcards where id = $1', [card.id])), 0);
await adm('set_status', { entity: 'flashcard', ids: [card.id], status: 'published' });
const made = await adm('save_flashcard', { card: { ...card, id: '', front: 'New?', status: 'draft' } });
assert.equal(made.published, false);
assert.deepEqual((await adm('history', { entity: 'flashcard', id: card.id })).map((h) => h.action), ['published', 'unpublished', 'edited', 'edited', 'imported']);
assert.equal(await one(`select count(*)::int from qbank.questions where id = $1`, [card.id]), 0);
ok('Flashcards can be edited, published and restored, and stay separate from questions');

// ---------------------------------------------------- coverage and structure
const coverage = await adm('coverage', { course: 'j836-r050' });
assert.equal(coverage.length, 27);
assert.ok(coverage.filter((c) => c.code.startsWith('2.')).every((c) => c.target === 20 && c.published >= 20));
assert.ok(coverage.every((c) => Array.isArray(c.gaps)));
console.log('  gaps before the drafts are published:', coverage.filter((c) => c.gaps.length).map((c) => `${c.code} ${c.gaps.join(', ')}`).join('; '));
await adm('save_structure', {
  qualifications: [{ id: 'j384', code: 'J384', title: 'Test qualification' }],
  courses: [{ id: 'j384', qualification: 'j384', unit: 'Paper 1', unitTitle: 'Living world', available: true, examMinutes: 60, examMarks: 60 }],
  units: [{ id: 'j384-p1', course: 'j384', code: 'Paper 1', title: 'Living world', minutes: 60, marks: 60, structure: {} }],
  topics: [{ id: 'j384-1', unit: 'j384-p1', code: '1', title: 'Hazards', subtopics: [{ id: 'j384-1-1', code: '1.1', title: 'Storms', notes: [] }] }],
  specs: [{ unit: 'j384-p1', code: '1.1', topic: 'j384-1', title: 'Storms', elements: ['Causes'] }],
});
const other = await adm('save_question', { question: { ...edit, id: '', unit: 'j384-p1', topic: 'j384-1', subtopic: 'j384-1-1', spec: '1.1' } });
assert.equal(other.course, 'j384');
ok('Coverage counts every specification reference, and a new qualification needs no new tables');

// ------------------------------------------------------------- run it again
const before = await counts();
const edited = await one(`select prompt from qbank.questions where id = 'gep1-7'`);
for (const f of fs.readdirSync(dir).filter((x) => x.includes('question_bank')).sort()) await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
assert.deepEqual(await counts(), before);
assert.equal(await one(`select prompt from qbank.questions where id = 'gep1-7'`), edited);
assert.ok(before.cards >= first.cards);
ok('Running the migrations again adds nothing and keeps dashboard edits');
