// Lessons, Do Now, live sessions, workbooks and plans on PGlite (every
// migration, these ones twice):   node scripts/review/test-lessons.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { database, signUp, signUpTeacher, signInAnonymously, as } from './db.mjs';

const db = await database();
const dir = path.resolve(import.meta.dirname, '../../supabase/migrations');
for (const f of fs.readdirSync(dir).filter((f) => f.startsWith('20261225'))) await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
const one = async (sql, args = []) => Object.values((await db.query(sql, args)).rows[0])[0];
const rpc = (fn) => (who, action, payload = {}) => as(db, who, () => one(`select public.${fn}($1, $2)`, [action, JSON.stringify(payload)]));
const les = rpc('lessons'), live = rpc('lesson_live'), hw = rpc('homework'), wbd = rpc('whiteboard');
const ok = (name) => console.log('✓ ' + name);

const teacher = await signUpTeacher(db, 'teacher@example.test');
const other = await signUpTeacher(db, 'other@example.test');
const ada = await signUp(db, 'ada@example.test', { first_name: 'Ada', last_name: 'Bell' });
const ben = await signUp(db, 'ben@example.test', { first_name: 'Ben', last_name: 'Cole' });
const cat = await signUp(db, 'cat@example.test', { first_name: 'Cat', last_name: 'Dunn' });
const guest = await signInAnonymously(db);
const c = await hw(teacher, 'save_class', { name: '11B Computing', qualification: 'ocr-j277' });
for (const p of [ada, ben]) await hw(p, 'join_class', { code: c.code });

// ------------------------------------------------------------------ access
const tables = (await db.query(`select tablename from pg_tables where schemaname = 'lessons'`)).rows.map((r) => r.tablename);
assert.ok(tables.length >= 13);
for (const who of [null, guest, ada, teacher])
  await as(db, who, async () => {
    for (const t of [...tables, 'scores', 'dated']) await assert.rejects(db.query(`select * from lessons.${t}`), /permission denied/);
  });
for (const who of [guest, ada])
  for (const action of ['list', 'get', 'save', 'bank', 'question', 'pick', 'plans', 'home', 'class', 'resources'])
    await assert.rejects(les(who, action, { id: crypto.randomUUID() }), /Teacher access/, action);
for (const action of ['start', 'live', 'go', 'timer', 'block', 'item', 'variant', 'board', 'project', 'projector', 'mark', 'end', 'sessions', 'delete_session'])
  await assert.rejects(live(ada, action, { id: crypto.randomUUID() }), /Teacher access|not found/, action);
await assert.rejects(live(null, 'mine'), /permission denied/);
ok('Tables are closed; pupils and guests cannot use teacher actions');

// ------------------------------------------------------------- building
const bank = await les(teacher, 'bank');
assert.ok(bank.questions.length > 300 && bank.activities.some((a) => a.id === 'logic.streetlight'));
const count = {};
for (const q of bank.questions) if (q.kind === 'choice' && !q.scenario) count[`${q.unit}|${q.spec}`] = (count[`${q.unit}|${q.spec}`] ?? 0) + 1;
const [unit, spec] = Object.entries(count).sort((a, b) => b[1] - a[1])[0][0].split('|');
const pick = await les(teacher, 'pick', { mode: 'topic', unit, specs: [spec], count: 3, kinds: ['choice'] });
assert.equal(pick.questions.length, 3);
assert.ok(pick.questions.every((q) => q.spec === spec));
const [q1, q2] = pick.questions;
const own = { kind: 'choice', prompt: 'Which is an operating system?', marks: 1, unit: 'j277-p1', spec: '1.5.1', content: { options: ['Linux', 'Mouse', 'Word'] }, answer: { answer: 0, why: 'Linux manages the hardware.' } };
await assert.rejects(les(teacher, 'save', { title: 'x', list: [{ type: 'do_now', tasks: [{ kind: 'own', q: { ...own, content: { options: ['a'] } } }] }] }), /Which is an operating/);
await assert.rejects(les(teacher, 'save', { title: 'x', list: [{ type: 'nope' }] }), /Unknown activity/);
const list = [
  { type: 'do_now', title: 'Do Now', minutes: 5, tasks: [{ kind: 'bank', question: q1.id }, { kind: 'bank', question: q2.id }, { kind: 'own', q: { ...own, draft: { why: 'DRAFT KEY' } } }], notes: { teacher: 'SECRET NOTE' }, settings: { autolock: true, autostart: true } },
  { type: 'slide', title: 'What an OS does', content: { text: 'It manages hardware.', slide: { path: `${teacher}/r1/slide-1.webp` } }, notes: { teacher: 'SECRET NOTE', model: 'MODEL TEXT' } },
  { type: 'modelling', title: 'Paging', content: { steps: [{ text: 'one' }, { text: 'two' }] } },
  { type: 'think_pair_share', title: 'TPS', minutes: 2.5, content: { stages: [{ title: 'Think', seconds: 30 }, { title: 'Pair', seconds: 60 }, { title: 'Share', seconds: 60 }] } },
  { type: 'whiteboard', title: 'Explain', content: { question: 'Why does an OS manage memory?' }, notes: { model: 'So programs can share it.' } },
  { type: 'workbook', title: 'Workbook', tasks: [{ kind: 'own', q: { ...own, prompt: 'Workbook question' } }, { kind: 'activity', id: 'logic.streetlight' }, { kind: 'file', title: 'Upload', prompt: 'Your notes', marks: 0 }] },
  { type: 'exit_ticket', title: 'Exit', tasks: [{ kind: 'own', q: { ...own, prompt: 'Exit question' } }], settings: { answers: 'on_submit' } },
];
let l = await les(teacher, 'save', { title: 'Operating systems', unit: 'j277-p1', course: 'j277', specs: ['1.5.1'], minutes: 50, list });
let full = await les(teacher, 'get', { id: l.id });
assert.equal(full.list.length, 7);
assert.equal(full.bank[q1.id].prompt, q1.prompt);
await assert.rejects(les(other, 'get', { id: l.id }), /not found/);
// Reorder keeps ids; a stale save is refused, not merged.
const turned = [full.list[1], full.list[0], ...full.list.slice(2)];
const l2 = await les(teacher, 'save', { id: l.id, title: 'Operating systems', seen: l.updated_at, list: turned });
assert.deepEqual((await les(teacher, 'get', { id: l.id })).list.map((b) => b.id), turned.map((b) => b.id));
assert.equal((await les(teacher, 'save', { id: l.id, title: 'late', seen: l.updated_at, list })).conflict, true);
l = await les(teacher, 'save', { id: l.id, title: 'Operating systems', seen: l2.updated_at, list: full.list });
const dup = await les(teacher, 'duplicate', { id: l.id });
assert.equal((await les(teacher, 'get', { id: dup.id })).list.length, 7);
await assert.rejects(les(teacher, 'delete', { id: dup.id }), /Archive/);
await les(teacher, 'archive', { id: dup.id });
await les(teacher, 'delete', { id: dup.id });
ok('Lessons save, reorder, copy and refuse a stale save; own questions are checked');

// ------------------------------------------------------------- live: Do Now
await assert.rejects(live(other, 'start', { lesson: l.id }), /not found/);
const s = await live(teacher, 'start', { lesson: l.id, class_id: c.id });
assert.equal((await live(teacher, 'start', { lesson: l.id, class_id: c.id })).running, s.id);
assert.deepEqual((await live(ada, 'mine')).live.map((x) => x.id), [s.id]);
assert.equal((await live(cat, 'mine')).live.length, 0);
await live(ada, 'join', { id: s.id });
await live(ben, 'join', { id: s.id });
await assert.rejects(live(cat, 'join', { id: s.id }), /Ask your teacher/);
assert.match((await live(guest, 'join', { code: s.code, name: 'Zed' })).join_error, /Sign in/);
assert.match((await live(cat, 'join', { code: '000000' })).join_error, /Check the code/);
let T = await live(teacher, 'live', { id: s.id });
const [doNow, slide, modelling, tps, board, workbook, exit] = T.blocks;
assert.deepEqual(T.people.map((p) => p.name), ['Ada Bell', 'Ben Cole']);
assert.equal(doNow.timer.state, 'running');
const items = T.items.filter((i) => i.block === doNow.id);
let A = await live(ada, 'state', { id: s.id });
const raw = JSON.stringify(A);
for (const word of ['SECRET NOTE', 'MODEL TEXT', '"answer"', '"why"', '"traps"', 'Linux manages', '"provenance"', 'DRAFT KEY', 'Exit question', 'Workbook question']) assert.ok(!raw.includes(word), word);
assert.equal(A.block.items.length, 3);
assert.deepEqual(Object.keys(await live(ada, 'state', { id: s.id, stamp: A.stamp })).sort(), ['server_time', 'stamp', 'teacher']);
const right = (i) => String(i.body.answer.answer), wrong = (i) => String((i.body.answer.answer + 1) % i.body.content.options.length);
const send = (who, i, response, action = 'submit', attempt = 1) => live(who, action, { id: s.id, item: i.id, attempt, response });
await send(ada, items[0], { value: right(items[0]) });
await send(ada, items[0], { value: right(items[0]) }); // a repeated click
await send(ada, items[1], { value: wrong(items[1]) });
await send(ben, items[0], { value: wrong(items[0]) }, 'save');
await assert.rejects(send(ada, T.items.find((i) => i.block === exit.id), { value: '0' }), /locked/);
await assert.rejects(send(ada, items[0], { value: '1' }, 'submit', 2), /moved on/);
await assert.rejects(live(cat, 'state', { id: s.id }), /not in this lesson/);
T = await live(teacher, 'live', { id: s.id, rev: T.rev });
assert.equal(T.blocks, undefined);
assert.equal(T.answers.length, 3);
await live(teacher, 'mark', { id: s.id, marks: T.answers.filter((a) => a.status === 'submitted').map((a) => ({ item: a.item, user: a.user, attempt: 1, auto: true, marks: a.response.value === right(items.find((i) => i.id === a.item)) ? 1 : 0 })) });
await assert.rejects(live(teacher, 'mark', { id: s.id, marks: [{ item: items[0].id, user: ada, attempt: 1, marks: 9 }] }), /out of range/);
assert.equal((await live(ada, 'state', { id: s.id })).block.items[0].answers[0].marks, undefined);
ok('Do Now: joining, redaction, answers and marks; pupils see no key, note or mark before release');

// Lock hands in drafts, reopen gives them back.
await live(teacher, 'block', { id: s.id, op: 'lock' });
await assert.rejects(send(ben, items[0], { value: '0' }), /locked/);
let ans = async (who, i, attempt = 1) => (await db.query('select * from lessons.answers where item_id=$1 and user_id=$2 and attempt=$3', [i.id, who, attempt])).rows[0];
assert.deepEqual([(await ans(ben, items[0])).status, (await ans(ben, items[0])).auto_in], ['submitted', true]);
await live(teacher, 'block', { id: s.id, op: 'reopen' });
assert.equal((await ans(ben, items[0])).status, 'draft');
assert.equal((await ans(ada, items[0])).status, 'submitted');
// The clock locks by itself, and more time opens it again.
await db.query(`update lessons.session_blocks set timer = timer || jsonb_build_object('ends_at', now() - interval '3 seconds') where id = $1`, [doNow.id]);
await assert.rejects(send(ben, items[0], { value: '0' }), /locked/);
await live(teacher, 'live', { id: s.id });
assert.equal((await ans(ben, items[0])).status, 'submitted');
await live(teacher, 'timer', { id: s.id, op: 'add', seconds: 60 });
await send(ben, items[0], { value: wrong(items[0]) });
await live(teacher, 'mark', { id: s.id, marks: [{ item: items[0].id, user: ben, attempt: 1, auto: true, marks: 0 }] });
ok('Locking by hand and by the clock hands in drafts; reopening and extra time restore them');

// Reveal is separate from the explanation, and neither is automatic.
const seen = async (who = ada) => (await live(who, 'state', { id: s.id })).block.items.find((i) => i.id === items[0].id);
await live(teacher, 'item', { id: s.id, item: items[0].id, op: 'reveal' });
assert.equal((await seen()).body.answer.answer, items[0].body.answer.answer);
assert.ok(!(await seen()).body.answer.why && !(await seen()).body.answer.traps);
assert.equal((await seen()).answers[0].marks, 1);
await assert.rejects(send(ben, items[0], { value: right(items[0]) }), /has been shown/);
await live(teacher, 'item', { id: s.id, item: items[0].id, op: 'explain' });
assert.ok((await seen()).body.answer.why);
// Reattempt: a new row, the first stays.
await live(teacher, 'item', { id: s.id, item: items[0].id, op: 'reattempt' });
assert.equal((await seen(ben)).body.answer, undefined);
await send(ben, items[0], { value: right(items[0]) }, 'submit', 2);
assert.equal((await ans(ben, items[0], 1)).response.value, wrong(items[0]));
assert.equal((await ans(ben, items[0], 1)).auto_marks, 0);
await live(teacher, 'item', { id: s.id, item: items[0].id, op: 'close' });
await assert.rejects(send(ada, items[0], { value: '0' }, 'submit', 2), /locked/);
ok('Reveal, explanation and reattempt are separate; the first attempt and mark never change');

// Variant: same family before same topic, never one already asked.
const others = bank.questions.filter((q) => q.unit === q1.unit && q.spec === q1.spec && q.id !== q1.id && ![q1.id, q2.id].includes(q.id) && q.kind === 'choice' && !q.scenario);
await db.query(`insert into qbank.families (id, unit_id, spec_ref, title, followups) values ('t.fam', $1, $2, 'Family', '[{"text":"Explain it","model":"Because"}]')`, [q1.unit, q1.spec]);
await db.query(`update qbank.questions set family_id = 't.fam' where id in ($1, $2)`, [q1.id, others.at(-1).id]);
await db.query(`update lessons.items set family_id = 't.fam' where id = $1`, [items[0].id]);
const v = await live(teacher, 'variant', { id: s.id, item: items[0].id });
assert.equal(v.family, true);
T = await live(teacher, 'live', { id: s.id });
let vi = T.items.find((i) => i.id === v.item);
assert.deepEqual([vi.source, vi.role, vi.parent], [others.at(-1).id, 'variant', items[0].id]);
await send(ben, vi, { value: right(vi) });
const v2 = await live(teacher, 'variant', { id: s.id, item: v.item }).catch((e) => e.message);
assert.ok(typeof v2 === 'string' ? /no other question/.test(v2) : v2.family === false);
assert.equal((await db.query(`select version from qbank.questions where id = $1`, [q1.id])).rows[0].version, 1);
assert.equal((await live(teacher, 'followups', { id: s.id, item: items[0].id }))[0].text, 'Explain it');
ok('Try another variant picks an unused question from the same family and records it apart');

// Flags feed the queue once.
for (const op of ['reteach', 'retrieval', 'retrieval']) await live(teacher, 'item', { id: s.id, item: items[1].id, op });
assert.equal((await les(teacher, 'queue', { class_id: c.id })).length, 2);
await live(teacher, 'item', { id: s.id, item: items[1].id, op: 'reteach', on: false });
assert.equal((await les(teacher, 'queue')).length, 1);

// ------------------------------------------------------------ projector
await live(teacher, 'project', { id: s.id, item: items[1].id, responses: [{ item: items[1].id, user: ada, attempt: 1 }] });
let P = await live(teacher, 'projector', { id: s.id });
const pr = JSON.stringify(P);
for (const word of ['Ada', 'Ben', ada, 'SECRET NOTE', '"why"', '"answer"', 'traps']) assert.ok(!pr.includes(word), 'projector: ' + word);
assert.deepEqual([P.responses[0].label, P.responses[0].response.value], ['Response A', wrong(items[1])]);
await assert.rejects(live(ada, 'projector', { id: s.id }), /Teacher access/);
await assert.rejects(live(other, 'projector', { id: s.id }), /not found/);
ok('The projector gets no names, notes or unreleased answers');

// --------------------------------------------------------- explain further
const bd = await live(teacher, 'board', { id: s.id, text: 'Explain your answer', model: 'Model' });
const seat = await live(ada, 'seat', { id: s.id });
const ps = await wbd(ada, 'pupil_state', { token: seat.token });
assert.ok(JSON.stringify(ps).includes('Explain your answer') && !JSON.stringify(ps).includes('"Model"'));
const round = (await wbd(teacher, 'teacher_state', { id: bd.board })).round;
await wbd(ada, 'submit', { token: seat.token, round_id: round.id, content: 'Because it is.' });
assert.equal((await wbd(teacher, 'teacher_state', { id: bd.board })).participants.length, 2);
assert.equal((await live(ada, 'state', { id: s.id })).board, true);
await live(teacher, 'board', { id: s.id, op: 'close' });
assert.equal(await live(ada, 'seat', { id: s.id }), null);
ok('Explain further opens the Digital Whiteboard for everyone here with no code');

// ------------------------------------------------------- lesson delivery
await live(teacher, 'go', { id: s.id, block: slide.id });
A = await live(ada, 'state', { id: s.id });
assert.equal(A.block.title, 'What an OS does');
assert.ok(!JSON.stringify(A).includes('MODEL TEXT') && !JSON.stringify(A).includes('SECRET'));
assert.equal(await as(db, ada, () => one('select public.lesson_file_visible($1)', [`${teacher}/r1/slide-1.webp`])), true);
assert.equal(await as(db, ada, () => one('select public.lesson_file_visible($1)', [`${teacher}/r1/slide-2.webp`])), false);
assert.equal(await as(db, cat, () => one('select public.lesson_file_visible($1)', [`${teacher}/r1/slide-1.webp`])), false);
await live(teacher, 'block', { id: s.id, op: 'model' });
assert.equal((await live(ada, 'state', { id: s.id })).block.model, 'MODEL TEXT');
await live(teacher, 'go', { id: s.id, block: modelling.id });
assert.equal((await live(ada, 'state', { id: s.id })).block.content.steps.length, 0);
await live(teacher, 'block', { id: s.id, op: 'step', to: 1 });
assert.deepEqual((await live(ada, 'state', { id: s.id })).block.content.steps, [{ text: 'one' }]);
await live(teacher, 'go', { id: s.id, block: tps.id });
let tm = await live(teacher, 'timer', { id: s.id, op: 'start' });
const left = () => (new Date(tm.timer.ends_at) - new Date(tm.server_time)) / 1000;
assert.ok(Math.abs(left() - 150) < 1);
tm = await live(teacher, 'timer', { id: s.id, op: 'skip' });
assert.ok(Math.abs(left() - 120) < 1);
tm = await live(teacher, 'timer', { id: s.id, op: 'add', seconds: 30 });
assert.equal(tm.timer.stages[1].seconds, 90);
tm = await live(teacher, 'timer', { id: s.id, op: 'pause' });
assert.ok(Math.abs(tm.timer.left - 150) < 1);
tm = await live(teacher, 'timer', { id: s.id, op: 'resume' });
assert.equal(tm.timer.state, 'running');
await live(teacher, 'go', { id: s.id, block: board.id });
assert.equal((await live(ben, 'state', { id: s.id })).board, true);
ok('Slides, modelling steps, Think Pair Share timing and whiteboard activities follow the teacher');

// ------------------------------------------------------------- workbooks
await live(teacher, 'go', { id: s.id, block: workbook.id });
T = await live(teacher, 'live', { id: s.id });
const [w1, w2, w3] = T.items.filter((i) => i.block === workbook.id);
await send(ada, w1, { value: '1' }, 'save');
assert.deepEqual((await ans(ada, w1)).response, { value: '1' });
assert.equal((await live(ben, 'state', { id: s.id })).block.items[0].answers.length, 0);
await send(ada, w2, { artefact: { gates: [], wires: [], inputs: {} }, result: { score: 99 } }, 'save');
assert.ok((await ans(ada, w2)).auto_marks < w2.marks); // marked here, not taken on trust
const up = `work/${s.id}/${w3.id}/${ada}/notes.pdf`;
assert.equal(await as(db, ada, () => one('select public.lesson_file_accepted($1)', [up])), true);
assert.equal(await as(db, ben, () => one('select public.lesson_file_accepted($1)', [up])), false);
assert.equal(await as(db, teacher, () => one('select public.lesson_file_visible($1)', [up])), true);
assert.equal(await as(db, ben, () => one('select public.lesson_file_visible($1)', [up])), false);
await live(teacher, 'go', { id: s.id, block: exit.id });
const ex = T.items.find((i) => i.block === exit.id);
assert.equal((await send(ada, ex, { value: '0' })).refresh, true);
assert.equal((await live(ada, 'state', { id: s.id })).block.items[0].body.answer.why, 'Linux manages the hardware.');
assert.equal((await live(ben, 'state', { id: s.id })).block.items[0].body.answer, undefined);
await assert.rejects(send(ada, ex, { value: '1' }), /has been shown/);
await live(teacher, 'mark', { id: s.id, marks: [{ item: w1.id, user: ada, attempt: 1, comment: 'Look again at the options.', returned: true }] });
await live(teacher, 'end', { id: s.id });
A = await live(ada, 'state', { id: s.id });
assert.deepEqual([A.status, A.block, A.workbooks.length, A.workbooks[0].items[0].answers[0].comment], ['ended', null, 1, 'Look again at the options.']);
await send(ada, w1, { value: '0' });
await assert.rejects(send(ben, ex, { value: '0' }), /locked/);
const mine = await live(ada, 'mine');
assert.deepEqual([mine.live.length, mine.previous[0].workbook_open, mine.previous[0].returned, mine.feedback[0].comment], [0, true, 0, 'Look again at the options.']);
await live(teacher, 'settings', { id: s.id, work_until: new Date(Date.now() - 1000).toISOString() });
await assert.rejects(send(ada, w1, { value: '1' }), /locked/);
assert.ok(!JSON.stringify(await live(ben, 'review', { id: s.id })).includes('Ada'));
ok('Workbooks save per pupil, stay open after the lesson, take feedback and corrections');

// ------------------------------------------------------------- insights
const cls = await les(teacher, 'class', { id: c.id });
assert.ok(cls.specs.some((x) => x.rate < 1) && cls.pupils.length === 2);
assert.equal(cls.coverage.find((x) => x.unit === 'j277-p1' && x.spec === '1.5.1').state, 'taught');
const mis = await les(teacher, 'pick', { mode: 'misconceptions', class_id: c.id, count: 4 });
assert.ok(mis.questions.length > 0);
const fresh = await les(teacher, 'pick', { mode: 'mixed', class_id: null, count: 4 });
assert.equal(fresh.questions.length, 0);
assert.match(fresh.note, /no marked work/);
assert.ok((await les(teacher, 'pick', { mode: 'mixed', class_id: c.id, count: 4 })).questions.length > 0);

// Guests by code, when the teacher allows them; a lesson without a class does.
const g = await live(teacher, 'start', { lesson: l.id });
assert.equal((await live(guest, 'join', { code: g.code, name: 'Zed' })).id, g.id);
assert.match((await live(cat, 'join', { code: g.code })).id, /./);
// ExamPrep needs an account, but a guest in the lesson still gets its questions.
await db.exec('update qbank.settings set open_access = false');
let fromBank = 0;
for (const b of (await live(teacher, 'live', { id: g.id })).blocks) {
  await live(teacher, 'go', { id: g.id, block: b.id });
  const seen = await live(guest, 'state', { id: g.id });
  const text = JSON.stringify(seen);
  for (const r of (await db.query(`select body ->> 'prompt' p from lessons.items where block_id = $1 and source_id is not null and role = 'main'`, [b.id])).rows)
    if (text.includes(JSON.stringify(r.p).slice(1, -1))) fromBank += 1;
}
assert.ok(fromBank > 0, 'a guest sees the questions the teacher shows');
await live(teacher, 'settings', { id: g.id, join_locked: true });
assert.match((await live(ben, 'join', { code: g.code })).join_error, /locked/);
await live(teacher, 'remove', { id: g.id, user: guest });
await assert.rejects(live(guest, 'state', { id: g.id }), /not in this lesson/);
assert.match((await live(guest, 'join', { code: g.code, name: 'Zed2' })).join_error, /removed/);
await assert.rejects(live(teacher, 'join', { code: g.code }), /signed in as a teacher/);
await live(teacher, 'end', { id: g.id });
ok('Insights, misconception and mixed starters come from real answers; guests join by code only when allowed');

// ------------------------------------------------------------- planning
const monday = new Date(); monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
const iso = (d) => d.toISOString().slice(0, 10);
const today = ((new Date().getUTCDay() + 6) % 7) + 1;
let plan = await les(teacher, 'save_plan', { class_id: c.id, title: 'Spring 1', start_date: iso(monday), weeks: 6, days: [today], items: [
  { week: 1, kind: 'lesson', lesson_id: l.id, title: 'Operating systems', unit: 'j277-p1', specs: ['1.5.1'] },
  { week: 2, kind: 'lesson', title: 'Utility software', unit: 'j277-p1', specs: ['1.5.2'] }, { week: 6, kind: 'assessment', title: 'Test' }] });
assert.equal(plan.items[0].date, iso(new Date()));
assert.deepEqual((await les(teacher, 'home')).today.map((x) => x.title), ['Operating systems']);
assert.deepEqual((await live(ada, 'mine')).today.map((x) => x.title), ['Operating systems']);
const r = await live(teacher, 'start', { lesson: l.id, class_id: c.id, plan_item: plan.items[0].id });
await live(teacher, 'end', { id: r.id });
plan = (await les(teacher, 'plans'))[0];
assert.deepEqual(plan.items.map((i) => i.status), ['done', 'planned', 'planned']);
assert.equal((await les(teacher, 'class', { id: c.id })).coverage.find((x) => x.spec === '1.5.2').state, 'planned');
const c2 = await hw(teacher, 'save_class', { name: '11C', qualification: 'ocr-j277' });
const copy = await les(teacher, 'copy_plan', { id: plan.id, class_id: c2.id });
assert.deepEqual(copy.items.map((i) => i.status), ['planned', 'planned', 'planned']);
await assert.rejects(les(other, 'copy_plan', { id: plan.id, class_id: c2.id }), /not found/);
const moved = await les(teacher, 'save_plan', { ...plan, seen: plan.updated_at, items: plan.items.map((i) => (i.title === 'Utility software' ? { ...i, week: 3 } : i)) });
assert.deepEqual([moved.items[1].week, moved.items[0].status, moved.items[0].session_id], [3, 'done', r.id]);
ok('Plans date each lesson, mark it done when it is taught, and copy with separate progress');

// A lesson that has been taught keeps the version that was taught.
full = await les(teacher, 'get', { id: l.id });
await les(teacher, 'save', { id: l.id, title: 'Changed', list: full.list.slice(0, 2) });
const vs = await les(teacher, 'versions', { id: l.id });
assert.equal(vs.length, 1);
await les(teacher, 'restore', { id: l.id, version: 1 });
assert.equal((await les(teacher, 'get', { id: l.id })).list.length, 7);

// Curriculum pages: public ones only, and guidance for teachers only.
await db.query(`insert into lessons.topic_pages (unit_id, spec_ref, title, body, guidance, status) values
  ('j277-p1','1.5.2','Utility software','{"intro":"PAGE"}','{"teaching":["GUIDE"]}','published'), ('j277-p1','1.1.1','Draft','{"intro":"DRAFT"}','{}','draft') on conflict (unit_id, spec_ref) do update set body = excluded.body, guidance = excluded.guidance, status = excluded.status`);
const page = (who, u, sp) => as(db, who, () => one('select public.curriculum($1, $2)', [u, sp]));
for (const who of [null, ada]) {
  const x = await page(who, 'j277-p1', '1.5.2');
  assert.equal(x.body.intro, 'PAGE');
  assert.ok(!JSON.stringify(x).includes('GUIDE') && !x.lessons);
  assert.equal((await page(who, 'j277-p1', '1.1.1')).body, null);
}
assert.equal((await page(teacher, 'j277-p1', '1.5.2')).guidance.teaching[0], 'GUIDE');
assert.ok((await page(ada, null, null)).points.length > 30);
ok('Curriculum pages hide drafts and teacher guidance; lesson versions can be restored');

// Deleting a class keeps the record of what was taught.
await hw(teacher, 'delete_class', { id: c.id });
assert.ok((await live(teacher, 'sessions')).length === 3);
// ------------------------------------------------------------- content
const ready = (await les(other, 'list')).filter((x) => x.library);
assert.equal(ready.length, 3);
for (const x of ready) assert.equal(Number(x.planned), 50, x.title);
const catalogue = await as(db, null, () => one('select public.examprep_catalogue()'));
assert.ok(!catalogue.questions.some((q) => q.id.startsWith('ks3.')) && catalogue.questions.some((q) => q.id.startsWith('os.')));
ok('Three 50-minute library lessons; ExamPrep does not list KS3 questions');

console.log('All lesson checks passed');
