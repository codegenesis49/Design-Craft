-- Class registration: email-free student accounts, class memberships with
-- teacher approval, classroom password resets and an audit trail.
--
-- Deletes no rows and drops no tables. Safe to run twice. Undo with
-- supabase/optional/rollback_class_registration.sql.
--
-- How it fits what is already here:
--   * labs.class_members stays the list of students who may see a class. About
--     forty existing checks read it, so it now holds approved students only.
--   * classroom.memberships is the full record: pending, approved, rejected,
--     suspended, removed, blocked. classroom.place() is the only thing that
--     changes a status, and it adds or takes away the class_members row.
--   * A trigger refuses any class_members row without an approved membership,
--     so no old or future joining route can skip a class's settings.
--   * Passwords never come here. Supabase Auth keeps them. Accounts are made
--     by the Edge Function `classroom`, which is the only caller of
--     public.classroom_service (granted to service_role alone).

create schema if not exists classroom;
revoke all on schema classroom from public, anon, authenticated;

-- ---------------------------------------------------------- class settings

-- Classes that exist today keep letting students in with the code. New ones
-- start with the teacher approving each student.
alter table labs.classes add column if not exists registration_open boolean not null default true;
alter table labs.classes add column if not exists approval text not null default 'automatic';
alter table labs.classes alter column approval set default 'manual';
alter table labs.classes add column if not exists invite_expires_at timestamptz;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'classes_approval_check' and conrelid = 'labs.classes'::regclass) then
    alter table labs.classes add constraint classes_approval_check check (approval in ('automatic', 'manual'));
  end if;
end $$;

-- ------------------------------------------------------------------ tables

create table if not exists classroom.memberships (
  class_id uuid not null references labs.classes (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null check (status in ('pending', 'approved', 'rejected', 'suspended', 'removed', 'blocked')),
  requested_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references auth.users (id) on delete set null,
  joined_at timestamptz,                          -- first approval; kept through a suspension
  hide_name boolean not null default false,       -- leaderboard choice, kept the same way
  primary key (class_id, user_id)                 -- one place, so one request, per student and class
);
create index if not exists memberships_user_idx on classroom.memberships (user_id);
create index if not exists memberships_status_idx on classroom.memberships (class_id, status, requested_at);

-- Accounts made without an email address. teacher_id is the only teacher who
-- may reset the password or correct the name.
create table if not exists classroom.accounts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  login_id text not null unique check (login_id ~ '^[a-z0-9]+(\.[a-z0-9]+)*$' and char_length(login_id) <= 60),
  teacher_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists accounts_teacher_idx on classroom.accounts (teacher_id);

-- Every code a class has had. Only the current one joins; an old one still
-- finds the class when a student signs in with the code they remember.
create table if not exists classroom.codes (
  code text primary key,
  class_id uuid not null references labs.classes (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists codes_class_idx on classroom.codes (class_id);

create table if not exists classroom.reset_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  code_hash text not null unique,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz
);
create index if not exists reset_codes_user_idx on classroom.reset_codes (user_id);

-- Who did what. Never a password, a reset code, a name or an address.
create table if not exists classroom.events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  kind text not null check (char_length(kind) <= 40),
  class_id uuid references labs.classes (id) on delete set null,
  user_id uuid references auth.users (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete set null,
  detail jsonb not null default '{}'
);
create index if not exists events_user_idx on classroom.events (user_id, at desc);
create index if not exists events_class_idx on classroom.events (class_id, at desc);

-- Rate limits. who is a hash, so no address or name is kept. Rows last a day.
create table if not exists classroom.tries (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  who text not null,
  at timestamptz not null default now()
);
create index if not exists tries_idx on classroom.tries (kind, who, at);

create table if not exists classroom.activity (
  user_id uuid primary key references auth.users (id) on delete cascade,
  at timestamptz not null default now()
);

do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = 'classroom' loop
    execute format('alter table classroom.%I enable row level security', t.tablename);
  end loop;
end $$;
revoke all on all tables in schema classroom from public, anon, authenticated;

-- Everyone already in a class stays in it. Nobody registers again.
insert into classroom.memberships (class_id, user_id, status, requested_at, decided_at, joined_at, hide_name)
  select m.class_id, m.user_id, 'approved', m.joined_at, m.joined_at, m.joined_at, m.hide_name from labs.class_members m
on conflict (class_id, user_id) do update set status = 'approved', joined_at = excluded.joined_at
  where classroom.memberships.status <> 'approved';
insert into classroom.codes (code, class_id) select c.join_code, c.id from labs.classes c on conflict (code) do nothing;

-- ----------------------------------------------------------------- helpers

create or replace function classroom.fail(msg text) returns void
language plpgsql set search_path = '' as $$
begin raise exception using message = msg, errcode = 'P0001'; end $$;

create or replace function classroom.log(k text, cid uuid, uid uuid, actor uuid, d jsonb default '{}') returns void
language sql security definer set search_path = '' as $$
  insert into classroom.events (kind, class_id, user_id, actor_id, detail) values (k, cid, uid, actor, coalesce(d, '{}'));
$$;

create or replace function classroom.hash(value text) returns text
language sql immutable set search_path = '' as $$
  select encode(pg_catalog.sha256(pg_catalog.convert_to(coalesce(value, ''), 'UTF8')), 'hex');
$$;

-- Names as compared at sign-in: capitals, spaces, hyphens and apostrophes do
-- not matter, and é matches e.
create or replace function classroom.plain(value text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(translate(lower(normalize(coalesce(value, ''), NFC)),
    'àáâãäåāăąçćčďđèéêëēėęěğìíîïīįıłľĺñńňòóôõöøōőŕřśšşșťţțùúûüūůűųýÿžźż',
    'aaaaaaaaacccddeeeeeeeegiiiiiiilllnnnooooooooorrsssstttuuuuuuuuyyzzz'), '[^[:alnum:]]', '', 'g');
$$;

-- james.smith.482: easy to copy from a board, and says nothing private.
create or replace function classroom.new_login_id(first_name text, last_name text) returns text
language plpgsql volatile set search_path = '' as $$
declare
  f text := left(regexp_replace(classroom.plain(first_name), '[^a-z0-9]', '', 'g'), 20);
  l text := left(regexp_replace(classroom.plain(last_name), '[^a-z0-9]', '', 'g'), 20);
  id text;
begin
  for i in 1..200 loop
    id := concat_ws('.', coalesce(nullif(f, ''), 'student'), nullif(l, ''),
      case when i <= 40 then floor(random() * 900 + 100) when i <= 120 then floor(random() * 9000 + 1000) else floor(random() * 900000 + 100000) end::int::text);
    exit when not exists (select 1 from classroom.accounts a where a.login_id = id);
  end loop;
  return id;
end $$;

create or replace function classroom.new_code() returns text
language plpgsql volatile set search_path = '' as $$
declare c text;
begin
  loop
    c := homework.secret(6);
    exit when not exists (select 1 from classroom.codes x where x.code = c) and not exists (select 1 from labs.classes x where x.join_code = c);
  end loop;
  return c;
end $$;

-- Keeps the list of codes whichever function creates or changes one.
create or replace function classroom.keep_code() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.join_code = old.join_code then return new; end if;
  if exists (select 1 from classroom.codes c where c.code = new.join_code and c.class_id <> new.id) then
    perform classroom.fail('That class code has been used before. Try again.');
  end if;
  insert into classroom.codes (code, class_id) values (new.join_code, new.id) on conflict (code) do nothing;
  return new;
end $$;
drop trigger if exists classroom_keep_code on labs.classes;
create trigger classroom_keep_code after insert or update of join_code on labs.classes
  for each row execute function classroom.keep_code();

-- May this person see what belongs to this class? strict is for set work,
-- which is for class members only. Otherwise someone with no record at all is
-- let through, because a live lesson can admit people by its own code.
create or replace function classroom.allowed(cid uuid, uid uuid, strict boolean default true) returns boolean
language sql stable security definer set search_path = '' as $$
  select cid is null
      or exists (select 1 from labs.class_members m where m.class_id = cid and m.user_id = uid)
      or exists (select 1 from labs.classes c where c.id = cid and c.teacher_id = uid)
      or (not strict and not exists (select 1 from classroom.memberships m where m.class_id = cid and m.user_id = uid));
$$;

-- The lock on the door: whatever code runs, an unapproved student is refused.
create or replace function classroom.check_approved() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from classroom.memberships m where m.class_id = new.class_id and m.user_id = new.user_id and m.status = 'approved') then
    perform classroom.fail('Your teacher has not approved you for this class.');
  end if;
  return new;
end $$;
drop trigger if exists classroom_check_approved on labs.class_members;
create trigger classroom_check_approved before insert on labs.class_members
  for each row execute function classroom.check_approved();

-- The one place a status changes.
create or replace function classroom.place(cid uuid, uid uuid, new_status text, actor uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  old classroom.memberships;
  k text;
begin
  perform pg_advisory_xact_lock(hashtextextended('classroom:' || cid || uid, 0));
  select * into old from classroom.memberships m where m.class_id = cid and m.user_id = uid for update;
  if old.status = new_status then return; end if;
  if old.status = 'approved' then
    update classroom.memberships m set hide_name = k2.hide_name, joined_at = k2.joined_at
      from labs.class_members k2 where k2.class_id = cid and k2.user_id = uid and m.class_id = cid and m.user_id = uid;
  end if;
  insert into classroom.memberships as m (class_id, user_id, status, decided_at, decided_by, joined_at)
  values (cid, uid, new_status, case when new_status <> 'pending' then now() end, actor, case when new_status = 'approved' then now() end)
  on conflict (class_id, user_id) do update set status = excluded.status,
    requested_at = case when excluded.status = 'pending' then now() else m.requested_at end,
    decided_at = excluded.decided_at, decided_by = excluded.decided_by,
    joined_at = coalesce(m.joined_at, excluded.joined_at);
  if new_status = 'approved' then
    insert into labs.class_members (class_id, user_id, display_name, joined_at, hide_name)
      select cid, uid, 'Student', m.joined_at, m.hide_name from classroom.memberships m where m.class_id = cid and m.user_id = uid
    on conflict (class_id, user_id) do nothing;
  else
    delete from labs.class_members m where m.class_id = cid and m.user_id = uid;
    -- Their key to a whiteboard running in a lesson of this class stops working.
    update whiteboard.participants w set token_hash = whiteboard.hash(whiteboard.secret())
      from lessons.sessions s where s.class_id = cid and s.board_session = w.session_id and w.user_id = uid;
  end if;
  k := case when new_status = 'pending' then 'requested'
            when new_status = 'approved' and old.status in ('suspended', 'removed', 'rejected') then 'restored'
            when new_status = 'removed' and old.status = 'blocked' then 'unblocked' else new_status end;
  perform classroom.log(k, cid, uid, actor, case when actor is null and new_status = 'approved' then '{"automatic":true}'::jsonb else '{}' end);
end $$;

-- Every way of joining ends here: code, link, homework, labs. Answers are
-- returned, not raised, so a caller's count of wrong codes is kept.
create or replace function classroom.request(c labs.classes, uid uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  now_is text;
  next text;
begin
  if c.teacher_id = uid then return jsonb_build_object('join_error', 'This is your own class.'); end if;
  perform pg_advisory_xact_lock(hashtextextended('classroom:' || c.id || uid, 0));
  select m.status into now_is from classroom.memberships m where m.class_id = c.id and m.user_id = uid;
  if now_is in ('approved', 'pending') then return jsonb_build_object('id', c.id, 'name', c.name, 'status', now_is); end if;
  if now_is = 'suspended' then return jsonb_build_object('join_error', 'Your place in this class is paused. Speak to your teacher.'); end if;
  if now_is = 'blocked' then return jsonb_build_object('join_error', 'You cannot join this class. Speak to your teacher.'); end if;
  if not c.registration_open then return jsonb_build_object('join_error', 'This class is not taking new students at the moment. Speak to your teacher.'); end if;
  if c.invite_expires_at <= now() then return jsonb_build_object('join_error', 'This invitation has expired. Ask your teacher for a new one.'); end if;
  if (select count(*) from classroom.memberships m where m.class_id = c.id and m.status in ('pending', 'approved', 'suspended')) >= 400 then
    return jsonb_build_object('join_error', 'This class is full. Speak to your teacher.');
  end if;
  -- Someone removed or turned down before always needs the teacher to agree.
  next := case when now_is is null and c.approval = 'automatic' then 'approved' else 'pending' end;
  perform classroom.place(c.id, uid, next, null);
  return jsonb_build_object('id', c.id, 'name', c.name, 'status', next);
end $$;

-- A student's own choice, so it leaves no mark against them. A suspended or
-- blocked student cannot clear their record this way.
create or replace function classroom.leave(cid uuid, uid uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from classroom.memberships m where m.class_id = cid and m.user_id = uid and m.status in ('approved', 'pending')) then
    delete from labs.class_members m where m.class_id = cid and m.user_id = uid;
    delete from classroom.memberships m where m.class_id = cid and m.user_id = uid;
    perform classroom.log('left', cid, uid, uid);
  end if;
end $$;

-- Opening homework by its link. Someone new to the class goes through the same
-- request as a class code; anyone the teacher has turned away is refused.
create or replace function classroom.homework_gate(cid uuid, uid uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c labs.classes;
  st text;
  r jsonb;
begin
  if classroom.allowed(cid, uid) then return null; end if;
  select m.status into st from classroom.memberships m where m.class_id = cid and m.user_id = uid;
  select * into c from labs.classes x where x.id = cid;
  if st is null then
    r := classroom.request(c, uid);
    if r ? 'join_error' then perform classroom.fail(r ->> 'join_error'); end if;
    st := r ->> 'status';
    if st = 'approved' then return null; end if;
  end if;
  if st = 'pending' then return jsonb_build_object('join_status', 'pending', 'class', c.name); end if;
  if st = 'suspended' then perform classroom.fail('Your place in this class is paused. Speak to your teacher.'); end if;
  perform classroom.fail('You are not in this class. Speak to your teacher.');
  return null;
end $$;

create or replace function classroom.last_active(uid uuid) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select greatest((select a.at from classroom.activity a where a.user_id = uid),
    (select max(a.at) from qbank.answers a where a.user_id = uid),
    (select max(q.updated_at) from qbank.quick_sessions q where q.user_id = uid),
    (select max(p.last_seen) from lessons.participants p where p.user_id = uid),
    (select max(coalesce(h.submitted_at, h.started_at)) from homework.attempts h where h.user_id = uid));
$$;

create or replace function classroom.student_json(m classroom.memberships, viewer uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', m.user_id, 'name', homework.name_of(m.user_id), 'first_name', coalesce(p.first_name, ''), 'last_name', coalesce(p.last_name, ''),
      'login_id', a.login_id, 'managed', case when a.user_id is null then 'self' when a.teacher_id = viewer then 'you' else 'other' end,
      'status', m.status, 'requested_at', m.requested_at, 'decided_at', m.decided_at, 'joined_at', m.joined_at,
      'last_active', case when m.status in ('approved', 'suspended') then classroom.last_active(m.user_id) end)
    from (select 1) one left join public.profiles p on p.id = m.user_id left join classroom.accounts a on a.user_id = m.user_id;
$$;

create or replace function classroom.settings_json(c labs.classes) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'name', c.name, 'qualification', c.qualification_id, 'code', c.join_code, 'open', c.registration_open,
    'approval', c.approval, 'expires_at', c.invite_expires_at,
    'pending', (select count(*) from classroom.memberships m where m.class_id = c.id and m.status = 'pending'));
$$;

-- The class list on My Classes, now with registration and waiting requests.
create or replace function homework.class_json(c labs.classes) returns jsonb
language sql stable security definer set search_path = '' as $$
  select classroom.settings_json(c) || jsonb_build_object(
    'pupils', (select coalesce(jsonb_agg(jsonb_build_object('id', m.user_id, 'name', homework.name_of(m.user_id),
                 'joined_at', m.joined_at) order by homework.name_of(m.user_id)), '[]')
                 from labs.class_members m where m.class_id = c.id));
$$;

create or replace function classroom.managed(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from classroom.accounts a where a.user_id = uid);
$$;

-- --------------------------------------------------- students and teachers

-- Set work can be for some of the class only. Empty means everyone.
alter table lessons.sessions add column if not exists students uuid[];

-- Everything a student's teachers have set, old homework and assessments
-- together, for "Assigned by your teacher". Marks only once they are released.
create or replace function classroom.assigned(uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x.j order by x.done, case when not x.done then x.due end, x.due desc), '[]') from (
    select s.expires_at as due, a.submitted_at is not null or s.expires_at <= now() as done,
      jsonb_build_object('id', s.id, 'kind', 'homework', 'title', s.title, 'class', c.name, 'teacher', homework.name_of(s.teacher_id), 'due', s.expires_at, 'closed', s.expires_at <= now(),
        'done', (select count(*) from homework.responses r where r.attempt_id = a.id), 'of', (select count(*) from homework.items i where i.set_id = s.id),
        'status', case when a.submitted_at is not null then 'done' when s.expires_at <= now() then 'missed' when a.id is not null then 'started' else 'new' end,
        'result', case when homework.visible(s, a) then homework.score_json(a.id) || jsonb_build_object('marks', (select coalesce(sum(i.marks), 0) from homework.items i where i.set_id = s.id)) end) as j
      from homework.sets s left join labs.classes c on c.id = s.class_id left join labs.class_members m on m.class_id = c.id and m.user_id = uid
      left join homework.attempts a on a.set_id = s.id and a.user_id = uid
     where (m.user_id is not null and (a.id is not null or s.expires_at > m.joined_at) or s.class_id is null and a.id is not null) and s.expires_at > now() - interval '60 days'
    union all
    select t.due, t.finished or z.work_until <= now(),
      jsonb_build_object('id', z.id, 'kind', 'assessment', 'title', z.title, 'class', c.name, 'teacher', homework.name_of(z.teacher_id), 'due', t.due, 'closed', z.work_until <= now(),
        'opens', case when z.opens_at > now() then z.opens_at end, 'limit', (z.delivery ->> 'time_limit')::int, 'conditions', z.delivery ->> 'conditions', 'done', t.sent, 'of', t.tasks,
        'status', case when t.finished then 'done' when z.work_until <= now() then case when t.sent > 0 then 'done' else 'missed' end
                       when t.begun then 'started' else 'new' end,
        'result', case when t.seen > 0 then jsonb_build_object('score', t.score, 'marks', t.seen, 'waiting', t.waiting) end)
      from lessons.participants q join lessons.sessions z on z.id = q.session_id and z.mode = 'set' join labs.classes c on c.id = z.class_id
      join labs.class_members m on m.class_id = c.id and m.user_id = uid
      cross join lateral (select count(*) as tasks, count(*) filter (where w.status = 'submitted') as sent, bool_or(w.response is not null) or exists (select 1 from lessons.tries y where y.session_id = z.id and y.user_id = uid) as begun,
          count(*) > 0 and count(*) = count(*) filter (where w.status = 'submitted') as finished, coalesce(z.due_at, z.work_until) as due,
          coalesce(sum(coalesce(w.teacher_marks, w.auto_marks)) filter (where v.shown), 0) as score, coalesce(sum(i.marks) filter (where v.shown), 0) as seen,
          count(*) filter (where v.shown and w.status = 'submitted' and coalesce(w.teacher_marks, w.auto_marks) is null) as waiting
        from lessons.items i join lessons.session_blocks b on b.id = i.block_id
        left join lessons.answers w on w.item_id = i.id and w.user_id = uid and w.attempt = i.round
        cross join lateral (select w.teacher_marks is not null or lessons.shown(b, i, w.status = 'submitted' and not w.returned, lessons.closed(z, b, i)) as shown) v
       where i.session_id = z.id and i.role = 'main') t
     where q.user_id = uid and not q.removed and (z.students is null or uid = any (z.students)) and z.work_until > now() - interval '60 days') x;
$$;

create or replace function public.classroom(action text, payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p jsonb := coalesce(payload, '{}');
  uid uuid := auth.uid();
  c labs.classes;
  m classroom.memberships;
  a classroom.accounts;
  whom text;
  want text;
  sid uuid;
  n int;
  code text;
begin
  -- Before signing in: what a code is for. Says nothing about who is in it.
  if action = 'peek' then
    whom := classroom.hash(current_date || guard.client());
    if (select count(*) from classroom.tries t where t.kind = 'code' and t.who = whom and t.at > now() - interval '10 minutes') >= 150 then
      return jsonb_build_object('join_error', 'Too many attempts. Wait a few minutes and try again.');
    end if;
    want := upper(regexp_replace(coalesce(p ->> 'code', ''), '[^[:alnum:]]', '', 'g'));
    select * into c from labs.classes x where x.join_code = want;
    if c.id is null then
      insert into classroom.tries (kind, who) values ('code', whom);
      if exists (select 1 from classroom.codes x where x.code = want) then
        return jsonb_build_object('join_error', 'This invitation is no longer in use. Ask your teacher for the new one.');
      end if;
      return jsonb_build_object('join_error', 'Check the code. No class uses that code.');
    end if;
    if not c.registration_open then return jsonb_build_object('join_error', 'This class is not taking new students at the moment. Speak to your teacher.', 'closed', true); end if;
    if c.invite_expires_at <= now() then return jsonb_build_object('join_error', 'This invitation has expired. Ask your teacher for a new one.', 'closed', true); end if;
    return jsonb_build_object('name', c.name, 'approval', c.approval);
  end if;
  if uid is null then perform classroom.fail('Sign in first.'); end if;

  case action
  -- ------------------------------------------------------------- students
  when 'me' then
    if not qbank.is_member() then return jsonb_build_object('classes', '[]'::jsonb); end if;
    insert into classroom.activity as x (user_id) values (uid)
      on conflict (user_id) do update set at = now() where x.at < now() - interval '2 minutes';
    return jsonb_build_object('login_id', (select x.login_id from classroom.accounts x where x.user_id = uid),
      'name', homework.name_of(uid),
      'classes', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'status', k.status, 'requested_at', k.requested_at) order by x.name), '[]')
                    from classroom.memberships k join labs.classes x on x.id = k.class_id where k.user_id = uid and k.status in ('pending', 'approved', 'suspended', 'rejected')));

  when 'assigned' then
    if not qbank.is_member() then return '[]'::jsonb; end if;
    -- Adds work set before they joined.
    perform public.lesson_live('mine', '{}');
    return classroom.assigned(uid);

  when 'join' then
    return public.homework('join_class', p);

  when 'leave' then
    perform classroom.leave((p ->> 'id')::uuid, uid);
    return jsonb_build_object('left', true);

  -- ------------------------------------------------------------- teachers
  -- Requests waiting, for the badge on My Classes.
  when 'waiting' then
    uid := homework.teacher();
    return (select coalesce(jsonb_object_agg(z.class_id, z.n), '{}') from (
      select k.class_id, count(*) as n from classroom.memberships k join labs.classes x on x.id = k.class_id
       where x.teacher_id = uid and k.status = 'pending' group by 1) z);

  when 'class' then
    c := homework.own_class((p ->> 'id')::uuid);
    return classroom.settings_json(c) || jsonb_build_object(
      'students', (select coalesce(jsonb_agg(classroom.student_json(k, uid) order by homework.name_of(k.user_id)), '[]')
                     from classroom.memberships k where k.class_id = c.id));

  when 'student' then
    c := homework.own_class((p ->> 'id')::uuid);
    select * into m from classroom.memberships k where k.class_id = c.id and k.user_id = (p ->> 'student')::uuid;
    if m.user_id is null then perform classroom.fail('That student is not in this class.'); end if;
    return classroom.student_json(m, uid) || jsonb_build_object('class', c.name,
      'classes', (select coalesce(jsonb_agg(x.name order by x.name), '[]') from classroom.memberships k join labs.classes x on x.id = k.class_id
                   where k.user_id = m.user_id and k.status = 'approved' and x.teacher_id = uid),
      'history', (select coalesce(jsonb_agg(jsonb_build_object('kind', e.kind, 'at', e.at) order by e.at desc, e.id desc), '[]') from (
                   select * from classroom.events z where z.user_id = m.user_id and (z.class_id = c.id or (z.class_id is null and z.actor_id = uid)) order by z.at desc, z.id desc limit 30) e));

  when 'save_settings' then
    c := homework.own_class((p ->> 'id')::uuid);
    if p ? 'approval' and coalesce(p ->> 'approval', '') not in ('automatic', 'manual') then perform classroom.fail('Choose automatic or manual approval.'); end if;
    if (p ->> 'expires_at')::timestamptz <= now() then perform classroom.fail('Choose a time in the future for the invitation to end.'); end if;
    update labs.classes x set registration_open = coalesce((p ->> 'open')::boolean, x.registration_open), approval = coalesce(p ->> 'approval', x.approval),
      invite_expires_at = case when p ? 'expires_at' then (p ->> 'expires_at')::timestamptz else x.invite_expires_at end
     where x.id = c.id returning * into c;
    perform classroom.log('settings', c.id, null, uid, jsonb_build_object('open', c.registration_open, 'approval', c.approval));
    -- Waiting students stay waiting unless the teacher asks for this as well.
    if coalesce((p ->> 'approve_waiting')::boolean, false) then
      for sid in select k.user_id from classroom.memberships k where k.class_id = c.id and k.status = 'pending' order by k.requested_at loop
        perform classroom.place(c.id, sid, 'approved', uid);
      end loop;
    end if;
    return classroom.settings_json(c);

  -- A new code and link. The old ones stop at once. Nobody in the class is affected.
  when 'new_code' then
    c := homework.own_class((p ->> 'id')::uuid);
    update labs.classes x set join_code = classroom.new_code(), invite_expires_at = case when x.invite_expires_at <= now() then null else x.invite_expires_at end
     where x.id = c.id returning * into c;
    perform classroom.log('new_code', c.id, null, uid);
    return classroom.settings_json(c);

  when 'decide' then
    c := homework.own_class((p ->> 'id')::uuid);
    want := case p ->> 'decision' when 'approve' then 'approved' when 'reject' then 'rejected' end;
    if want is null then perform classroom.fail('Choose approve or reject.'); end if;
    if jsonb_typeof(p -> 'students') is distinct from 'array' or jsonb_array_length(p -> 'students') not between 1 and 500 then perform classroom.fail('Choose at least one student.'); end if;
    n := 0;
    -- Only requests still waiting: a second click or a colleague's change does nothing.
    for sid in select k.user_id from classroom.memberships k where k.class_id = c.id and k.status = 'pending' and k.user_id::text = any (qbank.texts(p -> 'students')) order by k.user_id for update loop
      perform classroom.place(c.id, sid, want, uid);
      n := n + 1;
    end loop;
    return jsonb_build_object('changed', n);

  when 'set_status' then
    c := homework.own_class((p ->> 'id')::uuid);
    select * into m from classroom.memberships k where k.class_id = c.id and k.user_id = (p ->> 'student')::uuid for update;
    if m.user_id is null then perform classroom.fail('That student is not in this class.'); end if;
    want := case
      when p ->> 'to' = 'suspend' and m.status = 'approved' then 'suspended'
      when p ->> 'to' = 'restore' and m.status in ('suspended', 'removed', 'rejected') then 'approved'
      when p ->> 'to' = 'remove' and m.status in ('approved', 'suspended') then 'removed'
      when p ->> 'to' = 'block' and m.status <> 'blocked' then 'blocked'
      when p ->> 'to' = 'unblock' and m.status = 'blocked' then 'removed' end;
    if want is null then perform classroom.fail('This student''s place has changed. Reload the page and try again.'); end if;
    perform classroom.place(c.id, m.user_id, want, uid);
    return jsonb_build_object('status', want);

  when 'edit_name', 'reset_code' then
    c := homework.own_class((p ->> 'id')::uuid);
    select k.* into m from classroom.memberships k where k.class_id = c.id and k.user_id = (p ->> 'student')::uuid;
    if m.user_id is null then perform classroom.fail('That student is not in this class.'); end if;
    select * into a from classroom.accounts x where x.user_id = m.user_id;
    if a.user_id is null then perform classroom.fail('This student has their own account with an email address, so they manage it themselves.'); end if;
    if a.teacher_id is distinct from uid then perform classroom.fail('This account is looked after by another teacher.'); end if;
    if action = 'edit_name' then
      if homework.clean(p ->> 'first_name', 40) !~ '[[:alpha:]]' or homework.clean(p ->> 'last_name', 40) !~ '[[:alpha:]]' then perform classroom.fail('Enter a first name and a last name.'); end if;
      update public.profiles x set first_name = homework.clean(p ->> 'first_name', 40), last_name = homework.clean(p ->> 'last_name', 40),
        display_name = left(homework.clean(p ->> 'first_name', 40) || ' ' || homework.clean(p ->> 'last_name', 40), 60), updated_at = now() where x.id = m.user_id;
      -- The trigger on this table copies the name across.
      update labs.class_members k set display_name = k.display_name where k.user_id = m.user_id;
      perform classroom.log('name_changed', c.id, m.user_id, uid);
      return classroom.student_json(m, uid);
    end if;
    if (select count(*) from classroom.reset_codes x where x.created_by = uid and x.created_at > now() - interval '1 hour') >= 200
       or (select count(*) from classroom.reset_codes x where x.user_id = m.user_id and x.created_at > now() - interval '1 hour') >= 10 then
      perform classroom.fail('Too many reset codes in the last hour. Wait a while and try again.');
    end if;
    update classroom.reset_codes x set expires_at = now() where x.user_id = m.user_id and x.used_at is null and x.expires_at > now();
    code := homework.secret(8);
    insert into classroom.reset_codes (user_id, code_hash, created_by, expires_at) values (m.user_id, classroom.hash('reset:' || code), uid, now() + interval '30 minutes');
    perform classroom.log('reset_code', c.id, m.user_id, uid);
    -- Shown once. Only its hash is kept.
    return jsonb_build_object('code', code, 'expires_at', now() + interval '30 minutes');

  else perform classroom.fail('Unknown action.');
  end case;
  return null;
end $$;
revoke all on function public.classroom(text, jsonb) from public;
grant execute on function public.classroom(text, jsonb) to anon, authenticated;

-- ------------------------------------------ for the Edge Function `classroom`

-- Limits count a whole school as one address, so they are set for several full
-- classes at once. Guessing one student's password is limited separately.
create or replace function public.classroom_service(action text, payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p jsonb := coalesce(payload, '{}');
  place_hash text := classroom.hash(current_date || coalesce(p ->> 'address', 'unknown'));
  whom text;
  c labs.classes;
  r classroom.reset_codes;
  tid uuid;
  tid2 uuid;
  out jsonb;
  lid text;
  typed text := upper(regexp_replace(coalesce(p ->> 'code', ''), '[^[:alnum:]]', '', 'g'));
begin
  delete from classroom.tries t where t.at < now() - interval '1 day';
  case action

  -- Checked before an account is made.
  when 'can_register' then
    if (select count(*) from classroom.tries t where t.kind = 'register' and t.who = place_hash and t.at > now() - interval '1 hour') >= 300
       or (select count(*) from classroom.tries t where t.kind = 'code' and t.who = place_hash and t.at > now() - interval '10 minutes') >= 150 then
      return jsonb_build_object('error', 'Too many attempts. Wait a few minutes and try again.', 'status', 429);
    end if;
    select * into c from labs.classes x where x.join_code = typed;
    if c.id is null then
      insert into classroom.tries (kind, who) values ('code', place_hash);
      return jsonb_build_object('error', case when exists (select 1 from classroom.codes x where x.code = typed) then 'This invitation is no longer in use. Ask your teacher for the new one.'
                                              else 'Check the code. No class uses that code.' end, 'field', 'code');
    end if;
    if not c.registration_open then return jsonb_build_object('error', 'This class is not taking new students at the moment. Speak to your teacher.', 'field', 'code'); end if;
    if c.invite_expires_at <= now() then return jsonb_build_object('error', 'This invitation has expired. Ask your teacher for a new one.', 'field', 'code'); end if;
    if (select count(*) from classroom.tries t where t.kind = 'register_class' and t.who = c.id::text and t.at > now() - interval '1 hour') >= 200 then
      return jsonb_build_object('error', 'Too many students are registering for this class. Wait a while and try again.', 'status', 429);
    end if;
    insert into classroom.tries (kind, who) values ('register', place_hash), ('register_class', c.id::text);
    return jsonb_build_object('ok', true);

  -- The Auth account exists. Gives it a login ID and a place in the class, by
  -- the class's settings at this moment.
  when 'register' then
    select * into c from labs.classes x where x.join_code = typed for share;
    if c.id is null then return jsonb_build_object('error', 'This invitation is no longer in use. Ask your teacher for the new one.', 'field', 'code'); end if;
    out := classroom.request(c, (p ->> 'user')::uuid);
    if out ? 'join_error' then return jsonb_build_object('error', out ->> 'join_error', 'field', 'code'); end if;
    for i in 1..5 loop
      lid := (select classroom.new_login_id(x.first_name, x.last_name) from public.profiles x where x.id = (p ->> 'user')::uuid);
      begin
        insert into classroom.accounts (user_id, login_id, teacher_id) values ((p ->> 'user')::uuid, lid, c.teacher_id);
        exit;
      exception when unique_violation then if i = 5 then raise; end if;
      end;
    end loop;
    perform classroom.log('registered', c.id, (p ->> 'user')::uuid, (p ->> 'user')::uuid);
    return jsonb_build_object('login_id', lid, 'status', out ->> 'status', 'class', c.name);

  -- Which accounts could this be? The try is counted now and taken off again
  -- by 'signed_in', so several guesses at once cannot slip past the limit.
  when 'find' then
    whom := classroom.hash(case when p ->> 'login_id' is not null then 'id:' || lower(btrim(p ->> 'login_id'))
                               else 'name:' || typed || '|' || classroom.plain(p ->> 'first_name') || '|' || classroom.plain(p ->> 'last_name') end);
    perform pg_advisory_xact_lock(hashtextextended('classroom.sign_in:' || whom, 0));
    if (select count(*) from classroom.tries t where t.kind = 'sign_in' and t.who = whom and t.at > now() - interval '15 minutes') >= 10
       or (select count(*) from classroom.tries t where t.kind = 'sign_in_place' and t.who = place_hash and t.at > now() - interval '10 minutes') >= 300 then
      return jsonb_build_object('limited', true);
    end if;
    insert into classroom.tries (kind, who) values ('sign_in', whom) returning id into tid;
    insert into classroom.tries (kind, who) values ('sign_in_place', place_hash) returning id into tid2;
    if p ->> 'login_id' is not null then
      select jsonb_agg(jsonb_build_object('id', u.id, 'email', u.email)) into out
        from classroom.accounts a join auth.users u on u.id = a.user_id where a.login_id = lower(btrim(p ->> 'login_id'));
    else
      -- An old code still finds its class, so a new code locks nobody out.
      select jsonb_agg(jsonb_build_object('id', z.id, 'email', z.email)) into out from (
        select u.id, u.email from classroom.codes k join classroom.memberships m on m.class_id = k.class_id
          join classroom.accounts a on a.user_id = m.user_id join auth.users u on u.id = a.user_id join public.profiles f on f.id = u.id
         where k.code = typed and classroom.plain(f.first_name) = classroom.plain(p ->> 'first_name') and classroom.plain(f.last_name) = classroom.plain(p ->> 'last_name')
         order by a.created_at limit 6) z;
    end if;
    return jsonb_build_object('accounts', coalesce(out, '[]'), 'tries', jsonb_build_array(tid, tid2));

  when 'signed_in' then
    delete from classroom.tries t where t.id::text = any (qbank.texts(p -> 'tries'));
    return jsonb_build_object('login_id', (select a.login_id from classroom.accounts a where a.user_id = (p ->> 'user')::uuid));

  -- Uses up a reset code. Wrong, old and used codes all get the same answer.
  when 'redeem' then
    if (select count(*) from classroom.tries t where t.kind = 'reset' and t.who = place_hash and t.at > now() - interval '10 minutes') >= 60 then return jsonb_build_object('limited', true); end if;
    update classroom.reset_codes x set used_at = now() where x.code_hash = classroom.hash('reset:' || typed) and x.used_at is null and x.expires_at > now() returning * into r;
    if r.id is null then
      insert into classroom.tries (kind, who) values ('reset', place_hash);
      return jsonb_build_object('error', 'This reset code is not right, or it has run out. Ask your teacher for a new one.', 'field', 'code');
    end if;
    return (select jsonb_build_object('reset', r.id, 'id', u.id, 'email', u.email) from auth.users u where u.id = r.user_id);
  -- Supabase Auth refused the new password, so the code can be used again.
  when 'unredeem' then
    update classroom.reset_codes x set used_at = null where x.id = (p ->> 'reset')::uuid;
    return jsonb_build_object('ok', true);
  when 'redeemed' then
    select * into r from classroom.reset_codes x where x.id = (p ->> 'reset')::uuid;
    perform classroom.log('password_reset', null, r.user_id, r.created_by);
    delete from classroom.tries t where t.kind = 'sign_in' and t.who = classroom.hash('id:' || (select a.login_id from classroom.accounts a where a.user_id = r.user_id));
    return jsonb_build_object('login_id', (select a.login_id from classroom.accounts a where a.user_id = r.user_id));

  else perform classroom.fail('Unknown action.');
  end case;
  return null;
end $$;
revoke all on function public.classroom_service(text, jsonb) from public, anon, authenticated;
grant execute on function public.classroom_service(text, jsonb) to service_role;

-- -------------------------------------------- closing the older routes in

-- Long functions are changed in place, as in security_hardening: the exact
-- text is swapped, and the migration stops if it is not there.
do $do$
declare
  change record;
  def text;
begin
  for change in select * from (values
    ('public.homework(text,jsonb)',
     $a$delete from labs.class_members where class_id = c.id and user_id = (p ->> 'pupil')::uuid;$a$,
     $b$if exists (select 1 from labs.class_members m where m.class_id = c.id and m.user_id = (p ->> 'pupil')::uuid) then
      perform classroom.place(c.id, (p ->> 'pupil')::uuid, 'removed', auth.uid());
    end if;$b$),
    ('public.homework(text,jsonb)',
     $a$insert into labs.class_members (class_id, user_id, display_name) values (c.id, uid, 'Pupil')
    on conflict (class_id, user_id) do nothing;
    return jsonb_build_object('id', c.id, 'name', c.name);$a$,
     $b$return classroom.request(c, uid);$b$),
    ('public.homework(text,jsonb)',
     $a$delete from labs.class_members where class_id = (p ->> 'id')::uuid and user_id = uid;$a$,
     $b$perform classroom.leave((p ->> 'id')::uuid, uid);$b$),
    ('public.homework(text,jsonb)',
     $a$perform homework.settle(s.id);
    select * into a from homework.attempts where set_id = s.id and user_id = uid;$a$,
     $b$if a.id is null and s.expires_at <= now() and not classroom.allowed(s.class_id, uid) then perform homework.fail('This link has expired, so work can no longer be handed in.'); end if;
    k := classroom.homework_gate(s.class_id, uid);
    if k is not null then return k; end if;
    perform homework.settle(s.id);
    select * into a from homework.attempts where set_id = s.id and user_id = uid;$b$),
    ('public.homework(text,jsonb)',
     $a$      if s.class_id is not null then
        insert into labs.class_members (class_id, user_id, display_name) values (s.class_id, uid, 'Pupil')
        on conflict (class_id, user_id) do nothing;
      end if;
$a$, ''),
    ('public.homework(text,jsonb)',
     $a$if a.submitted_at is not null then perform homework.fail('This work has been handed in, so answers cannot change.'); end if;$a$,
     $b$if not classroom.allowed(s.class_id, uid) then perform homework.fail('You are not in this class any more. Speak to your teacher.'); end if;
    if a.submitted_at is not null then perform homework.fail('This work has been handed in, so answers cannot change.'); end if;$b$),
    ('public.homework(text,jsonb)',
     $a$where exists (select 1 from homework.attempts y where y.set_id = x.id and y.user_id = uid)
                   or exists$a$,
     $b$where (exists (select 1 from homework.attempts y where y.set_id = x.id and y.user_id = uid) and classroom.allowed(x.class_id, uid))
                   or exists$b$),
    ('public.homework(text,jsonb)',
     $a$update labs.classes set join_code = homework.secret(6) where id$a$,
     $b$update labs.classes set join_code = classroom.new_code() where id$b$),
    ('public.homework(text,jsonb)',
     $a$p ->> 'qualification', homework.secret(6)) returning$a$,
     $b$p ->> 'qualification', classroom.new_code()) returning$b$),
    ('public.homework(text,jsonb)',
     $a$if homework.clean(p ->> 'first_name', 40) !~ '[[:alpha:]]' or$a$,
     $b$if classroom.managed(uid) then perform homework.fail('Ask your teacher to change your name.'); end if;
    if homework.clean(p ->> 'first_name', 40) !~ '[[:alpha:]]' or$b$),
    ('public.labs(text,jsonb)',
     $a$insert into labs.class_members (class_id, user_id, display_name)
      values (c.id, uid, coalesce(nullif(labs.clean(p->>'name', 40), ''), 'Pupil'))
      on conflict (class_id, user_id) do update set display_name = excluded.display_name;
    return labs.class_json(c, false);$a$,
     $b$perform homework.member();
    k := classroom.request(c, uid);
    if k ? 'join_error' or k ->> 'status' <> 'approved' then return k; end if;
    return labs.class_json(c, false);$b$),
    ('public.labs(text,jsonb)',
     $a$if a.id is null then return '[]'::jsonb; end if;$a$,
     $b$if a.id is null or not classroom.allowed(a.class_id, uid) then return '[]'::jsonb; end if;$b$),
    ('public.lesson_file_visible(text)',
     $a$where m.user_id = auth.uid() and not m.removed$a$,
     $b$where m.user_id = auth.uid() and not m.removed and classroom.allowed(s.class_id, auth.uid(), s.mode = 'set')$b$),
    ('public.lesson_file_accepted(text)',
     $a$and not lessons.closed(s, b, i)$a$,
     $b$and classroom.allowed(s.class_id, auth.uid(), s.mode = 'set') and not lessons.closed(s, b, i)$b$),
    ('public.request_teacher_access(text,text)',
     $a$if not exists (select 1 from auth.users u where u.id = uid$a$,
     $b$if classroom.managed(uid) then
    raise exception 'A student account cannot ask for teacher access.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from auth.users u where u.id = uid$b$)
  ) as t(fn, old, new) loop
    def := pg_get_functiondef(change.fn::regprocedure);
    if change.new <> '' and position(change.new in def) > 0 then continue; end if;
    if change.new = '' and position(change.old in def) = 0 then continue; end if;
    if (length(def) - length(replace(def, change.old, ''))) / length(change.old) <> 1 then
      raise exception 'Class registration: % is not the version this change was written for. Nothing was changed.', change.fn;
    end if;
    execute replace(def, change.old, change.new);
  end loop;
end $do$;

-- Lessons and assessments: the function in use moves behind a check that the
-- student may still see that class. Work handed in stays for the teacher.
do $$ begin
  if to_regprocedure('lessons.live_v4(text,jsonb)') is null then
    alter function public.lesson_live(text, jsonb) rename to live_v4;
    alter function public.live_v4(text, jsonb) set schema lessons;
  end if;
end $$;
revoke all on function lessons.live_v4(text, jsonb) from public, anon, authenticated;

do $do$
declare
  old constant text := $a$where z.mode = 'set' and z.work_until > now() on conflict do nothing;$a$;
  new constant text := $b$where z.mode = 'set' and z.work_until > now() and (z.students is null or uid = any (z.students)) on conflict do nothing;$b$;
  def text := pg_get_functiondef('lessons.live_v2(text,jsonb)'::regprocedure);
begin
  if position(new in def) = 0 then
    if position(old in def) = 0 then raise exception 'Class registration: lessons.live_v2 is not the version this change was written for. Nothing was changed.'; end if;
    execute replace(def, old, new);
  end if;
end $do$;

create or replace function classroom.lesson_allowed(sid uuid, uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select classroom.allowed(s.class_id, uid, s.mode = 'set') and (s.students is null or uid = any (s.students) or s.teacher_id = uid)
                     from lessons.sessions s where s.id = sid), true);
$$;

create or replace function public.lesson_live(action text, payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p jsonb := coalesce(payload, '{}');
  uid uuid := auth.uid();
  sid uuid;
  out jsonb;
begin
  if action in ('join', 'state', 'save', 'submit', 'seat', 'begin', 'again', 'review') and uid is not null then
    if p ->> 'code' is not null and action = 'join' then
      select s.id into sid from lessons.sessions s where s.code = regexp_replace(p ->> 'code', '\D', '', 'g') and s.status = 'active' and s.expires_at > now();
    else
      sid := (p ->> 'id')::uuid;
    end if;
    if not classroom.lesson_allowed(sid, uid) then
      if action = 'join' then return jsonb_build_object('join_error', 'You cannot open this class''s lessons at the moment. Speak to your teacher.'); end if;
      perform lessons.fail('You cannot open this class''s work at the moment. Speak to your teacher.');
    end if;
  end if;
  if action = 'mine' and uid is not null then
    -- Work set before this student joined, ready in the same reply.
    insert into lessons.participants (session_id, user_id, display_name)
      select z.id, uid, left(homework.name_of(uid), 60) from lessons.sessions z join labs.class_members m on m.class_id = z.class_id and m.user_id = uid
       where z.mode = 'set' and z.work_until > now() and (z.students is null or uid = any (z.students)) on conflict do nothing;
  end if;
  out := lessons.live_v4(action, p);
  -- Called once for each class. "students" sets the work for some of it only.
  if action = 'assign' and out ? 'id' and not out ? 'ids' then
    sid := (out ->> 'id')::uuid;
    if jsonb_typeof(p -> 'students') = 'array' then
      if not exists (select 1 from jsonb_array_elements_text(p -> 'students') x)
         or exists (select 1 from jsonb_array_elements_text(p -> 'students') x
                     where not exists (select 1 from lessons.sessions s join labs.class_members m on m.class_id = s.class_id where s.id = sid and m.user_id::text = x)) then
        perform lessons.fail('Choose students who are in this class.');
      end if;
      update lessons.sessions s set students = array(select distinct x::uuid from jsonb_array_elements_text(p -> 'students') x) where s.id = sid;
      delete from lessons.participants m using lessons.sessions s where m.session_id = sid and s.id = sid and not m.user_id = any (s.students);
    end if;
    update lessons.session_blocks b set settings = b.settings || jsonb_build_object('support', case s.delivery ->> 'conditions' when 'guided' then 'full' else 'none' end)
      from lessons.sessions s where s.id = sid and b.session_id = sid and s.delivery ->> 'conditions' is not null;
  end if;
  if action = 'mine' then
    out := out || jsonb_build_object(
      'set', (select coalesce(jsonb_agg(x order by n) filter (where classroom.lesson_allowed((x ->> 'id')::uuid, uid)), '[]') from jsonb_array_elements(out -> 'set') with ordinality o(x, n)),
      'previous', (select coalesce(jsonb_agg(x order by n) filter (where classroom.lesson_allowed((x ->> 'id')::uuid, uid)), '[]') from jsonb_array_elements(out -> 'previous') with ordinality o(x, n)),
      'feedback', (select coalesce(jsonb_agg(x order by n) filter (where classroom.lesson_allowed((x ->> 'session')::uuid, uid)), '[]') from jsonb_array_elements(out -> 'feedback') with ordinality o(x, n)));
  end if;
  return out;
end $$;
revoke all on function public.lesson_live(text, jsonb) from public, anon;
grant execute on function public.lesson_live(text, jsonb) to authenticated;

-- Kept for a day (tries), a month (spent codes) and two years (events).
create or replace function classroom.purge() returns void
language sql security definer set search_path = '' as $$
  delete from classroom.tries where at < now() - interval '1 day';
  delete from classroom.reset_codes where expires_at < now() - interval '30 days';
  delete from classroom.events where at < now() - interval '2 years';
$$;
revoke all on all functions in schema classroom from public, anon, authenticated;
revoke all on function homework.class_json(labs.classes) from public, anon, authenticated;
-- Then schedule it once: select cron.schedule('classroom-retention', '15 4 * * *', 'select classroom.purge()');
