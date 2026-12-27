-- Teacher workflow: a timetable, delivery settings and attempts for work that
-- is set, lesson details, saved games, one list of assigned work, sources for
-- retrieval starters, class workspaces and reports with filters.
-- NOT APPLIED to production. Needs 20261230090000_teacher_workspace.
--
-- Adds tables and columns. No lesson, session, answer, mark, class or question
-- is removed or rewritten, and the site that is live now keeps working with it.
-- It can run twice.
--
-- A lesson or assessment is reusable. Setting or teaching it makes a session
-- with its own frozen copy of the questions and settings, so editing the
-- original later never changes work that pupils have been given.
--
-- As before, the two entry points move into the private schema and new public
-- functions of the same name answer the new actions first.

do $$ begin
  if to_regprocedure('lessons.lessons_v3(text, jsonb)') is null then
    alter function public.lessons(text, jsonb) rename to lessons_v3;
    alter function public.lessons_v3(text, jsonb) set schema lessons;
  end if;
  if to_regprocedure('lessons.live_v3(text, jsonb)') is null then
    alter function public.lesson_live(text, jsonb) rename to live_v3;
    alter function public.live_v3(text, jsonb) set schema lessons;
  end if;
end $$;

-- ------------------------------------------------------------------ tables

insert into lessons.block_types (type, label, grp, response, minutes, hint, position) values
  ('game', 'Game', 'Practise', 'none', 10, 'One of your saved games, played live with the class.', 33),
  ('resource', 'Resource or link', 'Present', 'none', 3, 'A file, web page or video for pupils to open.', 34)
on conflict (type) do nothing;

-- details: topics, subtopics, objectives, success criteria and whether the
-- teacher has marked it ready. delivery: how an assessment is usually set.
alter table lessons.lessons add column if not exists details jsonb not null default '{}';
alter table lessons.lessons add column if not exists delivery jsonb not null default '{}';
alter table lessons.lessons drop constraint if exists lessons_details_check;
alter table lessons.lessons add constraint lessons_details_check check (jsonb_typeof(details) = 'object' and octet_length(details::text) <= 20000);
alter table lessons.lessons drop constraint if exists lessons_delivery_check;
alter table lessons.lessons add constraint lessons_delivery_check check (jsonb_typeof(delivery) = 'object' and octet_length(delivery::text) <= 2000);
-- activity: flashcards or an interactive activity that stands on its own.
alter table lessons.lessons drop constraint if exists lessons_kind_check;
alter table lessons.lessons add constraint lessons_kind_check check (kind in ('lesson', 'starter', 'template', 'slide', 'assessment', 'activity'));

-- due_at is the deadline pupils see. work_until is when the work closes, which
-- is later when late work is accepted.
alter table lessons.sessions add column if not exists opens_at timestamptz;
alter table lessons.sessions add column if not exists due_at timestamptz;
alter table lessons.sessions add column if not exists delivery jsonb not null default '{}';
alter table lessons.sessions add column if not exists archived_at timestamptz;

-- A lesson on a date with a class. The lesson itself can be used many times.
create table if not exists lessons.timetable (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users (id) on delete cascade,
  class_id uuid not null references labs.classes (id) on delete cascade,
  lesson_id uuid references lessons.lessons (id) on delete set null,
  session_id uuid references lessons.sessions (id) on delete set null,
  title text not null check (char_length(title) between 1 and 160),
  on_date date not null,
  period text not null default '' check (char_length(period) <= 20),
  note text not null default '' check (char_length(note) <= 1000),
  status text not null default 'planned' check (status in ('planned', 'done')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists timetable_teacher_idx on lessons.timetable (teacher_id, on_date);
create index if not exists timetable_class_idx on lessons.timetable (class_id, on_date);

-- A pupil's attempts at work that is set. Earlier attempts are kept whole.
create table if not exists lessons.tries (
  session_id uuid not null references lessons.sessions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  n int not null default 1 check (n between 1 and 50),
  started_at timestamptz not null default now(),
  primary key (session_id, user_id)
);
create table if not exists lessons.past_tries (
  session_id uuid not null references lessons.sessions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  n int not null,
  answers jsonb not null,
  ended_at timestamptz not null default now(),
  primary key (session_id, user_id, n)
);

-- A game to host again and again. Hosting makes a separate live game.
create table if not exists lessons.games (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  questions jsonb not null check (jsonb_typeof(questions) = 'array' and jsonb_array_length(questions) between 1 and 60),
  settings jsonb not null default '{}' check (jsonb_typeof(settings) = 'object' and octet_length(settings::text) <= 2000),
  hosted_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists games_owner_idx on lessons.games (owner_id, updated_at desc);
-- A question played in a game is a frozen copy. bank_ref names where it came from.
alter table itcraft_live.questions add column if not exists bank_ref text;
create unique index if not exists questions_bank_ref_idx on itcraft_live.questions (author_id, bank_ref) where bank_ref is not null;
-- These copies stay out of the older ITCraft Live question list.
create or replace function itcraft_live.visible(q itcraft_live.questions, uid uuid) returns boolean
language sql stable set search_path = '' as $$
  select q.bank_ref is null and (q.author_id = uid or (q.author_id is null and (q.published or itcraft_live.is_admin())));
$$;

-- What a teacher opened lately, besides lessons.
create table if not exists lessons.recents (
  user_id uuid not null references auth.users (id) on delete cascade,
  path text not null check (path ~ '^/teacher/' and char_length(path) <= 300),
  kind text not null check (kind in ('game', 'resource', 'class')),
  title text not null check (char_length(title) between 1 and 160),
  at timestamptz not null default now(),
  primary key (user_id, path)
);

-- The same rows as lessons.scores, with the piece of work each mark came from.
create or replace view lessons.work_scores as
  select s.teacher_id, s.class_id, a.user_id, i.unit_id, i.spec_ref, i.family_id, i.source_id, i.role, a.attempt,
         coalesce(a.teacher_marks, a.auto_marks) as got, i.marks, coalesce(a.submitted_at, a.touched_at) as at, 'lesson'::text as src, s.id as session_id
    from lessons.answers a join lessons.items i on i.id = a.item_id join lessons.sessions s on s.id = a.session_id
   where a.status = 'submitted' and i.marks > 0 and i.kind in ('question', 'sql') and coalesce(a.teacher_marks, a.auto_marks) is not null
  union all
  select h.teacher_id, h.class_id, t.user_id, i.body ->> 'unit', i.body ->> 'spec', q.family_id, i.ref, 'main', 1,
         coalesce(r.teacher_marks, r.auto_marks), i.marks, coalesce(t.submitted_at, r.saved_at), 'homework', h.id
    from homework.responses r join homework.attempts t on t.id = r.attempt_id join homework.sets h on h.id = t.set_id
    join homework.items i on i.set_id = h.id and i.position = r.position and i.kind = 'question' and i.marks > 0
    left join qbank.questions q on q.id = i.ref
   where t.submitted_at is not null and coalesce(r.teacher_marks, r.auto_marks) is not null;

-- ----------------------------------------------------------------- helpers

create or replace function lessons.today() returns date language sql stable set search_path = '' as $$ select (now() at time zone 'Europe/London')::date $$;

-- Only what is known, and only in range.
create or replace function lessons.clean_delivery(d jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare j jsonb := case when jsonb_typeof(d) = 'object' then d else '{}' end; o jsonb := '{}'; n int;
begin
  n := (j ->> 'time_limit')::int;
  if n between 1 and 300 then o := o || jsonb_build_object('time_limit', n); end if;
  n := (j ->> 'attempts')::int;
  if n between 0 and 10 then o := o || jsonb_build_object('attempts', n); end if;  -- 0: no limit
  n := (j ->> 'late_days')::int;
  if n between 1 and 28 then o := o || jsonb_build_object('late_days', n); end if;
  if (j ->> 'shuffle_questions')::boolean then o := o || '{"shuffle_questions":true}'; end if;
  if (j ->> 'shuffle_answers')::boolean then o := o || '{"shuffle_answers":true}'; end if;
  if j ->> 'resubmit' = 'false' then o := o || '{"resubmit":false}'; end if;
  if j ->> 'feedback' in ('teacher', 'on_submit', 'at_end') then o := o || jsonb_build_object('feedback', j ->> 'feedback'); end if;
  if j ->> 'marking' = 'teacher' then o := o || '{"marking":"teacher"}'; end if;
  if j ->> 'mode' in ('live', 'set') then o := o || jsonb_build_object('mode', j ->> 'mode'); end if;
  return o;
end $$;

create or replace function lessons.clean_details(d jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'topics', (select jsonb_agg(t.id order by t.code) from qbank.topics t where t.id = any (qbank.texts(d -> 'topics'))),
    'subtopics', (select jsonb_agg(t.id order by t.code, t.id) from qbank.subtopics t where t.id = any (qbank.texts(d -> 'subtopics'))),
    'objectives', (select jsonb_agg(lessons.text(x, 300)) from unnest((qbank.texts(d -> 'objectives'))[1:12]) x),
    'criteria', (select jsonb_agg(lessons.text(x, 300)) from unnest((qbank.texts(d -> 'criteria'))[1:12]) x),
    'ready', case when jsonb_typeof(d -> 'ready') = 'boolean' then d -> 'ready' end));
$$;

-- Ready when the teacher says so. Until then, when activities fill at least
-- half of its time.
create or replace function lessons.is_ready(l lessons.lessons) returns boolean
language sql stable security definer set search_path = '' as $$
  select l.id is not null and coalesce((l.details ->> 'ready')::boolean,
    l.owner_id is null or (select coalesce(sum(b.minutes), 0) >= l.minutes / 2.0 and count(*) > 0 from lessons.blocks b where b.lesson_id = l.id and not coalesce((b.settings ->> 'hidden')::boolean, false)));
$$;

create or replace function lessons.lesson_json(l lessons.lessons) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', l.id, 'kind', l.kind, 'title', l.title, 'summary', l.summary, 'year_group', l.year_group,
    'course', l.course_id, 'unit', l.unit_id, 'specs', l.spec_refs, 'minutes', l.minutes, 'status', l.status,
    'version', l.version, 'library', l.owner_id is null, 'updated_at', l.updated_at, 'design', l.design, 'folder', l.folder,
    'assess', l.assess, 'from', l.copied_from, 'slug', l.slug, 'details', l.details, 'delivery', l.delivery,
    'shared', l.owner_id is not null and l.owner_id is distinct from auth.uid(),
    'blocks', (select count(*) from lessons.blocks b where b.lesson_id = l.id),
    'questions', (select coalesce(sum(jsonb_array_length(b.tasks)), 0) from lessons.blocks b where b.lesson_id = l.id),
    'ready', lessons.is_ready(l),
    'types', (select coalesce(jsonb_agg(distinct b.type), '[]') from lessons.blocks b where b.lesson_id = l.id),
    'planned', (select coalesce(sum(b.minutes), 0) from lessons.blocks b where b.lesson_id = l.id and not coalesce((b.settings ->> 'hidden')::boolean, false)));
$$;

create or replace function lessons.session_json(s lessons.sessions) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', s.id, 'kind', s.kind, 'title', s.title, 'code', s.code, 'status',
    case when s.status = 'active' and s.expires_at <= now() then 'ended' else s.status end,
    'class_id', s.class_id, 'class', (select c.name from labs.classes c where c.id = s.class_id), 'lesson_id', s.lesson_id,
    'minutes', s.minutes, 'started_at', s.started_at, 'ended_at', s.ended_at, 'work_until', s.work_until,
    'due_at', coalesce(s.due_at, case when s.mode = 'set' then s.work_until end), 'opens_at', s.opens_at, 'delivery', s.delivery, 'archived', s.archived_at is not null,
    'guests', s.guests, 'join_locked', s.join_locked, 'assess', s.assess);
$$;

-- Lessons on dates: from the timetable, and from half-term plans.
create or replace function lessons.scheduled(uid uuid, d1 date, d2 date, cid uuid default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x.j order by x.on_date, x.period, x.class), '[]') from (
    select t.on_date, t.period, c.name as class, jsonb_build_object('id', t.id, 'source', 'timetable', 'date', t.on_date, 'period', t.period, 'class_id', t.class_id, 'class', c.name,
        'lesson_id', l.id, 'title', coalesce(l.title, t.title), 'note', t.note, 'status', t.status, 'ready', lessons.is_ready(l), 'minutes', l.minutes, 'unit', l.unit_id, 'specs', l.spec_refs,
        'session', t.session_id, 'live', exists (select 1 from lessons.sessions s where s.id = t.session_id and s.status = 'active' and s.expires_at > now())) as j
      from lessons.timetable t join labs.classes c on c.id = t.class_id left join lessons.lessons l on l.id = t.lesson_id
     where t.teacher_id = uid and t.on_date between d1 and d2 and (cid is null or t.class_id = cid)
    union all
    select d.on_date, '', c.name, jsonb_build_object('id', d.id, 'source', 'plan', 'date', d.on_date, 'period', '', 'class_id', d.class_id, 'class', c.name,
        'lesson_id', l.id, 'title', d.title, 'note', d.note, 'status', d.status, 'ready', lessons.is_ready(l), 'minutes', l.minutes, 'unit', d.unit_id, 'specs', d.spec_refs, 'session', d.session_id,
        'live', exists (select 1 from lessons.sessions s where s.id = d.session_id and s.status = 'active' and s.expires_at > now()))
      from lessons.dated d join labs.classes c on c.id = d.class_id left join lessons.lessons l on l.id = d.lesson_id
     where d.teacher_id = uid and d.on_date between d1 and d2 and d.kind in ('lesson', 'assessment', 'revision') and (cid is null or d.class_id = cid)) x;
$$;

-- Handed in after the deadline that was set.
create or replace function lessons.late(s lessons.sessions) returns int
language sql stable security definer set search_path = '' as $$
  select case when s.due_at is null then 0 else (select count(distinct a.user_id) from lessons.answers a where a.session_id = s.id and a.status = 'submitted' and a.submitted_at > s.due_at) end::int;
$$;

-- As before, and more than one topic or subtopic can be asked for.
create or replace function lessons.pick(uid uuid, p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  cid uuid := (p ->> 'class_id')::uuid;
  want int := least(greatest(coalesce((p ->> 'count')::int, 5), 1), 20);
  mode text := coalesce(p ->> 'mode', 'topic');
  specs text[] := qbank.texts(p -> 'specs');
  topics text[] := qbank.texts(p -> 'topics');
  subs text[] := qbank.texts(p -> 'subtopics');
  kinds text[] := qbank.texts(p -> 'kinds');
  skip text[] := coalesce(qbank.texts(p -> 'exclude'), '{}');
  res jsonb;
  note text := '';
begin
  if cid is not null then perform lessons.own_class(cid); end if;
  with asked as (
    select x.source_id as id, max(s.started_at) as at from lessons.items x join lessons.sessions s on s.id = x.session_id
     where s.teacher_id = uid and s.class_id is not distinct from cid and x.source_id is not null group by 1
  ), history as (
    select c.unit_id, c.spec_ref, c.family_id, sum(c.got)::numeric / sum(c.marks) as rate, max(c.at) as last
      from lessons.scores c where c.teacher_id = uid and c.class_id is not distinct from cid and c.attempt = 1 and c.role = 'main' and c.spec_ref is not null
     group by 1, 2, 3
  ), flagged as (
    select z.unit_id, z.spec_ref, z.question_id, z.kind from lessons.queue z where z.teacher_id = uid and z.class_id is not distinct from cid and z.used_at is null
  ), pool as (
    select q, a.at as asked_at,
      case mode
        when 'misconceptions' then (select min(h.rate) from history h where h.rate < 0.7 and h.unit_id = q.unit_id
               and ((h.family_id is not null and h.family_id = q.family_id) or h.spec_ref = q.spec_ref))
        when 'mixed' then (select extract(epoch from max(h.last)) from history h where h.unit_id = q.unit_id and h.spec_ref = q.spec_ref)
      end as rank,
      exists (select 1 from history h where h.rate < 0.7 and h.family_id is not null and h.family_id = q.family_id) as same_family,
      exists (select 1 from flagged f where f.unit_id = q.unit_id and f.spec_ref = q.spec_ref
               and f.kind = case when mode = 'misconceptions' then 'reteach' else 'retrieval' end) as flag
      from qbank.questions q left join asked a on a.id = q.id
     where lessons.usable(q) and q.scenario_id is null and not q.id = any (skip)
       and (p ->> 'unit' is null or q.unit_id = p ->> 'unit')
       and (mode <> 'topic' or coalesce(cardinality(specs), 0) = 0 or q.spec_ref = any (specs))
       and (mode <> 'topic' or p ->> 'topic' is null or q.topic_id = p ->> 'topic')
       and (mode <> 'topic' or p ->> 'subtopic' is null or q.subtopic_id = p ->> 'subtopic')
       and (mode <> 'topic' or coalesce(cardinality(topics), 0) = 0 or q.topic_id = any (topics))
       and (mode <> 'topic' or coalesce(cardinality(subs), 0) = 0 or q.subtopic_id = any (subs))
       and (p ->> 'difficulty' is null or q.difficulty = (p ->> 'difficulty')::int)
       and (coalesce(cardinality(kinds), 0) = 0 or q.kind = any (kinds))
  ), eligible as (
    select * from pool where mode = 'topic' or flag or rank is not null
  ), spread as (
    -- One from each family or point before a second from any of them.
    select e.*, row_number() over (partition by coalesce((e.q).family_id, (e.q).unit_id || (e.q).spec_ref)
             order by e.asked_at nulls first, e.same_family desc, random()) as turn from eligible e
  ), chosen as (
    select s.* from spread s order by s.turn, s.flag desc, s.rank nulls last, s.asked_at nulls first, random() limit want
  )
  select coalesce(jsonb_agg(lessons.brief(c.q) || jsonb_build_object('asked_at', c.asked_at)), '[]') into res from chosen c;
  if jsonb_array_length(res) = 0 then
    note := case mode when 'misconceptions' then 'No wrong answers are recorded for this class yet. Run a Do Now or set homework first, or choose a topic.'
                      when 'mixed' then 'This class has no marked work yet, so there is nothing to revisit. Choose a topic instead.'
                      else 'No questions match. Remove a filter and try again.' end;
  elsif jsonb_array_length(res) < want then
    note := 'Only ' || jsonb_array_length(res) || ' matching question' || case when jsonb_array_length(res) = 1 then ' is' else 's are' end || ' in the bank.';
  end if;
  return jsonb_build_object('questions', res, 'note', note);
end $$;

-- What a session was about: its lesson's subtopics, or its questions' points.
create or replace function lessons.about(s lessons.sessions) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'unit', coalesce(l.unit_id, i.unit), 'specs', case when cardinality(coalesce(l.spec_refs, '{}')) > 0 then to_jsonb(l.spec_refs) else coalesce(i.specs, '[]') end,
    'topics', coalesce(l.details -> 'topics', '[]'), 'subtopics', coalesce(l.details -> 'subtopics', '[]'))
    from (select 1) one left join lessons.lessons l on l.id = s.lesson_id
    left join lateral (select min(x.unit_id) as unit, jsonb_agg(distinct x.spec_ref) filter (where x.spec_ref is not null) as specs from lessons.items x where x.session_id = s.id) i on true;
$$;

-- As the report before, for any dates, unit, topic or single assessment.
create or replace function lessons.report_for(uid uuid, cid uuid, d1 timestamptz, d2 timestamptz, u text, t text, sid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with marked as materialized (
    select c.* from lessons.work_scores c where c.teacher_id = uid and (cid is null or c.class_id = cid) and c.attempt = 1 and c.at >= d1 and c.at < d2
       and (u is null or c.unit_id = u) and (sid is null or c.session_id = sid)
       and (t is null or exists (select 1 from qbank.spec_refs r where r.unit_id = c.unit_id and r.code = c.spec_ref and r.topic_id = t))
  ), work as materialized (
    select s from lessons.sessions s where s.teacher_id = uid and (cid is null or s.class_id = cid) and s.started_at >= d1 and s.started_at < d2 and (sid is null or s.id = sid)
       and ((u is null and t is null) or exists (select 1 from lessons.items i left join qbank.spec_refs r on r.unit_id = i.unit_id and r.code = i.spec_ref
             where i.session_id = s.id and (u is null or i.unit_id = u) and (t is null or r.topic_id = t)))
     order by s.started_at desc limit 200
  )
  select jsonb_build_object(
    'topics', (select coalesce(jsonb_agg(x order by x.rate, x.answers desc), '[]') from (
        select m.unit_id as unit, r.topic_id as topic, o.title as topic_title, m.spec_ref as spec, r.title, round(sum(m.got)::numeric / sum(m.marks), 3) as rate,
               count(*) as answers, count(distinct m.user_id) as pupils,
               round((sum(m.got) filter (where m.at > now() - interval '30 days'))::numeric / nullif(sum(m.marks) filter (where m.at > now() - interval '30 days'), 0), 3) as recent
          from marked m join qbank.spec_refs r on r.unit_id = m.unit_id and r.code = m.spec_ref join qbank.topics o on o.id = r.topic_id group by 1, 2, 3, 4, 5) x),
    'subtopics', (select coalesce(jsonb_agg(x order by x.rate, x.answers desc), '[]') from (
        select m.unit_id as unit, b.topic_id as topic, b.id as subtopic, b.title, min(m.spec_ref) as spec, round(sum(m.got)::numeric / sum(m.marks), 3) as rate, count(*) as answers, count(distinct m.user_id) as pupils
          from marked m join qbank.questions q on q.id = m.source_id join qbank.subtopics b on b.id = q.subtopic_id group by m.unit_id, b.id) x),
    'weeks', (select coalesce(jsonb_agg(x order by x.week), '[]') from (
        select date_trunc('week', m.at)::date as week, round(sum(m.got)::numeric / sum(m.marks), 3) as rate, count(*) as answers, count(distinct m.user_id) as pupils from marked m group by 1) x),
    'questions', (select coalesce(jsonb_agg(to_jsonb(x) || jsonb_build_object(
          'prompt', coalesce((select left(q.prompt, 400) from qbank.questions q where q.id = x.source), (select left(y.q ->> 'prompt', 400) from lessons.my_questions y where 'mine:' || y.id = x.source)),
          'kind', coalesce((select y.label from qbank.questions q join qbank.question_types y on y.kind = q.kind where q.id = x.source), 'My question'),
          'mine', x.source like 'mine:%') order by x.rate, x.answers desc), '[]') from (
        select m.source_id as source, m.unit_id as unit, m.spec_ref as spec, round(sum(m.got)::numeric / sum(m.marks), 3) as rate, count(*) as answers,
               round(avg((m.got = m.marks)::int), 3) as full_marks
          from marked m where m.source_id is not null group by 1, 2, 3 order by 4, 5 desc limit 200) x),
    -- Only where at least four answers on the idea were marked and most lost marks.
    'misconceptions', (select coalesce(jsonb_agg(x order by x.rate), '[]') from (
        select f.id, f.title, f.misconception as text, f.unit_id as unit, f.spec_ref as spec, round(sum(m.got)::numeric / sum(m.marks), 3) as rate, count(*) as answers,
               count(distinct m.user_id) filter (where m.got < m.marks) as pupils
          from marked m join qbank.families f on f.id = m.family_id where coalesce(f.misconception, '') <> '' group by f.id
        having count(*) >= 4 and sum(m.got)::numeric / sum(m.marks) < 0.6 limit 40) x),
    'work', (select coalesce(jsonb_agg(lessons.session_json(w.s) || jsonb_build_object('mode', (w.s).mode, 'late', lessons.late(w.s)) || lessons.progress(w.s) order by (w.s).started_at desc), '[]') from work w),
    'marking', (select coalesce(jsonb_agg(x order by x.at), '[]') from (
        select z.id as session, z.title, (select c.name from labs.classes c where c.id = z.class_id) as class, i.id as item, left(coalesce(i.body ->> 'prompt', i.body ->> 'title', ''), 160) as task,
               count(*) as waiting, min(a.submitted_at) as at
          from lessons.answers a join lessons.items i on i.id = a.item_id join lessons.sessions z on z.id = a.session_id
         where z.teacher_id = uid and (cid is null or z.class_id = cid) and (sid is null or z.id = sid) and a.status = 'submitted' and a.auto_marks is null and a.teacher_marks is null and i.marks > 0
         group by z.id, i.id limit 100) x),
    'pupils', (select coalesce(jsonb_agg(x order by x.rate nulls last, x.name), '[]') from (
        select v.user_id as id, homework.name_of(v.user_id) as name, c.id as class_id, c.name as class, r.rate, coalesce(r.n, 0) as answers, coalesce(r.n >= 4 and r.rate < 0.5, false) as support,
               r.weakest, (select count(*) from lessons.participants p join work w on (w.s).id = p.session_id where p.user_id = v.user_id and not p.removed and (w.s).class_id = c.id) as set,
               (select count(distinct a.session_id) from lessons.answers a join work w on (w.s).id = a.session_id where a.user_id = v.user_id and a.status = 'submitted' and (w.s).class_id = c.id) as handed_in
          from labs.class_members v join labs.classes c on c.id = v.class_id and c.teacher_id = uid and (cid is null or c.id = cid)
          left join lateral (select round(sum(m.got)::numeric / sum(m.marks), 3) as rate, count(*) as n,
                (select jsonb_build_object('unit', k.unit_id, 'spec', k.spec_ref, 'title', y.title) from marked k join qbank.spec_refs y on y.unit_id = k.unit_id and y.code = k.spec_ref
                  where k.user_id = v.user_id and k.class_id = c.id group by k.unit_id, k.spec_ref, y.title having sum(k.got)::numeric / sum(k.marks) < 0.6
                  order by sum(k.got)::numeric / sum(k.marks), count(*) desc limit 1) as weakest
               from marked m where m.user_id = v.user_id and m.class_id = c.id) r on true) x));
$$;

create or replace function lessons.game_json(g lessons.games) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', g.id, 'title', g.title, 'questions', g.questions, 'settings', g.settings, 'hosted_at', g.hosted_at, 'updated_at', g.updated_at);
$$;

-- One saved question as a frozen question of a live game.
create or replace function lessons.game_question(uid uuid, t jsonb) returns itcraft_live.questions
language plpgsql security definer set search_path = '' as $$
declare i lessons.items := lessons.freeze_task(t); b jsonb; o jsonb; q itcraft_live.questions; tid text; mark text; words text;
begin
  b := i.body;
  o := b #> '{content,options}';
  if i.id is null or b ->> 'kind' <> 'choice' or jsonb_array_length(o) not between 2 and 4 or (b #>> '{answer,answer}')::int >= jsonb_array_length(o) then return null; end if;
  words := btrim(concat_ws(E'\n', (select string_agg(x #>> '{}', E'\n') from jsonb_array_elements(case when jsonb_typeof(b #> '{context,paragraphs}') = 'array' then b #> '{context,paragraphs}' else '[]' end) x), b ->> 'prompt'));
  if char_length(words) not between 5 and 600 then return null; end if;
  mark := (t ->> 'question') || ':' || md5(words || o::text || coalesce(b #>> '{answer,answer}', '') || coalesce(b #>> '{answer,why}', ''));
  select * into q from itcraft_live.questions x where x.author_id = uid and x.bank_ref = mark;
  if q.id is not null then return q; end if;
  select x.id into tid from itcraft_live.topics x where x.code = i.spec_ref and x.qualification_id = case when i.unit_id like 'j277%' then 'ocr-j277' when i.unit_id = 'j836-r050' then 'ocr-j836' else 'ks3' end limit 1;
  tid := coalesce(tid, case i.unit_id when 'j277-p1' then 'j277-c1' when 'j277-p2' then 'j277-c2' when 'j836-r050' then 'j836-r050' else 'ks3-comp' end);
  insert into itcraft_live.questions (qualification_id, spec_version, topic_id, kind, difficulty, text, code, options, correct, explanation, author_id, source, review_status, published, bank_ref)
  select x.qualification_id, y.spec_version, x.id, case when lower(o ->> 0) = 'true' and lower(o ->> 1) = 'false' and jsonb_array_length(o) = 2 then 'true_false' else 'multiple_choice' end,
         case coalesce((b ->> 'difficulty')::int, 2) when 1 then 'foundation' when 3 then 'higher' else 'intermediate' end,
         words, left(coalesce(b #>> '{content,code}', ''), 1200), o, (b #>> '{answer,answer}')::int, left(coalesce(b #>> '{answer,why}', ''), 800), uid, 'import', 'reviewed', true, mark
    from itcraft_live.topics x join itcraft_live.qualifications y on y.id = x.qualification_id where x.id = tid
  returning * into q;
  return q;
end $$;

-- ------------------------------------------------------- lessons, version 4

create or replace function public.lessons(action text, payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  p jsonb := coalesce(payload, '{}');
  uid uuid := lessons.teacher();
  l lessons.lessons;
  s lessons.sessions;
  e lessons.timetable;
  g lessons.games;
  q itcraft_live.questions;
  c labs.classes;
  cid uuid := (p ->> 'class_id')::uuid;
  out jsonb;
  t jsonb;
  n int;
  pin text;
  gid uuid;
begin
  case action
  when 'save' then
    out := lessons.lessons_v3(action, p);
    if (p ? 'details' or p ? 'delivery') and out ? 'id' then
      update lessons.lessons z set details = case when p ? 'details' then lessons.clean_details(p -> 'details') else z.details end,
             delivery = case when p ? 'delivery' then lessons.clean_delivery(p -> 'delivery') else z.delivery end
       where z.id = (out ->> 'id')::uuid and z.owner_id = uid returning * into l;
      out := out || jsonb_build_object('details', l.details, 'delivery', l.delivery);
    end if;
    return out;

  when 'duplicate' then
    out := lessons.lessons_v3(action, p);
    update lessons.lessons z set details = y.details, delivery = y.delivery from lessons.lessons y
     where z.id = (out ->> 'id')::uuid and y.id = (p ->> 'id')::uuid returning z.* into l;
    return out || jsonb_build_object('details', l.details, 'delivery', l.delivery);

  -- -------------------------------------------------------------- timetable
  when 'schedule' then
    if (p ->> 'to')::date - (p ->> 'from')::date not between 0 and 400 then perform lessons.fail('Choose a shorter range of dates.'); end if;
    if cid is not null then perform lessons.own_class(cid); end if;
    return lessons.scheduled(uid, (p ->> 'from')::date, (p ->> 'to')::date, cid);
  -- One lesson for one or more classes, or a change to one entry.
  when 'schedule_save' then
    if (p ->> 'date')::date is null then perform lessons.fail('Choose a date.'); end if;
    if abs((p ->> 'date')::date - lessons.today()) > 730 then perform lessons.fail('Choose a date within two years.'); end if;
    if p ->> 'lesson_id' is not null then l := lessons.readable((p ->> 'lesson_id')::uuid); end if;
    if p ->> 'id' is not null then
      if cid is not null then perform lessons.own_class(cid); end if;
      update lessons.timetable z set on_date = (p ->> 'date')::date, period = case when p ? 'period' then lessons.text(p ->> 'period', 20) else z.period end,
             class_id = coalesce(cid, z.class_id), lesson_id = case when p ? 'lesson_id' then l.id else z.lesson_id end,
             title = coalesce(l.title, nullif(lessons.text(p ->> 'title', 160), ''), z.title), note = case when p ? 'note' then lessons.text(p ->> 'note', 1000) else z.note end, updated_at = now()
       where z.id = (p ->> 'id')::uuid and z.teacher_id = uid returning * into e;
      if e.id is null then perform lessons.fail('That lesson is not in your timetable.'); end if;
      return jsonb_build_object('ids', jsonb_build_array(e.id));
    end if;
    if coalesce(cardinality(qbank.texts(p -> 'classes')), 0) not between 1 and 20 then perform lessons.fail('Choose a class.'); end if;
    if l.id is null and lessons.text(p ->> 'title', 160) = '' then perform lessons.fail('Choose a lesson.'); end if;
    if (select count(*) from lessons.timetable z where z.teacher_id = uid and z.on_date >= lessons.today()) >= 2000 then perform lessons.fail('Your timetable is full.'); end if;
    out := '[]';
    for c in select (lessons.own_class(x::uuid)).* from unnest(qbank.texts(p -> 'classes')) x loop
      insert into lessons.timetable (teacher_id, class_id, lesson_id, title, on_date, period, note)
      values (uid, c.id, l.id, coalesce(l.title, lessons.text(p ->> 'title', 160)), (p ->> 'date')::date, lessons.text(p ->> 'period', 20), lessons.text(p ->> 'note', 1000)) returning * into e;
      out := out || to_jsonb(e.id);
    end loop;
    return jsonb_build_object('ids', out);
  -- Takes it off the timetable. The lesson and any results stay.
  when 'schedule_remove' then
    delete from lessons.timetable z where z.id = (p ->> 'id')::uuid and z.teacher_id = uid;
    return jsonb_build_object('ok', true);
  when 'schedule_done' then
    update lessons.timetable z set status = case when coalesce((p ->> 'on')::boolean, true) then 'done' else 'planned' end, updated_at = now() where z.id = (p ->> 'id')::uuid and z.teacher_id = uid returning * into e;
    if e.id is null then perform lessons.fail('That lesson is not in your timetable.'); end if;
    return jsonb_build_object('ok', true);

  -- ---------------------------------------------------------- assigned work
  when 'assigned' then
    if cid is not null then perform lessons.own_class(cid); end if;
    return (select coalesce(jsonb_agg(z.j order by z.at desc), '[]') from (
        select * from (
          select x.started_at as at, lessons.session_json(x) || lessons.progress(x) || jsonb_build_object('source', 'lesson', 'mode', x.mode, 'late', lessons.late(x),
              'topics', (select coalesce(jsonb_agg(distinct r.topic_id), '[]') from lessons.items i join qbank.spec_refs r on r.unit_id = i.unit_id and r.code = i.spec_ref where i.session_id = x.id),
              'units', (select coalesce(jsonb_agg(distinct i.unit_id) filter (where i.unit_id is not null), '[]') from lessons.items i where i.session_id = x.id),
              'exists', exists (select 1 from lessons.lessons y where y.id = x.lesson_id and y.archived_at is null)) as j
            from lessons.sessions x where x.teacher_id = uid and (x.mode = 'set' or x.kind in ('assessment', 'do_now')) and (cid is null or x.class_id = cid)
             and (x.archived_at is not null) = coalesce((p ->> 'archived')::boolean, false)
          union all
          select h.created_at, jsonb_build_object('id', h.id, 'source', 'homework', 'title', h.title, 'class_id', h.class_id, 'class', (select k.name from labs.classes k where k.id = h.class_id),
              'assess', 'homework', 'mode', 'set', 'started_at', h.created_at, 'due_at', h.expires_at, 'work_until', h.expires_at, 'status', 'ended', 'late', 0, 'archived', false, 'exists', true,
              'expected', (select count(*) from labs.class_members k where k.class_id = h.class_id), 'started', (select count(*) from homework.attempts a where a.set_id = h.id),
              'finished', (select count(*) from homework.attempts a where a.set_id = h.id and a.submitted_at is not null),
              'to_mark', (select count(*) from homework.responses r join homework.attempts a on a.id = r.attempt_id join homework.items i on i.set_id = h.id and i.position = r.position
                            where a.set_id = h.id and a.submitted_at is not null and i.marks > 0 and r.auto_marks is null and r.teacher_marks is null),
              'rate', (select round(sum(k.got)::numeric / nullif(sum(k.marks), 0), 3) from lessons.work_scores k where k.session_id = h.id),
              'topics', (select coalesce(jsonb_agg(distinct r.topic_id), '[]') from homework.items i join qbank.spec_refs r on r.unit_id = i.body ->> 'unit' and r.code = i.body ->> 'spec' where i.set_id = h.id),
              'units', (select coalesce(jsonb_agg(distinct i.body ->> 'unit') filter (where i.body ? 'unit'), '[]') from homework.items i where i.set_id = h.id))
            from homework.sets h where h.teacher_id = uid and not coalesce((p ->> 'archived')::boolean, false) and (cid is null or h.class_id = cid)) y
         order by y.at desc limit 400) z);
  -- Dates and settings of work already set. The questions stay as they were.
  when 'reset_dates' then
    s := lessons.session((p ->> 'id')::uuid);
    if s.mode <> 'set' then perform lessons.fail('Only work with a due date can be changed.'); end if;
    if (p ->> 'due')::timestamptz is null or (p ->> 'due')::timestamptz not between s.started_at and now() + interval '120 days' then perform lessons.fail('Choose a due date in the next 120 days.'); end if;
    t := lessons.clean_delivery(s.delivery || coalesce(p -> 'delivery', '{}'));
    if (p -> 'delivery') ? 'late_days' and coalesce((p #>> '{delivery,late_days}')::int, 0) = 0 then t := t - 'late_days'; end if;
    update lessons.sessions z set title = coalesce(nullif(lessons.text(p ->> 'title', 120), ''), z.title), due_at = (p ->> 'due')::timestamptz, opens_at = (p ->> 'opens')::timestamptz, delivery = t,
           work_until = (p ->> 'due')::timestamptz + make_interval(days => coalesce((t ->> 'late_days')::int, 0)) where z.id = s.id returning * into s;
    if t ? 'feedback' then update lessons.session_blocks z set settings = z.settings || jsonb_build_object('answers', t ->> 'feedback') where z.session_id = s.id; end if;
    perform lessons.bump(s);
    return lessons.session_json(s);
  when 'archive_work' then
    s := lessons.session((p ->> 'id')::uuid);
    if s.status = 'active' and s.expires_at > now() then perform lessons.fail('End this session before archiving it.'); end if;
    update lessons.sessions z set archived_at = case when coalesce((p ->> 'on')::boolean, true) then now() end where z.id = s.id;
    return jsonb_build_object('ok', true);

  -- Every pupil and every task of one piece of work, for a marksheet.
  when 'results' then
    s := lessons.session((p ->> 'session')::uuid);
    return lessons.session_json(s) || lessons.progress(s) || jsonb_build_object('mode', s.mode, 'late', lessons.late(s), 'about', lessons.about(s),
      'tasks', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'activity', b.title, 'task', left(coalesce(nullif(i.body ->> 'prompt', ''), i.body ->> 'title', ''), 400), 'marks', i.marks, 'unit', i.unit_id, 'spec', i.spec_ref,
                     'topic', (select r.title from qbank.spec_refs r where r.unit_id = i.unit_id and r.code = i.spec_ref)) order by b.position, i.position), '[]')
                  from lessons.items i join lessons.session_blocks b on b.id = i.block_id where i.session_id = s.id and i.role = 'main' and b.type <> 'poll'),
      'people', (select coalesce(jsonb_agg(jsonb_build_object('id', g.user_id, 'name', coalesce(case when not g.guest then homework.name_of(g.user_id) end, g.display_name), 'tries', coalesce((select x.n from lessons.tries x where x.session_id = s.id and x.user_id = g.user_id), 1),
                     'at', a.at, 'late', s.due_at is not null and a.at > s.due_at, 'done', coalesce(a.done, 0), 'marks', coalesce(a.marks, '{}')) order by coalesce(case when not g.guest then homework.name_of(g.user_id) end, g.display_name)), '[]')
                   from lessons.participants g left join lateral (
                     select max(y.submitted_at) as at, count(*) as done, jsonb_object_agg(y.item_id, coalesce(y.teacher_marks, y.auto_marks)) as marks from lessons.answers y join lessons.items i on i.id = y.item_id
                      where y.session_id = s.id and y.user_id = g.user_id and y.status = 'submitted' and y.attempt = 1 and i.role = 'main') a on true
                  where g.session_id = s.id and not g.removed));

  -- ------------------------------------------------------ retrieval sources
  when 'sources' then
    if cid is not null then perform lessons.own_class(cid); end if;
    return jsonb_build_object(
      -- Taught to this class, newest first.
      'taught', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'title', x.title, 'at', x.started_at) || lessons.about(x) order by x.started_at desc), '[]')
          from (select * from lessons.sessions z where z.teacher_id = uid and cid is not null and z.class_id = cid and z.kind = 'lesson' and z.mode = 'live' order by z.started_at desc limit 40) x),
      -- Prepared but perhaps not taught yet.
      'lessons', (select coalesce(jsonb_agg(jsonb_build_object('id', y.id, 'title', y.title, 'at', y.updated_at, 'unit', y.unit_id, 'specs', y.spec_refs, 'topics', coalesce(y.details -> 'topics', '[]'), 'subtopics', coalesce(y.details -> 'subtopics', '[]')) order by y.updated_at desc), '[]')
          from (select * from lessons.lessons z where z.owner_id = uid and z.kind = 'lesson' and z.archived_at is null and (cardinality(z.spec_refs) > 0 or z.details ? 'subtopics') and z.id::text is distinct from p ->> 'lesson' order by z.updated_at desc limit 40) y),
      -- Past assessments with the points that lost most marks.
      'assessments', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'title', x.title, 'at', x.started_at, 'rate', w.rate, 'weak', w.weak) || lessons.about(x) order by x.started_at desc), '[]')
          from (select * from lessons.sessions z where z.teacher_id = uid and cid is not null and z.class_id = cid and z.kind in ('assessment', 'do_now') order by z.started_at desc limit 40) x
          join lateral (select round(sum(k.got)::numeric / sum(k.marks), 3) as rate,
               (select coalesce(jsonb_agg(jsonb_build_object('unit', v.unit_id, 'spec', v.spec_ref, 'title', r.title, 'rate', v.rate) order by v.rate), '[]')
                  from (select m.unit_id, m.spec_ref, round(sum(m.got)::numeric / sum(m.marks), 3) as rate from lessons.work_scores m where m.session_id = x.id and m.attempt = 1 and m.spec_ref is not null group by 1, 2 having sum(m.got)::numeric / sum(m.marks) < 0.7) v
                  join qbank.spec_refs r on r.unit_id = v.unit_id and r.code = v.spec_ref) as weak
               from lessons.work_scores k where k.session_id = x.id and k.attempt = 1) w on w.rate is not null));

  -- ------------------------------------------------------------------ games
  when 'games' then
    return (select coalesce(jsonb_agg(lessons.game_json(z) order by z.updated_at desc), '[]') from lessons.games z where z.owner_id = uid and (z.archived_at is not null) = coalesce((p ->> 'archived')::boolean, false));
  when 'game_save' then
    if lessons.text(p ->> 'title', 80) = '' then perform lessons.fail('Give the game a name.'); end if;
    if jsonb_typeof(p -> 'questions') is distinct from 'array' or jsonb_array_length(p -> 'questions') not between 1 and 60 then perform lessons.fail('Choose between 1 and 60 questions.'); end if;
    for t in select * from jsonb_array_elements(p -> 'questions') loop
      if t ->> 'kind' not in ('bank', 'mine') or (lessons.game_question(uid, t)).id is null then
        perform lessons.fail('A game uses questions with two to four choices. Take the others out.');
      end if;
    end loop;
    t := jsonb_build_object('time_limit', case when (p #>> '{settings,time_limit}')::int in (15, 20, 30, 45, 60) then (p #>> '{settings,time_limit}')::int end,
      'randomise_questions', coalesce((p #>> '{settings,randomise_questions}')::boolean, true), 'randomise_answers', coalesce((p #>> '{settings,randomise_answers}')::boolean, true),
      'show_explanations', coalesce((p #>> '{settings,show_explanations}')::boolean, true), 'leaderboard', coalesce((p #>> '{settings,leaderboard}')::boolean, true),
      'scoring', case when p #>> '{settings,scoring}' = 'speed' then 'speed' else 'accuracy' end);
    if p ->> 'id' is null then
      insert into lessons.games (owner_id, title, questions, settings) values (uid, lessons.text(p ->> 'title', 80), p -> 'questions', t) returning * into g;
    else
      update lessons.games z set title = lessons.text(p ->> 'title', 80), questions = p -> 'questions', settings = t, updated_at = now() where z.id = (p ->> 'id')::uuid and z.owner_id = uid returning * into g;
      if g.id is null then perform lessons.fail('Game not found.'); end if;
    end if;
    return lessons.game_json(g);
  when 'game_archive' then
    update lessons.games z set archived_at = case when coalesce((p ->> 'on')::boolean, true) then now() end where z.id = (p ->> 'id')::uuid and z.owner_id = uid returning * into g;
    if g.id is null then perform lessons.fail('Game not found.'); end if;
    return jsonb_build_object('ok', true);
  -- Makes a live game from a saved one. With a session, the class is given its PIN.
  when 'game_host' then
    select * into g from lessons.games z where z.id = (p ->> 'id')::uuid and z.owner_id = uid;
    if g.id is null then perform lessons.fail('Game not found.'); end if;
    if p ->> 'session' is not null then s := lessons.session((p ->> 'session')::uuid); end if;
    if (select count(*) from itcraft_live.games z where z.host_id = uid and z.state <> 'completed' and z.expires_at > now()) >= 5 then perform lessons.fail('End one of your active games before starting another.'); end if;
    pin := itcraft_live.random_pin();
    insert into itcraft_live.games (host_id, title, pin, settings) values (uid, g.title, pin, g.settings || jsonb_build_object('count', jsonb_array_length(g.questions), 'allow_repeat', false,
        'scoring', case when g.settings ->> 'time_limit' is null then 'accuracy' else g.settings ->> 'scoring' end)) returning id into gid;
    n := 0;
    for t in select x from jsonb_array_elements(g.questions) with ordinality o(x, k) order by case when (g.settings ->> 'randomise_questions')::boolean then random() else k end loop
      q := lessons.game_question(uid, t);
      if q.id is null then continue; end if;  -- no longer in the bank
      insert into itcraft_live.game_questions (game_id, position, question_id, question_version, option_order)
      select gid, n, q.id, q.version, (select array_agg(o order by case when (g.settings ->> 'randomise_answers')::boolean and q.kind = 'multiple_choice' then random() else o end) from generate_series(0, jsonb_array_length(q.options) - 1) o);
      n := n + 1;
    end loop;
    if n = 0 then perform lessons.fail('None of these questions are in the bank any more. Choose new ones.'); end if;
    update itcraft_live.games z set settings = z.settings || jsonb_build_object('count', n) where z.id = gid;
    update lessons.games z set hosted_at = now() where z.id = g.id;
    if s.id is not null then
      update lessons.session_blocks z set content = z.content || jsonb_build_object('game', coalesce(z.content -> 'game', '{}') || jsonb_build_object('pin', pin, 'live', gid)) where z.session_id = s.id and z.id = (p ->> 'block')::uuid and z.type = 'game';
      perform lessons.bump(s);
    end if;
    return jsonb_build_object('id', gid, 'pin', pin);

  -- ------------------------------------------------- dashboard and classes
  when 'seen' then
    if p ->> 'kind' in ('game', 'resource', 'class') and p ->> 'path' ~ '^/teacher/' and lessons.text(p ->> 'title', 160) <> '' then
      insert into lessons.recents (user_id, path, kind, title) values (uid, left(p ->> 'path', 300), p ->> 'kind', lessons.text(p ->> 'title', 160))
      on conflict (user_id, path) do update set title = excluded.title, at = now();
      delete from lessons.recents z where z.user_id = uid and z.path not in (select y.path from lessons.recents y where y.user_id = uid order by y.at desc limit 40);
    end if;
    return jsonb_build_object('ok', true);

  when 'desk' then
    return lessons.lessons_v3(action, p) || jsonb_build_object(
      'schedule', lessons.scheduled(uid, date_trunc('week', lessons.today())::date, date_trunc('week', lessons.today())::date + 13),
      'missing', (select coalesce(jsonb_agg(z order by z.due desc), '[]') from (
          select x.id, x.title, c.name as class, x.assess, x.due as due, (x.p ->> 'expected')::int - (x.p ->> 'finished')::int as missing, (x.p ->> 'expected')::int as expected
            from (select y.*, coalesce(y.due_at, y.work_until) as due, lessons.progress(y) as p from lessons.sessions y where y.teacher_id = uid and y.mode = 'set' and y.archived_at is null
                   and coalesce(y.due_at, y.work_until) between now() - interval '14 days' and now()) x left join labs.classes c on c.id = x.class_id
           where (x.p ->> 'tasks')::int > 0 and (x.p ->> 'expected')::int > (x.p ->> 'finished')::int limit 10) z),
      'reteach', (select coalesce(jsonb_agg(z order by z.rate), '[]') from (
          select k.unit_id as unit, k.spec_ref as spec, r.title, c.id as class_id, c.name as class, round(sum(k.got)::numeric / sum(k.marks), 3) as rate, count(*) as answers
            from lessons.scores k join qbank.spec_refs r on r.unit_id = k.unit_id and r.code = k.spec_ref join labs.classes c on c.id = k.class_id
           where k.teacher_id = uid and k.attempt = 1 and k.at > now() - interval '30 days' group by 1, 2, 3, 4, 5 having count(*) >= 4 and sum(k.got)::numeric / sum(k.marks) < 0.6 order by 6 limit 6) z),
      'sets', (select coalesce(jsonb_agg(x || jsonb_build_object('due', coalesce(x ->> 'due_at', x ->> 'due')) order by coalesce(x ->> 'due_at', x ->> 'due')), '[]') from jsonb_array_elements(lessons.lessons_v3(action, p) -> 'sets') x),
      'recents', (select coalesce(jsonb_agg(z order by z.at desc), '[]') from (
          select * from (
            select '/teacher/lessons/edit/' || y.id as path, case when y.kind = 'assessment' then 'assessment' when y.kind = 'activity' then 'resource' else 'lesson' end as kind, y.title, k.opened_at as at
              from lessons.marks k join lessons.lessons y on y.id = k.lesson_id
             where k.user_id = uid and k.opened_at is not null and y.archived_at is null and (y.owner_id = uid or (y.owner_id is null and y.status = 'published'))
            union all select x.path, x.kind, x.title, x.at from lessons.recents x where x.user_id = uid) u order by u.at desc limit 8) z));

  when 'class_home' then
    c := lessons.own_class((p ->> 'id')::uuid);
    if c.id is null then perform lessons.fail('Class not found.'); end if;
    return jsonb_build_object('id', c.id, 'name', c.name, 'qualification', c.qualification_id,
      'lessons', (select coalesce(jsonb_agg(lessons.session_json(x) || jsonb_build_object('mode', x.mode, 'about', lessons.about(x), 'people', (select count(*) from lessons.participants y where y.session_id = x.id and not y.removed)) order by x.started_at desc), '[]')
          from (select * from lessons.sessions z where z.teacher_id = uid and z.class_id = c.id and z.kind = 'lesson' and z.mode = 'live' order by z.started_at desc limit 60) x),
      'schedule', lessons.scheduled(uid, lessons.today(), lessons.today() + 90, c.id));

  when 'report' then
    if cid is not null then perform lessons.own_class(cid); end if;
    if not (p ? 'from' or p ? 'unit' or p ? 'topic' or p ? 'session') and p ? 'days' then
      return lessons.report_for(uid, cid, now() - make_interval(days => least(greatest((p ->> 'days')::int, 1), 400)), 'infinity', null, null, null);
    end if;
    return lessons.report_for(uid, cid, coalesce((p ->> 'from')::date::timestamp at time zone 'Europe/London', now() - make_interval(days => least(greatest(coalesce((p ->> 'days')::int, 90), 1), 1200))),
      coalesce(((p ->> 'to')::date + 1)::timestamp at time zone 'Europe/London', 'infinity'), nullif(p ->> 'unit', ''), nullif(p ->> 'topic', ''), nullif(p ->> 'session', '')::uuid);
  else
    return lessons.lessons_v3(action, p);
  end case;
end $$;

-- ------------------------------------------------------ live, version 4

-- What a pupil may know about how their work is set, and where they are in it.
create or replace function lessons.my_try(s lessons.sessions, uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('n', coalesce(t.n, 1), 'of', coalesce((s.delivery ->> 'attempts')::int, 1), 'started', t.started_at is not null,
      'limit', (s.delivery ->> 'time_limit')::int, 'ends', case when s.delivery ? 'time_limit' and t.started_at is not null then least(t.started_at + make_interval(mins => (s.delivery ->> 'time_limit')::int), s.work_until) end,
      'over', coalesce(s.delivery ? 'time_limit' and now() > t.started_at + make_interval(mins => (s.delivery ->> 'time_limit')::int), false),
      'open', coalesce(s.opens_at <= now(), true), 'opens', s.opens_at, 'due', coalesce(s.due_at, s.work_until), 'closes', s.work_until,
      'shuffle_answers', s.delivery ? 'shuffle_answers', 'resubmit', coalesce((s.delivery ->> 'resubmit')::boolean, true))
    from (select 1) one left join lessons.tries t on t.session_id = s.id and t.user_id = uid;
$$;

create or replace function public.lesson_live(action text, payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  p jsonb := coalesce(payload, '{}');
  uid uuid := auth.uid();
  s lessons.sessions;
  b lessons.session_blocks;
  l lessons.lessons;
  i lessons.items;
  out jsonb;
  d jsonb;
  t jsonb;
  x jsonb;
  mark text;
  given text[];
  due timestamptz;
begin
  if uid is null then perform lessons.fail('Sign in first.'); end if;
  case action
  when 'start' then
    out := lessons.live_v3(action, p);
    if out ? 'code' then
      update lessons.sessions z set delivery = y.delivery from lessons.lessons y where z.id = (out ->> 'id')::uuid and y.id = z.lesson_id returning z.* into s;
      if p ->> 'timetable' is not null then
        update lessons.timetable z set session_id = s.id, updated_at = now() where z.id = (p ->> 'timetable')::uuid and z.teacher_id = uid and z.status = 'planned';
      end if;
      if s.delivery ? 'shuffle_questions' then update lessons.session_blocks z set settings = z.settings || '{"order":"shuffle"}' where z.session_id = s.id; end if;
    end if;
    return out;

  when 'end' then
    out := lessons.live_v3(action, p);
    update lessons.timetable z set status = 'done', updated_at = now() where z.session_id = (p ->> 'id')::uuid and z.teacher_id = uid;
    return out;

  -- One lesson or assessment, for one or more classes, each with its own dates.
  when 'assign' then
    if jsonb_typeof(p -> 'classes') = 'array' then
      if jsonb_array_length(p -> 'classes') not between 1 and 20 then perform lessons.fail('Choose at least one class.'); end if;
      out := '[]';
      for x in select * from jsonb_array_elements(p -> 'classes') loop
        out := out || jsonb_build_array(public.lesson_live('assign', (p - 'classes') || x) ->> 'id');
      end loop;
      return jsonb_build_object('id', out ->> 0, 'ids', out);
    end if;
    l := lessons.readable((p ->> 'lesson')::uuid);
    d := lessons.clean_delivery(coalesce(p -> 'delivery', l.delivery));
    due := (p ->> 'due')::timestamptz;
    if (p ->> 'opens')::timestamptz >= due then perform lessons.fail('The work must open before it is due.'); end if;
    out := lessons.live_v3(action, p || jsonb_build_object('due', due + make_interval(days => coalesce((d ->> 'late_days')::int, 0))));
    update lessons.sessions z set delivery = d, opens_at = (p ->> 'opens')::timestamptz, due_at = due where z.id = (out ->> 'id')::uuid returning * into s;
    -- A live game cannot be played alone.
    delete from lessons.session_blocks z where z.session_id = s.id and z.type = 'game' and exists (select 1 from lessons.session_blocks y where y.session_id = s.id and y.type <> 'game');
    update lessons.session_blocks z set settings = z.settings || case when d ? 'feedback' then jsonb_build_object('answers', d ->> 'feedback') else '{}' end
           || case when d ? 'shuffle_questions' then '{"order":"shuffle"}'::jsonb else '{}' end where z.session_id = s.id;
    return out;

  -- ------------------------------------------------ changing a lesson live
  -- The order of the activities from now on. The saved lesson stays as it is.
  -- The aims of the lesson, for the teacher's own panel.
  when 'live' then
    out := lessons.live_v3(action, p);
    if out ? 'blocks' then
      out := out || jsonb_build_object('details', (select z.details from lessons.lessons z join lessons.sessions y on y.lesson_id = z.id where y.id = (p ->> 'id')::uuid));
    end if;
    return out;

  when 'reorder' then
    s := lessons.session((p ->> 'id')::uuid);
    if s.status <> 'active' then perform lessons.fail('This session has ended.'); end if;
    given := qbank.texts(p -> 'order');
    if (select count(*) from lessons.session_blocks z where z.session_id = s.id) <> cardinality(given)
       or exists (select 1 from lessons.session_blocks z where z.session_id = s.id and not z.id::text = any (given)) then
      perform lessons.fail('The activities have changed. Try again.');
    end if;
    update lessons.session_blocks z set position = -array_position(given, z.id::text) where z.session_id = s.id;
    update lessons.session_blocks z set position = -z.position where z.session_id = s.id;
    perform lessons.bump(s);
    return jsonb_build_object('ok', true);

  when 'block' then
    if p ->> 'op' in ('skip', 'unskip') then
      s := lessons.session((p ->> 'id')::uuid);
      if s.status <> 'active' then perform lessons.fail('This session has ended.'); end if;
      update lessons.session_blocks z set settings = case when p ->> 'op' = 'skip' then z.settings || '{"skipped":true}' else z.settings - 'skipped' end
       where z.session_id = s.id and z.id = (p ->> 'block')::uuid and (p ->> 'op' = 'unskip' or z.id is distinct from s.current_block) returning * into b;
      if b.id is null then perform lessons.fail('Move to another activity before skipping this one.'); end if;
      perform lessons.bump(s);
      return jsonb_build_object('ok', true);
    end if;
    return lessons.live_v3(action, p);

  -- Earlier attempts at work that is set, for the teacher.
  when 'past' then
    s := lessons.session((p ->> 'id')::uuid);
    return (select coalesce(jsonb_agg(jsonb_build_object('user', z.user_id, 'n', z.n, 'at', z.ended_at, 'answers', z.answers) order by z.n), '[]') from lessons.past_tries z where z.session_id = s.id);

  -- -------------------------------------------------------------- pupils
  when 'mine' then
    return lessons.live_v3(action, p) || jsonb_build_object('set', (
      select coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'title', z.title, 'class', (select y.name from labs.classes y where y.id = z.class_id), 'assess', z.assess,
          'tasks', (select count(*) from lessons.items i where i.session_id = z.id),
          'done', (select count(*) from lessons.answers a where a.session_id = z.id and a.user_id = uid and a.status = 'submitted')) || lessons.my_try(z, uid) order by coalesce(z.due_at, z.work_until)), '[]')
        from lessons.participants m join lessons.sessions z on z.id = m.session_id where m.user_id = uid and not m.removed and z.mode = 'set' and z.work_until > now()));

  -- A timed attempt starts when the pupil is ready.
  when 'begin' then
    select z.* into s from lessons.sessions z join lessons.participants m on m.session_id = z.id and m.user_id = uid and not m.removed where z.id = (p ->> 'id')::uuid and z.mode = 'set';
    if s.id is null then perform lessons.fail('You are not in this lesson. Join again.'); end if;
    if s.opens_at > now() then perform lessons.fail('This work is not open yet.'); end if;
    if s.work_until <= now() then perform lessons.fail('This work has closed.'); end if;
    insert into lessons.tries (session_id, user_id) values (s.id, uid) on conflict do nothing;
    return jsonb_build_object('ok', true);

  -- Another attempt. The one before is kept whole for the teacher.
  when 'again' then
    select z.* into s from lessons.sessions z join lessons.participants m on m.session_id = z.id and m.user_id = uid and not m.removed where z.id = (p ->> 'id')::uuid and z.mode = 'set';
    if s.id is null then perform lessons.fail('You are not in this lesson. Join again.'); end if;
    t := lessons.my_try(s, uid);
    if s.work_until <= now() then perform lessons.fail('This work has closed.'); end if;
    if (t ->> 'of')::int <> 0 and (t ->> 'n')::int >= (t ->> 'of')::int or (t ->> 'n')::int >= 50 then perform lessons.fail('You have used all your attempts.'); end if;
    if not exists (select 1 from lessons.answers a where a.session_id = s.id and a.user_id = uid and a.status = 'submitted') then perform lessons.fail('Hand in this attempt first.'); end if;
    insert into lessons.past_tries (session_id, user_id, n, answers)
      select s.id, uid, (t ->> 'n')::int, jsonb_agg(jsonb_build_object('item', a.item_id, 'attempt', a.attempt, 'response', a.response, 'status', a.status, 'auto', a.auto_marks, 'teacher', a.teacher_marks, 'comment', a.comment, 'at', a.submitted_at))
        from lessons.answers a where a.session_id = s.id and a.user_id = uid
      on conflict do nothing;
    update lessons.answers a set response = 'null', status = 'draft', auto_in = false, auto_marks = null, teacher_marks = null, comment = '', returned = false, submitted_at = null, marked_at = now(), touched_at = clock_timestamp()
     where a.session_id = s.id and a.user_id = uid;
    insert into lessons.tries as z (session_id, user_id, n) values (s.id, uid, (t ->> 'n')::int + 1) on conflict (session_id, user_id) do update set n = excluded.n, started_at = now();
    perform whiteboard.nudge(s.teacher_topic, 'answer');
    return jsonb_build_object('ok', true);

  when 'state' then
    select * into s from lessons.sessions z where z.id = (p ->> 'id')::uuid and z.mode = 'set';
    if s.id is null then
      out := lessons.live_v3(action, p);
      if out ? 'title' then
        select * into s from lessons.sessions z where z.id = (p ->> 'id')::uuid;
        out := out || jsonb_build_object('shuffle_answers', s.delivery ? 'shuffle_answers',
          -- Skipped activities are not counted as part of the lesson.
          'step', (select count(*) from lessons.session_blocks z where z.session_id = s.id and not z.settings ? 'skipped' and z.position <= (select y.position from lessons.session_blocks y where y.id = s.current_block)),
          'steps', (select count(*) from lessons.session_blocks z where z.session_id = s.id and not z.settings ? 'skipped'));
      end if;
      return out;
    end if;
    t := lessons.my_try(s, uid);
    -- What was written when the time ran out is handed in.
    if (t ->> 'over')::boolean then
      update lessons.answers a set status = 'submitted', auto_in = true, submitted_at = now(), touched_at = clock_timestamp()
       where a.session_id = s.id and a.user_id = uid and a.status = 'draft' and a.response is not null and a.response <> 'null' and not a.returned;
    end if;
    mark := concat_ws('.', t ->> 'n', t ->> 'started', t ->> 'over', t ->> 'open');
    out := lessons.live_v3(action, p || jsonb_build_object('stamp', case when split_part(coalesce(p ->> 'stamp', ''), '|', 2) = mark then split_part(p ->> 'stamp', '|', 1) end));
    out := out || jsonb_build_object('stamp', (out ->> 'stamp') || '|' || mark);
    if out ? 'title' then
      out := out || jsonb_build_object('try', t, 'shuffle_answers', t -> 'shuffle_answers');
      if not (t ->> 'open')::boolean or (t ->> 'limit' is not null and not (t ->> 'started')::boolean and s.work_until > now()) then
        -- The questions stay on the server until the work opens and a timed attempt starts.
        out := out || jsonb_build_object('workbooks', '[]'::jsonb, 'tasks', (select count(*) from lessons.items z where z.session_id = s.id));
      elsif (t ->> 'over')::boolean then
        out := jsonb_set(out, '{workbooks}', (select coalesce(jsonb_agg(w || jsonb_build_object('can_edit', false, 'items', (select coalesce(jsonb_agg(y || '{"closed":true}' order by k), '[]') from jsonb_array_elements(w -> 'items') with ordinality r(y, k))) order by n), '[]')
           from jsonb_array_elements(out -> 'workbooks') with ordinality o(w, n)));
      end if;
    end if;
    return out;

  when 'save', 'submit' then
    select * into s from lessons.sessions z where z.id = (p ->> 'id')::uuid and z.mode = 'set';
    if s.id is not null then
      t := lessons.my_try(s, uid);
      if not (t ->> 'open')::boolean then perform lessons.fail('This work is not open yet.'); end if;
      -- A few seconds for the last change on its way.
      if t ->> 'limit' is not null and (not (t ->> 'started')::boolean or now() > (t ->> 'ends')::timestamptz + interval '15 seconds') then perform lessons.fail('Your time is up, so answers cannot change. What you wrote has been handed in.'); end if;
      if not (t ->> 'resubmit')::boolean and exists (select 1 from lessons.answers a where a.item_id = (p ->> 'item')::uuid and a.user_id = uid and a.status = 'submitted' and a.response is distinct from p -> 'response') then
        perform lessons.fail('You have handed this in, so it cannot change.');
      end if;
    end if;
    return lessons.live_v3(action, p);
  else
    return lessons.live_v3(action, p);
  end case;
end $$;

-- ------------------------------------------------------------------- access

revoke all on all functions in schema lessons from public, anon, authenticated;
do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = 'lessons' loop
    execute format('alter table lessons.%I enable row level security', t.tablename);
  end loop;
end $$;
revoke all on all tables in schema lessons from public, anon, authenticated;
revoke all on function public.lessons(text, jsonb), public.lesson_live(text, jsonb) from public, anon;
grant execute on function public.lessons(text, jsonb), public.lesson_live(text, jsonb) to authenticated;
