-- Central question bank, paper definitions and content management.
-- NOT APPLIED to production. Safe to run more than once: every object uses
-- "if not exists" / "or replace", and nothing existing is dropped or deleted.
--
-- Pattern (same as ITCraft Live, the whiteboard and assigned exams): tables
-- live in a private schema that no client role can reach. Clients use four
-- SECURITY DEFINER functions:
--
--   public.examprep_catalogue(known)         anyone: which questions and papers
--                                            exist, with no wording or answers
--   public.examprep_questions(ids)           the questions a learner opens: a
--                                            fixed sample for visitors, a daily
--                                            limit for signed-in pupils
--   public.examprep_secure(action, payload)  signed in: sit a protected paper;
--                                            answers stay on the server until
--                                            feedback is authorised
--   public.question_admin(action, payload)   content administrators only
--
-- Administrators are marked with auth.users.raw_app_meta_data.itcraft_admin,
-- which only the project owner can set. It is separate from the teacher role:
--   update auth.users
--      set raw_app_meta_data = raw_app_meta_data || '{"itcraft_admin":true}'
--    where id = '<verified account id>';
--
-- public.examprep_flashcards is kept as it is. Flashcards and questions stay
-- in different tables and are never mixed.

create schema if not exists qbank;
revoke all on schema qbank from public, anon, authenticated;

-- ------------------------------------------------------------ administrator

create or replace function public.is_content_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.users u
     where u.id = auth.uid()
       and u.email_confirmed_at is not null
       and not u.is_anonymous
       and u.raw_app_meta_data ->> 'itcraft_admin' = 'true');
$$;
revoke all on function public.is_content_admin() from public, anon;
grant execute on function public.is_content_admin() to authenticated;

-- ---------------------------------------------------------------- hierarchy
-- qualification > unit or paper > topic area > sub-topic > specification
-- reference. A course is the entry a learner picks (J277 shows both papers
-- as one course). A new qualification is new rows, not new tables.

create table if not exists qbank.qualifications (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9._-]{0,59}$'),
  code text not null check (char_length(code) between 1 and 20),
  title text not null check (char_length(title) between 1 and 160),
  position integer not null default 0
);

create table if not exists qbank.courses (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9._-]{0,59}$'),
  qualification_id text not null references qbank.qualifications(id),
  unit_label text not null default '',
  title text not null default '',
  available boolean not null default false,
  exam_minutes integer check (exam_minutes between 1 and 300),
  exam_marks integer check (exam_marks between 1 and 300),
  note text,
  position integer not null default 0
);

create table if not exists qbank.units (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9._-]{0,59}$'),
  course_id text not null references qbank.courses(id),
  code text not null check (char_length(code) between 1 and 40),
  title text not null check (char_length(title) between 1 and 200),
  exam_minutes integer check (exam_minutes between 1 and 300),
  exam_marks integer check (exam_marks between 1 and 300),
  -- Marks each exam section must have, e.g. {"A":15,"B":55}. Used as the
  -- default for new papers.
  exam_structure jsonb not null default '{}' check (jsonb_typeof(exam_structure) = 'object'),
  position integer not null default 0
);

create table if not exists qbank.topics (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9._-]{0,59}$'),
  unit_id text not null references qbank.units(id),
  code text not null,
  title text not null,
  colour text not null default '#4054D8' check (colour ~ '^#[0-9A-Fa-f]{6}$'),
  icon text not null default 'design',
  summary text not null default '',
  position integer not null default 0,
  unique (unit_id, id)
);

create table if not exists qbank.subtopics (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9._-]{0,59}$'),
  topic_id text not null references qbank.topics(id),
  code text not null,
  title text not null,
  notes text[] not null default '{}',
  position integer not null default 0,
  unique (topic_id, id)
);

create table if not exists qbank.spec_refs (
  unit_id text not null,
  code text not null check (char_length(code) between 1 and 40),
  topic_id text not null,
  title text not null,
  elements text[] not null default '{}',
  target integer not null default 6 check (target between 0 and 500), -- questions wanted
  position integer not null default 0,
  primary key (unit_id, code),
  foreign key (unit_id, topic_id) references qbank.topics(unit_id, id)
);

-- ------------------------------------------------------ question-type registry
-- A new question type is a new row here plus a component in the app. The
-- field lists validate the two JSONB columns of qbank.questions:
--   content  what a pupil may see before answering
--   answer   keys, explanations and marking rules
-- content_leaks holds JSON paths that must match nothing in content.

create table if not exists qbank.question_types (
  kind text primary key check (kind ~ '^[a-z][a-z0-9_]{1,39}$'),
  label text not null,
  content_fields jsonb not null check (jsonb_typeof(content_fields) = 'object'),
  answer_fields jsonb not null check (jsonb_typeof(answer_fields) = 'object'),
  content_leaks text[] not null default '{}',
  needs text[] not null default '{}', -- columns that must be filled to publish
  protectable boolean not null default true,
  active boolean not null default true,
  position integer not null default 0
);

insert into qbank.question_types
  (kind, label, content_fields, answer_fields, content_leaks, needs, protectable, position)
values
('choice','Multiple choice',
  '{"options":{"type":"array","required":true,"min":2,"max":8}}',
  '{"answer":{"type":"number","required":true},"why":{"type":"string","required":true},"traps":{"type":"object"}}',
  '{}','{}',true,1),
('multi','Tick boxes',
  '{"options":{"type":"array","required":true,"min":3,"max":8},"answers":{"type":"array","required":true,"min":1}}',
  '{"answers":{"type":"array","required":true,"min":1},"why":{"type":"string","required":true},"traps":{"type":"object"}}',
  '{"$.answers[*] ? (@ != null)"}','{}',true,2),
('match','Draw a line to link',
  '{"left":{"type":"array","required":true,"min":2},"right":{"type":"array","required":true,"min":2},"many":{"type":"boolean"}}',
  '{"pairs":{"type":"array","required":true,"min":2},"why":{"type":"string"}}',
  '{}','{}',true,3),
('short','Short answer',
  '{"answers":{"type":"number","required":true},"auto":{"type":"boolean"}}',
  '{"why":{"type":"string","required":true},"reject":{"type":"array"},"strict":{"type":"boolean"},"bank":{"type":"array"}}',
  '{}','{accepted}',true,4),
('table','Table completion',
  '{"columns":{"type":"array","required":true,"min":1},"rows":{"type":"array","required":true,"min":1},"bank":{"type":"array"},"reuse":{"type":"boolean"},"choices":{"type":"object"}}',
  '{"rows":{"type":"array","required":true,"min":1},"traps":{"type":"object"}}',
  '{"$.rows[*][*].bank[*]","$.rows[*][*].why","$.rows[*][*].accept[*]","$.rows[*][*].text ? (@ != \"\")"}','{}',true,5),
('label','Diagram labelling',
  '{"figure":{"type":"string","required":true},"labels":{"type":"array","required":true,"min":1},"bank":{"type":"array","required":true}}',
  '{"labels":{"type":"array","required":true,"min":1},"traps":{"type":"object"}}',
  '{"$.labels[*].answer[*]","$.labels[*].why ? (@ != \"\")"}','{}',true,6),
('categorise','Sorting',
  '{"categories":{"type":"array","required":true,"min":2},"cards":{"type":"array","required":true,"min":2},"groups":{"type":"array"}}',
  '{"cards":{"type":"array","required":true,"min":2},"policy":{"type":"string"},"traps":{"type":"object"}}',
  '{"$.cards[*].category","$.cards[*].why"}','{}',true,7),
-- The tree a pupil builds is the answer, so this type is practice only.
('hierarchy','Mind-map hierarchy',
  '{"mode":{"type":"string","required":true}}',
  '{"root":{"type":"string","required":true},"mains":{"type":"array","required":true,"min":1},"misplaced":{"type":"object"}}',
  '{}','{}',false,8),
('written','Written response',
  '{"lines":{"type":"number","required":true},"parts":{"type":"array"},"starters":{"type":"array"}}',
  '{"levels":{"type":"array"},"indicative":{"type":"array"}}',
  '{}','{model_answer}',true,9),
('practical','Design task',
  '{"tool":{"type":"string","required":true},"brief":{"type":"string","required":true},"requirements":{"type":"array","required":true,"min":1},"scaffold":{"type":"object"}}',
  '{}','{}','{marking_points}',true,10)
on conflict (kind) do nothing;

-- ---------------------------------------------------------------- content

create table if not exists qbank.scenarios (
  id text primary key default 'sc-' || replace(gen_random_uuid()::text, '-', '')
    check (id ~ '^[a-z0-9][a-z0-9._-]{0,79}$'),
  course_id text not null references qbank.courses(id),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  paragraphs text[] not null default '{}' check (array_length(paragraphs, 1) is null or array_length(paragraphs, 1) <= 20),
  facts jsonb not null default '[]' check (jsonb_typeof(facts) = 'array'), -- [[label, detail]]
  version integer not null default 1,
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists qbank.questions (
  -- Permanent: pupil progress and papers refer to it. Never reused or changed.
  id text primary key default 'q-' || replace(gen_random_uuid()::text, '-', '')
    check (id ~ '^[a-z0-9][a-z0-9._-]{0,79}$'),
  unit_id text not null references qbank.units(id),
  topic_id text not null,
  subtopic_id text not null,
  spec_ref text not null,
  kind text not null references qbank.question_types(kind),
  style text not null default 'exam'
    check (style in ('knowledge','guided','independent','exam','practical')),
  section text check (section in ('A','B')),
  format text check (char_length(format) <= 20), -- exam-board question format
  prompt text not null check (char_length(prompt) <= 4000),
  scenario_id text references qbank.scenarios(id),
  difficulty integer not null default 1 check (difficulty between 1 and 3),
  command_word text check (command_word in
    ('identify','state','describe','explain','compare','justify','discuss','evaluate','complete')),
  marks integer not null default 1 check (marks between 1 and 60),
  group_label text check (char_length(group_label) <= 20),
  part_label text check (char_length(part_label) <= 20),
  content jsonb not null default '{}' check (jsonb_typeof(content) = 'object' and octet_length(content::text) <= 40000),
  answer jsonb not null default '{}' check (jsonb_typeof(answer) = 'object' and octet_length(answer::text) <= 40000),
  accepted jsonb not null default '[]' check (jsonb_typeof(accepted) = 'array'), -- [[answer, variation, ...], ...]
  model_answer text check (char_length(model_answer) <= 8000),
  marking_points jsonb not null default '[]' check (jsonb_typeof(marking_points) = 'array'), -- [{id,text,tag}]
  misconceptions text[] not null default '{}',
  improve text,
  tags text[] not null default '{}',
  hints text[] not null default '{}',
  assets jsonb not null default '[]' check (jsonb_typeof(assets) = 'array'), -- [{type:figure|image,...}]
  source text not null default '' check (char_length(source) <= 300),
  provenance jsonb not null default '{}' check (jsonb_typeof(provenance) = 'object'),
  status text not null default 'draft' check (status in ('draft','reviewed','published')),
  -- practice: revision, answers reach the browser with the question for feedback.
  -- protected: exam use only, never in the public catalogue.
  visibility text not null default 'practice' check (visibility in ('practice','protected')),
  version integer not null default 1,
  position integer not null default 0,
  reviewed_at timestamptz,
  published_at timestamptz,
  created_by uuid,
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (unit_id, topic_id) references qbank.topics(unit_id, id),
  foreign key (topic_id, subtopic_id) references qbank.subtopics(topic_id, id),
  foreign key (unit_id, spec_ref) references qbank.spec_refs(unit_id, code)
);
create index if not exists questions_spec_idx on qbank.questions (unit_id, spec_ref, status);
create index if not exists questions_scenario_idx on qbank.questions (scenario_id);

create table if not exists qbank.papers (
  id text primary key default 'paper-' || replace(gen_random_uuid()::text, '-', '')
    check (id ~ '^[a-z0-9][a-z0-9._-]{0,79}$'),
  course_id text not null references qbank.courses(id),
  unit_id text not null references qbank.units(id),
  series text not null check (series in ('guided','intermediate','independent','mock','mastery','special')),
  number integer not null default 1 check (number between 1 and 999),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  subtitle text not null default '' check (char_length(subtitle) <= 300),
  -- Guided and independent modes: how much help the paper gives.
  support text not null default 'none' check (support in ('full','reduced','none')),
  difficulty text not null default 'standard' check (difficulty in ('foundation','standard','challenging')),
  minutes integer not null default 90 check (minutes between 1 and 300),
  total_marks integer not null default 70 check (total_marks between 1 and 300),
  structure jsonb not null default '{}' check (jsonb_typeof(structure) = 'object'), -- {"A":15,"B":55}
  source text not null default '' check (char_length(source) <= 300),
  status text not null default 'draft' check (status in ('draft','reviewed','published')),
  visibility text not null default 'practice' check (visibility in ('practice','protected')),
  -- Protected papers: when answers and mark schemes may leave the server.
  feedback text not null default 'on_release' check (feedback in ('after_submission','on_release')),
  feedback_released_at timestamptz,
  version integer not null default 1,
  position integer not null default 0,
  published_at timestamptz,
  created_by uuid,
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (visibility = 'practice' or support = 'none')
);

create table if not exists qbank.paper_sections (
  paper_id text not null references qbank.papers(id),
  position integer not null check (position between 1 and 20),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  exam_section text check (exam_section in ('A','B','C','D')),
  intro text check (char_length(intro) <= 1000),
  scenario_id text references qbank.scenarios(id),
  primary key (paper_id, position)
);

create table if not exists qbank.paper_questions (
  paper_id text not null,
  section integer not null,
  position integer not null check (position between 1 and 100),
  question_id text not null references qbank.questions(id),
  number text check (char_length(number) <= 10), -- null: numbered from the question group
  part text check (char_length(part) <= 10),     -- e.g. (a)
  primary key (paper_id, section, position),
  unique (paper_id, question_id),
  foreign key (paper_id, section) references qbank.paper_sections(paper_id, position)
    on delete cascade
);
create index if not exists paper_questions_question_idx on qbank.paper_questions (question_id);

-- One row for every saved change. The snapshot is the whole record, so any
-- earlier version can be read and restored.
create table if not exists qbank.revisions (
  id bigint generated always as identity primary key,
  entity text not null check (entity in ('question','scenario','paper','flashcard')),
  entity_id text not null,
  version integer not null,
  action text not null,
  snapshot jsonb not null,
  note text,
  actor uuid,
  at timestamptz not null default now()
);
create index if not exists revisions_entity_idx on qbank.revisions (entity, entity_id, id desc);

-- A sitting of a protected paper. The snapshot freezes the questions, order
-- and mark scheme at the start, so later edits never change an attempt.
create table if not exists qbank.attempts (
  id uuid primary key default gen_random_uuid(),
  paper_id text not null references qbank.papers(id),
  paper_version integer not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  snapshot jsonb not null,
  started_at timestamptz not null default now(),
  submitted_at timestamptz
);
create index if not exists attempts_user_idx on qbank.attempts (user_id, paper_id, started_at desc);
create unique index if not exists attempts_one_open_idx on qbank.attempts (user_id, paper_id) where submitted_at is null;

create table if not exists qbank.attempt_responses (
  attempt_id uuid not null references qbank.attempts(id) on delete cascade,
  question_id text not null,
  response jsonb not null check (octet_length(response::text) <= 20000),
  saved_at timestamptz not null default now(),
  primary key (attempt_id, question_id)
);

-- Which questions a learner opened on which day, for the daily limit.
-- Kept for a week.
create table if not exists qbank.opened (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null default current_date,
  question_id text not null,
  primary key (user_id, day, question_id)
);

-- Row level security on every table, with no policy and no grant: a client
-- role can neither read nor write them, whatever it asks for.
do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = 'qbank' loop
    execute format('alter table qbank.%I enable row level security', t.tablename);
  end loop;
end $$;
revoke all on all tables in schema qbank from public, anon, authenticated;
revoke all on all sequences in schema qbank from public, anon, authenticated;

-- ---------------------------------------------------------------- helpers

create or replace function qbank.fail(msg text) returns void
language plpgsql set search_path = '' as $$
begin raise exception using message = msg, errcode = 'P0001'; end $$;

create or replace function qbank.texts(j jsonb) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(v order by n), '{}')
    from jsonb_array_elements_text(case when jsonb_typeof(j) = 'array' then j else '[]' end)
         with ordinality x(v, n)
   where btrim(v) <> '';
$$;

-- Checks one JSONB column against its registry field list.
create or replace function qbank.field_problems(label text, fields jsonb, doc jsonb, complete boolean)
returns text[] language plpgsql immutable set search_path = '' as $$
declare k text; f jsonb; v jsonb; out text[] := '{}';
begin
  for k in select jsonb_object_keys(doc) loop
    if not fields ? k and k <> 'element' then out := out || format('Unknown %s field "%s".', label, k); end if;
  end loop;
  for k, f in select * from jsonb_each(fields) loop
    v := doc -> k;
    if v is null or v = 'null'::jsonb then
      if complete and (f ->> 'required')::boolean then out := out || format('Missing %s: %s.', label, k); end if;
      continue;
    end if;
    if jsonb_typeof(v) <> f ->> 'type' then
      out := out || format('%s "%s" must be %s.', initcap(label), k, f ->> 'type');
    elsif f ->> 'type' = 'array' then
      if complete and jsonb_array_length(v) < coalesce((f ->> 'min')::int, 0) then
        out := out || format('%s "%s" needs at least %s entries.', initcap(label), k, f ->> 'min');
      elsif jsonb_array_length(v) > coalesce((f ->> 'max')::int, 60) then
        out := out || format('%s "%s" has too many entries.', initcap(label), k);
      end if;
    elsif f ->> 'type' = 'string' and complete and (f ->> 'required')::boolean and btrim(v #>> '{}') = '' then
      out := out || format('Missing %s: %s.', label, k);
    end if;
  end loop;
  return out;
end $$;

-- Everything wrong with a question. complete = false allows unfinished drafts.
create or replace function qbank.question_problems(q qbank.questions, complete boolean)
returns text[] language plpgsql stable set search_path = '' as $$
declare t qbank.question_types; out text[]; p text; n integer; i jsonb;
begin
  select * into t from qbank.question_types where kind = q.kind;
  if t.kind is null then return array['Unknown question type.']; end if;
  out := qbank.field_problems('content', t.content_fields, q.content, complete)
      || qbank.field_problems('answer', t.answer_fields, q.answer, complete);
  foreach p in array t.content_leaks loop
    if jsonb_path_exists(q.content, p::jsonpath) then
      out := out || 'The question content contains part of its answer.'::text;
      exit;
    end if;
  end loop;
  if q.visibility = 'protected' and not t.protectable then
    out := out || format('%s questions can only be used for practice.', t.label);
  end if;
  if exists (select 1 from jsonb_array_elements(q.assets) a
              where jsonb_typeof(a) <> 'object' or coalesce(a ->> 'type', '') not in ('figure', 'image')
                 or (a ->> 'type' = 'image' and (coalesce(a ->> 'src', '') !~ '^https://' or btrim(coalesce(a ->> 'alt', '')) = ''))) then
    out := out || 'Each image needs an https address and a description (alt text).'::text;
  end if;
  if not complete then return out; end if;
  if btrim(q.prompt) = '' then out := out || 'Write the question text.'::text; end if;
  if 'accepted' = any (t.needs) and not exists (
      select 1 from jsonb_array_elements(q.accepted) g where jsonb_typeof(g) = 'array' and jsonb_array_length(g) > 0) then
    out := out || 'Add at least one accepted answer.'::text;
  end if;
  if 'model_answer' = any (t.needs) and coalesce(q.model_answer, '') !~ '[[:alnum:]]' then
    out := out || 'Add a model answer.'::text;
  end if;
  if 'marking_points' = any (t.needs) and jsonb_array_length(q.marking_points) = 0 then
    out := out || 'Add marking points.'::text;
  end if;
  -- The key has to point at something that exists.
  if cardinality(out) = 0 then
    if q.kind = 'choice' and not (q.answer ->> 'answer') ~ '^\d+$' then
      out := out || 'Choose the correct option.'::text;
    elsif q.kind = 'choice' and (q.answer ->> 'answer')::int >= jsonb_array_length(q.content -> 'options') then
      out := out || 'The correct option does not exist.'::text;
    elsif q.kind = 'multi' then
      n := jsonb_array_length(q.content -> 'options');
      for i in select * from jsonb_array_elements(q.answer -> 'answers') loop
        if jsonb_typeof(i) <> 'number' or (i #>> '{}')::numeric not between 0 and n - 1 then
          out := out || 'A correct option does not exist.'::text; exit;
        end if;
      end loop;
      if jsonb_array_length(q.content -> 'answers') <> jsonb_array_length(q.answer -> 'answers') then
        out := out || 'The number of ticks does not match the answers.'::text;
      end if;
    elsif q.kind = 'match' then
      n := jsonb_array_length(q.content -> 'right');
      if jsonb_array_length(q.answer -> 'pairs') <> jsonb_array_length(q.content -> 'left') then
        out := out || 'Every left-hand item needs a match.'::text;
      end if;
      for i in select * from jsonb_array_elements(q.answer -> 'pairs') loop
        if jsonb_typeof(i) <> 'number' or (i #>> '{}')::numeric not between 0 and n - 1 then
          out := out || 'A match points at an option that does not exist.'::text; exit;
        end if;
      end loop;
    elsif q.kind = 'written' and jsonb_array_length(q.marking_points) = 0
          and coalesce(jsonb_array_length(q.answer -> 'levels'), 0) = 0 then
      out := out || 'Add marking points or levels.'::text;
    end if;
  end if;
  return out;
end $$;

-- Everything that stops a paper being published.
create or replace function qbank.paper_problems(pid text) returns text[]
language plpgsql stable set search_path = '' as $$
declare p qbank.papers; out text[] := '{}'; total integer; r record; ids text;
begin
  select * into p from qbank.papers where id = pid;
  select coalesce(sum(q.marks), 0) into total
    from qbank.paper_questions x join qbank.questions q on q.id = x.question_id where x.paper_id = pid;
  if total = 0 then return array['Add questions to the paper.']; end if;
  if total <> p.total_marks then
    out := out || format('The questions add up to %s marks, not %s.', total, p.total_marks);
  end if;
  for r in
    select s.key as letter, s.value::int as want,
      (select coalesce(sum(q.marks), 0) from qbank.paper_sections ps
         join qbank.paper_questions x on x.paper_id = ps.paper_id and x.section = ps.position
         join qbank.questions q on q.id = x.question_id
        where ps.paper_id = pid and ps.exam_section = s.key)::int as have
      from jsonb_each_text(p.structure) s order by s.key
  loop
    if r.want <> r.have then
      out := out || format('Section %s has %s marks, not %s.', r.letter, r.have, r.want);
    end if;
  end loop;
  select string_agg(q.id, ', ' order by q.id) into ids
    from qbank.paper_questions x join qbank.questions q on q.id = x.question_id
   where x.paper_id = pid and q.status <> 'published';
  if ids is not null then out := out || format('Publish these questions first: %s.', ids); end if;
  -- A protected question in a practice paper would reach the public
  -- catalogue; a public question in a protected paper has a public answer.
  select string_agg(q.id, ', ' order by q.id) into ids
    from qbank.paper_questions x join qbank.questions q on q.id = x.question_id
   where x.paper_id = pid and q.visibility <> p.visibility;
  if ids is not null then
    out := out || format(case when p.visibility = 'protected'
      then 'These questions are public practice, so their answers are not secret: %s.'
      else 'These questions are protected and cannot go in a practice paper: %s.' end, ids);
  end if;
  return out;
end $$;

-- ---------------------------------------------------------------- history

create or replace function qbank.log(entity text, entity_id text, version integer, action text, snapshot jsonb)
returns void language sql set search_path = '' as $$
  insert into qbank.revisions (entity, entity_id, version, action, snapshot, note, actor)
  values (entity, entity_id, version, action, snapshot,
          nullif(current_setting('qbank.note', true), ''), auth.uid());
$$;

create or replace function qbank.question_touch() returns trigger
language plpgsql set search_path = '' as $$
declare a jsonb; b jsonb; act text;
  meta constant text[] := array['status','version','position','reviewed_at','published_at','created_by','updated_by','created_at','updated_at'];
begin
  if tg_op = 'UPDATE' then
    if new.id <> old.id then raise exception 'Question IDs are permanent'; end if;
    a := to_jsonb(new) - meta; b := to_jsonb(old) - meta;
    if a = b and new.status = old.status then return new; end if;
    new.version := old.version + (a <> b)::int;
    act := case when a <> b then 'edited' when new.status = 'published' then 'published'
                when old.status = 'published' then 'unpublished' else new.status end;
  else
    act := 'created';
  end if;
  new.updated_at := clock_timestamp();
  new.published_at := case when new.status = 'published' then coalesce(new.published_at, now()) end;
  perform qbank.log('question', new.id, new.version, act, to_jsonb(new));
  return new;
end $$;
drop trigger if exists question_touch on qbank.questions;
create trigger question_touch before insert or update on qbank.questions
  for each row execute function qbank.question_touch();

create or replace function qbank.scenario_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.id <> old.id then raise exception 'Scenario IDs are permanent'; end if;
    if row(new.title, new.paragraphs, new.facts, new.course_id)
       is not distinct from row(old.title, old.paragraphs, old.facts, old.course_id) then return new; end if;
    new.version := old.version + 1;
  end if;
  new.updated_at := clock_timestamp();
  perform qbank.log('scenario', new.id, new.version, case when tg_op = 'INSERT' then 'created' else 'edited' end, to_jsonb(new));
  return new;
end $$;
drop trigger if exists scenario_touch on qbank.scenarios;
create trigger scenario_touch before insert or update on qbank.scenarios
  for each row execute function qbank.scenario_touch();

create or replace function qbank.flashcard_log() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and to_jsonb(new) - 'updated_at' = to_jsonb(old) - 'updated_at' then return new; end if;
  perform qbank.log('flashcard', new.id, new.v,
    case when tg_op = 'INSERT' then 'created' when new.v <> old.v then 'edited'
         when new.published and not old.published then 'published'
         when old.published and not new.published then 'unpublished' else 'updated' end,
    to_jsonb(new));
  return new;
end $$;
drop trigger if exists qbank_flashcard_log on public.examprep_flashcards;
create trigger qbank_flashcard_log after insert or update on public.examprep_flashcards
  for each row execute function qbank.flashcard_log();
-- Starting point for the cards that already exist.
insert into qbank.revisions (entity, entity_id, version, action, snapshot, note)
select 'flashcard', f.id, f.v, 'imported', to_jsonb(f), 'State when version history began'
  from public.examprep_flashcards f
 where not exists (select 1 from qbank.revisions r where r.entity = 'flashcard' and r.entity_id = f.id);

-- ---------------------------------------------------------------- JSON shapes

create or replace function qbank.question_json(q qbank.questions) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
      'id', q.id, 'course', u.course_id, 'unit', q.unit_id, 'topic', q.topic_id, 'subtopic', q.subtopic_id,
      'spec', q.spec_ref, 'kind', q.kind, 'style', q.style, 'section', q.section, 'format', q.format,
      'prompt', q.prompt, 'scenario', q.scenario_id, 'difficulty', q.difficulty, 'command', q.command_word,
      'marks', q.marks, 'group', q.group_label, 'part', q.part_label, 'assets', q.assets,
      'model', q.model_answer, 'points', q.marking_points, 'accepted', q.accepted,
      'misconceptions', q.misconceptions, 'improve', q.improve, 'tags', q.tags, 'hints', q.hints,
      'source', q.source, 'provenance', q.provenance, 'status', q.status, 'visibility', q.visibility,
      'version', q.version, 'position', q.position, 'reviewed_at', q.reviewed_at, 'updated_at', q.updated_at))
    -- Outside strip_nulls: null placeholders in content are meaningful.
    || jsonb_build_object('content', q.content, 'answer', q.answer)
    from qbank.units u where u.id = q.unit_id;
$$;

-- What a pupil may hold while sitting a protected paper.
create or replace function qbank.redact(q jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select (q - array['answer','model','points','accepted','misconceptions','improve','tags','hints',
                    'source','provenance','status','reviewed_at','updated_at','position'])
      || case when q ->> 'kind' = 'label' or (q ->> 'kind' = 'table' and coalesce(q ->> 'format', '') <> 'F06')
              then jsonb_build_object('content', (q -> 'content') - 'bank') else '{}' end;
$$;

create or replace function qbank.scenario_json(s qbank.scenarios) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('id', s.id, 'course', s.course_id, 'title', s.title, 'paragraphs', s.paragraphs,
                            'facts', s.facts, 'version', s.version, 'updated_at', s.updated_at);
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
    'sections', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'title', s.title, 'letter', s.exam_section, 'intro', s.intro, 'context', s.scenario_id,
        'items', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', x.question_id, 'number', x.number, 'part', x.part))
                                            order by x.position), '[]')
                    from qbank.paper_questions x where x.paper_id = p.id and x.section = s.position)))
        order by s.position), '[]') from qbank.paper_sections s where s.paper_id = p.id));
$$;

create or replace function qbank.hierarchy_json() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'courses', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', c.id, 'qualification', q.id, 'code', q.code, 'title', q.title,
        'unit', c.unit_label, 'unitTitle', c.title, 'available', c.available, 'examMinutes', c.exam_minutes,
        'examMarks', c.exam_marks, 'note', c.note)) order by q.position, c.position), '[]')
        from qbank.courses c join qbank.qualifications q on q.id = c.qualification_id),
    'units', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'course', course_id, 'code', code, 'title', title,
        'minutes', exam_minutes, 'marks', exam_marks, 'structure', exam_structure) order by position), '[]') from qbank.units),
    'topics', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'unit', t.unit_id, 'course', u.course_id, 'code', t.code, 'title', t.title,
        'colour', t.colour, 'icon', t.icon, 'summary', t.summary,
        'subtopics', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'code', s.code, 'title', s.title, 'notes', s.notes)
                                               order by s.position), '[]') from qbank.subtopics s where s.topic_id = t.id))
        order by u.position, t.position), '[]') from qbank.topics t join qbank.units u on u.id = t.unit_id),
    'specs', (select coalesce(jsonb_agg(jsonb_build_object('unit', r.unit_id, 'course', u.course_id, 'code', r.code, 'topic', r.topic_id,
        'topicCode', t.code, 'title', r.title, 'elements', r.elements, 'target', r.target) order by u.position, r.position), '[]')
        from qbank.spec_refs r join qbank.units u on u.id = r.unit_id join qbank.topics t on t.id = r.topic_id));
$$;

-- ------------------------------------------------------------ public catalogue

-- ------------------------------------------------------------ who may read

-- A signed-in person with a verified email. Guest sessions do not count:
-- anyone can start as many of those as they like.
create or replace function qbank.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users u
                  where u.id = auth.uid() and u.email_confirmed_at is not null and not u.is_anonymous);
$$;

-- The questions a visitor may try without an account: always the same three
-- in each topic, so coming back does not reveal more.
create or replace function qbank.sample() returns setof text
language sql stable set search_path = '' as $$
  select id from (
    select q.id, row_number() over (partition by q.topic_id
             order by q.scenario_id is not null, q.difficulty, q.position, q.id) n
      from qbank.questions q where q.status = 'published' and q.visibility = 'practice') x
   where n <= 3;
$$;

-- What a menu or a progress page needs: no wording, options or answers.
create or replace function qbank.stub_json(q qbank.questions) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
      'id', q.id, 'course', u.course_id, 'unit', q.unit_id, 'topic', q.topic_id, 'subtopic', q.subtopic_id,
      'spec', q.spec_ref, 'kind', q.kind, 'style', q.style, 'section', q.section, 'format', q.format,
      'scenario', q.scenario_id, 'difficulty', q.difficulty, 'command', q.command_word, 'marks', q.marks,
      'group', q.group_label, 'part', q.part_label, 'version', q.version,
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

-- The public catalogue: the course structure, the papers and a list of the
-- published questions. The questions themselves come from examprep_questions.
create or replace function public.examprep_catalogue(known text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare stamp text;
begin
  select md5(concat_ws('|',
      (select count(*) || ':' || coalesce(max(updated_at)::text, '') from qbank.questions),
      (select count(*) || ':' || coalesce(max(updated_at)::text, '') from qbank.scenarios),
      (select count(*) || ':' || coalesce(max(updated_at)::text, '') from qbank.papers),
      md5(qbank.hierarchy_json()::text))) into stamp;
  if known is not distinct from stamp then
    return jsonb_build_object('stamp', stamp, 'unchanged', true);
  end if;
  return qbank.hierarchy_json() || jsonb_build_object(
    'stamp', stamp,
    'questions', (select coalesce(jsonb_agg(qbank.stub_json(q) || case when f.id is null then '{}' else '{"sample":true}'::jsonb end
                         order by q.position, q.id), '[]')
        from qbank.questions q left join qbank.sample() f(id) on f.id = q.id
       where q.status = 'published' and q.visibility = 'practice'),
    'scenarios', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'course', s.course_id, 'title', s.title) order by s.id), '[]')
        from qbank.scenarios s
        where exists (select 1 from qbank.questions q where q.scenario_id = s.id and q.status = 'published' and q.visibility = 'practice')
           or exists (select 1 from qbank.paper_sections x join qbank.papers p on p.id = x.paper_id
                       where x.scenario_id = s.id and p.status = 'published' and p.visibility = 'practice')),
    'papers', (select coalesce(jsonb_agg(
          case when p.visibility = 'practice' then qbank.paper_json(p)
               else qbank.paper_json(p) - 'sections' end order by p.position, p.series, p.number, p.id), '[]')
        from qbank.papers p where p.status = 'published'));
end $$;
revoke all on function public.examprep_catalogue(text) from public;
grant execute on function public.examprep_catalogue(text) to anon, authenticated;

-- Full practice questions, for the ones a learner has opened. Visitors and
-- guests get the free sample. Everyone else gets at most 150 different
-- questions a day, so the bank cannot be copied in one go; going back to a
-- question already opened that day is free. Teachers and administrators have
-- no limit. `original` returns version 1, for attempts made before snapshots.
create or replace function public.examprep_questions(ids text[], original boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  member boolean := qbank.is_member();
  staff boolean;
  want text[];
  fresh text[];
  allowed integer;
  daily constant integer := 150;
begin
  if ids is null or cardinality(ids) > 80 then perform qbank.fail('Ask for up to 80 questions at a time.'); end if;
  select coalesce(array_agg(q.id order by array_position(ids, q.id)), '{}') into want
    from qbank.questions q
   where q.id = any(ids) and q.status = 'published' and q.visibility = 'practice'
     and (member or q.id in (select qbank.sample()));
  staff := member and exists (select 1 from auth.users u where u.id = uid
             and (u.raw_app_meta_data ->> 'itcraft_role' = 'teacher' or u.raw_app_meta_data ->> 'itcraft_admin' = 'true'));
  if member and not staff then
    -- One request at a time per person, so the count cannot be raced.
    perform pg_advisory_xact_lock(hashtextextended('qbank.opened:' || uid, 0));
    delete from qbank.opened where user_id = uid and day < current_date - 6;
    select daily - count(*) into allowed from qbank.opened where user_id = uid and day = current_date;
    select coalesce(array_agg(x order by n), '{}') into fresh from unnest(want) with ordinality t(x, n)
     where not exists (select 1 from qbank.opened o where o.user_id = uid and o.day = current_date and o.question_id = x);
    if cardinality(fresh) > greatest(allowed, 0) then
      want := array(select x from unnest(want) x where x <> all(fresh[greatest(allowed, 0) + 1:]));
      fresh := fresh[1:greatest(allowed, 0)];
    end if;
    insert into qbank.opened (user_id, day, question_id) select uid, current_date, unnest(fresh) on conflict do nothing;
  end if;
  return jsonb_build_object(
    'member', member,
    'limited', member and not staff and exists (select 1 from qbank.questions q where q.id = any(ids) and q.status = 'published'
                                                  and q.visibility = 'practice' and q.id <> all(want)),
    'questions', (select coalesce(jsonb_agg(
          (qbank.question_json(v) - array['provenance','reviewed_at','updated_at','position'])
          -- Distractors for a word bank: up to four answers to other questions.
          || case when v.kind <> 'short' then '{}' else jsonb_build_object('others', (
               select coalesce(jsonb_agg(w), '[]') from (
                 select g ->> 0 w from qbank.questions o, jsonb_array_elements(o.accepted) g
                  where o.kind = 'short' and o.subtopic_id = v.subtopic_id and o.id <> v.id
                    and o.status = 'published' and o.visibility = 'practice'
                    and lower(g ->> 0) not in (select lower(a) from jsonb_array_elements(v.accepted) h, jsonb_array_elements_text(h) a)
                  group by 1 order by md5(v.id || (g ->> 0)) limit 4) c
               )) end order by array_position(want, v.id)), '[]')
        from qbank.questions q cross join lateral (
          select coalesce((select r.snapshot from qbank.revisions r
                            where original and r.entity = 'question' and r.entity_id = q.id and r.version = 1 order by r.id limit 1),
                          to_jsonb(q)) j) o
          cross join lateral jsonb_populate_record(null::qbank.questions, o.j) v
       where q.id = any(want)),
    'scenarios', (select coalesce(jsonb_agg(qbank.scenario_json(s) - 'updated_at'), '[]') from qbank.scenarios s
       where s.id in (select q.scenario_id from qbank.questions q where q.id = any(want))
          -- A section's own scenario, once its questions are open.
          or s.id in (select x.scenario_id from qbank.paper_sections x join qbank.papers p on p.id = x.paper_id
                        join qbank.paper_questions i on i.paper_id = x.paper_id and i.section = x.position
                       where i.question_id = any(want) and p.status = 'published' and p.visibility = 'practice')));
end $$;
revoke all on function public.examprep_questions(text[], boolean) from public;
grant execute on function public.examprep_questions(text[], boolean) to anon, authenticated;

-- ------------------------------------------------------------ protected papers

create or replace function qbank.shuffled(n integer) returns integer[]
language sql volatile set search_path = '' as $$
  select coalesce(array_agg(i order by random()), '{}') from generate_series(0, n - 1) i;
$$;
create or replace function qbank.reorder(list jsonb, ord integer[]) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(list -> i order by n), '[]') from unnest(ord) with ordinality o(i, n);
$$;

-- Authors often write options in the same order as their answers, so the
-- frozen copy is shuffled (and its key moved with it) before a pupil sees it.
create or replace function qbank.freeze(q jsonb) returns jsonb
language plpgsql volatile set search_path = '' as $$
declare c jsonb := q -> 'content'; a jsonb := q -> 'answer'; o integer[];
begin
  if q ->> 'kind' = 'match' then
    o := qbank.shuffled(jsonb_array_length(c -> 'right'));
    c := jsonb_set(c, '{right}', qbank.reorder(c -> 'right', o));
    a := jsonb_set(a, '{pairs}', (select jsonb_agg(array_position(o, v::int) - 1 order by n)
           from jsonb_array_elements_text(a -> 'pairs') with ordinality x(v, n)));
  elsif q ->> 'kind' = 'categorise' then
    o := qbank.shuffled(jsonb_array_length(c -> 'cards'));
    c := jsonb_set(c, '{cards}', qbank.reorder(c -> 'cards', o));
    a := jsonb_set(a, '{cards}', qbank.reorder(a -> 'cards', o));
  elsif q ->> 'kind' = 'table' and jsonb_typeof(c -> 'bank') = 'array' then
    c := jsonb_set(c, '{bank}', qbank.reorder(c -> 'bank', qbank.shuffled(jsonb_array_length(c -> 'bank'))));
  end if;
  return q || jsonb_build_object('content', c, 'answer', a);
end $$;

create or replace function public.examprep_secure(action text, payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p jsonb := coalesce(payload, '{}');
  uid uuid := auth.uid();
  pp qbank.papers;
  a qbank.attempts;
  shown boolean;
begin
  if not qbank.is_member() then perform qbank.fail('Sign in to take this paper.'); end if;

  if action = 'start' then
    select * into pp from qbank.papers where id = p ->> 'paper' and status = 'published' and visibility = 'protected';
    if pp.id is null then perform qbank.fail('This paper is not available.'); end if;
    select * into a from qbank.attempts where user_id = uid and paper_id = pp.id order by started_at desc limit 1;
    -- A paper whose answers are held back is sat once. Otherwise a new
    -- sitting needs an explicit request.
    if a.id is null or (a.submitted_at is not null and pp.feedback = 'after_submission'
                        and coalesce((p ->> 'again')::boolean, false)) then
      if (select count(*) from qbank.attempts where user_id = uid and started_at > now() - interval '1 hour') >= 10 then
        perform qbank.fail('Too many papers started. Wait a while and try again.');
      end if;
      insert into qbank.attempts (paper_id, paper_version, user_id, snapshot)
      select pp.id, pp.version, uid, jsonb_build_object(
        'paper', qbank.paper_json(pp),
        'questions', (select jsonb_agg(qbank.freeze(qbank.question_json(q)) order by x.section, x.position)
            from qbank.paper_questions x join qbank.questions q on q.id = x.question_id where x.paper_id = pp.id),
        'scenarios', (select coalesce(jsonb_agg(qbank.scenario_json(s)), '[]') from qbank.scenarios s where s.id in (
            select scenario_id from qbank.paper_sections where paper_id = pp.id union
            select q.scenario_id from qbank.paper_questions x join qbank.questions q on q.id = x.question_id where x.paper_id = pp.id)))
      on conflict (user_id, paper_id) where submitted_at is null do nothing;
      select * into a from qbank.attempts where user_id = uid and paper_id = pp.id order by started_at desc limit 1;
    end if;
    p := p || jsonb_build_object('attempt', a.id);
  end if;

  -- Every other action, and the reply to start, works on the caller's own attempt.
  select * into a from qbank.attempts where id = (p ->> 'attempt')::uuid and user_id = uid;
  if a.id is null then perform qbank.fail('Attempt not found.'); end if;
  select * into pp from qbank.papers where id = a.paper_id;

  case action
  when 'start', 'open' then null;
  when 'save' then
    if a.submitted_at is not null then perform qbank.fail('This paper has been submitted, so answers cannot change.'); end if;
    if not exists (select 1 from jsonb_array_elements(a.snapshot -> 'questions') q where q ->> 'id' = p ->> 'question') then
      perform qbank.fail('Question not found.');
    end if;
    insert into qbank.attempt_responses (attempt_id, question_id, response)
    values (a.id, p ->> 'question', coalesce(p -> 'response', 'null'))
    on conflict (attempt_id, question_id) do update set response = excluded.response, saved_at = now();
    return jsonb_build_object('saved', true);
  when 'submit' then
    update qbank.attempts set submitted_at = coalesce(submitted_at, now()) where id = a.id returning * into a;
  else
    perform qbank.fail('Unknown action.');
  end case;

  shown := a.submitted_at is not null
       and (pp.feedback = 'after_submission' or pp.feedback_released_at is not null);
  return jsonb_build_object(
    'attempt', a.id, 'started_at', a.started_at, 'submitted_at', a.submitted_at, 'feedback', shown,
    'policy', pp.feedback,
    'paper', a.snapshot -> 'paper',
    'scenarios', a.snapshot -> 'scenarios',
    'questions', (select jsonb_agg(case when shown then q else qbank.redact(q) end order by n)
                    from jsonb_array_elements(a.snapshot -> 'questions') with ordinality x(q, n)),
    'responses', (select coalesce(jsonb_object_agg(r.question_id, r.response), '{}')
                    from qbank.attempt_responses r where r.attempt_id = a.id));
end $$;
revoke all on function public.examprep_secure(text, jsonb) from public, anon;
grant execute on function public.examprep_secure(text, jsonb) to authenticated;

-- ------------------------------------------------------------ administration

-- Create or update one question from its JSON shape. Returns the new row.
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
        misconceptions, improve, tags, hints, assets, source, provenance, visibility, status, updated_by, reviewed_at)
      = (q.unit_id, q.topic_id, q.subtopic_id, q.spec_ref, q.kind, q.style, q.section, q.format, q.prompt, q.scenario_id,
        q.difficulty, q.command_word, q.marks, q.group_label, q.part_label, q.content, q.answer, q.accepted, q.model_answer, q.marking_points,
        q.misconceptions, q.improve, q.tags, q.hints, q.assets, q.source, q.provenance, q.visibility, q.status, q.updated_by, q.reviewed_at)
     where x.id = q.id returning * into q;
    perform qbank.guard_papers(array[q.id]);
  end if;
  return q;
end $$;

-- After a change to questions: every published paper that uses them must
-- still be valid, or the change is refused (the transaction rolls back).
create or replace function qbank.guard_papers(ids text[]) returns void
language plpgsql set search_path = '' as $$
declare r record; bad text[];
begin
  for r in select distinct p.id, p.title, p.series, p.number from qbank.papers p
             join qbank.paper_questions x on x.paper_id = p.id
            where p.status = 'published' and x.question_id = any (ids) loop
    bad := qbank.paper_problems(r.id);
    if cardinality(bad) > 0 then
      perform qbank.fail(format('This would break the published paper "%s" (%s %s). %s Unpublish or edit the paper first.',
        r.title, r.series, r.number, array_to_string(bad, ' ')));
    end if;
  end loop;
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
    feedback = coalesce(d ->> 'feedback', 'on_release'), updated_by = auth.uid(), updated_at = clock_timestamp()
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

create or replace function qbank.put_flashcard(d jsonb, expected integer) returns public.examprep_flashcards
language plpgsql set search_path = '' as $$
declare c public.examprep_flashcards; st text := coalesce(d ->> 'status', 'draft');
begin
  select * into c from public.examprep_flashcards where id = d ->> 'id' for update;
  if c.id is not null and expected is null then perform qbank.fail(format('A flashcard with the ID %s already exists.', c.id));
  elsif c.id is not null and expected <> c.v then perform qbank.fail('Someone else changed this card. Reload it before saving.');
  elsif c.id is null and expected is not null then perform qbank.fail('Flashcard not found.');
  end if;
  if not exists (select 1 from qbank.spec_refs s join qbank.units u on u.id = s.unit_id
                  where u.course_id = d ->> 'qualification' and s.code = d ->> 'spec' and s.topic_id = d ->> 'topic') then
    perform qbank.fail('Choose a topic and a specification reference that belong together.');
  end if;
  if not exists (select 1 from qbank.subtopics s where s.id = d ->> 'subtopic' and s.topic_id = d ->> 'topic') then
    perform qbank.fail('That sub-topic is not part of the topic.');
  end if;
  if btrim(coalesce(d ->> 'front', '')) = '' or btrim(coalesce(d ->> 'back', '')) = '' then
    perform qbank.fail('Fill in both sides of the card.');
  end if;
  if c.id is null then
    insert into public.examprep_flashcards (id, qualification, topic, subtopic, spec, kind, front, back, answers, visual, note, sort_order, published, review_status)
    values (coalesce(nullif(btrim(d ->> 'id'), ''), 'card-' || replace(gen_random_uuid()::text, '-', '')),
      d ->> 'qualification', d ->> 'topic', d ->> 'subtopic', d ->> 'spec', d ->> 'kind', btrim(d ->> 'front'), btrim(d ->> 'back'),
      nullif(qbank.texts(d -> 'answers'), '{}'), nullif(d ->> 'visual', ''), nullif(d ->> 'note', ''),
      (select coalesce(max(sort_order), 0) + 1 from public.examprep_flashcards where qualification = d ->> 'qualification'),
      st = 'published', case when st = 'draft' then 'needs_review' else 'reviewed' end)
    returning * into c;
  else
    update public.examprep_flashcards set topic = d ->> 'topic', subtopic = d ->> 'subtopic', spec = d ->> 'spec', kind = d ->> 'kind',
      front = btrim(d ->> 'front'), back = btrim(d ->> 'back'), answers = nullif(qbank.texts(d -> 'answers'), '{}'),
      visual = nullif(d ->> 'visual', ''), note = nullif(d ->> 'note', '')
     where id = c.id returning * into c;
  end if;
  return c;
end $$;

-- Does the text mention a specification item? Ignores case, punctuation,
-- anything in brackets and a final "s".
create or replace function qbank.mentions(body text, item text) returns boolean
language sql immutable set search_path = '' as $$
  select position(regexp_replace(rtrim(btrim(lower(regexp_replace(item, '\([^)]*\)', '', 'g'))), 's'), '[^a-z0-9]+', ' ', 'g')
               in regexp_replace(lower(body), '[^a-z0-9]+', ' ', 'g')) > 0;
$$;

create or replace function public.question_admin(action text, payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p jsonb := coalesce(payload, '{}');
  q qbank.questions; s qbank.scenarios; pp qbank.papers; c public.examprep_flashcards;
  ids text[]; st text; r record; item jsonb; bad text[]; res jsonb := '[]'; n integer := 0;
begin
  if not public.is_content_admin() then perform qbank.fail('Administrator access is required.'); end if;
  perform set_config('qbank.note', left(coalesce(p ->> 'note', ''), 300), true);

  case action
  when 'start' then
    return qbank.hierarchy_json() || jsonb_build_object(
      'types', (select jsonb_agg(jsonb_build_object('kind', kind, 'label', label, 'protectable', protectable) order by position)
                  from qbank.question_types where active),
      'scenarios', (select coalesce(jsonb_agg(qbank.scenario_json(x) order by x.title), '[]') from qbank.scenarios x));

  -- Everything in one course, without content or answers.
  when 'questions' then
    return (select coalesce(jsonb_agg((qbank.question_json(x) - array['content','answer','model','points','accepted','misconceptions','improve','hints','provenance'])
        || jsonb_build_object('problems', cardinality(qbank.question_problems(x, true)), 'papers', (select coalesce(jsonb_agg(y.paper_id), '[]') from qbank.paper_questions y where y.question_id = x.id))
        order by x.position, x.id), '[]')
      from qbank.questions x join qbank.units u on u.id = x.unit_id where u.course_id = p ->> 'course');

  when 'question' then
    select * into q from qbank.questions where id = p ->> 'id';
    if q.id is null then perform qbank.fail('Question not found.'); end if;
    return qbank.question_json(q) || jsonb_build_object('problems', to_jsonb(qbank.question_problems(q, true)));

  when 'save_question' then
    q := qbank.put_question(p -> 'question', (p ->> 'expected')::int, null);
    return qbank.question_json(q) || jsonb_build_object('problems', to_jsonb(qbank.question_problems(q, true)));

  -- Each row succeeds or fails on its own; an existing ID is never overwritten.
  when 'import' then
    if jsonb_typeof(p -> 'questions') is distinct from 'array' or jsonb_array_length(p -> 'questions') not between 1 and 500 then
      perform qbank.fail('Import between 1 and 500 questions at a time.');
    end if;
    for item in select * from jsonb_array_elements(coalesce(p -> 'scenarios', '[]')) loop
      insert into qbank.scenarios (id, course_id, title, paragraphs, facts, updated_by)
      values (item ->> 'id', item ->> 'course', item ->> 'title', qbank.texts(item -> 'paragraphs'), coalesce(item -> 'facts', '[]'), auth.uid())
      on conflict (id) do nothing;
    end loop;
    for item in select * from jsonb_array_elements(p -> 'questions') loop
      n := n + 1;
      if exists (select 1 from qbank.questions where id = item ->> 'id') then
        res := res || jsonb_build_object('row', n, 'id', item ->> 'id', 'result', 'skipped', 'message', 'This ID already exists.');
        continue;
      end if;
      begin
        q := qbank.put_question(item, null, 'draft');
        res := res || jsonb_build_object('row', n, 'id', q.id, 'result', 'added');
      exception when others then
        res := res || jsonb_build_object('row', n, 'id', item ->> 'id', 'result', 'failed', 'message', sqlerrm);
      end;
    end loop;
    return res;

  when 'set_status' then
    ids := qbank.texts(p -> 'ids'); st := p ->> 'status';
    if st not in ('draft', 'reviewed', 'published') then perform qbank.fail('Unknown status.'); end if;
    case p ->> 'entity'
    when 'question' then
      for q in select * from qbank.questions where id = any (ids) for update loop
        if st <> 'draft' then
          bad := qbank.question_problems(q, true);
          if cardinality(bad) > 0 then perform qbank.fail(format('%s: %s', q.id, array_to_string(bad, ' '))); end if;
        end if;
        update qbank.questions set status = st, updated_by = auth.uid(),
          reviewed_at = case when st = 'draft' then null else now() end where id = q.id;
        n := n + 1;
      end loop;
      perform qbank.guard_papers(ids);
    when 'paper' then
      for pp in select * from qbank.papers where id = any (ids) for update loop
        if st = 'published' then
          bad := qbank.paper_problems(pp.id);
          if cardinality(bad) > 0 then perform qbank.fail(array_to_string(bad, ' ')); end if;
        end if;
        if pp.status <> st then
          update qbank.papers set status = st, updated_by = auth.uid(), updated_at = clock_timestamp(),
            published_at = case when st = 'published' then now() else published_at end where id = pp.id returning * into pp;
          perform qbank.log('paper', pp.id, pp.version, case when st = 'published' then 'published' else 'changed to ' || st end, qbank.paper_json(pp));
        end if;
        n := n + 1;
      end loop;
    when 'flashcard' then
      update public.examprep_flashcards set published = (st = 'published'),
        review_status = case when st = 'draft' then 'needs_review' else 'reviewed' end where id = any (ids);
      get diagnostics n = row_count;
    else perform qbank.fail('Unknown content type.');
    end case;
    if n <> cardinality(ids) then perform qbank.fail('Some of those items no longer exist.'); end if;
    return jsonb_build_object('changed', n);

  when 'save_scenario' then
    item := p -> 'scenario';
    select * into s from qbank.scenarios where id = item ->> 'id' for update;
    if s.id is not null and (p ->> 'expected')::int is distinct from s.version then
      perform qbank.fail('This scenario changed or already exists. Reload it before saving.');
    end if;
    if s.id is null then
      insert into qbank.scenarios (id, course_id, title, paragraphs, facts, updated_by)
      values (coalesce(nullif(btrim(item ->> 'id'), ''), 'sc-' || replace(gen_random_uuid()::text, '-', '')), item ->> 'course',
              item ->> 'title', qbank.texts(item -> 'paragraphs'), coalesce(item -> 'facts', '[]'), auth.uid()) returning * into s;
    else
      update qbank.scenarios set title = item ->> 'title', paragraphs = qbank.texts(item -> 'paragraphs'),
        facts = coalesce(item -> 'facts', '[]'), updated_by = auth.uid() where id = s.id returning * into s;
    end if;
    return qbank.scenario_json(s);

  when 'papers' then
    return (select coalesce(jsonb_agg(qbank.paper_json(x) || jsonb_build_object(
        'problems', to_jsonb(qbank.paper_problems(x.id)),
        'attempts', (select count(*) from qbank.attempts a where a.paper_id = x.id),
        'have', (select coalesce(sum(y.marks), 0) from qbank.paper_questions z join qbank.questions y on y.id = z.question_id where z.paper_id = x.id))
      order by x.position, x.series, x.number), '[]') from qbank.papers x where x.course_id = p ->> 'course');

  when 'paper' then
    select * into pp from qbank.papers where id = p ->> 'id';
    if pp.id is null then perform qbank.fail('Paper not found.'); end if;
    return qbank.paper_json(pp) || jsonb_build_object('problems', to_jsonb(qbank.paper_problems(pp.id)));

  -- Full questions for a preview.
  when 'preview' then
    return (select coalesce(jsonb_agg(qbank.question_json(x)), '[]') from qbank.questions x where x.id = any (qbank.texts(p -> 'ids')));

  when 'save_paper' then
    pp := qbank.put_paper(p -> 'paper', (p ->> 'expected')::int);
    return qbank.paper_json(pp) || jsonb_build_object('problems', to_jsonb(qbank.paper_problems(pp.id)));

  when 'release_feedback' then
    update qbank.papers set feedback_released_at = case when (p ->> 'release')::boolean then coalesce(feedback_released_at, now()) end,
      updated_at = clock_timestamp(), updated_by = auth.uid()
     where id = p ->> 'id' and visibility = 'protected' returning * into pp;
    if pp.id is null then perform qbank.fail('Protected paper not found.'); end if;
    perform qbank.log('paper', pp.id, pp.version, case when (p ->> 'release')::boolean then 'feedback released' else 'feedback withheld' end, qbank.paper_json(pp));
    return qbank.paper_json(pp);

  when 'flashcards' then
    return (select coalesce(jsonb_agg(to_jsonb(x) order by x.sort_order, x.id), '[]') from public.examprep_flashcards x
             where x.qualification = p ->> 'course');

  when 'save_flashcard' then
    c := qbank.put_flashcard(p -> 'card', (p ->> 'expected')::int);
    return to_jsonb(c);

  when 'coverage' then
    return (select coalesce(jsonb_agg(jsonb_build_object('unit', sr.unit_id, 'code', sr.code, 'title', sr.title, 'topic', sr.topic_id,
        'target', sr.target,
        'published', (select count(*) from qbank.questions x where x.unit_id = sr.unit_id and x.spec_ref = sr.code and x.status = 'published'),
        'unpublished', (select count(*) from qbank.questions x where x.unit_id = sr.unit_id and x.spec_ref = sr.code and x.status <> 'published'),
        'unreviewed', (select count(*) from qbank.questions x where x.unit_id = sr.unit_id and x.spec_ref = sr.code and x.reviewed_at is null),
        'marks', (select coalesce(sum(x.marks), 0) from qbank.questions x where x.unit_id = sr.unit_id and x.spec_ref = sr.code and x.status = 'published'),
        'kinds', (select coalesce(jsonb_object_agg(k.kind, k.n), '{}') from (select kind, count(*) n from qbank.questions x
                   where x.unit_id = sr.unit_id and x.spec_ref = sr.code and x.status = 'published' group by kind) k),
        -- Listed items that no question mentions anywhere. A guide, not proof.
        'gaps', (select coalesce(jsonb_agg(e.v order by e.n), '[]') from unnest(sr.elements) with ordinality e(v, n)
                  where not exists (select 1 from qbank.questions x where x.unit_id = sr.unit_id and x.spec_ref = sr.code
                     and x.status = 'published' and qbank.mentions(concat_ws(' ', x.prompt, x.content, x.answer, x.accepted, x.model_answer, x.marking_points), e.v))),
        'cards', (select count(*) from public.examprep_flashcards f where f.qualification = u.course_id and f.spec = sr.code and f.published))
        order by u.position, sr.position), '[]')
      from qbank.spec_refs sr join qbank.units u on u.id = sr.unit_id where u.course_id = p ->> 'course');

  when 'set_target' then
    update qbank.spec_refs set target = (p ->> 'target')::int where unit_id = p ->> 'unit' and code = p ->> 'code';
    return jsonb_build_object('ok', true);

  when 'history' then
    return (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'entity', x.entity, 'entity_id', x.entity_id, 'version', x.version,
        'action', x.action, 'note', x.note, 'at', x.at, 'by', case when x.actor is null then 'Import' when x.actor = auth.uid() then 'You' else 'Another administrator' end,
        'title', coalesce(x.snapshot ->> 'prompt', x.snapshot ->> 'front', x.snapshot ->> 'title')) order by x.id desc), '[]')
      from (select * from qbank.revisions v where (p ->> 'entity' is null or v.entity = p ->> 'entity')
              and (p ->> 'id' is null or v.entity_id = p ->> 'id')
              and (p ->> 'before' is null or v.id < (p ->> 'before')::bigint)
              and (p ->> 'id' is not null or v.actor is not null)
            order by v.id desc limit 100) x);

  -- One earlier version, in the shape the editors use.
  when 'version' then
    select * into r from qbank.revisions where id = (p ->> 'revision')::bigint;
    if r.id is null then perform qbank.fail('Version not found.'); end if;
    if r.entity = 'question' then
      q := jsonb_populate_record(null::qbank.questions, r.snapshot);
      item := qbank.question_json(q);
    elsif r.entity = 'scenario' then
      s := jsonb_populate_record(null::qbank.scenarios, r.snapshot);
      item := qbank.scenario_json(s);
    else item := r.snapshot; end if;
    return jsonb_build_object('entity', r.entity, 'version', r.version, 'at', r.at, 'action', r.action, 'data', item);

  -- Adds a qualification (or part of one) from JSON. Existing rows keep
  -- their IDs and get the new wording; nothing is removed.
  when 'save_structure' then
    for item in select * from jsonb_array_elements(coalesce(p -> 'qualifications', '[]')) loop
      insert into qbank.qualifications (id, code, title, position) values (item ->> 'id', item ->> 'code', item ->> 'title', coalesce((item ->> 'position')::int, 100))
      on conflict (id) do update set code = excluded.code, title = excluded.title;
    end loop;
    for item in select * from jsonb_array_elements(coalesce(p -> 'courses', '[]')) loop
      insert into qbank.courses (id, qualification_id, unit_label, title, available, exam_minutes, exam_marks, note, position)
      values (item ->> 'id', item ->> 'qualification', coalesce(item ->> 'unit', ''), coalesce(item ->> 'unitTitle', ''), coalesce((item ->> 'available')::boolean, false),
        (item ->> 'examMinutes')::int, (item ->> 'examMarks')::int, item ->> 'note', coalesce((item ->> 'position')::int, 100))
      on conflict (id) do update set unit_label = excluded.unit_label, title = excluded.title, available = excluded.available,
        exam_minutes = excluded.exam_minutes, exam_marks = excluded.exam_marks, note = excluded.note;
    end loop;
    for item in select * from jsonb_array_elements(coalesce(p -> 'units', '[]')) loop
      insert into qbank.units (id, course_id, code, title, exam_minutes, exam_marks, exam_structure, position)
      values (item ->> 'id', item ->> 'course', item ->> 'code', item ->> 'title', (item ->> 'minutes')::int, (item ->> 'marks')::int,
        coalesce(item -> 'structure', '{}'), coalesce((item ->> 'position')::int, 100))
      on conflict (id) do update set code = excluded.code, title = excluded.title, exam_minutes = excluded.exam_minutes,
        exam_marks = excluded.exam_marks, exam_structure = excluded.exam_structure;
    end loop;
    for item, n in select * from jsonb_array_elements(coalesce(p -> 'topics', '[]')) with ordinality loop
      insert into qbank.topics (id, unit_id, code, title, colour, icon, summary, position)
      values (item ->> 'id', item ->> 'unit', item ->> 'code', item ->> 'title', coalesce(item ->> 'colour', '#4054D8'), coalesce(item ->> 'icon', 'design'), coalesce(item ->> 'summary', ''), n)
      on conflict (id) do update set code = excluded.code, title = excluded.title, colour = excluded.colour, icon = excluded.icon, summary = excluded.summary;
      insert into qbank.subtopics (id, topic_id, code, title, notes, position)
      select x ->> 'id', item ->> 'id', x ->> 'code', x ->> 'title', qbank.texts(x -> 'notes'), o
        from jsonb_array_elements(coalesce(item -> 'subtopics', '[]')) with ordinality y(x, o)
      on conflict (id) do update set code = excluded.code, title = excluded.title, notes = excluded.notes;
    end loop;
    for item, n in select * from jsonb_array_elements(coalesce(p -> 'specs', '[]')) with ordinality loop
      insert into qbank.spec_refs (unit_id, code, topic_id, title, elements, target, position)
      values (item ->> 'unit', item ->> 'code', item ->> 'topic', item ->> 'title', qbank.texts(item -> 'elements'), coalesce((item ->> 'target')::int, 6), n)
      on conflict (unit_id, code) do update set title = excluded.title, elements = excluded.elements, target = excluded.target;
    end loop;
    return qbank.hierarchy_json();

  else perform qbank.fail('Unknown action.');
  end case;
  return null;
end $$;
revoke all on function public.question_admin(text, jsonb) from public, anon;
grant execute on function public.question_admin(text, jsonb) to authenticated;

-- Protected attempts are kept for 120 days. Not scheduled here: run it from
-- pg_cron once the retention period is agreed.
create or replace function qbank.purge() returns void
language sql security definer set search_path = '' as $$
  delete from qbank.attempts where started_at < now() - interval '120 days';
  delete from qbank.opened where day < current_date - 6;
$$;

-- Helpers are for the functions above only.
revoke all on all functions in schema qbank from public, anon, authenticated;
alter default privileges in schema qbank revoke execute on functions from public;

-- ------------------------------------------------------------ question images
-- Public to read (they are shown inside questions), administrators only to
-- write. Skipped where Supabase Storage is not installed (local tests).
do $$ begin
  if to_regclass('storage.buckets') is null then return; end if;
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('question-assets', 'question-assets', true, 2097152, array['image/png','image/jpeg','image/webp'])
  on conflict (id) do nothing;
  drop policy if exists "Content admins add question images" on storage.objects;
  create policy "Content admins add question images" on storage.objects
    for insert to authenticated with check (bucket_id = 'question-assets' and (select public.is_content_admin()));
  drop policy if exists "Content admins see question images" on storage.objects;
  create policy "Content admins see question images" on storage.objects
    for select to authenticated using (bucket_id = 'question-assets' and (select public.is_content_admin()));
end $$;
