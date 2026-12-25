// Editable slides, teaching from them, set lessons and sharing on PGlite:
//   node scripts/review/test-slide-lessons.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { database, signUp, signUpTeacher, as } from './db.mjs';

const db = await database();
// Running this migration twice must change nothing.
const dir = path.resolve(import.meta.dirname, '../../supabase/migrations');
for (const f of fs.readdirSync(dir).filter((f) => /^202612251[23]/.test(f))) await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
const one = async (sql, args = []) => Object.values((await db.query(sql, args)).rows[0])[0];
const rpc = (fn) => (who, action, payload = {}) => as(db, who, () => one(`select public.${fn}($1, $2)`, [action, JSON.stringify(payload)]));
const les = rpc('lessons'), live = rpc('lesson_live'), hw = rpc('homework');
const ok = (name) => console.log('✓ ' + name);

const teacher = await signUpTeacher(db, 'teacher@example.test');
const other = await signUpTeacher(db, 'other@example.test');
const third = await signUpTeacher(db, 'third@example.test');
const ada = await signUp(db, 'ada@example.test', { first_name: 'Ada', last_name: 'Bell' });
const ben = await signUp(db, 'ben@example.test', { first_name: 'Ben', last_name: 'Cole' });
const cat = await signUp(db, 'cat@example.test', { first_name: 'Cat', last_name: 'Dunn' });
const c = await hw(teacher, 'save_class', { name: '8C Computing', qualification: 'ocr-j277' });
for (const p of [ada, ben]) await hw(p, 'join_class', { code: c.code });

const words = (id, t, more = {}) => ({ id, k: 'shape', x: 0, y: 0, w: 100, h: 40, p: [{ r: [{ t }] }], ...more });
const q = (prompt) => ({ kind: 'own', q: { kind: 'choice', prompt, marks: 1, unit: 'j277-p1', spec: '1.5.1', content: { options: ['Yes', 'No'] }, answer: { answer: 0, why: 'WHY' } } });
const canvas = { v: 1, w: 1280, h: 720, bg: { c: '#fff' }, o: [
  words('a', 'Always here'), words('b', 'FIRST ANSWER', { st: 1 }),
  { id: 'c', k: 'shape', x: 0, y: 0, w: 1, h: 1, p: [{ r: [{ t: 'Seen line' }] }, { st: 2, r: [{ t: 'HIDDEN LINE' }] }] },
  { id: 'd', k: 'table', x: 0, y: 0, w: 1, h: 1, cols: [1], rows: [1], cells: [[{ p: [{ r: [{ t: 'Cell' }] }] }, { st: 3, p: [{ r: [{ t: 'HIDDEN CELL' }] }] }]] },
  { id: 'e', k: 'image', x: 0, y: 0, w: 1, h: 1, src: `${teacher}/r/secret.png`, st: 2 },
] };
const list = [
  { type: 'slide', title: 'One', minutes: 2, content: { canvas }, notes: { teacher: 'PRIVATE', asks: [{ q: 'Ask me', a: 'ASK ANSWER' }] } },
  { type: 'whiteboard', title: 'Board', content: { canvas: { ...canvas, o: [words('w', 'Write it')] } }, notes: { asks: [{ q: 'Why?', a: 'Because' }] } },
  { type: 'poll', title: 'Poll', tasks: [q('How sure?')] },
  { type: 'exit_ticket', title: 'Exit', minutes: 3, content: { canvas: { ...canvas, o: [words('x', 'Exit slide')] } }, tasks: [q('Held question')], settings: { hold: true, autostart: true } },
  { type: 'slide', title: 'Hidden', content: { canvas: { ...canvas, o: [words('h', 'HIDDEN SLIDE')] } }, settings: { hidden: true } },
];
let l = await les(teacher, 'save', { title: 'Slides', kind: 'lesson', minutes: 50, design: { theme: 'navy' }, folder: 'Year 8', list });
let full = await les(teacher, 'get', { id: l.id });
assert.equal(full.design.theme, 'navy');
assert.deepEqual(full.list[0].content.canvas, canvas);

// Only what changed is sent.
const again = await les(teacher, 'save', { id: l.id, seen: full.updated_at, title: 'Slides', list: full.list.map((b, i) => (i ? { same: b.id } : { ...b, title: 'One, changed' })) });
full = await les(teacher, 'get', { id: l.id });
assert.deepEqual(full.list.map((b) => b.title), ['One, changed', 'Board', 'Poll', 'Exit', 'Hidden']);
assert.equal(full.list[3].tasks.length, 1);
assert.equal((await les(teacher, 'save', { id: l.id, seen: again.updated_at, title: 'Slides', list: [{ same: crypto.randomUUID() }] })).resend, true);
assert.equal((await les(teacher, 'get', { id: l.id })).list.length, 5);
assert.equal((await les(teacher, 'save', { id: l.id, seen: '2020-01-01T00:00:00Z', title: 'Old tab', list: [] })).conflict, true);
ok('Slides are kept exactly; unchanged slides are not resent; an old tab cannot overwrite');

// Sharing and copies.
await assert.rejects(les(other, 'get', { id: l.id }), /not found/);
await assert.rejects(les(teacher, 'share', { id: l.id, email: 'nonsense' }), /email/);
await assert.rejects(les(other, 'share', { id: l.id, email: 'third@example.test' }), /not found/);
assert.deepEqual(await les(teacher, 'share', { id: l.id, email: ' Other@Example.test ' }), ['other@example.test']);
assert.equal((await les(other, 'list')).find((x) => x.id === l.id).shared, true);
assert.equal((await les(third, 'list')).some((x) => x.id === l.id), false);
await assert.rejects(les(other, 'save', { id: l.id, title: 'Mine now', list: [] }), /not found|shared with you|not yours/);
await assert.rejects(les(other, 'tidy', { id: l.id, title: 'Mine now' }), /not found|shared with you|not yours/);
for (const action of ['archive', 'delete', 'shares', 'versions']) await assert.rejects(les(other, action, { id: l.id }), /not found|shared with you|not yours/, action);
const copy = await les(other, 'duplicate', { id: l.id, kind: 'lesson', title: 'My copy' });
const theirs = await les(other, 'get', { id: copy.id });
await les(other, 'save', { id: copy.id, seen: theirs.updated_at, title: 'My copy', list: theirs.list.slice(0, 1) });
assert.equal((await les(teacher, 'get', { id: l.id })).list.length, 5);
await les(teacher, 'share', { id: l.id, email: 'other@example.test', on: false });
await assert.rejects(les(other, 'get', { id: l.id }), /not found/);
await les(teacher, 'tidy', { id: l.id, starred: true, folder: 'Databases' });
const row = (await les(teacher, 'list')).find((x) => x.id === l.id);
assert.deepEqual([row.starred, row.folder], [true, 'Databases']);
await assert.rejects(les(ada, 'covers', { ids: [l.id] }), /Teacher access/);
assert.deepEqual(await les(other, 'covers', { ids: [l.id] }), {});
ok('A colleague can read and copy a shared lesson, and never change it');

// ---------------------------------------------------------------- teaching
const s = await live(teacher, 'start', { lesson: l.id, class_id: c.id });
const v = await live(teacher, 'live', { id: s.id });
assert.deepEqual(v.blocks.map((b) => b.title), ['One, changed', 'Board', 'Poll', 'Exit']);
assert.ok(v.blocks.every((b) => !b.content.canvas) && v.blocks[0].slide);
assert.ok((await live(teacher, 'slides', { id: s.id })).canvas[v.blocks[0].id].o.length === 5);
for (const p of [ada, ben]) await live(p, 'join', { id: s.id, code: s.code });
const state = async (who = ada) => JSON.stringify(await live(who, 'state', { id: s.id }));
const board = async () => JSON.stringify(await live(teacher, 'projector', { id: s.id }));
const file = (who, f) => as(db, who, () => one('select public.lesson_file_visible($1)', [f]));
const answer = (who, z, item, value) => live(who, 'submit', { id: z.id, item, attempt: 1, response: { value } });
const never = (x, ...list) => { for (const w of list) assert.ok(!x.includes(w), w + ' was sent'); };
for (const x of [await state(), await board()]) {
  assert.ok(x.includes('Always here') && x.includes('Seen line'));
  never(x, 'FIRST ANSWER', 'HIDDEN LINE', 'HIDDEN CELL', 'secret.png', 'PRIVATE', 'ASK ANSWER', 'HIDDEN SLIDE');
}
assert.equal(await file(ada, `${teacher}/r/secret.png`), false);
const step = (to) => live(teacher, 'block', { id: s.id, block: v.blocks[0].id, op: 'step', to });
await step(1);
assert.ok((await state()).includes('FIRST ANSWER'));
never(await state(), 'HIDDEN LINE', 'HIDDEN CELL', 'secret.png');
await step(2);
assert.ok((await state()).includes('HIDDEN LINE') && (await file(ada, `${teacher}/r/secret.png`)));
assert.equal(await file(cat, `${teacher}/r/secret.png`), false);
never(await state(), 'HIDDEN CELL');
await step(1);
never(await state(), 'HIDDEN LINE');
for (const action of ['slides', 'ink', 'assign']) await assert.rejects(live(ada, action, { id: s.id, block: v.blocks[0].id, lesson: l.id, strokes: [] }), /not found|Teacher access/, action);
await assert.rejects(live(other, 'slides', { id: s.id }), /not found/);
ok('A pupil’s device and the board get each part of a slide only once it is revealed');

await live(teacher, 'ink', { id: s.id, block: v.blocks[0].id, strokes: [{ t: 'pen', p: [1, 2, 3, 4] }] });
assert.equal((await live(teacher, 'projector', { id: s.id })).ink.length, 1);
assert.deepEqual((await les(teacher, 'get', { id: l.id })).list[0].content.canvas, canvas);
await live(teacher, 'go', { id: s.id, block: v.blocks[1].id });
const wb = await live(teacher, 'live', { id: s.id });
assert.ok(!wb.session.board_open, 'a board opened before the teacher asked');
assert.equal(wb.blocks[1].type, 'whiteboard');
await live(teacher, 'go', { id: s.id, block: v.blocks[2].id });
let me = await live(ada, 'state', { id: s.id });
const vote = me.block.items[0];
assert.equal(vote.marks, 0);
await answer(ada, s, vote.id, '1');
await live(teacher, 'project', { id: s.id, item: vote.id });
assert.deepEqual((await live(teacher, 'projector', { id: s.id })).item.choices, { 1: 1 });
await live(teacher, 'go', { id: s.id, block: v.blocks[3].id });
never(await state(), 'Held question');
assert.ok((await state()).includes('Exit slide'));
const heldItem = (await live(teacher, 'live', { id: s.id })).items.find((i) => i.block === v.blocks[3].id);
await assert.rejects(answer(ada, s, heldItem.id, '0'), /locked/);
await live(teacher, 'block', { id: s.id, block: v.blocks[3].id, op: 'launch' });
me = await live(ada, 'state', { id: s.id });
assert.equal(me.block.items.length, 1);
assert.equal(me.block.timer.state, 'running');
never(JSON.stringify(me), 'WHY');
await answer(ada, s, heldItem.id, '0');
ok('Drawing stays off the lesson; boards wait to be asked; polls carry no marks; held questions wait for Launch');

await live(teacher, 'end', { id: s.id, revisit: 'seen' });
const review = async () => JSON.stringify(await live(ada, 'review', { id: s.id }));
assert.ok((await review()).includes('FIRST ANSWER'));
never(await review(), 'HIDDEN LINE', 'PRIVATE', 'ASK ANSWER');
await live(teacher, 'settings', { id: s.id, revisit: 'all' });
assert.ok((await review()).includes('HIDDEN CELL'));
never(await review(), 'PRIVATE', 'ASK ANSWER');
await live(teacher, 'settings', { id: s.id, revisit: 'off' });
never(await review(), 'Always here');
assert.ok((await review()).includes('Held question'));
await assert.rejects(live(cat, 'review', { id: s.id }), /not/i);
ok('The teacher decides what pupils can look back at; their own answers always stay');

// ------------------------------------------------------------ set for a class
const due = new Date(Date.now() + 3 * 86400_000).toISOString();
await assert.rejects(live(teacher, 'assign', { lesson: l.id, class_id: c.id, due: new Date().toISOString() }), /later date/);
await assert.rejects(live(other, 'assign', { lesson: copy.id, class_id: c.id, due }), /class|not found/i);
const set = await live(teacher, 'assign', { lesson: l.id, class_id: c.id, due });
assert.equal((await live(ada, 'mine')).set[0].tasks, 2);
assert.equal((await live(cat, 'mine')).set.length, 0);
await hw(cat, 'join_class', { code: c.code });
assert.equal((await live(cat, 'mine')).set[0].id, set.id);
const alone = await live(ada, 'state', { id: set.id });
assert.equal(alone.workbooks.length, 4);
never(JSON.stringify(alone), 'FIRST ANSWER', 'HIDDEN LINE', 'HIDDEN CELL', 'PRIVATE', 'WHY', 'HIDDEN SLIDE');
await answer(ada, set, alone.workbooks[3].items[0].id, '0');
assert.equal((await live(ada, 'mine')).set[0].done, 1);
await db.query(`update lessons.sessions set work_until = now() - interval '1 minute' where id = $1`, [set.id]);
await assert.rejects(answer(ben, set, alone.workbooks[3].items[0].id, '0'), /locked/);
assert.equal((await live(ada, 'mine')).set.length, 0);
const row2 = (await live(teacher, 'sessions')).find((x) => x.id === set.id);
assert.deepEqual([row2.mode, row2.to_mark], ['set', 1]);
ok('A set lesson opens for the class until its date, late joiners included, with hidden answers still hidden');

// The lesson the teacher keeps editing does not change what was taught.
full = await les(teacher, 'get', { id: l.id });
await les(teacher, 'save', { id: l.id, seen: full.updated_at, title: 'Edited since', list: full.list.slice(0, 1) });
assert.equal((await live(teacher, 'live', { id: s.id })).blocks.length, 4);
assert.equal((await live(teacher, 'live', { id: s.id })).answers.length, 2);
ok('Editing a lesson keeps the taught copy and its answers');
console.log('All slide lesson checks passed');
