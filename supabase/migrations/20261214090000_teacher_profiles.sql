-- Teacher onboarding.
-- Account roles live in a server-owned table. The client can read its own
-- profile but can never insert, update or delete one. A profile is created
-- once, by trigger, when Supabase Auth creates the user. The account type
-- chosen at registration is captured at that moment only: later edits to
-- user_metadata never change it. Existing learners are never promoted
-- automatically; they can file a request that an administrator reviews.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 60),
  account_type text not null default 'independent_learner'
    check (account_type in ('independent_learner', 'teacher')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
drop policy if exists "Users read their own profile" on public.profiles;
create policy "Users read their own profile" on public.profiles
  for select to authenticated using (id = (select auth.uid()));

create table if not exists public.teacher_access_requests (
  user_id uuid primary key references auth.users (id) on delete cascade,
  school text not null default '' check (char_length(school) <= 120),
  note text not null default '' check (char_length(note) <= 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
alter table public.teacher_access_requests enable row level security;
revoke all on public.teacher_access_requests from anon, authenticated;
grant select on public.teacher_access_requests to authenticated;
drop policy if exists "Users read their own teacher request" on public.teacher_access_requests;
create policy "Users read their own teacher request" on public.teacher_access_requests
  for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name, account_type)
  values (
    new.id,
    left(coalesce(btrim(new.raw_user_meta_data ->> 'display_name'), ''), 60),
    case when new.raw_user_meta_data ->> 'account_type' = 'teacher'
      then 'teacher' else 'independent_learner' end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists itcraft_on_auth_user_created on auth.users;
create trigger itcraft_on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill accounts created before this migration from their registration choice.
insert into public.profiles (id, display_name, account_type)
select
  u.id,
  left(coalesce(btrim(u.raw_user_meta_data ->> 'display_name'), ''), 60),
  case when u.raw_user_meta_data ->> 'account_type' = 'teacher'
    then 'teacher' else 'independent_learner' end
from auth.users u
on conflict (id) do nothing;

-- True only for the signed-in user, with a verified email and a teacher
-- profile (or the administrator-managed app_metadata role used by the
-- optional classroom service).
create or replace function public.is_teacher()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users u
    left join public.profiles p on p.id = u.id
    where u.id = auth.uid()
      and u.email_confirmed_at is not null
      and (p.account_type = 'teacher'
        or u.raw_app_meta_data ->> 'itcraft_role' = 'teacher')
  );
$$;
revoke execute on function public.is_teacher() from public, anon;
grant execute on function public.is_teacher() to authenticated;

create or replace function public.request_teacher_access(school text, note text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Sign in first.' using errcode = 'P0001';
  end if;
  if public.is_teacher() then
    return 'approved';
  end if;
  insert into public.teacher_access_requests (user_id, school, note)
  values (uid, left(coalesce(btrim(school), ''), 120), left(coalesce(btrim(note), ''), 500))
  on conflict (user_id) do update
    set school = excluded.school, note = excluded.note, status = 'pending',
        created_at = now(), reviewed_at = null
    where public.teacher_access_requests.status <> 'approved';
  return 'pending';
end;
$$;
revoke execute on function public.request_teacher_access(text, text) from public, anon;
grant execute on function public.request_teacher_access(text, text) to authenticated;

-- Administrators approve a request in the SQL editor:
--   update public.profiles set account_type = 'teacher', updated_at = now() where id = '<user id>';
--   update public.teacher_access_requests set status = 'approved', reviewed_at = now() where user_id = '<user id>';
