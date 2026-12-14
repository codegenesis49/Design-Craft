import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const db = new PGlite();
await db.exec(
  'create role authenticated;create role anon;create schema auth;create table auth.users(id uuid primary key,email_confirmed_at timestamptz,raw_app_meta_data jsonb);create function auth.uid() returns uuid language sql as $$select current_setting(\'app.uid\')::uuid$$; insert into auth.users select gen_random_uuid(),now(),\'{"itcraft_role":"teacher"}\'::jsonb from generate_series(1,2);',
);
await db.exec(fs.readFileSync('supabase/optional/classroom.sql', 'utf8'));
const [a, b] = (await db.query('select id from auth.users')).rows;
const login = ({ id }) => db.exec("set app.uid='" + id + "'");
const call = async (action, payload = {}) =>
  (
    await db.query('select public.itcraft_classroom($1,$2) as value', [
      action,
      JSON.stringify(payload),
    ])
  ).rows[0].value;
await login(a);
const class_id = await call('create', { name: 'Test', subject: 'IT' });
const { code } = (await call('snapshot')).classes[0];
const { ticket, recovery } = await call('join', { code, nickname: 'Cedar' });
await call('assign', {
  class_id,
  title: 'Test',
  kind: 'Homework',
  activity: 'sql',
  tasks: ['1'],
  publish: true,
});
const { id } = (await call('work', { ticket })).assignments[0];
const ev = {
  ticket,
  id,
  task: '1',
  activity: 'sql',
  evidence: { complete: true, points: 1 },
};
await call('record', ev);
await call('record', ev);
await assert.rejects(call('record', { ...ev, task: '3' }));
assert.equal((await call('snapshot')).progress[0].attempts, 2);
assert(!JSON.stringify(await call('snapshot')).includes(ticket));
await login(b);
assert.equal((await call('snapshot')).learners.length, 0);
await assert.rejects(call('rotate', { class_id }));
const resumed = await call('resume', { recovery });
await assert.rejects(call('work', { ticket }));
await call('end', { ticket: resumed.ticket });
await assert.rejects(call('work', { ticket: resumed.ticket }));
await login(a);
await call('archive', { class_id });
await assert.rejects(call('resume', { recovery }));
console.log(
  'Classroom isolation, publication, recovery, progress, archive passed',
);
