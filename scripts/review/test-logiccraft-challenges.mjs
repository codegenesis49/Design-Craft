// LogicCraft challenges in the database, on PGlite (every migration, then
// this one applied a second time):
//   node scripts/review/test-logiccraft-challenges.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { database, signUp, signUpTeacher, signInAnonymously, as } from './db.mjs';

const db = await database();
const file = path.resolve(import.meta.dirname, '../../supabase/migrations/20261222100000_logiccraft_challenges.sql');
await db.exec(fs.readFileSync(file, 'utf8'));
const one = async (sql, args = []) => Object.values((await db.query(sql, args)).rows[0])[0];
const ok = (name) => console.log('✓ ' + name);

const pupil = await signUp(db, 'pupil@example.test');
const teacher = await signUpTeacher(db, 'teacher@example.test');
const guest = await signInAnonymously(db);
const pretender = await signUp(db, 'pretend@example.test', { itcraft_admin: true });
const unverified = await signUp(db, 'new@example.test', {}, false, { itcraft_admin: true });
const admin = await signUp(db, 'admin@example.test', {}, true, { itcraft_admin: true });
const adm = (action, payload = {}) => as(db, admin, () => one('select public.logiccraft_admin($1, $2)', [action, JSON.stringify(payload)]));
const pub = (who, known = null) => as(db, who, () => one('select public.logiccraft_challenges($1)', [known]));

// An empty table: the app keeps its built-in challenges.
const empty = await pub(null);
assert.deepEqual(empty.challenges, []);
ok('Nothing in the table yet: everyone gets an empty list and the app uses its built-in challenges');

// Nobody reaches the tables or the admin function except an administrator.
for (const [who, id] of Object.entries({ visitor: null, guest, pupil, teacher, pretender, unverified, admin }))
  await as(db, id, async () => {
    for (const sql of ['select * from logicbank.challenges', 'delete from logicbank.revisions', "insert into logicbank.challenges (n) values (99)"])
      await assert.rejects(db.query(sql), /permission denied/, `${who}: ${sql}`);
    if (who !== 'admin')
      await assert.rejects(db.query(`select public.logiccraft_admin('list', '{}')`), /Administrator access|permission denied/, who);
  });
ok('Tables are private; only a verified administrator (app_metadata.itcraft_admin) can manage challenges');

const cafe = { n: 60, tier: 'intermediate', kind: 'build', title: 'Café door', brief: 'Open the café door when someone arrives and the café is open.', env: 'restaurant', vars: ['motion', 'open'], output: 'doors', expected: 'motion AND open', hints: ['Both must be 1.', ' '] };
const saved = await adm('save', { challenge: cafe });
assert.equal(saved.status, 'draft');
assert.equal(saved.version, 1);
assert.deepEqual(saved.hints, ['Both must be 1.']);
assert.deepEqual((await pub(pupil)).challenges, []);
ok('A new challenge is saved as a draft that pupils cannot see');

await assert.rejects(adm('save', { challenge: cafe }), /already in the database/);
await assert.rejects(adm('save', { challenge: { ...cafe, title: 'x' }, expected: 1 }), /title_check|refused|violates/);
await assert.rejects(adm('save', { challenge: { ...cafe, vars: ['motion', 'motion'] }, expected: 1 }), /only be used once/);
await assert.rejects(adm('save', { challenge: { ...cafe, kind: 'debug' }, expected: 1 }), /faulty starting circuit/);
await assert.rejects(adm('save', { challenge: { ...cafe, vars: ['a', 'b', 'c', 'd', 'e'] }, expected: 1 }), /vars_check|violates/);
await assert.rejects(adm('save', { challenge: { ...cafe, exit: { prompt: 'Which?', options: ['only one'], answer: 0, explain: 'Because.' } }, expected: 1 }), /exit_check|violates/);
const edited = await adm('save', { challenge: { ...cafe, title: 'Café automatic door' }, expected: 1 });
assert.equal(edited.version, 2);
await assert.rejects(adm('save', { challenge: cafe, expected: 1 }), /Someone else changed/);
ok('Bad values are refused, and two editors cannot overwrite each other');

const published = await adm('status', { n: 60, status: 'published' });
assert.equal(published.version, 3);
const list = await pub(guest);
assert.equal(list.challenges.length, 1);
assert.equal(list.challenges[0].title, 'Café automatic door');
assert.equal((await pub(pupil, list.stamp)).unchanged, true);
ok('Published challenges reach everyone; an unchanged list is not sent again');

// Hide a built-in challenge, then archive the row so the built-in comes back.
await adm('save', { challenge: { ...cafe, n: 2, title: 'Night-light', env: 'bench', vars: ['A'], output: 'led', expected: 'A' } });
await adm('status', { n: 2, status: 'hidden' });
assert.deepEqual((await pub(null)).challenges.map((c) => [c.n, c.status]), [[2, 'hidden'], [60, 'published']]);
await adm('status', { n: 2, status: 'archived' });
assert.deepEqual((await pub(null)).challenges.map((c) => c.n), [60]);
await assert.rejects(adm('delete', { n: 60 }), /Unknown action/);
assert.equal((await adm('list')).length, 2);
ok('Built-ins can be hidden; rows are archived, never deleted');

const history = await adm('history', { n: 60 });
assert.deepEqual(history.map((h) => h.action), ['published', 'edited', 'created']);
assert.equal(history[2].snapshot.title, 'Café door');
ok('Every change is kept with a full copy for the history');
console.log('logiccraft challenges migration: ok');
