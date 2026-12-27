-- Teacher workspace: live modelling in DesignCraft, model answers for design
-- work, class tasks, live canvases, assessments, My Question Bank, topic
-- introductions, the dashboard and reports.
-- NOT APPLIED to production. Needs every earlier lessons migration.
--
-- Adds tables and columns. No lesson, session, answer, question or page is
-- removed or rewritten, and the site that is live now keeps working with it.
--
-- As in 20261225130000, the two entry points move into the private schema and
-- new public functions of the same name answer the new actions first.

do $$ begin
  if to_regprocedure('lessons.lessons_v2(text, jsonb)') is null then
    alter function public.lessons(text, jsonb) rename to lessons_v2;
    alter function public.lessons_v2(text, jsonb) set schema lessons;
  end if;
  if to_regprocedure('lessons.live_v2(text, jsonb)') is null then
    alter function public.lesson_live(text, jsonb) rename to live_v2;
    alter function public.live_v2(text, jsonb) set schema lessons;
  end if;
end $$;

-- ------------------------------------------------------------------ tables

insert into lessons.block_types (type, label, grp, response, minutes, hint, position) values
  ('starter_review', 'Review starter answers', 'Start', 'none', 3, 'Go through the Do Now one question at a time.', 28),
  ('keywords', 'Keywords', 'Teach', 'none', 3, 'The words pupils need today, with their meanings.', 29),
  ('model_review', 'Review model answers', 'Reflect', 'none', 3, 'Compare finished work with a model answer.', 31),
  ('plenary', 'Plenary', 'Reflect', 'tasks', 5, 'Bring the lesson together and check the objectives.', 30)
on conflict (type) do nothing;
-- A homework activity can hold its task, ready to be set with a date.
update lessons.block_types set response = 'tasks' where type = 'homework';

-- An assessment is a lesson with a type: the same activities, questions,
-- timers, live delivery and marking, without a second set of tables.
alter table lessons.lessons add column if not exists assess text;
alter table lessons.lessons drop constraint if exists lessons_kind_check;
alter table lessons.lessons add constraint lessons_kind_check check (kind in ('lesson', 'starter', 'template', 'slide', 'assessment'));
alter table lessons.lessons drop constraint if exists lessons_assess_check;
alter table lessons.lessons add constraint lessons_assess_check
  check (assess is null or assess in ('do_now', 'knowledge_check', 'classwork', 'homework', 'quiz', 'test', 'mock', 'plenary'));
alter table lessons.sessions add column if not exists assess text;
alter table lessons.sessions drop constraint if exists sessions_kind_check;
alter table lessons.sessions add constraint sessions_kind_check check (kind in ('do_now', 'lesson', 'assessment'));

-- Paused: pupils can see their work but not change it. Nothing is handed in.
alter table lessons.session_blocks add column if not exists paused_at timestamptz;

-- What the teacher is modelling now. Pupils see it as a picture.
create table if not exists lessons.demos (
  block_id uuid primary key references lessons.session_blocks (id) on delete cascade,
  state jsonb not null check (jsonb_typeof(state) = 'object' and octet_length(state::text) <= 200000),
  updated_at timestamptz not null default now()
);

-- My Question Bank. Private to its owner. Each save is a new version, and a
-- lesson or assessment names the version it was made with.
create table if not exists lessons.my_questions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  version int not null default 1,
  q jsonb not null check (jsonb_typeof(q) = 'object' and octet_length(q::text) <= 120000),
  topic_id text references qbank.topics (id) on delete set null,
  subtopic_id text references qbank.subtopics (id) on delete set null,
  copied_from text,                      -- the ITCraft Lab question it began as
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists my_questions_owner_idx on lessons.my_questions (owner_id, updated_at desc);
create table if not exists lessons.my_question_versions (
  question_id uuid not null references lessons.my_questions (id) on delete cascade,
  version int not null,
  q jsonb not null,
  created_at timestamptz not null default now(),
  primary key (question_id, version)
);

-- The introduction to a topic, read before its lessons.
create table if not exists lessons.topic_overviews (
  topic_id text primary key references qbank.topics (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  body jsonb not null,
  status text not null default 'draft' check (status in ('draft', 'published')),
  version int not null default 1,
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------- helpers

-- A library lesson that is still a draft can be opened by a content
-- administrator, and by nobody else.
create or replace function lessons.readable(lid uuid) returns lessons.lessons
language plpgsql stable security definer set search_path = '' as $$
declare l lessons.lessons; uid uuid := lessons.teacher();
begin
  select * into l from lessons.lessons x where x.id = lid
     and (x.owner_id = uid or (x.owner_id is null and (x.status = 'published' or public.is_content_admin()))
          or (x.archived_at is null and lessons.shared_with_me(x.id)));
  if l.id is null then perform lessons.fail('Lesson not found.'); end if;
  return l;
end $$;

create or replace function lessons.lesson_json(l lessons.lessons) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', l.id, 'kind', l.kind, 'title', l.title, 'summary', l.summary, 'year_group', l.year_group,
    'course', l.course_id, 'unit', l.unit_id, 'specs', l.spec_refs, 'minutes', l.minutes, 'status', l.status,
    'version', l.version, 'library', l.owner_id is null, 'updated_at', l.updated_at, 'design', l.design, 'folder', l.folder,
    'assess', l.assess, 'from', l.copied_from, 'slug', l.slug,
    'shared', l.owner_id is not null and l.owner_id is distinct from auth.uid(),
    'blocks', (select count(*) from lessons.blocks b where b.lesson_id = l.id),
    'planned', (select coalesce(sum(b.minutes), 0) from lessons.blocks b where b.lesson_id = l.id and not coalesce((b.settings ->> 'hidden')::boolean, false)));
$$;

create or replace function lessons.session_json(s lessons.sessions) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', s.id, 'kind', s.kind, 'title', s.title, 'code', s.code, 'status',
    case when s.status = 'active' and s.expires_at <= now() then 'ended' else s.status end,
    'class_id', s.class_id, 'class', (select c.name from labs.classes c where c.id = s.class_id), 'lesson_id', s.lesson_id,
    'minutes', s.minutes, 'started_at', s.started_at, 'ended_at', s.ended_at, 'work_until', s.work_until,
    'guests', s.guests, 'join_locked', s.join_locked, 'assess', s.assess);
$$;

create or replace function lessons.check_blocks(list jsonb) returns void
language plpgsql stable set search_path = '' as $$
declare b jsonb; t jsonb;
begin
  if jsonb_typeof(list) is distinct from 'array' then perform lessons.fail('The lesson has no activities.'); end if;
  if jsonb_array_length(list) > 120 then perform lessons.fail('A lesson can have up to 120 slides and activities.'); end if;
  for b in select * from jsonb_array_elements(list) loop
    if not exists (select 1 from lessons.block_types x where x.type = b ->> 'type') then
      perform lessons.fail('Unknown activity type.');
    end if;
    if octet_length((b -> 'content')::text) > 390000 then
      perform lessons.fail(left(coalesce(nullif(b ->> 'title', ''), 'A slide'), 60) || ' has too much on it to save. Split it into two slides.');
    end if;
    if octet_length((b -> 'notes')::text) > 200000 then
      perform lessons.fail(left(coalesce(nullif(b ->> 'title', ''), 'An activity'), 60) || ' has too much in its notes or prepared examples to save.');
    end if;
    if jsonb_typeof(coalesce(b -> 'tasks', '[]')) <> 'array' or jsonb_array_length(coalesce(b -> 'tasks', '[]')) > 40 then
      perform lessons.fail('An activity can have up to 40 tasks.');
    end if;
    for t in select * from jsonb_array_elements(coalesce(b -> 'tasks', '[]')) loop
      if t ->> 'kind' = 'own' then perform lessons.check_question(t -> 'q');
      elsif coalesce(t ->> 'kind', '') not in ('bank', 'sql', 'activity', 'craft', 'file', 'design', 'mine') then
        perform lessons.fail('Unknown task type.');
      end if;
    end loop;
  end loop;
end $$;
-- Prepared examples are kept in an activity's notes, which only teachers read.
alter table lessons.blocks drop constraint if exists blocks_notes_check;
alter table lessons.blocks add constraint blocks_notes_check check (jsonb_typeof(notes) = 'object' and octet_length(notes::text) <= 200000);

-- As before, and one of the teacher's own bank questions becomes a frozen
-- copy of the version that was chosen. Only its owner's questions are found.
do $$ begin
  if to_regprocedure('lessons.freeze_task_v1(jsonb)') is null then
    alter function lessons.freeze_task(jsonb) rename to freeze_task_v1;
  end if;
end $$;
create or replace function lessons.freeze_task(t jsonb) returns lessons.items
language plpgsql volatile security definer set search_path = '' as $$
declare i lessons.items; m record;
begin
  if t ->> 'kind' is distinct from 'mine' then return lessons.freeze_task_v1(t); end if;
  select x.id, v.version, v.q into m from lessons.my_questions x join lessons.my_question_versions v on v.question_id = x.id
   where x.id = (t ->> 'question')::uuid and x.owner_id = auth.uid() and v.version = coalesce((t ->> 'v')::int, x.version);
  if m.id is null then return null; end if;
  i := lessons.freeze_task_v1((t - 'question' - 'v') || jsonb_build_object('kind', 'own', 'q', m.q));
  i.source_id := 'mine:' || m.id;
  i.variant := 'v' || m.version;
  return i;
end $$;

create or replace function lessons.block_public(b lessons.session_blocks) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', b.id, 'type', b.type, 'title', b.title, 'instructions', b.instructions,
    -- Modelling steps and hidden parts of a slide arrive as the teacher reveals them.
    'content', (case when jsonb_typeof(b.content -> 'steps') = 'array'
       then jsonb_set(b.content, '{steps}', (select coalesce(jsonb_agg(x order by n) filter (where n <= b.steps), '[]')
              from jsonb_array_elements(b.content -> 'steps') with ordinality o(x, n)))
            || jsonb_build_object('step_count', jsonb_array_length(b.content -> 'steps')) else b.content end)
      || case when b.content ? 'canvas' then jsonb_build_object('canvas', lessons.canvas_at(b.content -> 'canvas', b.steps)) else '{}' end,
    'timer', b.timer, 'locked', b.locked, 'show', coalesce(b.settings ->> 'show', 'all'), 'held', b.held, 'paused', b.paused_at is not null,
    'demo', (select d.state from lessons.demos d where d.block_id = b.id and coalesce((d.state ->> 'on')::boolean, true)),
    'model', case when b.model_out then b.notes ->> 'model' end);
$$;

create or replace function lessons.brief(q qbank.questions) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', q.id, 'unit', q.unit_id, 'topic', q.topic_id, 'subtopic', q.subtopic_id, 'spec', q.spec_ref,
    'kind', q.kind, 'label', y.label, 'marks', q.marks, 'difficulty', q.difficulty, 'prompt', q.prompt, 'command', q.command_word,
    'scenario', q.scenario_id is not null, 'family', q.family_id, 'variant', q.variant)
    from qbank.question_types y where y.kind = q.kind;
$$;

create or replace function lessons.my_question_json(x lessons.my_questions) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', x.id, 'version', x.version, 'unit', x.q ->> 'unit', 'topic', x.topic_id, 'subtopic', x.subtopic_id, 'spec', nullif(x.q ->> 'spec', ''),
    'kind', x.q ->> 'kind', 'label', (select y.label from qbank.question_types y where y.kind = x.q ->> 'kind'), 'marks', (x.q ->> 'marks')::int,
    'difficulty', coalesce((x.q ->> 'difficulty')::int, 1), 'prompt', x.q ->> 'prompt', 'copied_from', x.copied_from,
    'archived', x.archived_at is not null, 'updated_at', x.updated_at);
$$;

-- ------------------------------------------------------------------ reports

-- Work set or taught, with who has started and who has finished.
create or replace function lessons.progress(s lessons.sessions) returns jsonb
language sql stable security definer set search_path = '' as $$
  with main as (select i.id from lessons.items i where i.session_id = s.id and i.role = 'main'),
  each as (select a.user_id, count(*) filter (where a.status = 'submitted' and a.item_id in (select id from main) and a.attempt = 1) as done
             from lessons.answers a where a.session_id = s.id group by 1)
  select jsonb_build_object(
    'expected', (select count(*) from lessons.participants z where z.session_id = s.id and not z.removed),
    'started', (select count(*) from each),
    'finished', (select count(*) from each where done >= (select count(*) from main) and done > 0),
    'tasks', (select count(*) from main),
    'to_mark', (select count(*) from lessons.answers a join lessons.items i on i.id = a.item_id
                 where a.session_id = s.id and a.status = 'submitted' and a.auto_marks is null and a.teacher_marks is null and i.marks > 0),
    'rate', (select round(sum(coalesce(a.teacher_marks, a.auto_marks))::numeric / nullif(sum(i.marks), 0), 3) from lessons.answers a join lessons.items i on i.id = a.item_id
              where a.session_id = s.id and a.status = 'submitted' and a.attempt = 1 and i.role = 'main' and coalesce(a.teacher_marks, a.auto_marks) is not null));
$$;

create or replace function lessons.report(uid uuid, cid uuid, days int) returns jsonb
language sql stable security definer set search_path = '' as $$
  with marked as materialized (
    select c.* from lessons.scores c where c.teacher_id = uid and (cid is null or c.class_id = cid) and c.attempt = 1 and c.at > now() - make_interval(days => days)
  ), work as materialized (
    select s from lessons.sessions s where s.teacher_id = uid and (cid is null or s.class_id = cid) and s.started_at > now() - make_interval(days => days)
     order by s.started_at desc limit 60
  )
  select jsonb_build_object(
    'topics', (select coalesce(jsonb_agg(x order by x.rate, x.answers desc), '[]') from (
        select m.unit_id as unit, t.topic_id as topic, o.title as topic_title, m.spec_ref as spec, t.title, round(sum(m.got)::numeric / sum(m.marks), 3) as rate,
               count(*) as answers, count(distinct m.user_id) as pupils,
               round((sum(m.got) filter (where m.at > now() - interval '30 days'))::numeric / nullif(sum(m.marks) filter (where m.at > now() - interval '30 days'), 0), 3) as recent
          from marked m join qbank.spec_refs t on t.unit_id = m.unit_id and t.code = m.spec_ref join qbank.topics o on o.id = t.topic_id group by 1, 2, 3, 4, 5) x),
    'weeks', (select coalesce(jsonb_agg(x order by x.week), '[]') from (
        select date_trunc('week', m.at)::date as week, round(sum(m.got)::numeric / sum(m.marks), 3) as rate, count(*) as answers, count(distinct m.user_id) as pupils from marked m group by 1) x),
    'questions', (select coalesce(jsonb_agg(to_jsonb(x) || jsonb_build_object(
          'prompt', coalesce((select left(q.prompt, 400) from qbank.questions q where q.id = x.source), (select left(y.q ->> 'prompt', 400) from lessons.my_questions y where 'mine:' || y.id = x.source)),
          'kind', coalesce((select t.label from qbank.questions q join qbank.question_types t on t.kind = q.kind where q.id = x.source), 'My question'),
          'mine', x.source like 'mine:%') order by x.rate, x.answers desc), '[]') from (
        select m.source_id as source, m.unit_id as unit, m.spec_ref as spec, round(sum(m.got)::numeric / sum(m.marks), 3) as rate, count(*) as answers,
               round(avg((m.got = m.marks)::int), 3) as full_marks
          from marked m where m.source_id is not null group by 1, 2, 3 having count(*) >= 1 order by 4, 5 desc limit 60) x),
    -- Only where at least four answers on the idea were marked and most lost marks.
    'misconceptions', (select coalesce(jsonb_agg(x order by x.rate), '[]') from (
        select f.id, f.title, f.misconception as text, f.unit_id as unit, f.spec_ref as spec, round(sum(m.got)::numeric / sum(m.marks), 3) as rate, count(*) as answers,
               count(distinct m.user_id) filter (where m.got < m.marks) as pupils
          from marked m join qbank.families f on f.id = m.family_id where coalesce(f.misconception, '') <> '' group by f.id
        having count(*) >= 4 and sum(m.got)::numeric / sum(m.marks) < 0.6 limit 20) x),
    'work', (select coalesce(jsonb_agg(lessons.session_json(w.s) || jsonb_build_object('mode', (w.s).mode) || lessons.progress(w.s) order by (w.s).started_at desc), '[]') from work w),
    'marking', (select coalesce(jsonb_agg(x order by x.at), '[]') from (
        select z.id as session, z.title, (select c.name from labs.classes c where c.id = z.class_id) as class, i.id as item, left(coalesce(i.body ->> 'prompt', i.body ->> 'title', ''), 160) as task,
               count(*) as waiting, min(a.submitted_at) as at
          from lessons.answers a join lessons.items i on i.id = a.item_id join lessons.sessions z on z.id = a.session_id
         where z.teacher_id = uid and (cid is null or z.class_id = cid) and a.status = 'submitted' and a.auto_marks is null and a.teacher_marks is null and i.marks > 0
         group by z.id, i.id limit 60) x),
    'pupils', (select coalesce(jsonb_agg(x order by x.rate nulls last, x.name), '[]') from (
        select v.user_id as id, homework.name_of(v.user_id) as name, c.id as class_id, c.name as class, r.rate, coalesce(r.n, 0) as answers, coalesce(r.n >= 4 and r.rate < 0.5, false) as support,
               r.weakest, (select count(*) from lessons.participants p join work w on (w.s).id = p.session_id where p.user_id = v.user_id and not p.removed and (w.s).class_id = c.id) as set,
               (select count(distinct a.session_id) from lessons.answers a join work w on (w.s).id = a.session_id where a.user_id = v.user_id and a.status = 'submitted' and (w.s).class_id = c.id) as handed_in
          from labs.class_members v join labs.classes c on c.id = v.class_id and c.teacher_id = uid and (cid is null or c.id = cid)
          left join lateral (select round(sum(m.got)::numeric / sum(m.marks), 3) as rate, count(*) as n,
                (select jsonb_build_object('unit', k.unit_id, 'spec', k.spec_ref, 'title', t.title) from marked k join qbank.spec_refs t on t.unit_id = k.unit_id and t.code = k.spec_ref
                  where k.user_id = v.user_id and k.class_id = c.id group by k.unit_id, k.spec_ref, t.title having sum(k.got)::numeric / sum(k.marks) < 0.6
                  order by sum(k.got)::numeric / sum(k.marks), count(*) desc limit 1) as weakest
               from marked m where m.user_id = v.user_id and m.class_id = c.id) r on true) x));
$$;

-- ------------------------------------------------------- lessons, version 3

create or replace function public.lessons(action text, payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  p jsonb := coalesce(payload, '{}');
  uid uuid := lessons.teacher();
  m lessons.my_questions;
  l lessons.lessons;
  q qbank.questions;
  out jsonb;
  j jsonb;
  w text;
begin
  case action
  when 'get' then
    out := lessons.lessons_v2(action, p);
    -- Wording for questions from the teacher's own bank.
    return out || jsonb_build_object('mine', (select coalesce(jsonb_object_agg(x.id, lessons.my_question_json(x)), '{}') from lessons.my_questions x where x.owner_id = uid
        and x.id::text in (select t ->> 'question' from lessons.blocks b, jsonb_array_elements(b.tasks) t where b.lesson_id = (p ->> 'id')::uuid and t ->> 'kind' = 'mine')));

  when 'save' then
    w := nullif(p ->> 'assess', '');
    if w is not null and w not in ('do_now', 'knowledge_check', 'classwork', 'homework', 'quiz', 'test', 'mock', 'plenary') then perform lessons.fail('Choose a type of assessment.'); end if;
    out := lessons.lessons_v2(action, p);
    if p ? 'assess' and out ? 'id' then
      update lessons.lessons z set assess = w where z.id = (out ->> 'id')::uuid and z.owner_id = uid returning * into l;
      out := lessons.lesson_json(l);
    end if;
    return out;

  when 'duplicate' then
    out := lessons.lessons_v2(action, p);
    update lessons.lessons z set assess = (select y.assess from lessons.lessons y where y.id = z.copied_from) where z.id = (out ->> 'id')::uuid and z.kind in ('assessment', 'template') returning * into l;
    return case when l.id is null then out else lessons.lesson_json(l) end;

  -- ----------------------------------------------------- my question bank
  when 'my_questions' then
    return (select coalesce(jsonb_agg(lessons.my_question_json(x) order by x.updated_at desc), '[]') from lessons.my_questions x
             where x.owner_id = uid and (x.archived_at is not null) = coalesce((p ->> 'archived')::boolean, false));
  when 'my_question' then
    select * into m from lessons.my_questions x where x.id = (p ->> 'id')::uuid and x.owner_id = uid;
    if m.id is null then perform lessons.fail('That question is not in your bank.'); end if;
    -- v: the version a lesson uses, which may be older than the latest.
    return lessons.my_question_json(m) || jsonb_build_object('q', coalesce((select v.q from lessons.my_question_versions v where v.question_id = m.id and v.version = (p ->> 'v')::int), m.q));
  when 'save_my_question' then
    j := p -> 'q';
    perform lessons.check_question(j);
    if p ->> 'topic' is not null and not exists (select 1 from qbank.topics x where x.id = p ->> 'topic') then perform lessons.fail('Choose a topic from the list.'); end if;
    if p ->> 'id' is null then
      if (select count(*) from lessons.my_questions x where x.owner_id = uid) >= 5000 then perform lessons.fail('Your bank is full. Remove some questions first.'); end if;
      insert into lessons.my_questions (owner_id, q, topic_id, subtopic_id, copied_from) values (uid, j, nullif(p ->> 'topic', ''), nullif(p ->> 'subtopic', ''), left(p ->> 'copied_from', 120)) returning * into m;
    else
      update lessons.my_questions x set version = x.version + 1, q = j, updated_at = clock_timestamp(),
             topic_id = case when p ? 'topic' then nullif(p ->> 'topic', '') else x.topic_id end, subtopic_id = case when p ? 'subtopic' then nullif(p ->> 'subtopic', '') else x.subtopic_id end
       where x.id = (p ->> 'id')::uuid and x.owner_id = uid returning * into m;
      if m.id is null then perform lessons.fail('That question is not in your bank.'); end if;
    end if;
    insert into lessons.my_question_versions (question_id, version, q) values (m.id, m.version, m.q);
    return lessons.my_question_json(m);
  -- An ITCraft Lab question becomes the teacher's own, to change as they like.
  when 'copy_question' then
    select * into q from qbank.questions x where x.id = p ->> 'question' and lessons.usable(x);
    if q.id is null then perform lessons.fail('That question is no longer in the bank.'); end if;
    j := qbank.freeze(qbank.question_json(q)) - array['id', 'provenance', 'reviewed_at', 'updated_at', 'position', 'status', 'version', 'family', 'variant'];
    if q.scenario_id is not null then
      j := (j - 'scenario') || coalesce((select jsonb_build_object('context', qbank.scenario_json(y)) from qbank.scenarios y where y.id = q.scenario_id), '{}');
    end if;
    return public.lessons('save_my_question', jsonb_build_object('q', j, 'topic', q.topic_id, 'subtopic', q.subtopic_id, 'copied_from', q.id));
  when 'archive_my_question' then
    update lessons.my_questions x set archived_at = case when coalesce((p ->> 'on')::boolean, true) then now() end where x.id = (p ->> 'id')::uuid and x.owner_id = uid returning * into m;
    if m.id is null then perform lessons.fail('That question is not in your bank.'); end if;
    return jsonb_build_object('ok', true);

  -- ------------------------------------------------- dashboard and reports
  when 'desk' then
    return lessons.lessons_v2('home', '{}') || jsonb_build_object(
      'upcoming', (select coalesce(jsonb_agg(z order by z.date, z.class), '[]') from (
          select d.id, d.title, d.kind, d.on_date as date, c.name as class, d.class_id, d.lesson_id from lessons.dated d join labs.classes c on c.id = d.class_id
           where d.teacher_id = uid and d.status = 'planned' and d.on_date > (now() at time zone 'Europe/London')::date and d.on_date <= (now() at time zone 'Europe/London')::date + 21
             and d.kind in ('lesson', 'assessment', 'revision') order by d.on_date limit 6) z),
      'sets', (select coalesce(jsonb_agg(z.j order by z.due), '[]') from (
          select s.work_until as due, lessons.session_json(s) || jsonb_build_object('due', s.work_until, 'source', 'lesson') || lessons.progress(s) as j
            from lessons.sessions s where s.teacher_id = uid and s.mode = 'set' and s.work_until > now()
          union all
          select h.expires_at, jsonb_build_object('id', h.id, 'title', h.title, 'class', (select c.name from labs.classes c where c.id = h.class_id), 'due', h.expires_at, 'source', 'homework',
              'expected', (select count(*) from labs.class_members k where k.class_id = h.class_id), 'started', (select count(*) from homework.attempts t where t.set_id = h.id),
              'finished', (select count(*) from homework.attempts t where t.set_id = h.id and t.submitted_at is not null))
            from homework.sets h where h.teacher_id = uid and h.expires_at > now()) z),
      'recent', (select coalesce(jsonb_agg(z order by z.at desc), '[]') from (
          select * from (
            select s.id as session, 'lesson' as source, s.title, homework.name_of(a.user_id) as name, max(a.submitted_at) as at, count(*) as tasks
              from lessons.answers a join lessons.sessions s on s.id = a.session_id join lessons.participants g on g.session_id = s.id and g.user_id = a.user_id and not g.guest
             where s.teacher_id = uid and a.status = 'submitted' and a.submitted_at > now() - interval '14 days' group by s.id, a.user_id
            union all
            select h.id, 'homework', h.title, homework.name_of(t.user_id), t.submitted_at, 1 from homework.attempts t join homework.sets h on h.id = t.set_id
             where h.teacher_id = uid and t.submitted_at > now() - interval '14 days') u order by u.at desc limit 8) z),
      'opened', (select coalesce(jsonb_agg(z order by z.opened desc), '[]') from (
          select y.id, y.title, y.kind, y.assess, y.owner_id is null as library, k.opened_at as opened from lessons.marks k join lessons.lessons y on y.id = k.lesson_id
           where k.user_id = uid and k.opened_at is not null and y.archived_at is null and (y.owner_id = uid or (y.owner_id is null and y.status = 'published')) order by k.opened_at desc limit 6) z));

  when 'report' then
    if p ->> 'class_id' is not null then perform lessons.own_class((p ->> 'class_id')::uuid); end if;
    return lessons.report(uid, (p ->> 'class_id')::uuid, least(greatest(coalesce((p ->> 'days')::int, 90), 1), 400));

  -- One pupil in one of this teacher's classes.
  when 'pupil' then
    perform lessons.own_class((p ->> 'class_id')::uuid);
    if not exists (select 1 from labs.class_members k where k.class_id = (p ->> 'class_id')::uuid and k.user_id = (p ->> 'id')::uuid) then perform lessons.fail('Pupil not found.'); end if;
    return jsonb_build_object('name', homework.name_of((p ->> 'id')::uuid),
      'topics', (select coalesce(jsonb_agg(x order by x.rate), '[]') from (select c.unit_id as unit, c.spec_ref as spec, t.title, round(sum(c.got)::numeric / sum(c.marks), 3) as rate, count(*) as answers, max(c.at) as last
          from lessons.scores c join qbank.spec_refs t on t.unit_id = c.unit_id and t.code = c.spec_ref
         where c.teacher_id = uid and c.class_id = (p ->> 'class_id')::uuid and c.user_id = (p ->> 'id')::uuid and c.attempt = 1 group by 1, 2, 3) x),
      'weeks', (select coalesce(jsonb_agg(x order by x.week), '[]') from (select date_trunc('week', c.at)::date as week, round(sum(c.got)::numeric / sum(c.marks), 3) as rate, count(*) as answers
          from lessons.scores c where c.teacher_id = uid and c.class_id = (p ->> 'class_id')::uuid and c.user_id = (p ->> 'id')::uuid and c.attempt = 1 group by 1) x),
      'work', (select coalesce(jsonb_agg(x order by x.at desc), '[]') from (select s.id, s.title, s.started_at as at, s.work_until as due, s.mode,
            (select count(*) from lessons.items i where i.session_id = s.id and i.role = 'main') as tasks,
            (select count(*) from lessons.answers a where a.session_id = s.id and a.user_id = g.user_id and a.status = 'submitted' and a.attempt = 1) as done
          from lessons.participants g join lessons.sessions s on s.id = g.session_id
         where g.user_id = (p ->> 'id')::uuid and not g.removed and s.teacher_id = uid and s.class_id = (p ->> 'class_id')::uuid order by s.started_at desc limit 30) x));

  -- ------------------------------------------- ready-made lessons, admin only
  when 'library_drafts' then
    if not public.is_content_admin() then return '[]'; end if;
    return (select coalesce(jsonb_agg(lessons.lesson_json(z) order by z.title), '[]') from lessons.lessons z where z.owner_id is null and z.status = 'draft');
  when 'library_status' then
    if not public.is_content_admin() then perform lessons.fail('Administrator access is required.'); end if;
    update lessons.lessons z set status = case when p ->> 'status' = 'published' then 'published' else 'draft' end, updated_at = clock_timestamp()
     where z.id = (p ->> 'id')::uuid and z.owner_id is null returning * into l;
    if l.id is null then perform lessons.fail('Lesson not found.'); end if;
    return lessons.lesson_json(l);
  else
    return lessons.lessons_v2(action, p);
  end case;
end $$;

-- ------------------------------------------------------ live, version 3

create or replace function public.lesson_live(action text, payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  p jsonb := coalesce(payload, '{}');
  uid uuid := auth.uid();
  s lessons.sessions;
  b lessons.session_blocks;
  l lessons.lessons;
  out jsonb;
begin
  if uid is null then perform lessons.fail('Sign in first.'); end if;
  case action
  when 'start' then
    out := lessons.live_v2(action, p);
    if out ? 'code' then
      select z.* into l from lessons.lessons z join lessons.sessions y on y.lesson_id = z.id where y.id = (out ->> 'id')::uuid;
      if l.kind = 'assessment' then
        update lessons.sessions z set kind = case when l.assess = 'do_now' then 'do_now' else 'assessment' end, assess = l.assess where z.id = (out ->> 'id')::uuid;
      end if;
    end if;
    return out;

  -- blocks: only these activities of the lesson are set, such as one classwork
  -- task. The lesson itself does not change.
  when 'assign' then
    l := lessons.readable((p ->> 'lesson')::uuid);
    if p ? 'blocks' and not exists (select 1 from lessons.blocks z where z.lesson_id = l.id and z.id::text = any (qbank.texts(p -> 'blocks'))) then perform lessons.fail('Choose at least one activity.'); end if;
    out := lessons.live_v2(action, p);
    select * into s from lessons.sessions z where z.id = (out ->> 'id')::uuid;
    if p ? 'blocks' then
      delete from lessons.session_blocks z where z.session_id = s.id
         and z.position not in (select y.position from lessons.blocks y where y.lesson_id = l.id and y.id::text = any (qbank.texts(p -> 'blocks')));
      update lessons.sessions set current_block = (select z.id from lessons.session_blocks z where z.session_id = s.id order by z.position limit 1),
             kind = case when kind = 'lesson' then 'assessment' else kind end, assess = coalesce(assess, 'classwork') where id = s.id;
    end if;
    if lessons.text(p ->> 'title', 120) <> '' then update lessons.sessions set title = lessons.text(p ->> 'title', 120) where id = s.id; end if;
    if p ->> 'assess' in ('classwork', 'homework', 'quiz', 'test', 'mock') then update lessons.sessions set assess = p ->> 'assess', kind = 'assessment' where id = s.id; end if;
    return out;

  -- What the teacher is drawing. Pupils and the board get the picture only.
  when 'demo' then
    s := lessons.session((p ->> 'id')::uuid);
    select * into b from lessons.session_blocks z where z.session_id = s.id and z.id = coalesce((p ->> 'block')::uuid, s.current_block);
    if b.id is null then perform lessons.fail('Activity not found.'); end if;
    if jsonb_typeof(p -> 'state') is distinct from 'object' then
      delete from lessons.demos z where z.block_id = b.id;
    else
      if octet_length((p -> 'state')::text) > 190000 then perform lessons.fail('This diagram is too large to show live.'); end if;
      insert into lessons.demos (block_id, state) values (b.id, p -> 'state') on conflict (block_id) do update set state = excluded.state, updated_at = now();
    end if;
    perform lessons.bump(s);
    return jsonb_build_object('ok', true);

  when 'block' then
    if p ->> 'op' in ('pause', 'unpause') then
      s := lessons.session((p ->> 'id')::uuid);
      select * into b from lessons.session_blocks z where z.session_id = s.id and z.id = coalesce((p ->> 'block')::uuid, s.current_block) for update;
      if b.id is null then perform lessons.fail('Activity not found.'); end if;
      if p ->> 'op' = 'pause' then
        update lessons.session_blocks z set paused_at = coalesce(z.paused_at, now()),
               timer = case when z.timer ->> 'state' = 'running' then z.timer || jsonb_build_object('state', 'paused', 'left', greatest(lessons.timer_left(z.timer), 0), 'with_work', true) else z.timer end where z.id = b.id;
      else
        -- The clock carries on only if pausing the work is what stopped it.
        update lessons.session_blocks z set paused_at = null,
               timer = case when z.timer ->> 'state' = 'paused' and z.timer ? 'with_work' then (z.timer - 'with_work') || jsonb_build_object('state', 'running', 'ends_at', now() + make_interval(secs => lessons.timer_left(z.timer)::float8))
                            else z.timer - 'with_work' end where z.id = b.id;
      end if;
      perform lessons.bump(s);
      return jsonb_build_object('ok', true);
    end if;
    return lessons.live_v2(action, p);

  when 'live' then
    out := lessons.live_v2(action, p);
    if out ? 'blocks' then
      out := out || jsonb_build_object('blocks', (select coalesce(jsonb_agg(x || jsonb_build_object('paused', z.paused_at is not null, 'demo', d.state) order by n), '[]')
         from jsonb_array_elements(out -> 'blocks') with ordinality o(x, n) join lessons.session_blocks z on z.id = (x ->> 'id')::uuid left join lessons.demos d on d.block_id = z.id));
    end if;
    return out;

  when 'save', 'submit' then
    select z.* into b from lessons.session_blocks z join lessons.items i on i.block_id = z.id where i.id = (p ->> 'item')::uuid and i.session_id = (p ->> 'id')::uuid;
    -- A few seconds for the last change on its way when the teacher paused.
    if b.paused_at < now() - interval '8 seconds' then perform lessons.fail('Your teacher has paused this activity. Your work is saved.'); end if;
    return lessons.live_v2(action, p);
  else
    return lessons.live_v2(action, p);
  end case;
end $$;

-- ---------------------------------------------------- topic introductions

-- Everyone may read a published introduction. topic null: which topics have one.
create or replace function public.topic_overview(topic text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare o lessons.topic_overviews; staff boolean := auth.uid() is not null and public.is_content_admin();
begin
  if topic is null then
    return (select coalesce(jsonb_agg(jsonb_build_object('topic', x.topic_id, 'title', x.title, 'status', x.status)), '[]') from lessons.topic_overviews x where x.status = 'published' or staff);
  end if;
  select * into o from lessons.topic_overviews x where x.topic_id = topic_overview.topic and (x.status = 'published' or staff);
  if o.topic_id is null then return null; end if;
  return (select jsonb_build_object('topic', t.id, 'unit', t.unit_id, 'code', t.code, 'topic_title', t.title, 'title', o.title, 'body', o.body, 'status', o.status, 'version', o.version,
      'terms', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', m.id, 'term', m.term, 'definition', m.definition, 'example', m.example))), '[]')
          from qbank.terms m where m.id = any (lessons.page_terms(o.body)) and (m.status = 'published' or staff)),
      'checks', (select coalesce(jsonb_object_agg(q.id, jsonb_build_object('marks', q.marks, 'status', q.status)), '{}')
          from qbank.questions q where q.id = any (lessons.page_questions(o.body)) and (staff or q.status = 'published')))
    from qbank.topics t where t.id = o.topic_id);
end $$;

create or replace function public.overview_admin(action text, payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p jsonb := coalesce(payload, '{}'); d jsonb := payload -> 'overview'; o lessons.topic_overviews; bad text[];
begin
  if auth.uid() is null or not public.is_content_admin() then perform qbank.fail('Administrator access is required.'); end if;
  case action
  when 'save' then
    select * into o from lessons.topic_overviews x where x.topic_id = d ->> 'topic' for update;
    if (p ->> 'expected')::int is distinct from o.version then perform qbank.fail('Someone else changed this introduction. Reload it before saving.'); end if;
    bad := lessons.page_problems(d -> 'body');
    if coalesce(cardinality(bad), 0) > 0 then perform qbank.fail(array_to_string(bad[1:4], ' ')); end if;
    insert into lessons.topic_overviews as x (topic_id, title, body, status) values (d ->> 'topic', btrim(d ->> 'title'), d -> 'body', coalesce(d ->> 'status', 'draft'))
    on conflict (topic_id) do update set title = excluded.title, body = excluded.body, status = coalesce(d ->> 'status', x.status), version = x.version + 1, updated_at = now() returning * into o;
  when 'status' then
    update lessons.topic_overviews x set status = case when p ->> 'status' = 'published' then 'published' else 'draft' end, version = x.version + 1, updated_at = now() where x.topic_id = p ->> 'topic' returning * into o;
    if o.topic_id is null then perform qbank.fail('That introduction was not found.'); end if;
  else perform qbank.fail('Unknown action.');
  end case;
  perform qbank.log('page', 'topic/' || o.topic_id, o.version, case when action = 'status' then o.status else 'edited' end, to_jsonb(o));
  return public.topic_overview(o.topic_id);
end $$;

-- ------------------------------------------------------------------- access

revoke all on all functions in schema lessons from public, anon, authenticated;
do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = 'lessons' loop
    execute format('alter table lessons.%I enable row level security', t.tablename);
  end loop;
end $$;
revoke all on all tables in schema lessons from public, anon, authenticated;
revoke all on function public.lessons(text, jsonb), public.lesson_live(text, jsonb), public.overview_admin(text, jsonb) from public, anon;
grant execute on function public.lessons(text, jsonb), public.lesson_live(text, jsonb), public.overview_admin(text, jsonb) to authenticated;
revoke all on function public.topic_overview(text) from public;
grant execute on function public.topic_overview(text) to anon, authenticated;
