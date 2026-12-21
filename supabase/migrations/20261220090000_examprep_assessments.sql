-- ExamPrep: teacher-assigned secure exams. NOT APPLIED to production.
--
-- Practice in ExamPrep is local and self-marked. A teacher-assigned exam
-- must be enforced on the server instead:
--   * only a verified teacher (public.is_teacher(): protected app role) can
--     create, open, close, mark and release an exam;
--   * pupils join with a code while the exam is open, using their own
--     Supabase session (an anonymous guest session or a confirmed account),
--     so an attempt belongs to one auth user and cannot be read by others;
--   * answer keys and mark schemes live in a separate table that no client
--     can read; pupils receive questions only;
--   * answers are accepted only before submission and before the deadline
--     (start + exam minutes + any extra time the teacher grants, with a
--     2-minute network grace); late attempts are closed automatically;
--   * choice, multi, match, categorise and label items are marked on the server; written,
--     table, short, hierarchy and practical items wait for the teacher;
--   * pupils see no marks, keys or feedback until the teacher releases them.
--
-- Same pattern as ITCraft Live and the whiteboard: private schema, one
-- SECURITY DEFINER entry point public.examprep(action, payload).
--
-- Note for secure use: the public practice bank ships in the web bundle, so
-- its answers can be found by a determined pupil. Secure exams should use
-- teacher-written items (sent once when the exam is created and kept only
-- here), or bank items the teacher accepts are already public.

create schema if not exists examprep;
revoke all on schema examprep from public, anon, authenticated;

create table examprep.exams (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  minutes integer check (minutes between 1 and 300), -- null: untimed
  code text not null unique,
  status text not null default 'draft' check (status in ('draft','open','closed')),
  released_at timestamptz,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '120 days'
);

create table examprep.items (
  exam_id uuid not null references examprep.exams(id) on delete cascade,
  position integer not null check (position between 1 and 60),
  ref text not null check (char_length(ref) <= 80), -- bank item id or 'custom'
  kind text not null check (kind in ('choice','multi','match','short','table','label','categorise','hierarchy','written','practical')),
  marks integer not null check (marks between 1 and 20),
  content jsonb not null check (jsonb_typeof(content) = 'object' and octet_length(content::text) <= 20000),
  primary key (exam_id, position)
);

-- Answer keys and mark schemes: never returned to a pupil before release.
create table examprep.keys (
  exam_id uuid not null,
  position integer not null,
  key jsonb not null check (jsonb_typeof(key) = 'object' and octet_length(key::text) <= 20000),
  primary key (exam_id, position),
  foreign key (exam_id, position) references examprep.items(exam_id, position) on delete cascade
);

create table examprep.attempts (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references examprep.exams(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  started_at timestamptz not null default now(),
  extra_minutes integer not null default 0 check (extra_minutes between 0 and 300),
  submitted_at timestamptz,
  unique (exam_id, user_id)
);

create table examprep.responses (
  attempt_id uuid not null references examprep.attempts(id) on delete cascade,
  position integer not null check (position between 1 and 60),
  response jsonb not null check (octet_length(response::text) <= 20000),
  saved_at timestamptz not null default now(),
  auto_marks integer,
  teacher_marks integer,
  comment text check (char_length(comment) <= 2000),
  primary key (attempt_id, position)
);

create table examprep.join_attempts (
  user_id uuid not null,
  ok boolean not null,
  at timestamptz not null default now()
);
create index on examprep.join_attempts (user_id, at);

do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = 'examprep' loop
    execute format('alter table examprep.%I enable row level security', t.tablename);
  end loop;
end $$;
revoke all on all tables in schema examprep from public, anon, authenticated;

-- ------------------------------------------------------------------ helpers

create or replace function examprep.fail(msg text) returns void
language plpgsql set search_path = '' as $$
begin raise exception using message = msg, errcode = 'P0001'; end $$;

-- Any signed-in session: a confirmed account or a Supabase anonymous guest.
create or replace function examprep.caller() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null or not exists (
    select 1 from auth.users u where u.id = uid
      and (u.is_anonymous or u.email_confirmed_at is not null)) then
    perform examprep.fail('Start a guest session or sign in to take this exam.');
  end if;
  return uid;
end $$;

create or replace function examprep.own(exam uuid) returns examprep.exams
language plpgsql stable security definer set search_path = '' as $$
declare e examprep.exams;
begin
  if not public.is_teacher() then perform examprep.fail('Teacher access is required.'); end if;
  select * into e from examprep.exams x where x.id = exam and x.teacher_id = auth.uid();
  if e.id is null then perform examprep.fail('Exam not found.'); end if;
  return e;
end $$;

create or replace function examprep.deadline(a examprep.attempts, e examprep.exams) returns timestamptz
language sql immutable set search_path = '' as $$
  select case when e.minutes is null then null
    else a.started_at + make_interval(mins => e.minutes + a.extra_minutes) end
$$;

-- Server marking for the kinds whose answer is a fixed choice.
create or replace function examprep.auto_mark(kind text, marks integer, key jsonb, response jsonb)
returns integer language plpgsql immutable set search_path = '' as $$
declare right_count integer := 0; total integer := 0; k text;
begin
  if kind = 'choice' then
    return case when jsonb_typeof(response -> 'value') = 'number'
      and (response ->> 'value')::int = (key ->> 'answer')::int then marks else 0 end;
  elsif kind = 'multi' then
    -- key: {"answers":[0,2]}, response: {"value":[2,0]}; extra ticks score 0
    if jsonb_typeof(response -> 'value') <> 'array'
       or jsonb_array_length(response -> 'value') > jsonb_array_length(key -> 'answers') then
      return 0;
    end if;
    select count(distinct v) into right_count
      from jsonb_array_elements_text(response -> 'value') v
     where v in (select jsonb_array_elements_text(key -> 'answers'));
    return least(right_count, marks);
  elsif kind = 'match' then
    -- key: {"pairs":[2,0,1]}, response: {"value":{"0":2,"1":0}}
    total := jsonb_array_length(key -> 'pairs');
    for i in 0 .. total - 1 loop
      if (response -> 'value' ->> i::text) = (key -> 'pairs' ->> i) then right_count := right_count + 1; end if;
    end loop;
    return least(right_count, marks);
  elsif kind = 'categorise' then
    -- key: {"cards":[category,...]}, response: {"value":{"0":1,...}}
    total := jsonb_array_length(key -> 'cards');
    for i in 0 .. total - 1 loop
      if (response -> 'value' ->> i::text) = (key -> 'cards' ->> i) then right_count := right_count + 1; end if;
    end loop;
    return case when total = 0 then 0 else round(right_count::numeric / total * marks)::int end;
  elsif kind = 'label' then
    -- key: {"labels":{"A":["wireframe",...]}}, response: {"value":{"A":"Wireframe"}}
    for k in select jsonb_object_keys(key -> 'labels') loop
      if exists (select 1 from jsonb_array_elements_text(key -> 'labels' -> k) a
                 where lower(btrim(a)) = lower(btrim(coalesce(response -> 'value' ->> k, '')))) then
        right_count := right_count + 1;
      end if;
    end loop;
    return least(right_count, marks);
  end if;
  return null; -- teacher marks it
end $$;

create or replace function examprep.finish(a examprep.attempts) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update examprep.responses r
     set auto_marks = examprep.auto_mark(i.kind, i.marks, k.key, r.response)
    from examprep.items i join examprep.keys k on k.exam_id = i.exam_id and k.position = i.position
   where r.attempt_id = a.id and i.exam_id = a.exam_id and i.position = r.position;
  update examprep.attempts set submitted_at = coalesce(submitted_at, now()) where id = a.id;
end $$;

-- ------------------------------------------------------------------ entry point

create or replace function public.examprep(action text, payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p jsonb := coalesce(payload, '{}');
  e examprep.exams;
  a examprep.attempts;
  uid uuid;
  n integer;
  item jsonb;
  ends timestamptz;
begin
  case action

  -- ---------------------------------------------------------- teachers
  when 'create' then
    if not public.is_teacher() then perform examprep.fail('Teacher access is required.'); end if;
    if jsonb_typeof(p -> 'items') <> 'array' or jsonb_array_length(p -> 'items') not between 1 and 60 then
      perform examprep.fail('An exam needs between 1 and 60 questions.');
    end if;
    insert into examprep.exams (teacher_id, title, minutes, code)
    values (auth.uid(), btrim(p ->> 'title'), nullif(p ->> 'minutes', '')::int,
            lpad((floor(random() * 1000000))::int::text, 6, '0'))
    returning * into e;
    n := 0;
    for item in select * from jsonb_array_elements(p -> 'items') loop
      n := n + 1;
      insert into examprep.items (exam_id, position, ref, kind, marks, content)
      values (e.id, n, coalesce(item ->> 'ref', 'custom'), item ->> 'kind', (item ->> 'marks')::int,
              coalesce(item -> 'content', '{}'));
      insert into examprep.keys (exam_id, position, key) values (e.id, n, coalesce(item -> 'key', '{}'));
    end loop;
    return jsonb_build_object('id', e.id, 'code', e.code, 'questions', n);

  when 'set_status' then
    e := examprep.own((p ->> 'id')::uuid);
    if p ->> 'status' not in ('open', 'closed') then perform examprep.fail('Unknown status.'); end if;
    update examprep.exams set status = p ->> 'status' where id = e.id;
    if p ->> 'status' = 'closed' then
      perform examprep.finish(x) from examprep.attempts x where x.exam_id = e.id and x.submitted_at is null;
    end if;
    return jsonb_build_object('status', p ->> 'status');

  when 'extra_time' then
    select * into a from examprep.attempts where id = (p ->> 'attempt')::uuid;
    e := examprep.own(a.exam_id);
    update examprep.attempts set extra_minutes = greatest(0, least(300, (p ->> 'minutes')::int)) where id = a.id;
    return jsonb_build_object('ok', true);

  when 'results' then
    e := examprep.own((p ->> 'id')::uuid);
    return jsonb_build_object(
      'exam', to_jsonb(e),
      'items', (select coalesce(jsonb_agg(jsonb_build_object('position', i.position, 'ref', i.ref, 'kind', i.kind,
                 'marks', i.marks, 'content', i.content, 'key', k.key) order by i.position), '[]')
                from examprep.items i join examprep.keys k using (exam_id, position) where i.exam_id = e.id),
      'attempts', (select coalesce(jsonb_agg(jsonb_build_object(
                 'id', x.id, 'name', x.display_name, 'started_at', x.started_at, 'submitted_at', x.submitted_at,
                 'extra_minutes', x.extra_minutes,
                 'responses', (select coalesce(jsonb_agg(to_jsonb(r) - 'attempt_id' order by r.position), '[]')
                               from examprep.responses r where r.attempt_id = x.id)) order by x.display_name), '[]')
                from examprep.attempts x where x.exam_id = e.id));

  when 'mark' then
    select * into a from examprep.attempts where id = (p ->> 'attempt')::uuid;
    e := examprep.own(a.exam_id);
    select i.marks into n from examprep.items i where i.exam_id = e.id and i.position = (p ->> 'position')::int;
    if n is null or (p ->> 'marks')::int not between 0 and n then perform examprep.fail('Marks out of range.'); end if;
    insert into examprep.responses (attempt_id, position, response, teacher_marks, comment)
    values (a.id, (p ->> 'position')::int, '{}', (p ->> 'marks')::int, left(p ->> 'comment', 2000))
    on conflict (attempt_id, position) do update
      set teacher_marks = excluded.teacher_marks, comment = excluded.comment;
    return jsonb_build_object('ok', true);

  when 'release' then
    e := examprep.own((p ->> 'id')::uuid);
    update examprep.exams set released_at = now(), status = 'closed' where id = e.id;
    perform examprep.finish(x) from examprep.attempts x where x.exam_id = e.id and x.submitted_at is null;
    return jsonb_build_object('released', true);

  when 'delete' then
    e := examprep.own((p ->> 'id')::uuid);
    delete from examprep.exams where id = e.id;
    return jsonb_build_object('deleted', true);

  -- ---------------------------------------------------------- pupils
  when 'join' then
    uid := examprep.caller();
    if (select count(*) from examprep.join_attempts j
         where j.user_id = uid and not j.ok and j.at > now() - interval '10 minutes') >= 10 then
      perform examprep.fail('Too many attempts. Wait a few minutes and try again.');
    end if;
    select * into e from examprep.exams
     where code = regexp_replace(coalesce(p ->> 'code', ''), '\D', '', 'g') and status = 'open' and expires_at > now();
    insert into examprep.join_attempts (user_id, ok) values (uid, e.id is not null);
    if e.id is null then
      return jsonb_build_object('join_error', 'Check the code. No open exam uses that code.');
    end if;
    insert into examprep.attempts (exam_id, user_id, display_name)
    values (e.id, uid, left(coalesce(nullif(btrim(p ->> 'name'), ''), 'Pupil'), 40))
    on conflict (exam_id, user_id) do nothing;
    select * into a from examprep.attempts where exam_id = e.id and user_id = uid;
    return jsonb_build_object('attempt', a.id);

  when 'paper' then
    uid := examprep.caller();
    select * into a from examprep.attempts where id = (p ->> 'attempt')::uuid and user_id = uid;
    if a.id is null then perform examprep.fail('Attempt not found.'); end if;
    select * into e from examprep.exams where id = a.exam_id;
    ends := examprep.deadline(a, e);
    if a.submitted_at is null and ends is not null and now() > ends + interval '2 minutes' then
      perform examprep.finish(a);
      select * into a from examprep.attempts where id = a.id;
    end if;
    return jsonb_build_object(
      'title', e.title, 'minutes', e.minutes, 'started_at', a.started_at, 'ends_at', ends,
      'submitted', a.submitted_at is not null, 'released', e.released_at is not null,
      'items', (select coalesce(jsonb_agg(jsonb_build_object('position', i.position, 'kind', i.kind,
                 'marks', i.marks, 'content', i.content) order by i.position), '[]')
                from examprep.items i where i.exam_id = e.id),
      'responses', (select coalesce(jsonb_object_agg(r.position::text, r.response), '{}')
                    from examprep.responses r where r.attempt_id = a.id));

  when 'save' then
    uid := examprep.caller();
    select * into a from examprep.attempts where id = (p ->> 'attempt')::uuid and user_id = uid;
    if a.id is null then perform examprep.fail('Attempt not found.'); end if;
    select * into e from examprep.exams where id = a.exam_id;
    ends := examprep.deadline(a, e);
    if a.submitted_at is not null or e.status <> 'open'
       or (ends is not null and now() > ends + interval '2 minutes') then
      perform examprep.fail('This exam has finished. Your saved answers have been submitted.');
    end if;
    if not exists (select 1 from examprep.items i where i.exam_id = e.id and i.position = (p ->> 'position')::int) then
      perform examprep.fail('Question not found.');
    end if;
    insert into examprep.responses (attempt_id, position, response)
    values (a.id, (p ->> 'position')::int, coalesce(p -> 'response', '{}'))
    on conflict (attempt_id, position) do update set response = excluded.response, saved_at = now();
    return jsonb_build_object('saved', true);

  when 'submit' then
    uid := examprep.caller();
    select * into a from examprep.attempts where id = (p ->> 'attempt')::uuid and user_id = uid;
    if a.id is null then perform examprep.fail('Attempt not found.'); end if;
    perform examprep.finish(a);
    return jsonb_build_object('submitted', true);

  when 'my_result' then
    uid := examprep.caller();
    select * into a from examprep.attempts where id = (p ->> 'attempt')::uuid and user_id = uid;
    if a.id is null then perform examprep.fail('Attempt not found.'); end if;
    select * into e from examprep.exams where id = a.exam_id;
    if e.released_at is null then
      return jsonb_build_object('released', false);
    end if;
    return jsonb_build_object('released', true, 'items',
      (select coalesce(jsonb_agg(jsonb_build_object('position', i.position, 'marks', i.marks, 'key', k.key,
          'awarded', coalesce(r.teacher_marks, r.auto_marks), 'comment', r.comment) order by i.position), '[]')
         from examprep.items i join examprep.keys k using (exam_id, position)
         left join examprep.responses r on r.attempt_id = a.id and r.position = i.position
        where i.exam_id = e.id));

  else
    perform examprep.fail('Unknown action.');
  end case;
  return null;
end $$;

revoke all on all functions in schema examprep from public, anon, authenticated;
revoke all on function public.examprep(text, jsonb) from public, anon;
grant execute on function public.examprep(text, jsonb) to authenticated;

-- Retention: remove exams (and all attempts) after expires_at.
create or replace function examprep.purge() returns void
language sql security definer set search_path = '' as $$
  delete from examprep.exams where expires_at < now();
  delete from examprep.join_attempts where at < now() - interval '1 day';
$$;
revoke all on function examprep.purge() from public, anon, authenticated;
