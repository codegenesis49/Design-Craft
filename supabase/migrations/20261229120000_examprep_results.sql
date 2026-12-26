-- ExamPrep results on the account, analytics for pupils and their teachers,
-- and a class leaderboard. NOT APPLIED to production.
--
-- Needs 20261222090000 (question bank), 20261222110000 (homework and classes)
-- and 20261227090000 (Quick Marks). Only adds: two tables, one column on
-- labs.classes, one on labs.class_members and one RPC. Nothing is deleted.
--
-- Pattern as elsewhere: the tables have RLS on and no grants.
-- public.examprep_results(action, payload) is the only way in.
--   * A pupil saves and reads only their own results.
--   * A teacher reads only pupils who are in one of their own classes.
--   * Classmates see only the leaderboard: a first name, an initial and marks,
--     the top half of the class (3 to 10 places) and their own place, so nobody
--     is shown at the bottom. The teacher can switch it off for a class, and a
--     pupil can hide their own name.
-- Marks are worked out in the pupil's browser, so they are practice evidence.
-- The server checks the question exists and caps the marks at what it is worth.

create table if not exists qbank.answers (
  user_id uuid not null references auth.users (id) on delete cascade,
  question_id text not null references qbank.questions (id) on delete cascade,
  made_at timestamptz not null,                 -- the browser's clock: with the question, names the answer
  at timestamptz not null,                      -- never in the future
  score int not null check (score >= 0),
  max_score int not null check (max_score >= score and max_score between 1 and 60),
  auto boolean not null,                        -- marked by the site, not by the pupil
  support text not null default 'none' check (support in ('none', 'reduced', 'full')),
  mode text not null default 'practice' check (mode in ('practice', 'mock')),
  primary key (user_id, question_id, made_at)
);
create index if not exists answers_recent_idx on qbank.answers (user_id, at desc);

create table if not exists qbank.paper_results (
  user_id uuid not null references auth.users (id) on delete cascade,
  paper_id text not null references qbank.papers (id) on delete cascade,
  made_at timestamptz not null,
  at timestamptz not null,
  mode text not null check (mode in ('exam', 'practice')),
  score int not null check (score >= 0),
  max_score int not null check (max_score >= score and max_score <= 500),
  pending int not null default 0 check (pending between 0 and 200), -- written answers still to mark
  primary key (user_id, paper_id, made_at)
);

alter table qbank.answers enable row level security;
alter table qbank.paper_results enable row level security;
revoke all on qbank.answers, qbank.paper_results from public, anon, authenticated;

alter table labs.classes add column if not exists leaderboard boolean not null default true;
alter table labs.class_members add column if not exists hide_name boolean not null default false;

-- ----------------------------------------------------------------- helpers

create or replace function qbank.class_course(c labs.classes) returns text
language sql immutable set search_path = '' as $$
  select case c.qualification_id when 'ocr-j277' then 'j277' else 'j836-r050' end;
$$;

-- "This week" starts on Monday and "this month" on the 1st, UK time.
create or replace function qbank.period_start(period text) returns timestamptz
language sql stable set search_path = '' as $$
  select case period
    when 'week' then date_trunc('week', now() at time zone 'Europe/London') at time zone 'Europe/London'
    when 'month' then date_trunc('month', now() at time zone 'Europe/London') at time zone 'Europe/London'
    else '-infinity'::timestamptz end;
$$;

-- The first answer each person gave to each question in the period. Trying
-- again after seeing the answer never adds marks. `counts` is false for work
-- the pupil marked themselves and for answers given with full support.
create or replace function qbank.first_answers(who uuid[], course text, since timestamptz)
returns table (user_id uuid, question_id text, topic_id text, unit_id text, spec_ref text, score int, marks int, counts boolean, auto boolean, at timestamptz)
language sql stable security definer set search_path = '' as $$
  select distinct on (a.user_id, a.question_id) a.user_id, a.question_id, q.topic_id, q.unit_id, q.spec_ref,
         least(a.score, a.max_score), a.max_score, a.auto and a.support <> 'full', a.auto, a.at
    from qbank.answers a
    join qbank.questions q on q.id = a.question_id
    join qbank.units u on u.id = q.unit_id
   where a.user_id = any (who) and u.course_id = course and a.at >= since
   order by a.user_id, a.question_id, a.at, a.made_at;
$$;

create or replace function qbank.course_topics(course text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'code', t.code, 'title', t.title,
           'questions', (select count(*) from qbank.questions q where q.topic_id = t.id and q.unit_id = t.unit_id
                           and q.status = 'published' and q.visibility = 'practice'))
           order by u.position, t.position), '[]')
    from qbank.topics t join qbank.units u on u.id = t.unit_id where u.course_id = course;
$$;

-- One line for each person: totals, topics and when they last practised.
create or replace function qbank.learner_rows(who uuid[], course text, since timestamptz)
returns table (user_id uuid, body jsonb)
language sql stable security definer set search_path = '' as $$
  with f as (select * from qbank.first_answers(who, course, since)),
  t as (select f.user_id, f.topic_id, count(*) n, coalesce(sum(f.score) filter (where f.counts), 0) score,
               coalesce(sum(f.marks) filter (where f.counts), 0) marks from f group by 1, 2)
  select w.id, jsonb_build_object(
    'questions', (select count(*) from f where f.user_id = w.id),
    'score', (select coalesce(sum(f.score) filter (where f.counts), 0) from f where f.user_id = w.id),
    'marks', (select coalesce(sum(f.marks) filter (where f.counts), 0) from f where f.user_id = w.id),
    'self_marked', (select count(*) from f where f.user_id = w.id and not f.auto),
    'last_at', (select max(a.at) from qbank.answers a join qbank.questions q on q.id = a.question_id
                  join qbank.units u on u.id = q.unit_id where a.user_id = w.id and u.course_id = course),
    'days', (select count(distinct (a.at at time zone 'Europe/London')::date) from qbank.answers a
               join qbank.questions q on q.id = a.question_id join qbank.units u on u.id = q.unit_id
              where a.user_id = w.id and u.course_id = course and a.at >= since),
    'topics', (select coalesce(jsonb_object_agg(t.topic_id, jsonb_build_object('n', t.n, 'score', t.score, 'marks', t.marks)), '{}')
                 from t where t.user_id = w.id))
    from unnest(who) w(id);
$$;

-- Everything on one person's page.
create or replace function qbank.learner_json(uid uuid, course text, since timestamptz) returns jsonb
language sql stable security definer set search_path = '' as $$
  select r.body || jsonb_build_object(
    'course', course, 'all_topics', qbank.course_topics(course),
    -- Every specification point, so a page can also show what is untouched.
    -- Marks here are from the LATEST answer to each question, so a point that
    -- improves moves off the "work on" list. tried counts any answer.
    'specs', (select coalesce(jsonb_agg(to_jsonb(x) order by x.unit, x.position), '[]') from (
        select u.position unit, s.position, s.code, s.title, s.topic_id topic,
               (select count(distinct a.question_id) from qbank.answers a join qbank.questions q on q.id = a.question_id
                 where a.user_id = uid and a.at >= since and q.unit_id = s.unit_id and q.spec_ref = s.code) tried,
               (select count(*) from qbank.questions q where q.unit_id = s.unit_id and q.spec_ref = s.code and q.status = 'published' and q.visibility = 'practice') questions,
               count(l.question_id) n, coalesce(sum(l.score), 0) score, coalesce(sum(l.marks), 0) marks
          from qbank.spec_refs s join qbank.units u on u.id = s.unit_id
          left join (select distinct on (a.question_id) a.question_id, q.unit_id, q.spec_ref, least(a.score, a.max_score) score, a.max_score marks
                       from qbank.answers a join qbank.questions q on q.id = a.question_id
                      where a.user_id = uid and a.at >= since and a.auto and a.support <> 'full'
                      order by a.question_id, a.at desc, a.made_at desc) l on l.unit_id = s.unit_id and l.spec_ref = s.code
         where u.course_id = course group by u.position, s.unit_id, s.position, s.code, s.title, s.topic_id) x),
    -- Eight weeks up to this one, whatever period is chosen above. Marks are
    -- from the first answer to each question in that week.
    'weeks', (select jsonb_agg(jsonb_build_object('start', w.d::date, 'questions', coalesce(k.questions, 0), 'score', coalesce(k.score, 0), 'marks', coalesce(k.marks, 0)) order by w.d)
        from generate_series(date_trunc('week', now() at time zone 'Europe/London') - interval '7 weeks',
                             date_trunc('week', now() at time zone 'Europe/London'), interval '7 days') w(d)
        left join (select y.d, count(*) questions, sum(y.score) filter (where y.counts) score, sum(y.marks) filter (where y.counts) marks from (
            select distinct on (date_trunc('week', a.at at time zone 'Europe/London'), a.question_id)
                   date_trunc('week', a.at at time zone 'Europe/London') d, least(a.score, a.max_score) score, a.max_score marks, a.auto and a.support <> 'full' counts
              from qbank.answers a join qbank.questions q on q.id = a.question_id join qbank.units u on u.id = q.unit_id
             where a.user_id = uid and u.course_id = course and a.at > now() - interval '9 weeks'
             order by 1, a.question_id, a.at, a.made_at) y group by y.d) k on k.d = w.d),
    'recent', (select coalesce(jsonb_agg(to_jsonb(x) order by x.at desc), '[]') from (
        select a.question_id id, left(q.prompt, 160) prompt, t.code topic, a.score, a.max_score max, a.auto, a.support, a.at
          from qbank.answers a join qbank.questions q on q.id = a.question_id
          join qbank.units u on u.id = q.unit_id join qbank.topics t on t.id = q.topic_id
         where a.user_id = uid and u.course_id = course order by a.at desc limit 10) x),
    'papers', (select coalesce(jsonb_agg(to_jsonb(x) order by x.at desc), '[]') from (
        select p.title, p.series, p.number, r.mode, r.score, r.max_score max, r.pending, r.at
          from qbank.paper_results r join qbank.papers p on p.id = r.paper_id
         where r.user_id = uid and p.course_id = course order by r.at desc limit 8) x),
    'tests', (select coalesce(jsonb_agg(to_jsonb(x) order by x.at desc), '[]') from (
        select left(s.body ->> 'title', 120) title, s.score, s.max_score max, s.questions, s.finished_at at
          from qbank.quick_sessions s
         where s.user_id = uid and s.course_id = course and s.status = 'finished' order by s.finished_at desc limit 8) x))
    from qbank.learner_rows(array[uid], course, since) r;
$$;

-- "Ada L.": enough for classmates to know who it is, without a full name.
create or replace function qbank.short_name(uid uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select nullif(btrim(p.first_name || ' ' || case when p.last_name <> '' then left(p.last_name, 1) || '.' else '' end), '')
                     from public.profiles p where p.id = uid and p.first_name <> ''), 'Pupil');
$$;

-- viewer null: the teacher, who sees everyone by full name.
create or replace function qbank.board_json(c labs.classes, course text, period text, viewer uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with members as (select m.user_id, m.hide_name from labs.class_members m where m.class_id = c.id),
  marks as (select f.user_id, sum(f.score) score, count(*) n
              from qbank.first_answers(array(select user_id from members), course, qbank.period_start(period)) f
             where f.counts group by 1 having sum(f.score) > 0),
  ranked as (select k.*, m.hide_name, rank() over (order by k.score desc) place from marks k join members m using (user_id))
  select jsonb_build_object('id', c.id, 'name', c.name, 'course', course, 'period', period, 'pupils', (select count(*) from members),
    'shown', c.leaderboard,
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('place', r.place, 'score', r.score, 'questions', r.n,
               'name', case when viewer is null then homework.name_of(r.user_id)
                            when r.user_id = viewer then qbank.short_name(r.user_id)
                            when r.hide_name then 'A classmate' else qbank.short_name(r.user_id) end)
               || case when viewer is null then jsonb_build_object('id', r.user_id, 'hidden', r.hide_name)
                       else jsonb_build_object('me', r.user_id = viewer) end
               order by r.place, r.user_id = viewer desc nulls last, homework.name_of(r.user_id)), '[]')
               from ranked r where viewer is null or r.place <= greatest(3, least(10, ceil((select count(*) from members) / 2.0)))))
    || case when viewer is null then '{}' else jsonb_build_object(
      'hide_name', (select m.hide_name from members m where m.user_id = viewer),
      'me', (select jsonb_build_object('place', r.place, 'score', r.score, 'questions', r.n,
               'next', (select min(o.score) - r.score from ranked o where o.score > r.score)) from ranked r where r.user_id = viewer)) end;
$$;

-- ---------------------------------------------------------------- entry point

create or replace function public.examprep_results(action text, payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p jsonb := coalesce(payload, '{}');
  uid uuid := auth.uid();
  c labs.classes;
  want text := coalesce(p ->> 'course', 'j836-r050');
  since timestamptz := qbank.period_start(p ->> 'period');
  n int;
begin
  if not qbank.is_member() then perform qbank.fail('Sign in to see ExamPrep results.'); end if;
  case action

  -- ------------------------------------------------------------- pupils
  when 'save' then
    if jsonb_typeof(coalesce(p -> 'answers', '[]')) <> 'array' or jsonb_typeof(coalesce(p -> 'papers', '[]')) <> 'array'
       or jsonb_array_length(coalesce(p -> 'answers', '[]')) > 500 or jsonb_array_length(coalesce(p -> 'papers', '[]')) > 100 then
      perform qbank.fail('Send up to 500 answers at a time.');
    end if;
    perform pg_advisory_xact_lock(hashtextextended('qbank.answers:' || uid, 0));
    if (select count(*) from qbank.answers a where a.user_id = uid) > 50000 then perform qbank.fail('This account has too many saved answers.'); end if;
    insert into qbank.answers (user_id, question_id, made_at, at, score, max_score, auto, support, mode)
    select uid, q.id, x.at, least(x.at, now()), least(x.score, q.marks), q.marks,
           coalesce(x.auto, false) and q.kind not in ('written', 'practical'),
           coalesce(x.support, 'none'), coalesce(x.mode, 'practice')
      from jsonb_to_recordset(coalesce(p -> 'answers', '[]')) x(q text, at timestamptz, score int, auto boolean, support text, mode text)
      join qbank.questions q on q.id = x.q
     where x.at is not null and x.score >= 0
    on conflict do nothing;
    get diagnostics n = row_count;
    insert into qbank.paper_results (user_id, paper_id, made_at, at, mode, score, max_score, pending)
    select uid, q.id, x.at, least(x.at, now()), x.mode, x.score, x.max, coalesce(x.pending, 0)
      from jsonb_to_recordset(coalesce(p -> 'papers', '[]')) x(paper text, at timestamptz, mode text, score int, max int, pending int)
      join qbank.papers q on q.id = x.paper
     where x.at is not null and x.score between 0 and x.max
    on conflict do nothing;
    return jsonb_build_object('saved', n);

  when 'mine' then
    return qbank.learner_json(uid, want, since);

  when 'boards' then
    return (select coalesce(jsonb_agg(qbank.board_json(x, qbank.class_course(x), coalesce(p ->> 'period', 'week'), uid) order by x.name), '[]')
              from labs.class_members m join labs.classes x on x.id = m.class_id
             where m.user_id = uid and x.leaderboard);

  when 'hide_name' then
    update labs.class_members m set hide_name = coalesce((p ->> 'hide')::boolean, false)
     where m.user_id = uid and m.class_id = (p ->> 'class')::uuid;
    return jsonb_build_object('saved', true);

  -- ----------------------------------------------------------- teachers
  when 'class' then
    c := homework.own_class((p ->> 'class')::uuid);
    want := coalesce(p ->> 'course', qbank.class_course(c));
    return jsonb_build_object('id', c.id, 'name', c.name, 'course', want, 'topics', qbank.course_topics(want),
      'pupils', (select coalesce(jsonb_agg(jsonb_build_object('id', r.user_id, 'name', homework.name_of(r.user_id)) || r.body
                   order by homework.name_of(r.user_id)), '[]')
                   from qbank.learner_rows(array(select m.user_id from labs.class_members m where m.class_id = c.id), want, since) r),
      'board', qbank.board_json(c, want, coalesce(p ->> 'period', 'all'), null));

  when 'pupil' then
    c := homework.own_class((p ->> 'class')::uuid);
    if not exists (select 1 from labs.class_members m where m.class_id = c.id and m.user_id = (p ->> 'pupil')::uuid) then
      perform qbank.fail('That pupil is not in this class.');
    end if;
    want := coalesce(p ->> 'course', qbank.class_course(c));
    return jsonb_build_object('id', p ->> 'pupil', 'name', homework.name_of((p ->> 'pupil')::uuid), 'class', c.name)
      || qbank.learner_json((p ->> 'pupil')::uuid, want, since);

  when 'show_board' then
    c := homework.own_class((p ->> 'class')::uuid);
    update labs.classes set leaderboard = coalesce((p ->> 'show')::boolean, true) where id = c.id;
    return jsonb_build_object('saved', true);

  else perform qbank.fail('Unknown action.');
  end case;
  return null;
end $$;
revoke all on function public.examprep_results(text, jsonb) from public, anon;
grant execute on function public.examprep_results(text, jsonb) to authenticated;

-- Kept for two years, the length of a GCSE course.
create or replace function qbank.purge_results() returns void
language sql security definer set search_path = '' as $$
  delete from qbank.answers where at < now() - interval '2 years';
  delete from qbank.paper_results where at < now() - interval '2 years';
$$;
revoke all on all functions in schema qbank from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('examprep-results-retention', '55 3 * * *', 'select qbank.purge_results()');
  end if;
end $$;
