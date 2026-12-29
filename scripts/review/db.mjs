// Throwaway PostgreSQL (PGlite) with a minimal Supabase auth stub, used to
// check migrations, RLS and RPC behaviour without touching a real project.
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import fs from 'node:fs';
import path from 'node:path';

// `without` is a pattern for migrations to leave out, to test the site before it is applied.
// New classes make the teacher approve each student. Most scripts test something
// else, so here their classes let students straight in unless `asShipped` is set.
export async function database(root = path.resolve(import.meta.dirname, '../..'), without = null, asShipped = false) {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(`
    create extension if not exists pgcrypto;
    create role authenticated; create role anon; create role service_role;
    create schema auth; create schema extensions;
    create table auth.users(
      id uuid primary key default gen_random_uuid(),
      email text,
      email_confirmed_at timestamptz,
      is_anonymous boolean not null default false,
      created_at timestamptz not null default now(),
      raw_app_meta_data jsonb default '{}'::jsonb,
      raw_user_meta_data jsonb default '{}'::jsonb);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
    create function auth.role() returns text language sql stable as
      $$ select coalesce(nullif(current_setting('app.role', true), ''), 'anon') $$;
  `);
  const dir = path.join(root, 'supabase/migrations');
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.sql') && !(without && new RegExp(without).test(f))).sort())
    await db.exec(fs.readFileSync(path.join(dir, file), 'utf8'));
  if (!asShipped && (await db.query(`select to_regclass('classroom.memberships') is not null as yes`)).rows[0].yes)
    await db.exec(`alter table labs.classes alter column approval set default 'automatic'`);
  return db;
}

export async function signUp(db, email, meta = {}, confirmed = true, app = {}) {
  const { rows } = await db.query(
    `insert into auth.users(email, email_confirmed_at, raw_user_meta_data, raw_app_meta_data)
     values ($1, $2, $3, $4) returning id`,
    [email, confirmed ? new Date().toISOString() : null, JSON.stringify(meta), JSON.stringify(app)],
  );
  return rows[0].id;
}

// A verified teacher: the administrator-granted role, not the sign-up choice.
export const signUpTeacher = (db, email, meta = {}) =>
  signUp(db, email, { account_type: 'teacher', ...meta }, true, { itcraft_role: 'teacher' });

// A Supabase anonymous user (guest host): no email, is_anonymous = true.
export async function signInAnonymously(db) {
  const { rows } = await db.query(
    `insert into auth.users(is_anonymous) values (true) returning id`,
  );
  return rows[0].id;
}

// Run as a client role so that grants and RLS apply.
export async function as(db, uid, fn) {
  await db.exec(`set app.uid = '${uid ?? ''}'; set app.role = '${uid ? 'authenticated' : 'anon'}'; set role ${uid ? 'authenticated' : 'anon'};`);
  try {
    return await fn();
  } finally {
    await db.exec('reset role;');
  }
}
