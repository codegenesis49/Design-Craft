// Checks 20261222150000_usage_counts.sql in a throwaway database.
//   node scripts/review/test-usage.mjs
import assert from 'node:assert/strict';
import { as, database, signUp, signUpTeacher } from './db.mjs';

const db = await database();
const admin = await signUp(db, 'admin@example.test', {}, true, { itcraft_admin: true });
const teacher = await signUpTeacher(db, 'teacher@example.test');
const agent = (ua) => db.exec(`select set_config('request.headers', '${JSON.stringify({ 'user-agent': ua })}', false)`);
const ping = (p) => as(db, null, () => db.query('select public.usage_ping($1)', [JSON.stringify(p)]));
const report = async (uid = admin) => as(db, uid, async () => (await db.query('select public.usage_report(30) v')).rows[0].v);
const day = async () => { const r = await report(); return r.days[r.today] ?? {}; };

await agent('Mozilla/5.0 Chrome/140');
await ping({ session: true, seen: true, day: true, week: true, month: true, views: 7, open: { sqlcraft: 2, made_up: 5 } });
await ping({ views: 3, open: { sqlcraft: 1, examprep: 1 } });
await ping({ session: true, seen: false });
let d = await day();
assert.deepEqual(
  [d.sessions, d.unconfirmed_sessions, d.visitors_day, d.visitors_week, d.visitors_month, d.page_views, d['open:sqlcraft'], d['open:examprep'], d['open:made_up']],
  [1, 1, 1, 1, 1, 10, 3, 1, undefined],
);
assert.equal(d.new_accounts, 2, 'counted from accounts, not from pings');

// Robots are counted apart and add no visitors or views.
await agent('Mozilla/5.0 (compatible; Googlebot/2.1)');
await ping({ session: true, seen: true, day: true, views: 50, open: { sqlcraft: 9 } });
await agent('Mozilla/5.0 Chrome/140');
await ping({ session: true, seen: true, auto: true, views: 50 });
d = await day();
assert.deepEqual([d.automated_sessions, d.visitors_day, d.page_views, d['open:sqlcraft']], [2, 1, 10, 3]);

// Bad or oversized input is ignored or capped.
for (const p of [[], 'x', { views: 'DROP' }, { views: -4 }, { open: [1] }, { open: { sqlcraft: '9999999' } }, { junk: 'x'.repeat(3000) }]) await ping(p);
await ping({ views: 9999 });
d = await day();
assert.equal(d.page_views, 310, 'one summary adds at most 300 views');

// Only an administrator reads the report, and nobody reads the table.
for (const who of [null, teacher]) await assert.rejects(report(who));
for (const who of [null, teacher, admin]) await assert.rejects(as(db, who, () => db.query('select * from usage.daily')), /permission denied/);

// The nightly job keeps the totals and leaves one row for each count.
await db.exec(`update usage.daily set day = day - 1`);
await db.exec(`update auth.users set created_at = created_at - interval '1 day'`);
await db.exec('select usage.roll(); select usage.roll();');
const r = await report();
const y = Object.entries(r.days).find(([k]) => k !== r.today)[1];
assert.deepEqual([y.page_views, y.sessions, y.new_accounts, y.automated_sessions], [310, 1, 2, 2]);
assert.equal((await db.query('select max(slot) m from usage.daily')).rows[0].m, 0);

// A flood stops at the daily cap.
await db.exec(`insert into usage.daily (day, metric, slot, n) values ((now() at time zone 'Europe/London')::date, 'pings', 9, 50000)`);
await ping({ views: 5 });
assert.equal((await day()).page_views, undefined);
const columns = (await db.query(`select column_name c from information_schema.columns where table_schema = 'usage' order by 1`)).rows.map((x) => x.c);
assert.deepEqual(columns, ['day', 'metric', 'n', 'slot'], 'nothing about a person is stored');
console.log('Usage counts: all checks passed');
