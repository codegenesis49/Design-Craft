-- Quick Marks: a record of every test, help beside each question, and shared
-- terminology and diagrams that an administrator can correct.
-- NOT APPLIED to production. Adds columns, tables and functions; it changes no
-- question, paper or pupil answer. Safe to run again. Needs 20261225120000.

-- ----------------------------------------------------------- questions, papers

-- What a question links to: {"lesson":{"spec","section"}, "terms":[id],
-- "cards":[id], "simpler":id, "family":text, "replaces":[id]}. Changing a link
-- does not make a new version, because the question itself is the same.
alter table qbank.questions add column if not exists extras jsonb not null default '{}'
  check (jsonb_typeof(extras) = 'object' and octet_length(extras::text) <= 4000);
-- Hints, lessons and terminology during exam conditions: a teacher's choice.
alter table qbank.papers add column if not exists allow_help boolean not null default false;

-- An explanation for each pair, and one diagram for each name.
update qbank.question_types set answer_fields = answer_fields || '{"whys":{"type":"array"}}' where kind = 'match';
update qbank.question_types set content_fields = content_fields || '{"gallery":{"type":"array","min":2}}' where kind = 'label';

create or replace function qbank.question_touch() returns trigger
language plpgsql set search_path = '' as $$
declare a jsonb; b jsonb; act text;
  meta constant text[] := array['status','version','position','reviewed_at','published_at','created_by','updated_by','created_at','updated_at','family_id','variant','extras'];
begin
  if tg_op = 'UPDATE' then
    if new.id <> old.id then raise exception 'Question IDs are permanent'; end if;
    a := to_jsonb(new) - meta; b := to_jsonb(old) - meta;
    if a = b and new.status = old.status and new.extras = old.extras then return new; end if;
    new.version := old.version + (a <> b)::int;
    act := case when a <> b then 'edited' when new.status = old.status then 'links edited' when new.status = 'published' then 'published'
                when old.status = 'published' then 'unpublished' else new.status end;
  else
    act := 'created';
  end if;
  new.updated_at := clock_timestamp();
  new.published_at := case when new.status = 'published' then coalesce(new.published_at, now()) end;
  perform qbank.log('question', new.id, new.version, act, to_jsonb(new));
  return new;
end $$;

-- As before, with the new columns.
create or replace function qbank.question_json(q qbank.questions) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
      'id', q.id, 'course', u.course_id, 'unit', q.unit_id, 'topic', q.topic_id, 'subtopic', q.subtopic_id,
      'spec', q.spec_ref, 'kind', q.kind, 'style', q.style, 'section', q.section, 'format', q.format,
      'prompt', q.prompt, 'scenario', q.scenario_id, 'difficulty', q.difficulty, 'command', q.command_word,
      'marks', q.marks, 'group', q.group_label, 'part', q.part_label, 'assets', q.assets,
      'model', q.model_answer, 'points', q.marking_points, 'accepted', q.accepted,
      'misconceptions', q.misconceptions, 'improve', q.improve, 'tags', q.tags, 'hints', q.hints,
      'extras', nullif(q.extras, '{}'), 'family', coalesce(q.extras ->> 'family', q.family_id), 'source', q.source, 'provenance', q.provenance, 'status', q.status, 'visibility', q.visibility,
      'version', q.version, 'position', q.position, 'reviewed_at', q.reviewed_at, 'updated_at', q.updated_at))
    -- Outside strip_nulls: null placeholders in content are meaningful.
    || jsonb_build_object('content', q.content, 'answer', q.answer)
    from qbank.units u where u.id = q.unit_id;
$$;

create or replace function qbank.redact(q jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select (q - array['answer','model','points','accepted','misconceptions','improve','tags','hints',
                    'source','provenance','status','reviewed_at','updated_at','position','extras','family'])
      || case when q ->> 'kind' = 'label' or (q ->> 'kind' = 'table' and coalesce(q ->> 'format', '') <> 'F06')
              then jsonb_build_object('content', (q -> 'content') - 'bank') else '{}' end;
$$;

create or replace function qbank.stub_json(q qbank.questions) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
      'id', q.id, 'course', u.course_id, 'unit', q.unit_id, 'topic', q.topic_id, 'subtopic', q.subtopic_id,
      'spec', q.spec_ref, 'kind', q.kind, 'style', q.style, 'section', q.section, 'format', q.format,
      'scenario', q.scenario_id, 'difficulty', q.difficulty, 'command', q.command_word, 'marks', q.marks,
      'group', q.group_label, 'part', q.part_label, 'version', q.version,
      'family', coalesce(q.extras ->> 'family', q.family_id), 'replaces', q.extras -> 'replaces',
      'tags', (select coalesce(jsonb_agg(distinct t), '[]') from (
                 select unnest(q.tags) t union
                 select x.value from jsonb_each_text(case when jsonb_typeof(q.answer -> 'traps') = 'object'
                                                          then q.answer -> 'traps' else '{}' end) x) y),
      'auto', case when q.kind in ('written', 'practical') then false
                   when q.kind = 'short' then coalesce((q.content ->> 'auto')::boolean, false)
                   when q.kind = 'table' then not jsonb_path_exists(q.answer, '$.rows[*][*].text')
                   else true end))
    from qbank.units u where u.id = q.unit_id;
$$;

create or replace function qbank.paper_json(p qbank.papers) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'course', p.course_id, 'unit', p.unit_id, 'series', p.series, 'number', p.number, 'title', p.title,
    'subtitle', p.subtitle, 'support', p.support, 'difficulty', p.difficulty, 'minutes', p.minutes,
    'marks', p.total_marks, 'structure', p.structure, 'source', p.source, 'status', p.status,
    'visibility', p.visibility, 'feedback', p.feedback, 'released', p.feedback_released_at is not null,
    'version', p.version, 'updated_at', p.updated_at,
    'questions', (select count(*) from qbank.paper_questions x where x.paper_id = p.id),
    'allow_help', p.allow_help,
    'sections', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'title', s.title, 'letter', s.exam_section, 'intro', s.intro, 'context', s.scenario_id,
        'items', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', x.question_id, 'number', x.number, 'part', x.part))
                                            order by x.position), '[]')
                    from qbank.paper_questions x where x.paper_id = p.id and x.section = s.position)))
        order by s.position), '[]') from qbank.paper_sections s where s.paper_id = p.id));
$$;

create or replace function qbank.put_question(d jsonb, expected integer, st text) returns qbank.questions
language plpgsql set search_path = '' as $$
declare q qbank.questions; old qbank.questions; bad text[]; r record;
begin
  select * into old from qbank.questions where id = d ->> 'id' for update;
  if old.id is not null and expected is null then
    perform qbank.fail(format('A question with the ID %s already exists.', old.id));
  elsif old.id is not null and expected <> old.version then
    perform qbank.fail('Someone else changed this question. Reload it before saving.');
  elsif old.id is null and expected is not null then
    perform qbank.fail('Question not found.');
  end if;
  q := old;
  q.id := coalesce(old.id, nullif(btrim(d ->> 'id'), ''), 'q-' || replace(gen_random_uuid()::text, '-', ''));
  q.unit_id := d ->> 'unit'; q.topic_id := d ->> 'topic'; q.subtopic_id := d ->> 'subtopic'; q.spec_ref := d ->> 'spec';
  q.kind := d ->> 'kind'; q.style := coalesce(d ->> 'style', 'exam');
  q.section := nullif(d ->> 'section', ''); q.format := nullif(d ->> 'format', '');
  q.prompt := coalesce(d ->> 'prompt', ''); q.scenario_id := nullif(d ->> 'scenario', '');
  q.difficulty := coalesce((d ->> 'difficulty')::int, 1); q.command_word := nullif(d ->> 'command', '');
  q.marks := coalesce((d ->> 'marks')::int, 1);
  q.group_label := nullif(d ->> 'group', ''); q.part_label := nullif(d ->> 'part', '');
  q.content := coalesce(d -> 'content', '{}'); q.answer := coalesce(d -> 'answer', '{}');
  q.accepted := coalesce(d -> 'accepted', '[]'); q.model_answer := nullif(d ->> 'model', '');
  q.marking_points := coalesce(d -> 'points', '[]');
  q.misconceptions := qbank.texts(d -> 'misconceptions'); q.improve := nullif(d ->> 'improve', '');
  q.tags := qbank.texts(d -> 'tags'); q.hints := qbank.texts(d -> 'hints');
  q.assets := coalesce(d -> 'assets', '[]'); q.source := coalesce(d ->> 'source', '');
  q.provenance := coalesce(d -> 'provenance', old.provenance, '{}');
  -- Links to lessons, terms and cards. An editor that does not send them keeps them.
  q.extras := coalesce(d -> 'extras', old.extras, '{}');
  q.visibility := coalesce(d ->> 'visibility', 'practice');
  q.status := coalesce(st, old.status, 'draft');
  q.version := coalesce(old.version, 1);
  q.position := coalesce(old.position, (d ->> 'position')::int,
    (select coalesce(max(position), 0) + 1 from qbank.questions));
  q.created_at := coalesce(old.created_at, now()); q.updated_at := now();
  q.created_by := coalesce(old.created_by, auth.uid()); q.updated_by := auth.uid();
  if q.unit_id is null or q.topic_id is null or q.subtopic_id is null or q.spec_ref is null then
    perform qbank.fail('Choose a unit, topic, sub-topic and specification reference.');
  end if;
  if not exists (select 1 from qbank.spec_refs s where s.unit_id = q.unit_id and s.code = q.spec_ref and s.topic_id = q.topic_id) then
    perform qbank.fail(format('Specification reference %s is not part of that topic.', q.spec_ref));
  end if;
  if not exists (select 1 from qbank.subtopics s where s.id = q.subtopic_id and s.topic_id = q.topic_id) then
    perform qbank.fail('That sub-topic is not part of the topic.');
  end if;
  bad := qbank.question_problems(q, q.status <> 'draft');
  if cardinality(bad) > 0 then perform qbank.fail(array_to_string(bad, ' ')); end if;
  -- Answers that have been public cannot become secret.
  if old.visibility = 'practice' and q.visibility = 'protected' and exists (
      select 1 from qbank.revisions v where v.entity = 'question' and v.entity_id = q.id
         and v.snapshot ->> 'status' = 'published' and v.snapshot ->> 'visibility' = 'practice') then
    perform qbank.fail('This question has already been public, so it cannot be protected. Duplicate and reword it instead.');
  end if;
  if old.id is null then
    insert into qbank.questions select q.* returning * into q;
  else
    update qbank.questions x set (unit_id, topic_id, subtopic_id, spec_ref, kind, style, section, format, prompt, scenario_id,
        difficulty, command_word, marks, group_label, part_label, content, answer, accepted, model_answer, marking_points,
        misconceptions, improve, tags, hints, assets, source, provenance, extras, visibility, status, updated_by, reviewed_at)
      = (q.unit_id, q.topic_id, q.subtopic_id, q.spec_ref, q.kind, q.style, q.section, q.format, q.prompt, q.scenario_id,
        q.difficulty, q.command_word, q.marks, q.group_label, q.part_label, q.content, q.answer, q.accepted, q.model_answer, q.marking_points,
        q.misconceptions, q.improve, q.tags, q.hints, q.assets, q.source, q.provenance, q.extras, q.visibility, q.status, q.updated_by, q.reviewed_at)
     where x.id = q.id returning * into q;
    perform qbank.guard_papers(array[q.id]);
  end if;
  return q;
end $$;

create or replace function qbank.put_paper(d jsonb, expected integer) returns qbank.papers
language plpgsql set search_path = '' as $$
declare p qbank.papers; before jsonb; s jsonb; x jsonb; i integer := 0; j integer; bad text[];
begin
  select * into p from qbank.papers where id = d ->> 'id' for update;
  if p.id is not null and expected is null then perform qbank.fail(format('A paper with the ID %s already exists.', p.id));
  elsif p.id is not null and expected <> p.version then perform qbank.fail('Someone else changed this paper. Reload it before saving.');
  elsif p.id is null and expected is not null then perform qbank.fail('Paper not found.');
  end if;
  if jsonb_typeof(d -> 'sections') is distinct from 'array' then perform qbank.fail('A paper needs sections.'); end if;
  if p.visibility = 'practice' and d ->> 'visibility' = 'protected' and p.published_at is not null then
    perform qbank.fail('This paper has already been public, so it cannot be protected.');
  end if;
  if p.id is null then
    insert into qbank.papers (id, course_id, unit_id, series, title, created_by)
    values (coalesce(nullif(btrim(d ->> 'id'), ''), 'paper-' || replace(gen_random_uuid()::text, '-', '')),
      (select course_id from qbank.units where id = d ->> 'unit'), d ->> 'unit', d ->> 'series', d ->> 'title', auth.uid())
    returning * into p;
  else
    before := qbank.paper_json(p);
  end if;
  update qbank.papers y set
    unit_id = d ->> 'unit', course_id = (select course_id from qbank.units where id = d ->> 'unit'),
    series = d ->> 'series', number = coalesce((d ->> 'number')::int, 1), title = d ->> 'title',
    subtitle = coalesce(d ->> 'subtitle', ''), support = coalesce(d ->> 'support', 'none'),
    difficulty = coalesce(d ->> 'difficulty', 'standard'), minutes = coalesce((d ->> 'minutes')::int, 90),
    total_marks = coalesce((d ->> 'marks')::int, 70), structure = coalesce(d -> 'structure', '{}'),
    source = coalesce(d ->> 'source', ''), visibility = coalesce(d ->> 'visibility', 'practice'),
    feedback = coalesce(d ->> 'feedback', 'on_release'), allow_help = coalesce((d ->> 'allow_help')::boolean, false), updated_by = auth.uid(), updated_at = clock_timestamp()
   where y.id = p.id;
  delete from qbank.paper_questions where paper_id = p.id;
  delete from qbank.paper_sections where paper_id = p.id;
  for s in select * from jsonb_array_elements(d -> 'sections') loop
    i := i + 1; j := 0;
    insert into qbank.paper_sections (paper_id, position, title, exam_section, intro, scenario_id)
    values (p.id, i, coalesce(s ->> 'title', ''), nullif(s ->> 'letter', ''), nullif(s ->> 'intro', ''), nullif(s ->> 'context', ''));
    for x in select * from jsonb_array_elements(coalesce(s -> 'items', '[]')) loop
      j := j + 1;
      insert into qbank.paper_questions (paper_id, section, position, question_id, number, part)
      values (p.id, i, j, x ->> 'id', nullif(x ->> 'number', ''), nullif(x ->> 'part', ''));
    end loop;
  end loop;
  select * into p from qbank.papers where id = p.id;
  if before is not null and before - array['updated_at','version'] <> qbank.paper_json(p) - array['updated_at','version'] then
    update qbank.papers set version = version + 1 where id = p.id returning * into p;
  end if;
  if p.status <> 'draft' then
    bad := qbank.paper_problems(p.id);
    if cardinality(bad) > 0 and p.status = 'published' then
      perform qbank.fail(array_to_string(bad, ' ') || ' Unpublish the paper to save unfinished changes.');
    end if;
  end if;
  if before is null or before ->> 'version' <> p.version::text then
    perform qbank.log('paper', p.id, p.version, case when before is null then 'created' else 'edited' end, qbank.paper_json(p));
  end if;
  return p;
end $$;

-- ------------------------------------------------- terminology and diagrams

create table if not exists qbank.terms (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9-]{0,59}$'),
  term text not null check (char_length(btrim(term)) between 1 and 80),
  aliases text[] not null default '{}' check (cardinality(aliases) <= 12),
  definition text not null check (char_length(btrim(definition)) between 1 and 500),
  example text check (char_length(example) <= 300),
  course_id text references qbank.courses (id),
  specs text[] not null default '{}' check (cardinality(specs) <= 12),
  status text not null default 'draft' check (status in ('draft', 'published')),
  version int not null default 1,
  updated_by uuid,
  updated_at timestamptz not null default now()
);
-- Drawings are SVG text. Pages show them as pictures, where scripts cannot run
-- and nothing can be fetched; the check is a second lock on the same door.
create table if not exists qbank.diagrams (
  name text primary key check (name ~ '^[a-z0-9][a-z0-9-]{0,59}$'),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  alt text not null check (char_length(btrim(alt)) between 10 and 1500),
  svg text not null check (octet_length(svg) <= 200000 and svg ~ '^\s*<svg[\s>]' and svg ~ '</svg>\s*$'
    and svg !~* '<(script|foreignobject|iframe|image|use)\y' and svg !~* '\son[a-z]+\s*=' and svg !~* '(javascript:|@import|url\(\s*[''"]?\s*(https?:|//|data:))' and svg !~* 'href\s*='),
  version int not null default 1,
  updated_by uuid,
  updated_at timestamptz not null default now()
);
alter table lessons.topic_pages add column if not exists version int not null default 1;
alter table qbank.revisions drop constraint if exists revisions_entity_check;
alter table qbank.revisions add constraint revisions_entity_check
  check (entity in ('question', 'scenario', 'paper', 'flashcard', 'term', 'diagram', 'page'));

create or replace function qbank.term_json(t qbank.terms) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', t.id, 'term', t.term, 'aliases', t.aliases, 'definition', t.definition,
    'example', t.example, 'course', t.course_id, 'specs', t.specs, 'status', t.status, 'version', t.version, 'updated_at', t.updated_at));
$$;

-- Definitions for everyone, and which drawings are kept here (name: version).
create or replace function public.examprep_learning() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'terms', (select coalesce(jsonb_agg(qbank.term_json(t) - array['status', 'version', 'updated_at', 'course'] order by t.term), '[]')
                from qbank.terms t where t.status = 'published'),
    'diagrams', (select coalesce(jsonb_object_agg(d.name, d.version), '{}') from qbank.diagrams d));
$$;
create or replace function public.examprep_diagrams(names text[]) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', d.name, 'title', d.title, 'alt', d.alt, 'svg', d.svg, 'version', d.version)), '[]')
    from qbank.diagrams d where d.name = any (names[1:12]);
$$;
revoke all on function public.examprep_learning() from public;
revoke all on function public.examprep_diagrams(text[]) from public;
grant execute on function public.examprep_learning() to anon, authenticated;
grant execute on function public.examprep_diagrams(text[]) to anon, authenticated;

-- ------------------------------------------------------------ tests taken

-- One row for each Quick Marks test, private to the learner. The body holds
-- the topic filters, the questions in order with the version asked, answers,
-- marks and help used. A finished test never changes.
create table if not exists qbank.quick_sessions (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null check (id ~ '^[A-Za-z0-9-]{8,60}$'),
  course_id text not null references qbank.courses (id),
  status text not null check (status in ('open', 'finished')),
  score int not null default 0 check (score >= 0),
  max_score int not null default 0 check (max_score >= score),
  questions int not null check (questions between 1 and 1000),
  started_at timestamptz not null,
  finished_at timestamptz,
  updated_at timestamptz not null,
  saved_at timestamptz not null default now(),
  body jsonb not null check (jsonb_typeof(body) = 'object' and octet_length(body::text) <= 1000000),
  primary key (user_id, id),
  check ((status = 'finished') = (finished_at is not null))
);
create index if not exists quick_sessions_recent_idx on qbank.quick_sessions (user_id, started_at desc);

create or replace function public.examprep_quick(action text, payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  p jsonb := coalesce(payload, '{}');
  s jsonb; have qbank.quick_sessions; n int; want text[]; fresh text[];
begin
  if not qbank.is_member() then perform qbank.fail('Sign in to keep your tests.'); end if;
  case action
  when 'list' then
    return (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'status', x.status, 'updated', x.updated_at) order by x.started_at desc), '[]')
              from qbank.quick_sessions x where x.user_id = uid);

  when 'get' then
    if jsonb_typeof(p -> 'ids') is distinct from 'array' or jsonb_array_length(p -> 'ids') > 25 then perform qbank.fail('Ask for up to 25 tests at a time.'); end if;
    return (select coalesce(jsonb_agg(x.body), '[]') from qbank.quick_sessions x where x.user_id = uid and x.id = any (qbank.texts(p -> 'ids')));

  when 'save' then
    s := p -> 'session';
    if jsonb_typeof(s -> 'questions') is distinct from 'array' or s ->> 'id' is null then perform qbank.fail('That is not a test.'); end if;
    perform pg_advisory_xact_lock(hashtextextended('qbank.quick:' || uid, 0));
    select * into have from qbank.quick_sessions x where x.user_id = uid and x.id = s ->> 'id';
    -- A finished test stays as it is, and an older copy never replaces a newer one.
    if have.status = 'finished' or have.updated_at > (s ->> 'updatedAt')::timestamptz then
      return jsonb_build_object('saved', false, 'status', have.status);
    end if;
    if have.id is null then
      select count(*) into n from qbank.quick_sessions x where x.user_id = uid;
      if n >= 2000 then perform qbank.fail('You have reached the limit of 2000 saved tests.'); end if;
    end if;
    insert into qbank.quick_sessions as t (user_id, id, course_id, status, score, max_score, questions, started_at, finished_at, updated_at, body)
    select uid, s ->> 'id', s ->> 'course', s ->> 'status', coalesce(sum(least(coalesce((q ->> 'score')::int, 0), (q ->> 'max')::int)), 0), sum((q ->> 'max')::int), count(*),
           (s ->> 'startedAt')::timestamptz, (s ->> 'finishedAt')::timestamptz, (s ->> 'updatedAt')::timestamptz, s
      from jsonb_array_elements(s -> 'questions') q
    on conflict (user_id, id) do update set status = excluded.status, score = excluded.score, max_score = excluded.max_score,
      finished_at = excluded.finished_at, updated_at = excluded.updated_at, saved_at = now(), body = excluded.body;
    return jsonb_build_object('saved', true, 'status', s ->> 'status');

  -- Questions as they were when they were answered, for looking back. Only
  -- versions that were open to pupils, and they count towards the daily limit.
  when 'versions' then
    if jsonb_typeof(p -> 'questions') is distinct from 'array' or jsonb_array_length(p -> 'questions') > 80 then perform qbank.fail('Ask for up to 80 questions at a time.'); end if;
    select coalesce(array_agg(distinct x ->> 'id'), '{}') into want from jsonb_array_elements(p -> 'questions') x;
    if not exists (select 1 from auth.users u where u.id = uid and (u.raw_app_meta_data ->> 'itcraft_role' = 'teacher' or u.raw_app_meta_data ->> 'itcraft_admin' = 'true')) then
      perform pg_advisory_xact_lock(hashtextextended('qbank.opened:' || uid, 0));
      fresh := array(select w from unnest(want) w where exists (select 1 from qbank.questions q where q.id = w)
                        and not exists (select 1 from qbank.opened o where o.user_id = uid and o.day = current_date and o.question_id = w));
      select count(*) into n from qbank.opened o where o.user_id = uid and o.day = current_date;
      if n + cardinality(fresh) > 150 then perform qbank.fail('You have opened today''s limit of 150 different questions. Try again tomorrow.'); end if;
      insert into qbank.opened (user_id, day, question_id) select uid, current_date, unnest(fresh) on conflict do nothing;
    end if;
    return (select coalesce(jsonb_agg(qbank.question_json(jsonb_populate_record(null::qbank.questions, r.snapshot || jsonb_build_object('version', r.version)))
                                      - array['provenance', 'reviewed_at', 'updated_at', 'position']), '[]')
      from jsonb_array_elements(p -> 'questions') x cross join lateral (
        select v.snapshot, v.version from qbank.revisions v
         where v.entity = 'question' and v.entity_id = x ->> 'id' and v.version = (x ->> 'v')::int
           and v.snapshot ->> 'status' = 'published' and v.snapshot ->> 'visibility' = 'practice'
         order by v.id desc limit 1) r);
  else perform qbank.fail('Unknown action.');
  end case;
  return null;
end $$;
revoke all on function public.examprep_quick(text, jsonb) from public, anon;
grant execute on function public.examprep_quick(text, jsonb) to authenticated;

-- -------------------------------------------------------- content management

create or replace function qbank.page_json(g lessons.topic_pages) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('unit', g.unit_id, 'spec', g.spec_ref, 'title', g.title, 'body', g.body, 'guidance', g.guidance,
                            'status', g.status, 'version', g.version, 'updated_at', g.updated_at);
$$;

create or replace function public.learning_admin(action text, payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p jsonb := coalesce(payload, '{}');
  d jsonb; t qbank.terms; g qbank.diagrams; w lessons.topic_pages; n int := 0; st text := p ->> 'status';
begin
  if not public.is_content_admin() then perform qbank.fail('Administrator access is required.'); end if;
  perform set_config('qbank.note', left(coalesce(p ->> 'note', ''), 300), true);
  if st is not null and st not in ('draft', 'published') then perform qbank.fail('Unknown status.'); end if;
  case action
  when 'terms' then
    return (select coalesce(jsonb_agg(qbank.term_json(x) order by lower(x.term)), '[]') from qbank.terms x where x.course_id = p ->> 'course' or x.course_id is null);

  when 'save_term' then
    d := p -> 'term';
    select * into t from qbank.terms x where x.id = d ->> 'id' for update;
    if (p ->> 'expected')::int is distinct from t.version then
      perform qbank.fail(case when p ->> 'expected' is null then 'That ID is already used.' else 'Someone else changed this term. Reload it before saving.' end);
    end if;
    insert into qbank.terms as x (id, term, aliases, definition, example, course_id, specs, status, updated_by)
    values (d ->> 'id', btrim(d ->> 'term'), qbank.texts(d -> 'aliases'), btrim(d ->> 'definition'), nullif(btrim(d ->> 'example'), ''),
            nullif(d ->> 'course', ''), qbank.texts(d -> 'specs'), coalesce(d ->> 'status', 'draft'), auth.uid())
    on conflict (id) do update set term = excluded.term, aliases = excluded.aliases, definition = excluded.definition, example = excluded.example,
      course_id = excluded.course_id, specs = excluded.specs, status = coalesce(d ->> 'status', x.status), version = x.version + 1, updated_by = auth.uid(), updated_at = now()
    returning * into t;
    perform qbank.log('term', t.id, t.version, case when t.version = 1 then 'created' else 'edited' end, qbank.term_json(t) || jsonb_build_object('title', t.term));
    return qbank.term_json(t);

  when 'set_term_status' then
    for t in update qbank.terms x set status = st, version = version + 1, updated_by = auth.uid(), updated_at = now()
              where x.id = any (qbank.texts(p -> 'ids')) and x.status <> st returning * loop
      perform qbank.log('term', t.id, t.version, case when st = 'published' then 'published' else 'unpublished' end, qbank.term_json(t) || jsonb_build_object('title', t.term));
      n := n + 1;
    end loop;
    return jsonb_build_object('changed', n);

  when 'diagrams' then
    return (select coalesce(jsonb_agg(jsonb_build_object('name', x.name, 'title', x.title, 'alt', x.alt, 'svg', x.svg, 'version', x.version, 'updated_at', x.updated_at,
        'questions', (select coalesce(jsonb_agg(q.id order by q.id), '[]') from qbank.questions q where strpos(q.assets::text || q.content::text, '"' || x.name || '"') > 0),
        'pages', (select coalesce(jsonb_agg(l.spec_ref order by l.spec_ref), '[]') from lessons.topic_pages l where strpos(l.body::text, '"' || x.name || '"') > 0))
      order by x.title), '[]') from qbank.diagrams x);

  when 'save_diagram' then
    d := p -> 'diagram';
    select * into g from qbank.diagrams x where x.name = d ->> 'name' for update;
    if (p ->> 'expected')::int is distinct from g.version then
      perform qbank.fail(case when p ->> 'expected' is null then 'That name is already used.' else 'Someone else changed this diagram. Reload it before saving.' end);
    end if;
    begin
      insert into qbank.diagrams as x (name, title, alt, svg, updated_by)
      values (d ->> 'name', btrim(d ->> 'title'), btrim(d ->> 'alt'), d ->> 'svg', auth.uid())
      on conflict (name) do update set title = excluded.title, alt = excluded.alt, svg = excluded.svg, version = x.version + 1, updated_by = auth.uid(), updated_at = now()
      returning * into g;
    exception when check_violation then
      perform qbank.fail('A diagram needs a short name, a title, a description of at least 10 characters, and an SVG drawing under 200 KB without scripts, links or outside images.');
    end;
    perform qbank.log('diagram', g.name, g.version, case when g.version = 1 then 'created' else 'edited' end, to_jsonb(g));
    return to_jsonb(g);

  -- Every specification point with its page and the questions that rely on it.
  when 'pages' then
    return (select coalesce(jsonb_agg(jsonb_build_object('unit', r.unit_id, 'spec', r.code, 'title', r.title,
        'page', case when l.unit_id is not null then jsonb_build_object('title', l.title, 'status', l.status, 'version', l.version, 'updated_at', l.updated_at,
                   'sections', (select coalesce(jsonb_agg(x ->> 'heading'), '[]') from jsonb_array_elements(coalesce(l.body -> 'sections', '[]')) x)) end,
        'questions', (select count(*) from qbank.questions q where q.unit_id = r.unit_id and q.spec_ref = r.code and q.status = 'published'),
        'unhinted', (select count(*) from qbank.questions q where q.unit_id = r.unit_id and q.spec_ref = r.code and q.status = 'published' and q.hints = '{}'),
        -- Questions that name a section the page does not have.
        'broken', (select coalesce(jsonb_agg(q.id order by q.id), '[]') from qbank.questions q where q.unit_id = r.unit_id and q.spec_ref = r.code
                     and q.extras #>> '{lesson,section}' is not null and not exists (
                       select 1 from lessons.topic_pages y, jsonb_array_elements(coalesce(y.body -> 'sections', '[]')) x
                        where y.unit_id = r.unit_id and y.spec_ref = coalesce(q.extras #>> '{lesson,spec}', r.code) and lower(x ->> 'heading') = lower(q.extras #>> '{lesson,section}'))),
        'cards', (select count(*) from public.examprep_flashcards f where f.qualification = u.course_id and f.spec = r.code and f.published),
        'terms', (select count(*) from qbank.terms x where x.course_id = u.course_id and r.code = any (x.specs) and x.status = 'published'))
      order by u.position, r.position), '[]')
      from qbank.spec_refs r join qbank.units u on u.id = r.unit_id left join lessons.topic_pages l on l.unit_id = r.unit_id and l.spec_ref = r.code
     where u.course_id = p ->> 'course');

  when 'page' then
    select * into w from lessons.topic_pages x where x.unit_id = p ->> 'unit' and x.spec_ref = p ->> 'spec';
    return case when w.unit_id is not null then qbank.page_json(w) end;

  when 'save_page' then
    d := p -> 'page';
    select * into w from lessons.topic_pages x where x.unit_id = d ->> 'unit' and x.spec_ref = d ->> 'spec' for update;
    if (p ->> 'expected')::int is distinct from w.version then perform qbank.fail('Someone else changed this page. Reload it before saving.'); end if;
    if octet_length((d -> 'body')::text) > 60000 or jsonb_typeof(d #> '{body,sections}') is distinct from 'array' or jsonb_array_length(d #> '{body,sections}') = 0
       or exists (select 1 from jsonb_array_elements(d #> '{body,sections}') x where coalesce(btrim(x ->> 'heading'), '') = '' or coalesce(btrim(x ->> 'text'), '') = '') then
      perform qbank.fail('A page needs at least one section, and every section needs a heading and some text.');
    end if;
    insert into lessons.topic_pages as x (unit_id, spec_ref, title, body, guidance, status)
    values (d ->> 'unit', d ->> 'spec', btrim(d ->> 'title'), d -> 'body', coalesce(d -> 'guidance', '{}'), coalesce(d ->> 'status', 'draft'))
    on conflict (unit_id, spec_ref) do update set title = excluded.title, body = excluded.body, guidance = excluded.guidance, status = coalesce(d ->> 'status', x.status),
      version = x.version + 1, updated_at = now()
    returning * into w;
    perform qbank.log('page', w.unit_id || '/' || w.spec_ref, w.version, case when w.version = 1 then 'created' else 'edited' end, qbank.page_json(w));
    return qbank.page_json(w);

  when 'set_page_status' then
    for w in update lessons.topic_pages x set status = st, version = version + 1, updated_at = now()
              where x.unit_id || '/' || x.spec_ref = any (qbank.texts(p -> 'ids')) and x.status <> st returning * loop
      perform qbank.log('page', w.unit_id || '/' || w.spec_ref, w.version, case when st = 'published' then 'published' else 'unpublished' end, qbank.page_json(w));
      n := n + 1;
    end loop;
    return jsonb_build_object('changed', n);
  else perform qbank.fail('Unknown action.');
  end case;
  return null;
end $$;
revoke all on function public.learning_admin(text, jsonb) from public, anon;
grant execute on function public.learning_admin(text, jsonb) to authenticated;

-- Private tables: reached only through the functions above.
alter table qbank.terms enable row level security;
alter table qbank.diagrams enable row level security;
alter table qbank.quick_sessions enable row level security;
revoke all on qbank.terms, qbank.diagrams, qbank.quick_sessions from public, anon, authenticated;
revoke all on all functions in schema qbank from public, anon, authenticated;
