-- Security hardening from the review of 22 December 2026 (SECURITY_REVIEW.md).
-- Deletes no rows and drops no tables. Safe to run twice.
--
-- Four long functions need a change of one or two lines each. They are edited
-- in place: the script reads the current definition, swaps the exact text
-- shown below and stops with an error if that text is not there. Nothing else
-- in those functions can change, and the grants on them stay as they are.

create schema if not exists guard;
revoke all on schema guard from public, anon, authenticated;

-- The address a join limit counts against. The first x-forwarded-for entry
-- can be written by the caller, who could then dodge a limit or use up a
-- school's allowance. cf-connecting-ip is written by the network edge. An
-- IPv6 user controls a whole /64 block, so the block is counted as one.
create or replace function guard.client() returns text
language plpgsql stable set search_path = '' as $$
declare
  h jsonb := nullif(current_setting('request.headers', true), '')::jsonb;
  raw text := coalesce(nullif(btrim(h ->> 'cf-connecting-ip'), ''),
                       nullif(btrim(split_part(h ->> 'x-forwarded-for', ',', 1)), ''), 'unknown');
begin
  if family(raw::inet) = 6 then return host(network(set_masklen(raw::inet, 64))); end if;
  return host(raw::inet);
exception when others then
  return left(raw, 64);
end $$;
revoke execute on function guard.client() from public, anon, authenticated;

do $do$
declare
  change record;
  def text;
begin
  for change in select * from (values
    -- 1. ITCraft Live: 30 joins a minute stopped a second class in the same
    -- school from joining. Now 600 a minute, and 150 wrong PINs in 10 minutes.
    ('public.itcraft_live(text,jsonb)',
     $a$left(coalesce(btrim(split_part(current_setting('request.headers', true)::jsonb ->> 'x-forwarded-for', ',', 1)), 'unknown'), 64)$a$,
     $b$guard.client()$b$),
    ('public.itcraft_live(text,jsonb)',
     $a$a.at > now() - interval '1 minute') >= 30$a$, $b$a.at > now() - interval '1 minute') >= 600$b$),
    ('public.itcraft_live(text,jsonb)',
     $a$a.at > now() - interval '10 minutes') >= 15$a$, $b$a.at > now() - interval '10 minutes') >= 150$b$),
    -- 2. Digital Whiteboard: the same limits, up from 200 and 60.
    ('whiteboard.core(text,jsonb)',
     $a$left(coalesce(btrim(split_part(current_setting('request.headers', true)::jsonb ->> 'x-forwarded-for', ',', 1)), 'unknown'), 64)$a$,
     $b$guard.client()$b$),
    ('whiteboard.core(text,jsonb)',
     $a$a.at > now() - interval '1 minute') >= 200$a$, $b$a.at > now() - interval '1 minute') >= 600$b$),
    ('whiteboard.core(text,jsonb)',
     $a$a.at > now() - interval '10 minutes') >= 60$a$, $b$a.at > now() - interval '10 minutes') >= 150$b$),
    -- 3. A guest host could raise their own limit of 40 pupils to 100.
    ('whiteboard.core(text,jsonb)',
     $a$coalesce((p ->> 'participant_limit')::int, participant_limit), 1), 100)$a$,
     $b$coalesce((p ->> 'participant_limit')::int, participant_limit), 1), case when public.is_teacher() then 100 else 40 end)$b$),
    -- 4. After results were released, a pupil who had started but not handed
    -- in could read the answer key.
    ('public.examprep(text,jsonb)',
     $a$if e.released_at is null then
      return jsonb_build_object('released', false);$a$,
     $b$if e.released_at is null or a.submitted_at is null then
      return jsonb_build_object('released', false);$b$),
    -- 5. The older class-code action had no limit on guesses.
    ('public.labs(text,jsonb)',
     $a$if c.id is null then perform labs.fail('Class code not recognised.'); end if;$a$,
     $b$if c.id is null then
      insert into homework.code_attempts (user_id) values (uid);
      return jsonb_build_object('join_error', 'Class code not recognised.');
    end if;$b$),
    ('public.labs(text,jsonb)',
     $a$select * into c from labs.classes x where x.join_code = upper(labs.clean(p->>'code', 6));$a$,
     $b$if (select count(*) from homework.code_attempts x where x.user_id = uid and x.at > now() - interval '10 minutes') >= 10 then
      return jsonb_build_object('join_error', 'Too many attempts. Wait a few minutes and try again.');
    end if;
    select * into c from labs.classes x where x.join_code = upper(labs.clean(p->>'code', 6));$b$)
  ) as t(fn, old, new) loop
    def := pg_get_functiondef(change.fn::regprocedure);
    if position(change.new in def) > 0 then continue; end if;
    if (length(def) - length(replace(def, change.old, ''))) / length(change.old) <> 1 then
      raise exception 'Security hardening: % is not the version this change was written for. Nothing was changed.', change.fn;
    end if;
    execute replace(def, change.old, change.new);
  end loop;
end $do$;

-- 6. Teacher access can only be requested by a real, verified account, and a
-- declined request waits 30 days before it can be sent again.
create or replace function public.request_teacher_access(school text, note text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  answer text;
begin
  if uid is null then
    raise exception 'Sign in first.' using errcode = 'P0001';
  end if;
  if public.is_teacher() then
    return 'approved';
  end if;
  if not exists (select 1 from auth.users u where u.id = uid
                  and u.email_confirmed_at is not null and not coalesce(u.is_anonymous, false)) then
    raise exception 'Verify your email address first.' using errcode = 'P0001';
  end if;
  insert into public.teacher_access_requests as t (user_id, school, note)
  values (uid, left(coalesce(btrim(school), ''), 120), left(coalesce(btrim(note), ''), 500))
  on conflict (user_id) do update
    set school = excluded.school, note = excluded.note, status = 'pending',
        created_at = now(), reviewed_at = null
    where t.status = 'pending'
       or (t.status = 'declined' and coalesce(t.reviewed_at, t.created_at) < now() - interval '30 days');
  select r.status into answer from public.teacher_access_requests r where r.user_id = uid;
  return answer;
end;
$$;
revoke execute on function public.request_teacher_access(text, text) from public, anon;
grant execute on function public.request_teacher_access(text, text) to authenticated;

-- 7. The cloud-saving tables from 13 December are live but the site does not
-- use them. Any visitor with a guest sign-in could fill the database through
-- them. Reading and deleting stay possible. To use them later:
--   grant insert, update on public.projects, public.project_artifacts to authenticated;
-- together with a limit on rows per user.
do $$
begin
  if to_regclass('public.projects') is not null and to_regclass('public.project_artifacts') is not null then
    revoke insert, update on public.projects, public.project_artifacts from anon, authenticated;
  end if;
end $$;

-- 8. No browser role needs to empty a table or attach triggers to it. RLS does
-- not cover TRUNCATE. The web API offers no way to use these today, so this
-- is a second lock rather than a fix for an open hole.
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke truncate, references, trigger on tables from anon, authenticated;
