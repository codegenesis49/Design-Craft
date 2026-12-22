-- Homework links, pupil accounts and classes. NOT APPLIED to production.
--
-- Needs 20261221100000 (labs: classes and activities), 20261221160000 and
-- 20261222090000 (question bank) first. Adds one private schema, two columns
-- on public.profiles and one RPC. Nothing existing is deleted.
--
-- Pattern (same as the question bank and the whiteboard): tables sit in a
-- private schema with RLS on and no grants. public.homework(action, payload)
-- is the only way in and checks the caller on every action.
--   * Teachers (public.is_teacher()) reach only their own classes and work.
--   * Pupils need an account with a confirmed email and a first and last
--     name. They reach only their own answers.
--   * The link's expiry is enforced here with the server clock: after it, no
--     work can be started, saved or handed in. Work in progress is handed in
--     automatically with whatever was saved.
--   * Questions are copied from the bank when the work is set, so later edits
--     never change it. Pupils get the copy without answers (qbank.redact)
--     until the teacher's chosen moment.
--   * Signed-out visitors can call one action only, 'peek': title and expiry
--     for a link they already hold.

-- --------------------------------------------------------- names on accounts

alter table public.profiles add column if not exists first_name text not null default ''
  check (char_length(first_name) <= 40);
alter table public.profiles add column if not exists last_name text not null default ''
  check (char_length(last_name) <= 40);

create schema if not exists homework;
revoke all on schema homework from public, anon, authenticated;

create or replace function homework.clean(value text, max_len int) returns text
language sql immutable set search_path = '' as $$
  select left(btrim(regexp_replace(coalesce(value, ''), '[[:cntrl:]]+', ' ', 'g')), max_len);
$$;

-- As in 20261220080000, plus the first and last name given at registration.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  f text := homework.clean(new.raw_user_meta_data ->> 'first_name', 40);
  l text := homework.clean(new.raw_user_meta_data ->> 'last_name', 40);
begin
  -- Every new account starts as a learner. Choosing "teacher" at sign-up
  -- files a pending request that an administrator reviews.
  insert into public.profiles (id, display_name, first_name, last_name, account_type)
  values (new.id,
    left(coalesce(nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''), btrim(f || ' ' || l)), 60),
    f, l, 'independent_learner')
  on conflict (id) do nothing;
  if new.raw_user_meta_data ->> 'account_type' = 'teacher' then
    insert into public.teacher_access_requests (user_id, note)
    values (new.id, 'Requested at registration')
    on conflict (user_id) do nothing;
  end if;
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- ------------------------------------------------------------------ tables

create table if not exists homework.sets (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users (id) on delete cascade,
  class_id uuid references labs.classes (id) on delete set null,
  kind text not null default 'homework' check (kind in ('homework', 'assignment')),
  title text not null check (char_length(title) between 1 and 120),
  instructions text not null default '' check (char_length(instructions) <= 2000),
  code text not null unique,                      -- the secret part of the link
  expires_at timestamptz not null,
  -- When pupils see marks and answers: when they hand in, once the link has
  -- expired, or when the teacher releases them.
  feedback text not null default 'after_expiry' check (feedback in ('on_submit', 'after_expiry', 'on_release')),
  released_at timestamptz,
  paper jsonb,                                    -- set when a whole paper was chosen
  scenarios jsonb not null default '[]',
  created_at timestamptz not null default now()
);
create index if not exists sets_teacher_idx on homework.sets (teacher_id, created_at desc);
create index if not exists sets_class_idx on homework.sets (class_id);

create table if not exists homework.items (
  set_id uuid not null references homework.sets (id) on delete cascade,
  position int not null check (position between 1 and 100),
  kind text not null check (kind in ('question', 'activity')),
  ref text not null,
  marks int not null check (marks between 0 and 100),
  body jsonb not null,                            -- question with its key, or {id, version, title, lab}
  primary key (set_id, position)
);

create table if not exists homework.attempts (
  id uuid primary key default gen_random_uuid(),
  set_id uuid not null references homework.sets (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  auto_submitted boolean not null default false,  -- handed in by the expiry
  answers_seen_at timestamptz,                    -- once set, the work cannot be reopened
  unique (set_id, user_id)
);
create index if not exists attempts_user_idx on homework.attempts (user_id);

create table if not exists homework.responses (
  attempt_id uuid not null references homework.attempts (id) on delete cascade,
  position int not null,
  response jsonb check (octet_length(response::text) <= 200000),
  saved_at timestamptz not null default now(),
  auto_marks int check (auto_marks >= 0),         -- from the marking rules
  teacher_marks int check (teacher_marks >= 0),   -- wins over auto_marks
  comment text not null default '' check (char_length(comment) <= 2000),
  primary key (attempt_id, position)
);

create table if not exists homework.code_attempts (
  user_id uuid not null,
  at timestamptz not null default now()
);
create index if not exists code_attempts_idx on homework.code_attempts (user_id, at);

do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = 'homework' loop
    execute format('alter table homework.%I enable row level security', t.tablename);
  end loop;
end $$;
revoke all on all tables in schema homework from public, anon, authenticated;

-- ----------------------------------------------------------------- helpers

create or replace function homework.fail(msg text) returns void
language plpgsql set search_path = '' as $$
begin raise exception using message = msg, errcode = 'P0001'; end $$;

-- Up to 16 random letters and digits, without look-alikes.
create or replace function homework.secret(n int) returns text
language sql volatile set search_path = '' as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + get_byte(b, i) % 32, 1), '')
    from (select pg_catalog.sha256(pg_catalog.convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8')) as b) r,
         generate_series(0, n - 1) i;
$$;

create or replace function homework.teacher() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_teacher() then
    perform homework.fail('Teacher access is required.');
  end if;
  return auth.uid();
end $$;

-- A real account: confirmed email, not a guest session.
create or replace function homework.member() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from auth.users u where u.id = auth.uid()
                  and u.email_confirmed_at is not null and not u.is_anonymous) then
    perform homework.fail('Sign in with your pupil account first.');
  end if;
  return auth.uid();
end $$;

create or replace function homework.named() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := homework.member();
begin
  if not exists (select 1 from public.profiles p where p.id = uid and p.first_name <> '' and p.last_name <> '') then
    perform homework.fail('Add your first name and last name first.');
  end if;
  return uid;
end $$;

create or replace function homework.name_of(uid uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select coalesce(nullif(btrim(p.first_name || ' ' || p.last_name), ''), nullif(p.display_name, ''))
                     from public.profiles p where p.id = uid), 'Pupil');
$$;

create or replace function homework.own(sid uuid) returns homework.sets
language plpgsql stable security definer set search_path = '' as $$
declare s homework.sets;
begin
  select * into s from homework.sets x where x.id = sid and x.teacher_id = homework.teacher();
  if s.id is null then perform homework.fail('Homework not found.'); end if;
  return s;
end $$;

create or replace function homework.own_class(cid uuid) returns labs.classes
language plpgsql stable security definer set search_path = '' as $$
declare c labs.classes;
begin
  select * into c from labs.classes x where x.id = cid and x.teacher_id = homework.teacher();
  if c.id is null then perform homework.fail('Class not found.'); end if;
  return c;
end $$;

-- Everyone in a class has a real, named account, whichever function adds them.
create or replace function homework.check_member() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from auth.users u where u.id = new.user_id
                  and u.email_confirmed_at is not null and not u.is_anonymous) then
    perform homework.fail('Sign in with your pupil account first.');
  end if;
  new.display_name := left(homework.name_of(new.user_id), 40);
  return new;
end $$;
drop trigger if exists homework_check_member on labs.class_members;
create trigger homework_check_member before insert or update on labs.class_members
  for each row execute function homework.check_member();

-- Hands in unfinished work once the link has expired.
create or replace function homework.settle(sid uuid) returns void
language sql security definer set search_path = '' as $$
  update homework.attempts a set submitted_at = s.expires_at, auto_submitted = true
    from homework.sets s
   where s.id = sid and a.set_id = s.id and a.submitted_at is null and s.expires_at <= now();
$$;

create or replace function homework.visible(s homework.sets, a homework.attempts) returns boolean
language sql stable set search_path = '' as $$
  select a.submitted_at is not null and (s.released_at is not null or s.feedback = 'on_submit'
         or (s.feedback = 'after_expiry' and s.expires_at <= now()));
$$;

create or replace function homework.class_json(c labs.classes) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'name', c.name, 'qualification', c.qualification_id, 'code', c.join_code,
    'pupils', (select coalesce(jsonb_agg(jsonb_build_object('id', m.user_id, 'name', homework.name_of(m.user_id),
                 'joined_at', m.joined_at) order by homework.name_of(m.user_id)), '[]')
                 from labs.class_members m where m.class_id = c.id));
$$;

create or replace function homework.set_json(s homework.sets) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', s.id, 'kind', s.kind, 'title', s.title, 'instructions', s.instructions,
    'expires_at', s.expires_at, 'expired', s.expires_at <= now(), 'feedback', s.feedback,
    'released', s.released_at is not null, 'created_at', s.created_at, 'class_id', s.class_id,
    'class', (select c.name from labs.classes c where c.id = s.class_id),
    'tasks', (select count(*) from homework.items i where i.set_id = s.id),
    'marks', (select coalesce(sum(i.marks), 0) from homework.items i where i.set_id = s.id));
$$;

-- Marks so far. waiting: answered questions nobody has marked yet.
create or replace function homework.score_json(aid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('score', coalesce(sum(coalesce(r.teacher_marks, r.auto_marks)), 0),
    'waiting', count(*) filter (where coalesce(r.teacher_marks, r.auto_marks) is null))
    from homework.responses r where r.attempt_id = aid;
$$;

create or replace function homework.work_json(s homework.sets, uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select homework.set_json(s) || jsonb_build_object(
    'status', case when a.id is null then case when s.expires_at <= now() then 'missed' else 'new' end
                   when a.submitted_at is null then 'started' else 'submitted' end,
    'submitted_at', a.submitted_at, 'auto_submitted', coalesce(a.auto_submitted, false),
    'results', coalesce(homework.visible(s, a), false),
    'result', case when homework.visible(s, a) then homework.score_json(a.id) end)
    from (select 1) one left join homework.attempts a on a.set_id = s.id and a.user_id = uid;
$$;

-- What a pupil sees of their own attempt.
create or replace function homework.attempt_json(s homework.sets, a homework.attempts) returns jsonb
language sql stable security definer set search_path = '' as $$
  select homework.work_json(s, a.user_id) || jsonb_build_object(
    'attempt', a.id, 'started_at', a.started_at, 'server_time', now(), 'paper', s.paper, 'scenarios', s.scenarios,
    'items', (select coalesce(jsonb_agg(jsonb_build_object('position', i.position, 'kind', i.kind, 'marks', i.marks,
        'body', case when i.kind = 'activity' or homework.visible(s, a) then i.body
                     -- content of a frozen question holds no answers; redact drops the rest
                     else qbank.redact(i.body) end) order by i.position), '[]')
        from homework.items i where i.set_id = s.id),
    'responses', (select coalesce(jsonb_object_agg(r.position::text, jsonb_build_object('response', r.response)
        || case when homework.visible(s, a) then jsonb_build_object('auto_marks', r.auto_marks,
             'teacher_marks', r.teacher_marks, 'comment', r.comment) else '{}' end), '{}')
        from homework.responses r where r.attempt_id = a.id));
$$;

-- ---------------------------------------------------------------- entry point

create or replace function public.homework(action text, payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p jsonb := coalesce(payload, '{}');
  uid uuid;
  s homework.sets;
  a homework.attempts;
  c labs.classes;
  it homework.items;
  act labs.activities;
  part whiteboard.participants;
  wb whiteboard.sessions;
  pp qbank.papers;
  ids text[];
  item jsonb;
  k jsonb;
  n int;
  ends timestamptz;
begin
  if action = 'peek' then
    select * into s from homework.sets where code = upper(p ->> 'code');
    if s.id is null then return null; end if;
    return jsonb_build_object('title', s.title, 'kind', s.kind, 'expires_at', s.expires_at,
      'expired', s.expires_at <= now(), 'server_time', now());
  end if;
  if auth.uid() is null then perform homework.fail('Sign in first.'); end if;

  case action

  -- ----------------------------------------------------------- teachers
  when 'classes' then
    uid := homework.teacher();
    return (select coalesce(jsonb_agg(homework.class_json(x) order by x.created_at), '[]')
              from labs.classes x where x.teacher_id = uid);

  when 'save_class' then
    uid := homework.teacher();
    if homework.clean(p ->> 'name', 80) = '' then perform homework.fail('Give the class a name.'); end if;
    if p ->> 'id' is not null then
      c := homework.own_class((p ->> 'id')::uuid);
      update labs.classes set name = homework.clean(p ->> 'name', 80) where id = c.id returning * into c;
    else
      if (select count(*) from labs.classes x where x.teacher_id = uid) >= 60 then perform homework.fail('Class limit reached.'); end if;
      if not exists (select 1 from itcraft_live.qualifications q where q.id = p ->> 'qualification') then
        perform homework.fail('Choose a course.');
      end if;
      insert into labs.classes (teacher_id, name, qualification_id, join_code)
      values (uid, homework.clean(p ->> 'name', 80), p ->> 'qualification', homework.secret(6)) returning * into c;
    end if;
    return homework.class_json(c);

  when 'new_class_code' then
    c := homework.own_class((p ->> 'id')::uuid);
    update labs.classes set join_code = homework.secret(6) where id = c.id returning * into c;
    return homework.class_json(c);

  when 'remove_pupil' then
    c := homework.own_class((p ->> 'id')::uuid);
    delete from labs.class_members where class_id = c.id and user_id = (p ->> 'pupil')::uuid;
    return homework.class_json(c);

  when 'delete_class' then
    c := homework.own_class((p ->> 'id')::uuid);
    delete from labs.classes where id = c.id;
    return jsonb_build_object('deleted', true);

  -- What homework can be built from. Hierarchy answers are their own layout,
  -- and design tasks stay in the pupil's browser, so neither can be set.
  when 'bank' then
    perform homework.teacher();
    return jsonb_build_object(
      'courses', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'title', y.code || coalesce(nullif(' ' || x.unit_label, ' '), ''))
                    order by y.position, x.position), '[]') from qbank.courses x join qbank.qualifications y on y.id = x.qualification_id
                   where exists (select 1 from qbank.units u join qbank.questions q on q.unit_id = u.id
                                  where u.course_id = x.id and q.status = 'published' and q.visibility = 'practice')),
      'topics', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'course', u.course_id, 'code', t.code, 'title', t.title)
                   order by u.position, t.position), '[]') from qbank.topics t join qbank.units u on u.id = t.unit_id),
      'questions', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'topic', q.topic_id, 'spec', q.spec_ref,
                     'kind', y.label, 'marks', q.marks, 'difficulty', q.difficulty, 'prompt', q.prompt,
                     'scenario', q.scenario_id is not null) order by q.position, q.id), '[]')
          from qbank.questions q join qbank.question_types y on y.kind = q.kind
         where q.status = 'published' and q.visibility = 'practice' and y.protectable and q.kind <> 'practical'),
      'papers', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'course', x.course_id, 'series', x.series,
                     'number', x.number, 'title', x.title, 'marks', x.total_marks, 'minutes', x.minutes,
                     'left_out', (select count(*) from qbank.paper_questions pq join qbank.questions q on q.id = pq.question_id
                                   where pq.paper_id = x.id and q.kind in ('hierarchy', 'practical')))
                     order by x.position, x.series, x.number), '[]')
          from qbank.papers x where x.status = 'published' and x.visibility = 'practice'),
      -- The Python challenges have their own editor page and cannot be embedded yet.
      'activities', (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'version', v.version, 'lab', v.lab, 'title', v.title,
                       'summary', v.definition ->> 'summary', 'minutes', v.definition -> 'estimatedMinutes',
                       'marks', (select coalesce(sum((x ->> 'marks')::int), 0) from jsonb_array_elements(v.definition -> 'criteria') x))
                       order by v.lab, v.title), '[]')
          from labs.activities v where v.id not like 'code.py.%'
           and v.version = (select max(z.version) from labs.activities z where z.id = v.id)));

  when 'create' then
    uid := homework.teacher();
    if homework.clean(p ->> 'title', 120) = '' then perform homework.fail('Give the homework a title.'); end if;
    ends := (p ->> 'expires_at')::timestamptz;
    if ends is null or ends <= now() + interval '1 minute' then perform homework.fail('Choose an expiry time in the future.'); end if;
    if ends > now() + interval '1 year' then perform homework.fail('The link can last up to one year.'); end if;
    if (select count(*) from homework.sets x where x.teacher_id = uid and x.created_at > now() - interval '1 day') >= 100 then
      perform homework.fail('Too much homework created today. Try again tomorrow.');
    end if;
    if p ->> 'class_id' is not null then c := homework.own_class((p ->> 'class_id')::uuid); end if;
    ids := qbank.texts(p -> 'questions');
    if p ->> 'paper' is not null then
      select * into pp from qbank.papers x where x.id = p ->> 'paper' and x.status = 'published' and x.visibility = 'practice';
      if pp.id is null then perform homework.fail('That paper is not available.'); end if;
      select array_agg(x.question_id order by x.section, x.position) into ids
        from qbank.paper_questions x where x.paper_id = pp.id;
    end if;
    insert into homework.sets (teacher_id, class_id, kind, title, instructions, code, expires_at, feedback, paper)
    values (uid, c.id, coalesce(p ->> 'kind', 'homework'), homework.clean(p ->> 'title', 120),
            left(btrim(coalesce(p ->> 'instructions', '')), 2000), homework.secret(16), ends,
            coalesce(p ->> 'feedback', 'after_expiry'), case when pp.id is not null then qbank.paper_json(pp) end)
    returning * into s;
    insert into homework.items (set_id, position, kind, ref, marks, body)
    select s.id, row_number() over (order by w.o), 'question', q.id, q.marks,
           qbank.freeze(qbank.question_json(q)) - array['provenance', 'reviewed_at', 'updated_at', 'position']
      from unnest(ids) with ordinality w(id, o)
      join qbank.questions q on q.id = w.id
      join qbank.question_types y on y.kind = q.kind
     where q.status = 'published' and q.visibility = 'practice' and y.protectable and q.kind <> 'practical';
    get diagnostics n = row_count;
    if pp.id is null and n <> coalesce(cardinality(ids), 0) then
      perform homework.fail('One of the questions is no longer available. Reload the page and choose again.');
    end if;
    for item in select * from jsonb_array_elements(case when jsonb_typeof(p -> 'activities') = 'array' then p -> 'activities' else '[]' end) loop
      select * into act from labs.activities v where v.id = item ->> 'id' and v.version = (item ->> 'version')::int;
      if act.id is null then perform homework.fail('One of the activities is not available.'); end if;
      n := n + 1;
      insert into homework.items (set_id, position, kind, ref, marks, body)
      values (s.id, n, 'activity', act.id,
        (select coalesce(sum((x ->> 'marks')::int), 0) from jsonb_array_elements(act.definition -> 'criteria') x),
        jsonb_build_object('id', act.id, 'version', act.version, 'title', act.title, 'lab', act.lab,
                           'summary', act.definition ->> 'summary'));
    end loop;
    if n = 0 then perform homework.fail('Choose at least one question or activity.'); end if;
    if n > 100 then perform homework.fail('Choose 100 tasks or fewer.'); end if;
    update homework.sets set scenarios = (select coalesce(jsonb_agg(qbank.scenario_json(y)), '[]') from qbank.scenarios y
        where y.id in (select i.body ->> 'scenario' from homework.items i where i.set_id = s.id))
     where id = s.id;
    return jsonb_build_object('id', s.id, 'code', s.code);

  when 'list' then
    uid := homework.teacher();
    perform homework.settle(x.id) from homework.sets x where x.teacher_id = uid and x.expires_at <= now();
    return (select coalesce(jsonb_agg(homework.set_json(x) || jsonb_build_object('code', x.code,
        'pupils', (select count(*) from labs.class_members m where m.class_id = x.class_id),
        'started', (select count(*) from homework.attempts y where y.set_id = x.id),
        'submitted', (select count(*) from homework.attempts y where y.set_id = x.id and y.submitted_at is not null))
        order by x.created_at desc), '[]') from homework.sets x where x.teacher_id = uid);

  when 'results' then
    s := homework.own((p ->> 'id')::uuid);
    perform homework.settle(s.id);
    return homework.set_json(s) || jsonb_build_object('code', s.code, 'scenarios', s.scenarios,
      'items', (select coalesce(jsonb_agg(jsonb_build_object('position', i.position, 'kind', i.kind, 'marks', i.marks, 'body', i.body)
                  order by i.position), '[]') from homework.items i where i.set_id = s.id),
      -- Everyone who opened the link, and class members who have not.
      'pupils', (select coalesce(jsonb_agg(jsonb_build_object('id', w.uid, 'name', homework.name_of(w.uid), 'attempt', y.id,
                  'started_at', y.started_at, 'submitted_at', y.submitted_at, 'auto_submitted', y.auto_submitted,
                  'in_class', exists (select 1 from labs.class_members m where m.class_id = s.class_id and m.user_id = w.uid),
                  'responses', (select coalesce(jsonb_object_agg(r.position::text, to_jsonb(r) - 'attempt_id' - 'position'), '{}')
                                  from homework.responses r where r.attempt_id = y.id)) order by homework.name_of(w.uid)), '[]')
                from (select y.user_id as uid from homework.attempts y where y.set_id = s.id
                      union select m.user_id from labs.class_members m where m.class_id = s.class_id) w
                left join homework.attempts y on y.set_id = s.id and y.user_id = w.uid));

  when 'update' then
    s := homework.own((p ->> 'id')::uuid);
    ends := coalesce((p ->> 'expires_at')::timestamptz, s.expires_at);
    if ends <> s.expires_at and ends > now() + interval '1 year' then perform homework.fail('The link can last up to one year.'); end if;
    -- Bringing the expiry forward to the past means "now".
    if ends <> s.expires_at then ends := greatest(ends, now()); end if;
    perform homework.settle(s.id);
    update homework.sets set expires_at = ends,
      title = coalesce(nullif(homework.clean(p ->> 'title', 120), ''), title),
      instructions = coalesce(left(p ->> 'instructions', 2000), instructions)
     where id = s.id returning * into s;
    -- More time: work the old expiry handed in is open again, unless that
    -- pupil has already seen the answers.
    if s.expires_at > now() then
      update homework.attempts set submitted_at = null, auto_submitted = false
       where set_id = s.id and auto_submitted and answers_seen_at is null;
    end if;
    perform homework.settle(s.id);
    return homework.set_json(s);

  when 'release' then
    s := homework.own((p ->> 'id')::uuid);
    update homework.sets set released_at = coalesce(released_at, now()) where id = s.id returning * into s;
    return homework.set_json(s);

  when 'new_link' then
    s := homework.own((p ->> 'id')::uuid);
    update homework.sets set code = homework.secret(16) where id = s.id returning * into s;
    return jsonb_build_object('code', s.code);

  when 'delete' then
    s := homework.own((p ->> 'id')::uuid);
    delete from homework.sets where id = s.id;
    return jsonb_build_object('deleted', true);

  -- auto: marks worked out from the answer key in the teacher's browser with
  -- the same rules ExamPrep uses. Otherwise the teacher's own mark.
  when 'mark' then
    s := homework.own((p ->> 'id')::uuid);
    for item in select * from jsonb_array_elements(p -> 'marks') loop
      select * into a from homework.attempts x where x.id = (item ->> 'attempt')::uuid and x.set_id = s.id;
      select * into it from homework.items i where i.set_id = s.id and i.position = (item ->> 'position')::int;
      if a.id is null or it.set_id is null then perform homework.fail('Answer not found.'); end if;
      if a.submitted_at is null then perform homework.fail('This pupil has not handed in yet.'); end if;
      n := (item ->> 'marks')::int;
      if n is not null and n not between 0 and it.marks then perform homework.fail('Marks out of range.'); end if;
      if coalesce((item ->> 'auto')::boolean, false) then
        update homework.responses set auto_marks = n
         where attempt_id = a.id and position = it.position and it.kind = 'question';
      else
        insert into homework.responses (attempt_id, position, teacher_marks, comment)
        values (a.id, it.position, n, left(coalesce(item ->> 'comment', ''), 2000))
        on conflict (attempt_id, position) do update
          set teacher_marks = excluded.teacher_marks, comment = excluded.comment;
      end if;
    end loop;
    return jsonb_build_object('saved', true);

  -- ------------------------------------------------------------- pupils
  when 'me' then
    uid := homework.member();
    perform homework.settle(x.set_id) from homework.attempts x where x.user_id = uid and x.submitted_at is null;
    return jsonb_build_object(
      'first_name', (select first_name from public.profiles where id = uid),
      'last_name', (select last_name from public.profiles where id = uid),
      'classes', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'qualification', x.qualification_id,
                    'joined_at', m.joined_at) order by x.name), '[]')
                    from labs.class_members m join labs.classes x on x.id = m.class_id where m.user_id = uid),
      'work', (select coalesce(jsonb_agg(homework.work_json(x, uid) order by x.expires_at desc), '[]') from homework.sets x
                where exists (select 1 from homework.attempts y where y.set_id = x.id and y.user_id = uid)
                   or exists (select 1 from labs.class_members m where m.class_id = x.class_id and m.user_id = uid
                               and x.expires_at > m.joined_at)),
      'whiteboards', (select coalesce(jsonb_agg(w.j order by w.at desc), '[]') from (
          select x.joined_at as at, jsonb_build_object('id', x.id, 'title', b.title, 'class', b.class_name, 'topic', b.topic,
              'joined_at', x.joined_at, 'active', b.status = 'active' and b.expires_at > now(),
              'answers', (select count(distinct r.round_id) from whiteboard.responses r where r.participant_id = x.id and r.status = 'submitted'),
              'kept_until', coalesce(b.ended_at, b.expires_at) + make_interval(days => b.retention_days)) as j
            from whiteboard.participants x join whiteboard.sessions b on b.id = x.session_id
           where x.user_id = uid and (x.status = 'active'
              or exists (select 1 from whiteboard.responses r where r.participant_id = x.id))
           order by x.joined_at desc limit 100) w));

  when 'whiteboard' then
    uid := homework.member();
    select * into part from whiteboard.participants x where x.id = (p ->> 'id')::uuid and x.user_id = uid and x.status <> 'pending';
    if part.id is null then perform homework.fail('Whiteboard not found.'); end if;
    select * into wb from whiteboard.sessions where id = part.session_id;
    return jsonb_build_object('title', wb.title, 'class', wb.class_name, 'topic', wb.topic, 'joined_at', part.joined_at,
      'kept_until', coalesce(wb.ended_at, wb.expires_at) + make_interval(days => wb.retention_days),
      'rounds', (select coalesce(jsonb_agg(whiteboard.pupil_round(r, part.id, wb.reveal_policy) order by r.number), '[]')
          from whiteboard.rounds r where r.session_id = wb.id
           and exists (select 1 from whiteboard.responses y where y.round_id = r.id and y.participant_id = part.id
                        and (y.status = 'submitted' or y.content <> '' or y.choice is not null))));

  when 'set_name' then
    uid := homework.member();
    if homework.clean(p ->> 'first_name', 40) !~ '[[:alpha:]]' or homework.clean(p ->> 'last_name', 40) !~ '[[:alpha:]]' then
      perform homework.fail('Enter your first name and last name.');
    end if;
    insert into public.profiles (id, first_name, last_name)
    values (uid, homework.clean(p ->> 'first_name', 40), homework.clean(p ->> 'last_name', 40))
    on conflict (id) do update set first_name = excluded.first_name, last_name = excluded.last_name, updated_at = now();
    return jsonb_build_object('saved', true);

  when 'join_class' then
    uid := homework.named();
    if (select count(*) from homework.code_attempts x where x.user_id = uid and x.at > now() - interval '10 minutes') >= 10 then
      return jsonb_build_object('join_error', 'Too many attempts. Wait a few minutes and try again.');
    end if;
    select * into c from labs.classes x
     where x.join_code = upper(regexp_replace(coalesce(p ->> 'code', ''), '\s', '', 'g'));
    if c.id is null then
      -- Returned, not raised, so that this row is kept and counted.
      insert into homework.code_attempts (user_id) values (uid);
      return jsonb_build_object('join_error', 'Check the code. No class uses that code.');
    end if;
    insert into labs.class_members (class_id, user_id, display_name) values (c.id, uid, 'Pupil')
    on conflict (class_id, user_id) do nothing;
    return jsonb_build_object('id', c.id, 'name', c.name);

  when 'leave_class' then
    uid := homework.member();
    delete from labs.class_members where class_id = (p ->> 'id')::uuid and user_id = uid;
    return jsonb_build_object('left', true);

  -- Opens work by link (code), or by id for class members and work already
  -- started. Starts an attempt when there is none and time remains.
  when 'open' then
    uid := homework.named();
    if p ->> 'code' is not null then
      select * into s from homework.sets where code = upper(p ->> 'code');
    else
      select * into s from homework.sets x where x.id = (p ->> 'id')::uuid
         and (exists (select 1 from labs.class_members m where m.class_id = x.class_id and m.user_id = uid)
           or exists (select 1 from homework.attempts y where y.set_id = x.id and y.user_id = uid));
    end if;
    if s.id is null then perform homework.fail('This homework was not found. Ask your teacher for the link.'); end if;
    if s.teacher_id = uid then perform homework.fail('This is your own homework. Open it from Homework.'); end if;
    perform homework.settle(s.id);
    select * into a from homework.attempts where set_id = s.id and user_id = uid;
    if a.id is null then
      if s.expires_at <= now() then perform homework.fail('This link has expired, so work can no longer be handed in.'); end if;
      if (select count(*) from homework.attempts where set_id = s.id) >= 500 then perform homework.fail('This homework is full.'); end if;
      insert into homework.attempts (set_id, user_id) values (s.id, uid)
      on conflict (set_id, user_id) do nothing;
      select * into a from homework.attempts where set_id = s.id and user_id = uid;
      if s.class_id is not null then
        insert into labs.class_members (class_id, user_id, display_name) values (s.class_id, uid, 'Pupil')
        on conflict (class_id, user_id) do nothing;
      end if;
    end if;
    if homework.visible(s, a) and a.answers_seen_at is null then
      update homework.attempts set answers_seen_at = now() where id = a.id returning * into a;
    end if;
    return homework.attempt_json(s, a);

  when 'save', 'submit' then
    uid := homework.member();
    -- The lock makes a save and a hand-in at the same moment take turns.
    select * into a from homework.attempts where id = (p ->> 'attempt')::uuid and user_id = uid for update;
    if a.id is null then perform homework.fail('Homework not found.'); end if;
    select * into s from homework.sets where id = a.set_id;
    if a.submitted_at is not null then perform homework.fail('This work has been handed in, so answers cannot change.'); end if;
    if s.expires_at <= now() then perform homework.fail('This link has expired. The answers you saved have been handed in.'); end if;
    if action = 'submit' then
      update homework.attempts set submitted_at = now(),
             answers_seen_at = case when s.feedback = 'on_submit' or s.released_at is not null then now() end
       where id = a.id returning * into a;
      return homework.attempt_json(s, a);
    end if;
    select * into it from homework.items where set_id = s.id and position = (p ->> 'position')::int;
    if it.set_id is null then perform homework.fail('Question not found.'); end if;
    if octet_length((p -> 'response')::text) > 200000
       or (it.kind = 'question' and octet_length((p -> 'response')::text) > 20000) then
      perform homework.fail('This answer is too large to save.');
    end if;
    n := null;
    if it.kind = 'activity' then
      -- LogicCraft circuits are marked again here. Other labs are marked in
      -- the pupil's browser, and the teacher's page says so.
      select key into k from labs.activity_keys x where x.activity_id = it.ref and x.version = (it.body ->> 'version')::int;
      n := least(it.marks, greatest(0, case when k ->> 'kind' = 'logic'
             then (labs.mark_logic(p -> 'response' -> 'artefact', k) ->> 'score')::int
             else coalesce((p -> 'response' -> 'result' ->> 'score')::int, 0) end));
      -- Keep the pupil's best try.
      if n < (select r.auto_marks from homework.responses r where r.attempt_id = a.id and r.position = it.position) then
        return jsonb_build_object('saved', true, 'kept_best', true);
      end if;
    end if;
    insert into homework.responses (attempt_id, position, response, auto_marks)
    values (a.id, it.position, p -> 'response', n)
    on conflict (attempt_id, position) do update
      set response = excluded.response, auto_marks = excluded.auto_marks, saved_at = now();
    return jsonb_build_object('saved', true);

  else
    perform homework.fail('Unknown action.');
  end case;
  return null;
end $$;
revoke all on function public.homework(text, jsonb) from public;
grant execute on function public.homework(text, jsonb) to anon, authenticated;

-- Retention: work is removed one year after its link expired.
create or replace function homework.purge() returns void
language sql security definer set search_path = '' as $$
  delete from homework.sets where expires_at < now() - interval '1 year';
  delete from homework.code_attempts where at < now() - interval '1 day';
$$;
revoke all on all functions in schema homework from public, anon, authenticated;
-- Then schedule it once: select cron.schedule('homework-retention', '45 3 * * *', 'select homework.purge()');
