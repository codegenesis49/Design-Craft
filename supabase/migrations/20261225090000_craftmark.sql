-- CraftMark: an ML model that marks written and short answers.
--
-- How it fits together
--   * The model itself runs in the Edge Function supabase/functions/craftmark.
--     It turns answers into meaning vectors with gte-small (built into
--     Supabase, no API key, nothing leaves the project) and scores each
--     marking point with a classifier trained on teachers' marks.
--   * Its suggestion is stored on the response (ai_suggestion). Point-based
--     answers it is confident about also get auto_marks, so they are released
--     with the rest of the homework. Levels-based (6 and 9 mark) answers and
--     anything uncertain wait for the teacher, as before.
--   * Every mark a teacher gives a written answer becomes training data
--     (craftmark.examples) through a trigger. The administrator's page can
--     add example answers and retrain the model.
--
-- Everything lives in the private craftmark schema with no browser grants.
-- Browsers use public.craftmark(action, payload), which checks the caller.

create extension if not exists vector with schema extensions;
create extension if not exists pg_net with schema extensions;

create schema if not exists craftmark;
revoke all on schema craftmark from public, anon, authenticated;

-- ------------------------------------------------------------------ tables

-- Cached meaning vectors: mark-scheme text, and the sentences of example answers.
create table if not exists craftmark.vectors (
  question_id text not null,
  owner text not null check (owner in ('scheme', 'example')),
  ref text not null,
  part integer not null default 0,
  text text not null,
  sig text not null,
  embedding extensions.vector(384) not null,
  primary key (question_id, owner, ref, part)
);

-- Training data: answers with the marks a teacher gave them.
create table if not exists craftmark.examples (
  id bigint generated always as identity primary key,
  question_id text not null check (char_length(question_id) between 1 and 80),
  answer text not null check (char_length(btrim(answer)) between 1 and 6000),
  marks integer not null check (marks between 0 and 60),
  -- Marking points the answer earned, e.g. {"p1": true, "d1": false}, when known.
  points jsonb check (points is null or jsonb_typeof(points) = 'object'),
  source text not null check (source in ('teacher', 'exemplar', 'starter')),
  -- Where a teacher's mark came from: {"source": "homework", "attempt": "...", "position": 3}
  origin jsonb,
  note text check (note is null or char_length(note) <= 500),
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  embedded boolean not null default false
);
create unique index if not exists examples_origin_key on craftmark.examples
  ((origin ->> 'source'), (origin ->> 'attempt'), (origin ->> 'position')) where origin is not null;
create index if not exists examples_question on craftmark.examples (question_id);
create index if not exists examples_pending on craftmark.examples (id) where not embedded;

-- Each training run. The active row is the model in use.
create table if not exists craftmark.models (
  id bigint generated always as identity primary key,
  params jsonb not null,
  metrics jsonb not null default '{}',
  examples integer not null default 0,
  active boolean not null default false,
  trained_by uuid,
  created_at timestamptz not null default now()
);
create unique index if not exists models_one_active on craftmark.models (active) where active;

create table if not exists craftmark.settings (
  id boolean primary key default true check (id),
  enabled boolean not null default true,
  -- Release confident point-based marks to pupils without a teacher check.
  auto_release boolean not null default true,
  -- Levels-based (6 and 9 mark) answers: false means they always wait for a teacher.
  release_levels boolean not null default false,
  -- Lowest confidence that may be released. 0.8 is strict.
  min_confidence numeric not null default 0.8 check (min_confidence between 0.5 and 1),
  -- sha256 of the key the scheduled sweep sends.
  sweep_key_hash text,
  updated_by uuid,
  updated_at timestamptz not null default now()
);
insert into craftmark.settings (id) values (true) on conflict do nothing;

alter table craftmark.vectors enable row level security;
alter table craftmark.examples enable row level security;
alter table craftmark.models enable row level security;
alter table craftmark.settings enable row level security;
revoke all on all tables in schema craftmark from public, anon, authenticated;

-- The model's suggestion for a homework answer. Pupils never receive it:
-- homework.attempt_json only passes on auto_marks, teacher_marks and comment.
alter table homework.responses add column if not exists ai_suggestion jsonb;

-- ------------------------------------------------------------------ helpers

create or replace function craftmark.fail(msg text) returns void
language plpgsql set search_path = '' as $$
begin raise exception using message = msg, errcode = 'P0001'; end $$;

create or replace function craftmark.teacher() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not (public.is_teacher() or public.is_content_admin()) then
    perform craftmark.fail('Teacher access is required.');
  end if;
  return auth.uid();
end $$;

create or replace function craftmark.admin() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_content_admin() then perform craftmark.fail('Administrator access is required.'); end if;
  return auth.uid();
end $$;

-- The answer text of a saved response, whatever kind of question it is.
create or replace function craftmark.answer_text(kind text, response jsonb) returns text
language sql immutable set search_path = '' as $$
  select case
    when kind = 'written' then btrim(coalesce(response -> 'value' ->> 'text', ''))
    when kind = 'short' then btrim(coalesce((select string_agg(btrim(a), E'\n')
           from jsonb_array_elements_text(coalesce(response -> 'value' -> 'answers', '[]')) a
          where btrim(a) <> ''), ''))
    else '' end;
$$;

-- Fills in point labels the total mark settles on its own: none, all, or
-- (for point + development pairs) the point without its development.
create or replace function craftmark.implied_points(q jsonb, marks integer) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare pts jsonb := coalesce(q -> 'points', '[]'); n int := jsonb_array_length(coalesce(q -> 'points', '[]'));
begin
  if n = 0 or q -> 'answer' ? 'levels' then return null; end if;
  if marks = 0 then
    return (select jsonb_object_agg(p ->> 'id', false) from jsonb_array_elements(pts) p);
  end if;
  if n = (q ->> 'marks')::int and marks = n then
    return (select jsonb_object_agg(p ->> 'id', true) from jsonb_array_elements(pts) p);
  end if;
  if n = 2 and marks = 1 and pts -> 0 ->> 'tag' = 'point' and pts -> 1 ->> 'tag' = 'development' then
    return jsonb_build_object(pts -> 0 ->> 'id', true, pts -> 1 ->> 'id', false);
  end if;
  return null;
end $$;

-- A teacher's mark on a written or short homework answer becomes training data.
create or replace function craftmark.capture_homework() returns trigger
language plpgsql security definer set search_path = '' as $$
declare it homework.items; ans text; q jsonb;
begin
  if tg_op = 'INSERT' and new.teacher_marks is null then return new; end if;
  if tg_op = 'UPDATE' and new.teacher_marks is not distinct from old.teacher_marks then return new; end if;
  select i.* into it from homework.items i
    join homework.attempts a on a.set_id = i.set_id
   where a.id = new.attempt_id and i.position = new.position;
  if it.set_id is null or it.kind <> 'question' or it.body ->> 'kind' not in ('written', 'short') then return new; end if;
  if new.teacher_marks is null then
    delete from craftmark.examples e where e.origin ->> 'source' = 'homework'
       and e.origin ->> 'attempt' = new.attempt_id::text and e.origin ->> 'position' = new.position::text;
    return new;
  end if;
  ans := craftmark.answer_text(it.body ->> 'kind', new.response);
  if ans = '' or char_length(ans) > 6000 then return new; end if;
  q := it.body;
  insert into craftmark.examples (question_id, answer, marks, points, source, origin, created_by)
  values (it.ref, ans, least(new.teacher_marks, coalesce((q ->> 'marks')::int, new.teacher_marks)),
          craftmark.implied_points(q, new.teacher_marks), 'teacher',
          jsonb_build_object('source', 'homework', 'attempt', new.attempt_id, 'position', new.position),
          auth.uid())
  on conflict ((origin ->> 'source'), (origin ->> 'attempt'), (origin ->> 'position')) where origin is not null
  do update set answer = excluded.answer, marks = excluded.marks,
                -- Keep point labels a teacher ticked unless the total no longer fits them.
                points = case when craftmark.examples.points is not null
                                and (select count(*) from jsonb_each(craftmark.examples.points) x where x.value = 'true'::jsonb)
                                    >= least(excluded.marks, 1) and excluded.marks > 0
                              then craftmark.examples.points else excluded.points end,
                embedded = craftmark.examples.embedded and craftmark.examples.answer = excluded.answer,
                updated_at = now();
  return new;
end $$;

drop trigger if exists craftmark_capture on homework.responses;
create trigger craftmark_capture after insert or update of teacher_marks on homework.responses
  for each row execute function craftmark.capture_homework();

-- An example whose answer changed needs new vectors.
create or replace function craftmark.forget_vectors() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' or new.answer is distinct from old.answer then
    delete from craftmark.vectors v where v.owner = 'example' and v.ref = old.id::text;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
drop trigger if exists craftmark_forget on craftmark.examples;
create trigger craftmark_forget after update of answer or delete on craftmark.examples
  for each row execute function craftmark.forget_vectors();

-- What the Edge Function needs to know about one homework answer.
create or replace function craftmark.homework_job(aid uuid, pos integer) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('source', 'homework', 'attempt', r.attempt_id, 'position', r.position,
           'question_id', i.ref, 'question', i.body, 'response', r.response,
           'scenario', (select x from jsonb_array_elements(coalesce(s.scenarios, '[]')) x
                         where x ->> 'id' = i.body ->> 'scenario' limit 1))
    from homework.responses r
    join homework.attempts a on a.id = r.attempt_id
    join homework.sets s on s.id = a.set_id
    join homework.items i on i.set_id = a.set_id and i.position = r.position
   where r.attempt_id = aid and r.position = pos;
$$;

-- Answers waiting for the model: handed in, written or short, not yet marked by anyone.
create or replace view craftmark.pending as
  select r.attempt_id, r.position, a.set_id, s.teacher_id
    from homework.responses r
    join homework.attempts a on a.id = r.attempt_id and a.submitted_at is not null
    join homework.sets s on s.id = a.set_id
    join homework.items i on i.set_id = a.set_id and i.position = r.position
   where i.kind = 'question' and i.body ->> 'kind' in ('written', 'short')
     and r.ai_suggestion is null and r.teacher_marks is null and r.auto_marks is null
     and r.response is not null;
revoke all on craftmark.pending from public, anon, authenticated;

-- Saves the model's verdict. Marks are written only into an empty slot, so a
-- teacher's mark or the browser's rule-based mark is never overwritten.
create or replace function craftmark.save_homework(aid uuid, pos integer, suggestion jsonb, release boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update homework.responses r
     set ai_suggestion = suggestion,
         auto_marks = case when release and r.auto_marks is null and r.teacher_marks is null
                           then (suggestion ->> 'marks')::int else r.auto_marks end
   where r.attempt_id = aid and r.position = pos;
end $$;

revoke all on all functions in schema craftmark from public, anon, authenticated;

-- ------------------------------------------------------------- browser API

create or replace function public.craftmark(action text, payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p jsonb := coalesce(payload, '{}');
  uid uuid;
  st craftmark.settings;
  a homework.attempts;
  s homework.sets;
  it homework.items;
  n int;
  e craftmark.examples;
  admin boolean := public.is_content_admin();
begin
  case action

  when 'overview' then
    uid := craftmark.teacher();
    select * into st from craftmark.settings;
    return jsonb_build_object(
      'admin', admin,
      'settings', jsonb_build_object('enabled', st.enabled, 'auto_release', st.auto_release,
                    'release_levels', st.release_levels, 'min_confidence', st.min_confidence,
                    'updated_at', st.updated_at),
      'model', (select jsonb_build_object('id', m.id, 'metrics', m.metrics, 'examples', m.examples,
                  'created_at', m.created_at, 'version', m.params ->> 'version')
                  from craftmark.models m where m.active),
      'history', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'metrics', m.metrics,
                    'examples', m.examples, 'active', m.active, 'created_at', m.created_at) order by m.id desc), '[]')
                    from (select * from craftmark.models order by id desc limit 20) m),
      'examples', jsonb_build_object(
          'total', (select count(*) from craftmark.examples),
          'teacher', (select count(*) from craftmark.examples where source = 'teacher'),
          'exemplar', (select count(*) from craftmark.examples where source = 'exemplar'),
          'starter', (select count(*) from craftmark.examples where source = 'starter'),
          'questions', (select count(distinct question_id) from craftmark.examples),
          'pending_vectors', (select count(*) from craftmark.examples where not embedded)),
      'queue', (select count(*) from homework.responses r
                  join homework.attempts a on a.id = r.attempt_id
                  join homework.sets s on s.id = a.set_id
                 where s.teacher_id = uid and r.ai_suggestion is not null
                   and r.teacher_marks is null and r.auto_marks is null),
      'released', (select count(*) from homework.responses r
                  join homework.attempts a on a.id = r.attempt_id
                  join homework.sets s on s.id = a.set_id
                 where s.teacher_id = uid and r.ai_suggestion is not null
                   and r.teacher_marks is null and r.auto_marks is not null),
      'waiting', (select count(*) from craftmark.pending x where x.teacher_id = uid));

  -- Answers the model has suggested marks for. 'flagged' (default) waits for a
  -- teacher; 'released' were marked automatically and can be spot-checked.
  when 'queue' then
    uid := craftmark.teacher();
    return (select coalesce(jsonb_agg(x order by x ->> 'submitted_at', x ->> 'position'), '[]') from (
      select jsonb_build_object(
        'attempt', r.attempt_id, 'position', r.position, 'set', s.id, 'set_title', s.title,
        'pupil', homework.name_of(a.user_id), 'submitted_at', a.submitted_at,
        'question_id', i.ref, 'question', i.body, 'response', r.response,
        'auto_marks', r.auto_marks, 'suggestion', r.ai_suggestion) x
        from homework.responses r
        join homework.attempts a on a.id = r.attempt_id
        join homework.sets s on s.id = a.set_id
        join homework.items i on i.set_id = s.id and i.position = r.position
       where s.teacher_id = uid and r.ai_suggestion is not null and r.teacher_marks is null
         and (case when p ->> 'view' = 'released' then r.auto_marks is not null else r.auto_marks is null end)
         and (p ->> 'set' is null or s.id = (p ->> 'set')::uuid)
       order by a.submitted_at desc
       limit least(coalesce((p ->> 'limit')::int, 60), 200)) q);

  -- A teacher's mark for one answer. It is saved on the homework like any
  -- other teacher mark, and the trigger turns it into training data.
  when 'confirm' then
    uid := craftmark.teacher();
    select * into a from homework.attempts x where x.id = (p ->> 'attempt')::uuid;
    select * into s from homework.sets x where x.id = a.set_id and x.teacher_id = uid;
    if s.id is null then perform craftmark.fail('Answer not found.'); end if;
    if a.submitted_at is null then perform craftmark.fail('This pupil has not handed in yet.'); end if;
    select * into it from homework.items i where i.set_id = s.id and i.position = (p ->> 'position')::int;
    n := (p ->> 'marks')::int;
    if it.set_id is null then perform craftmark.fail('Answer not found.'); end if;
    if n is null or n not between 0 and it.marks then perform craftmark.fail('Marks out of range.'); end if;
    insert into homework.responses (attempt_id, position, teacher_marks, comment)
    values (a.id, it.position, n, left(coalesce(p ->> 'comment', ''), 2000))
    on conflict (attempt_id, position) do update
      set teacher_marks = excluded.teacher_marks,
          comment = case when p ? 'comment' then excluded.comment else homework.responses.comment end;
    if jsonb_typeof(p -> 'points') = 'object' then
      update craftmark.examples x set points = p -> 'points', updated_at = now()
       where x.origin ->> 'source' = 'homework' and x.origin ->> 'attempt' = a.id::text
         and x.origin ->> 'position' = it.position::text;
    end if;
    return jsonb_build_object('saved', true);

  -- Written and short questions in the bank, with how much training data each has.
  when 'questions' then
    uid := craftmark.teacher();
    return (select coalesce(jsonb_agg(jsonb_build_object(
              'id', q.id, 'kind', q.kind, 'marks', q.marks, 'prompt', q.prompt, 'unit', q.unit_id,
              'topic', q.topic_id, 'source', q.source, 'levels', q.answer ? 'levels',
              'examples', (select count(*) from craftmark.examples e where e.question_id = q.id),
              'teacher', (select count(*) from craftmark.examples e where e.question_id = q.id and e.source = 'teacher'))
              order by q.unit_id, q.position, q.id), '[]')
              from qbank.questions q
             where q.kind in ('written', 'short') and q.status <> 'archived'
               and (p ->> 'search' is null or q.prompt ilike '%' || (p ->> 'search') || '%' or q.id ilike (p ->> 'search') || '%'
                    or coalesce(q.source, '') ilike '%' || (p ->> 'search') || '%'));

  when 'question' then
    uid := craftmark.teacher();
    return (select qbank.question_json(q) || jsonb_build_object(
              'scenario_json', (select qbank.scenario_json(y) from qbank.scenarios y where y.id = q.scenario_id),
              'examples', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'answer', e.answer, 'marks', e.marks,
                    'points', e.points, 'source', e.source, 'note', e.note, 'created_at', e.created_at,
                    'embedded', e.embedded) order by e.marks desc, e.id), '[]')
                    from craftmark.examples e where e.question_id = q.id))
              from qbank.questions q where q.id = p ->> 'id');

  when 'add_example', 'update_example' then
    uid := craftmark.admin();
    if action = 'update_example' then
      select * into e from craftmark.examples x where x.id = (p ->> 'id')::bigint;
      if e.id is null then perform craftmark.fail('Example not found.'); end if;
    else
      if not exists (select 1 from qbank.questions q where q.id = p ->> 'question_id' and q.kind in ('written', 'short')) then
        perform craftmark.fail('Choose a written or short-answer question.');
      end if;
    end if;
    n := (p ->> 'marks')::int;
    if n is null or n < 0 or n > (select q.marks from qbank.questions q where q.id = coalesce(e.question_id, p ->> 'question_id')) then
      perform craftmark.fail('Marks out of range.');
    end if;
    if btrim(coalesce(p ->> 'answer', '')) = '' then perform craftmark.fail('Write the example answer.'); end if;
    if action = 'add_example' then
      insert into craftmark.examples (question_id, answer, marks, points, source, note, created_by)
      values (p ->> 'question_id', left(btrim(p ->> 'answer'), 6000), n,
              case when jsonb_typeof(p -> 'points') = 'object' then p -> 'points' end,
              case when p ->> 'source' = 'starter' then 'starter' else 'exemplar' end,
              nullif(left(coalesce(p ->> 'note', ''), 500), ''), uid)
      returning * into e;
    else
      update craftmark.examples set answer = left(btrim(p ->> 'answer'), 6000), marks = n,
             points = case when jsonb_typeof(p -> 'points') = 'object' then p -> 'points' end,
             note = nullif(left(coalesce(p ->> 'note', ''), 500), ''),
             embedded = embedded and answer = left(btrim(p ->> 'answer'), 6000), updated_at = now()
       where id = e.id returning * into e;
    end if;
    return jsonb_build_object('id', e.id);

  when 'delete_example' then
    uid := craftmark.admin();
    delete from craftmark.examples where id = (p ->> 'id')::bigint;
    get diagnostics n = row_count;
    return jsonb_build_object('deleted', n);

  -- Clears every starter example (the samples shipped to train the first model).
  when 'delete_starters' then
    uid := craftmark.admin();
    delete from craftmark.examples where source = 'starter';
    get diagnostics n = row_count;
    return jsonb_build_object('deleted', n);

  when 'settings' then
    uid := craftmark.admin();
    update craftmark.settings set
      enabled = coalesce((p ->> 'enabled')::boolean, enabled),
      auto_release = coalesce((p ->> 'auto_release')::boolean, auto_release),
      release_levels = coalesce((p ->> 'release_levels')::boolean, release_levels),
      min_confidence = least(1, greatest(0.5, coalesce((p ->> 'min_confidence')::numeric, min_confidence))),
      updated_by = uid, updated_at = now()
     where id;
    return public.craftmark('overview', '{}');

  -- Go back to an earlier training run.
  when 'activate_model' then
    uid := craftmark.admin();
    if not exists (select 1 from craftmark.models where id = (p ->> 'id')::bigint) then
      perform craftmark.fail('Model not found.');
    end if;
    update craftmark.models set active = false where active;
    update craftmark.models set active = true where id = (p ->> 'id')::bigint;
    return public.craftmark('overview', '{}');

  else
    perform craftmark.fail('Unknown action.');
  end case;
  return null;
end $$;

revoke all on function public.craftmark(text, jsonb) from public;
grant execute on function public.craftmark(text, jsonb) to authenticated;
