// Classroom-load check for Digital Whiteboard on a real PostgreSQL server:
// one teacher and 35 pupils, each on its own connection, joining, typing,
// submitting at the same moment (with duplicate clicks) while the teacher
// dashboard polls. Uses a throwaway database; never point it at production.
//   PGURL=postgres://postgres@localhost:5499/postgres node scripts/review/load-whiteboard.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const PUPILS = Number(process.env.PUPILS || 35);
const admin = new pg.Client({ connectionString: process.env.PGURL });
await admin.connect();
const dbName = 'wb_load_' + Date.now();
await admin.query(`create database ${dbName}`);
const url = new URL(process.env.PGURL);
url.pathname = '/' + dbName;
const setup = new pg.Client({ connectionString: url.href });
await setup.connect();
await setup.query(`
  create extension if not exists pgcrypto;
  do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
  do $$ begin create role anon; exception when duplicate_object then null; end $$;
  do $$ begin create role service_role; exception when duplicate_object then null; end $$;
  create schema auth; create schema extensions;
  create table auth.users(id uuid primary key default gen_random_uuid(), email text,
    email_confirmed_at timestamptz, is_anonymous boolean not null default false, created_at timestamptz not null default now(), raw_app_meta_data jsonb default '{}'::jsonb,
    raw_user_meta_data jsonb default '{}'::jsonb);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
  create function auth.role() returns text language sql stable as
    $$ select coalesce(nullif(current_setting('app.role', true), ''), 'anon') $$;
`);
const dir = path.resolve(import.meta.dirname, '../../supabase/migrations');
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort())
  await setup.query(fs.readFileSync(path.join(dir, f), 'utf8'));
const teacherId = (
  await setup.query(
    `insert into auth.users(email, email_confirmed_at, raw_app_meta_data)
     values ('t@example.test', now(), '{"itcraft_role":"teacher"}') returning id`,
  )
).rows[0].id;

async function connect(uid) {
  const c = new pg.Client({ connectionString: url.href });
  await c.connect();
  await c.query(`set app.uid = '${uid ?? ''}'; set app.role = '${uid ? 'authenticated' : 'anon'}'; set role ${uid ? 'authenticated' : 'anon'}`);
  const timings = [];
  return {
    timings,
    end: () => c.end(),
    async call(action, payload = {}) {
      const t = performance.now();
      try {
        return (await c.query('select public.whiteboard($1, $2) v', [action, JSON.stringify(payload)])).rows[0].v;
      } finally {
        timings.push(performance.now() - t);
      }
    },
  };
}
const pct = (xs, p) => xs.slice().sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * p))].toFixed(1);

const teacher = await connect(teacherId);
const { id, code } = await teacher.call('create_session', { title: 'Load test', participant_limit: Math.min(100, PUPILS) });
const pupils = await Promise.all(Array.from({ length: PUPILS }, () => connect(null)));

// Everyone joins at once.
const seats = await Promise.all(pupils.map((p, i) => p.call('join', { code, name: 'Pupil ' + (i + 1) })));
assert.equal(new Set(seats.map((s) => s.token)).size, PUPILS);

const q = await teacher.call('save_question', { id, text: 'What is the purpose of DNS?', model_answer: 'Resolves domain names to IP addresses', publish: true });
let polling = true;
const poller = (async () => {
  while (polling) {
    await teacher.call('teacher_state', { id });
    await new Promise((r) => setTimeout(r, 300));
  }
})();

// Pupils receive the question, type five throttled drafts, then all submit
// at the same moment, each clicking twice.
const states = await Promise.all(pupils.map((p, i) => p.call('pupil_state', { token: seats[i].token })));
assert.ok(states.every((s) => s.round.question.text === 'What is the purpose of DNS?'));
const roundId = states[0].round.id;
for (let k = 1; k <= 5; k++)
  await Promise.all(pupils.map((p, i) => p.call('save', { token: seats[i].token, round_id: roundId, content: `Pupil ${i + 1} draft ${k}` })));
const submits = await Promise.allSettled(
  pupils.flatMap((p, i) => {
    const body = { token: seats[i].token, round_id: roundId, content: `Pupil ${i + 1}: DNS maps names to IP addresses` };
    return [p.call('submit', body), p.call('submit', body)];
  }),
);
const rejected = submits.filter((s) => s.status === 'rejected');
assert.equal(rejected.length, 0, 'duplicate submissions are acknowledged, not errors: ' + rejected.map((r) => r.reason?.message).join('; '));

let ts = await teacher.call('teacher_state', { id });
assert.equal(ts.participants.length, PUPILS);
assert.equal(ts.round.responses.length, PUPILS, 'one response per pupil');
const names = new Map(ts.participants.map((p) => [p.id, p.name]));
for (const r of ts.round.responses) {
  assert.equal(r.status, 'submitted');
  assert.equal(r.content, `${names.get(r.participant_id)}: DNS maps names to IP addresses`, 'response in the right frame');
}

// Teacher moves on while pupils keep saving: late writes for the old
// question are refused, never attached to the new one.
await teacher.call('clear', { id });
const late = await Promise.allSettled(pupils.map((p, i) => p.call('save', { token: seats[i].token, round_id: roundId, content: 'late' })));
assert.ok(late.every((s) => s.status === 'rejected' && /moved on/.test(s.reason.message)));

// Lock racing with submissions: every pupil is either saved or told the
// boards are locked; nothing is half-written.
const st2 = await pupils[0].call('pupil_state', { token: seats[0].token });
const race = Promise.allSettled(pupils.map((p, i) => p.call('submit', { token: seats[i].token, round_id: st2.round.id, content: 'race ' + i })));
await teacher.call('lock', { id });
const outcomes = await race;
const saved = outcomes.filter((o) => o.status === 'fulfilled').length;
assert.ok(outcomes.every((o) => o.status === 'fulfilled' || /locked/.test(o.reason.message)));
ts = await teacher.call('teacher_state', { id });
assert.equal(ts.round.responses.filter((r) => r.status === 'submitted').length, saved);

polling = false;
await poller;
const pupilTimes = pupils.flatMap((p) => p.timings);
console.log(`${PUPILS} pupils: ${pupilTimes.length} pupil calls, median ${pct(pupilTimes, 0.5)} ms, p95 ${pct(pupilTimes, 0.95)} ms, max ${pct(pupilTimes, 1)} ms`);
console.log(`teacher dashboard: ${teacher.timings.length} calls, median ${pct(teacher.timings, 0.5)} ms, p95 ${pct(teacher.timings, 0.95)} ms`);
console.log(`lock race: ${saved} submissions saved before the lock, ${PUPILS - saved} told the boards were locked`);
await Promise.all([...pupils, teacher].map((c) => c.end()));
await setup.end();
await admin.query(`drop database ${dbName} with (force)`);
await admin.end();
console.log('Digital Whiteboard load check passed');
