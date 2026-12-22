// Labs migration rules on PGlite: run with
//   node scripts/review/test-labs.mjs
import assert from 'node:assert/strict';
import { database, signUp, signUpTeacher, as } from './db.mjs';
const db = await database();
const teacher = await signUpTeacher(db, 't@example.test');
const other = await signUpTeacher(db, 'o@example.test');
const ada = await signUp(db, 'ada@example.test', {});
const bilal = await signUp(db, 'bilal@example.test', {});
const outsider = await signUp(db, 'x@example.test', {});
const call = (action, payload = {}) => db.query('select public.labs($1, $2) v', [action, JSON.stringify(payload)]).then((r) => r.rows[0].v);
const fails = (promise, pattern) => assert.rejects(promise, pattern);

// Tables and helpers are not reachable directly; anonymous callers are refused.
await as(db, null, () => fails(call('classes'), /permission denied|Sign in/));
await as(db, ada, () => fails(db.query('select * from labs.activity_keys'), /permission denied/));
await as(db, ada, () => fails(db.query('select labs.mark_logic($1, $2)', ['{}', '{}']), /permission denied/));
await as(db, ada, () => fails(call('create_class', { name: 'Mine', qualification: 'ocr-j277' }), /Teacher access/));

const cls = await as(db, teacher, () => call('create_class', { name: '10C Computer Science', qualification: 'ocr-j277' }));
// Choosing "teacher" at sign-up is not enough: only the administrator-granted role counts.
const selfTeacher = await signUp(db, 's@example.test', { account_type: 'teacher' });
await as(db, selfTeacher, () => fails(call('create_class', { name: 'Fake class', qualification: 'ocr-j277' }), /Teacher access/));
assert.match(cls.joinCode, /^[A-Z2-9]{6}$/);
await as(db, ada, () => call('join_class', { code: cls.joinCode, name: 'Ada' }));
await as(db, bilal, () => call('join_class', { code: cls.joinCode.toLowerCase(), name: 'Bilal' }));
await as(db, ada, async () => assert.match((await call('join_class', { code: 'ZZZZZZ', name: 'Ada' })).join_error, /not recognised/));

// Pupils see the class but not the join code or classmates.
const seen = await as(db, ada, () => call('classes'));
assert.equal(seen.length, 1);
assert.equal(seen[0].joinCode, null);
assert.deepEqual(seen[0].pupils, []);

const items = [
  { activityId: 'logic.streetlight', version: 1, mode: 'guided', feedback: 'full', stage: 'we-do' },
  { activityId: 'code.traffic-sequence', version: 1, mode: 'exam', feedback: 'none' },
];
await as(db, other, () => fails(call('save_assignment', { classId: cls.id, title: 'X', kind: 'classwork', status: 'draft', items }), /Class not found/));
await as(db, teacher, () => fails(call('save_assignment', { classId: cls.id, title: 'X', kind: 'classwork', status: 'draft', items: [{ ...items[0], version: 99 }] }), /foreign key|violates/));
const draft = await as(db, teacher, () => call('save_assignment', { classId: cls.id, title: 'Smart city', kind: 'classwork', status: 'draft', items }));
assert.equal(draft.items.length, 2);
// Drafts are invisible to pupils.
assert.equal(await as(db, ada, () => call('assignment', { id: draft.id })), null);
await as(db, ada, () => fails(call('submit', { assignmentId: draft.id, activityId: 'logic.streetlight', version: 1, artefact: {}, result: {} }), /not found/));
const pub = await as(db, teacher, () => call('save_assignment', { ...draft, status: 'published' }));
assert.equal(pub.status, 'published');
assert.equal((await as(db, ada, () => call('assignments'))).length, 1);
assert.equal((await as(db, outsider, () => call('assignments'))).length, 0);
await as(db, outsider, () => fails(call('submit', { assignmentId: pub.id, activityId: 'logic.streetlight', version: 1, artefact: {}, result: {} }), /not found/));

// LogicCraft is re-marked on the server: a client claiming 4/4 for an OR circuit gets 3.
const n = (id, type) => ({ id, type, x: 0, y: 0 });
const w = (id, a, b, port = 'in') => ({ id, from: { node: a, port: 'out' }, to: { node: b, port } });
const circuit = (gate) => ({ nodes: [n('d', 'ldr'), n('m', 'pir'), n('g', gate), n('l', 'lamp')], wires: [w('1', 'd', 'g', 'a'), w('2', 'm', 'g', 'b'), w('3', 'g', 'l')] });
const crit = ['connected', 'on', 'off', 'tested'].map((id) => ({ id, label: id, marks: 1, met: true, awarded: 1, feedback: 'ok', hint: 'secret hint' }));
const fake = { score: 4, max: 4, method: 'deterministic', criteria: crit };
const tested = ['00', '01', '10', '11'];
const s1 = await as(db, bilal, () => call('submit', { assignmentId: pub.id, activityId: 'logic.streetlight', version: 1, artefact: { circuit: circuit('or'), tested }, result: fake }));
assert.equal(s1.result.score, 3);
assert.equal(s1.result.criteria.find((c) => c.id === 'off').met, false);
const s2 = await as(db, ada, () => call('submit', { assignmentId: pub.id, activityId: 'logic.streetlight', version: 1, artefact: { circuit: circuit('and'), tested: ['11'] }, result: fake }));
assert.equal(s2.result.score, 3, 'untested rows lose the testing mark');
const s3 = await as(db, ada, () => call('submit', { assignmentId: pub.id, activityId: 'logic.streetlight', version: 1, artefact: { circuit: circuit('and'), tested }, result: fake }));
assert.equal(s3.result.score, 4);
assert.equal(s3.attempt, 2);

// Feedback policy "none" hides the result from the pupil but not the teacher.
const code = await as(db, ada, () => call('submit', { assignmentId: pub.id, activityId: 'code.traffic-sequence', version: 1, artefact: { code: 'print(1)' }, result: { score: 2, max: 6, criteria: [] } }));
assert.equal(code.result, null);
const mine = await as(db, ada, () => call('submissions', { assignment_id: pub.id }));
assert.equal(mine.length, 3);
assert.ok(mine.every((s) => s.pupilId === ada));
assert.equal(mine.find((s) => s.activityId === 'code.traffic-sequence').result, null);
const all = await as(db, teacher, () => call('submissions', { assignment_id: pub.id }));
assert.equal(all.length, 4);
assert.equal(all.find((s) => s.activityId === 'code.traffic-sequence').markedBy, 'client');
assert.equal(all.find((s) => s.pupilId === bilal).markedBy, 'server');
assert.equal((await as(db, other, () => call('submissions', { assignment_id: pub.id }))).length, 0);

// Once work is submitted the activities are locked.
await as(db, teacher, () => fails(call('save_assignment', { ...pub, items: items.slice(0, 1) }), /cannot be changed/));
const renamed = await as(db, teacher, () => call('save_assignment', { ...pub, title: 'Smart city (week 2)' }));
assert.equal(renamed.title, 'Smart city (week 2)');

// Oversized artefacts are refused.
await as(db, ada, () => fails(call('submit', { assignmentId: pub.id, activityId: 'logic.streetlight', version: 1, artefact: { pad: 'x'.repeat(210000) }, result: fake }), /too large/));
// The server-side marker knows every gate LogicCraft offers and every output device.
const gate = (type) => ({ nodes: [{ id: 'a', type: 'switch' }, { id: 'b', type: 'switch' }, { id: 'g', type }, { id: 'q', type: 'streetlight' }],
  wires: [{ id: 'w1', from: { node: 'a', port: 'out' }, to: { node: 'g', port: 'a' } }, { id: 'w2', from: { node: 'b', port: 'out' }, to: { node: 'g', port: 'b' } }, { id: 'w3', from: { node: 'g', port: 'out' }, to: { node: 'q', port: 'in' } }] });
for (const [type, want] of [['nand', [true, true, true, false]], ['nor', [true, false, false, false]], ['xnor', [true, false, false, true]]]) {
  const got = [];
  for (const [a, b] of [[false, false], [false, true], [true, false], [true, true]]) {
    const r = await db.query('select labs.logic_output($1::jsonb, $2::jsonb, $3) as v', [JSON.stringify(gate(type)), JSON.stringify({ a, b }), 'streetlight']);
    got.push(r.rows[0].v);
  }
  assert.deepEqual(got, want, type);
}
console.log('labs migration: ok');
