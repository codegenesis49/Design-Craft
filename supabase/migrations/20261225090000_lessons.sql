-- Integrated teaching: lessons, Do Now starters, question families, uploads.
-- NOT APPLIED to production. Part 1 of 4 (then _live, _planner, _content).
--
-- Needs everything up to 20261222140000. Only adds: one private schema, two
-- nullable columns on qbank.questions, one storage bucket and RPCs. Nothing
-- existing is deleted, and existing question, class and homework rows keep
-- their ids.
--
-- Pattern (same as homework, the whiteboard and the question bank): tables sit
-- in a private schema with RLS on and no grants. public.lessons (library,
-- planning, curriculum) and public.lesson_live (a running session) are the
-- only ways in, and check the caller on every action.
--
-- One model for everything a teacher runs:
--   lesson   an ordered list of blocks. A Do Now starter is a lesson of kind
--            'starter' with one block, so it can be run alone or inserted.
--   block    title, instructions and content are what pupils may see. tasks
--            and notes hold answers and teacher notes and never leave the
--            server for a pupil or the projector.
--   type     a row in lessons.block_types. A new kind of activity is a new
--            row and a component, not a new table.

create schema if not exists lessons;
revoke all on schema lessons from public, anon, authenticated;

-- ------------------------------------------------------- question families
-- Questions that test the same learning objective share a family. variant is
-- the question's part in it.

create table if not exists qbank.families (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9._-]{0,79}$'),
  unit_id text not null references qbank.units (id),
  spec_ref text not null,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  objective text not null default '' check (char_length(objective) <= 400),
  misconception text not null default '' check (char_length(misconception) <= 400),
  -- Ready-made Explain further prompts: [{"text": ..., "model": ...}]
  followups jsonb not null default '[]' check (jsonb_typeof(followups) = 'array'),
  created_at timestamptz not null default now(),
  foreign key (unit_id, spec_ref) references qbank.spec_refs (unit_id, code)
);
alter table qbank.families enable row level security;
revoke all on qbank.families from public, anon, authenticated;

alter table qbank.questions add column if not exists family_id text references qbank.families (id) on delete set null;
alter table qbank.questions add column if not exists variant text
  check (variant in ('original', 'wording', 'scenario', 'easier', 'harder', 'misconception', 'application'));
create index if not exists questions_family_idx on qbank.questions (family_id) where family_id is not null;

-- As in 20261222090000, with the two new columns treated as labels: putting a
-- question in a family does not make a new version of it.
create or replace function qbank.question_touch() returns trigger
language plpgsql set search_path = '' as $$
declare a jsonb; b jsonb; act text;
  meta constant text[] := array['status','version','position','reviewed_at','published_at','created_by','updated_by','created_at','updated_at','family_id','variant'];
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

-- ------------------------------------------------------------------ tables

create table if not exists lessons.block_types (
  type text primary key check (type ~ '^[a-z][a-z0-9_]{1,39}$'),
  label text not null,
  grp text not null,
  -- none: teacher-led. board: pupils write on the whiteboard. tasks: pupils
  -- answer tasks. work: tasks that stay open as a workbook.
  response text not null check (response in ('none', 'board', 'tasks', 'work')),
  minutes numeric(5, 1) not null default 5,
  hint text not null default '',
  position int not null
);
insert into lessons.block_types (type, label, grp, response, minutes, hint, position) values
  ('title', 'Title slide', 'Present', 'none', 1, 'The lesson title on the board as pupils come in.', 1),
  ('objectives', 'Learning objectives', 'Present', 'none', 2, 'What pupils will learn.', 2),
  ('criteria', 'Success criteria', 'Present', 'none', 1, 'How pupils know they have succeeded.', 3),
  ('do_now', 'Do Now', 'Check', 'tasks', 5, 'A short starter pupils answer as they settle.', 4),
  ('retrieval', 'Retrieval practice', 'Check', 'tasks', 5, 'Questions on earlier topics.', 5),
  ('slide', 'Teaching slide', 'Present', 'none', 4, 'An uploaded slide, or your own text and picture.', 6),
  ('modelling', 'Teacher modelling', 'Present', 'none', 6, 'Worked steps you reveal one at a time.', 7),
  ('diagnostic', 'Diagnostic question', 'Check', 'tasks', 3, 'One question that shows who has a misconception.', 8),
  ('hinge', 'Hinge question', 'Check', 'tasks', 3, 'Move on, or teach it again? Decide from the answers.', 9),
  ('whiteboard', 'Digital Whiteboard', 'Discuss', 'board', 4, 'Every pupil writes, you see every answer.', 10),
  ('think_pair_share', 'Think, Pair, Share', 'Discuss', 'none', 3, 'Three timed stages with their own instructions.', 11),
  ('discussion', 'Group discussion', 'Discuss', 'none', 5, 'A question and talking points for groups.', 12),
  ('turn_talk', 'Turn and Talk', 'Discuss', 'none', 1, 'One quick question for partners.', 13),
  ('prediction', 'Prediction activity', 'Discuss', 'tasks', 3, 'Pupils predict before they see what happens.', 14),
  ('guided', 'Guided practice', 'Practise', 'tasks', 8, 'Practice with support: we do.', 15),
  ('independent', 'Independent practice', 'Practise', 'tasks', 10, 'Practice without support: you do.', 16),
  ('workbook', 'Digital workbook', 'Practise', 'work', 12, 'Each pupil has their own copy, saved as they work.', 17),
  ('simulation', 'Interactive simulation', 'Practise', 'tasks', 6, 'A simulation from one of the labs.', 18),
  ('practical', 'Practical challenge', 'Practise', 'tasks', 12, 'A challenge from any Craft lab.', 19),
  ('quiz', 'Quiz', 'Check', 'tasks', 8, 'A longer set of marked questions.', 20),
  ('self_assessment', 'Self-assessment', 'Reflect', 'tasks', 2, 'Pupils judge their own progress.', 21),
  ('peer_assessment', 'Peer assessment', 'Reflect', 'none', 4, 'Partners check work against the success criteria.', 22),
  ('exit_ticket', 'Exit ticket', 'Check', 'tasks', 4, 'What did they learn today?', 23),
  ('homework', 'Homework', 'Reflect', 'none', 2, 'Set homework at the end of the lesson.', 24)
on conflict (type) do nothing;

create table if not exists lessons.lessons (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users (id) on delete cascade,  -- null: ITCraft Lab library
  slug text unique,                                            -- library lessons only
  kind text not null default 'lesson' check (kind in ('lesson', 'starter', 'template')),
  title text not null check (char_length(title) between 1 and 120),
  summary text not null default '' check (char_length(summary) <= 600),
  year_group text not null default '' check (char_length(year_group) <= 20),
  course_id text references qbank.courses (id) on delete set null,
  unit_id text references qbank.units (id) on delete set null,
  spec_refs text[] not null default '{}' check (cardinality(spec_refs) <= 20),
  minutes int not null default 50 check (minutes between 1 and 300),
  status text not null default 'draft' check (status in ('draft', 'published')),
  version int not null default 1,
  copied_from uuid references lessons.lessons (id) on delete set null,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (owner_id is not null or slug is not null)
);
create index if not exists lessons_owner_idx on lessons.lessons (owner_id, updated_at desc);

create table if not exists lessons.blocks (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references lessons.lessons (id) on delete cascade,
  position int not null check (position between 1 and 80),
  type text not null references lessons.block_types (type),
  title text not null default '' check (char_length(title) <= 160),
  instructions text not null default '' check (char_length(instructions) <= 2000),
  minutes numeric(5, 1) not null default 5 check (minutes between 0 and 300),
  content jsonb not null default '{}' check (jsonb_typeof(content) = 'object' and octet_length(content::text) <= 60000),
  tasks jsonb not null default '[]' check (jsonb_typeof(tasks) = 'array' and octet_length(tasks::text) <= 300000),
  notes jsonb not null default '{}' check (jsonb_typeof(notes) = 'object' and octet_length(notes::text) <= 30000),
  settings jsonb not null default '{}' check (jsonb_typeof(settings) = 'object'),
  unique (lesson_id, position) deferrable initially deferred
);

-- The whole lesson as it was each time it was taught, and before each time it
-- was restored, so an earlier version can be opened again.
create table if not exists lessons.versions (
  lesson_id uuid not null references lessons.lessons (id) on delete cascade,
  version int not null,
  snapshot jsonb not null,
  created_at timestamptz not null default now(),
  primary key (lesson_id, version)
);

-- Uploaded decks and files. The files are in the private bucket lesson-files.
create table if not exists lessons.resources (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 160),
  kind text not null check (kind in ('pptx', 'pdf', 'image', 'file')),
  path text not null unique,          -- the original, always kept
  bytes int not null default 0,
  slides jsonb not null default '[]' check (jsonb_typeof(slides) = 'array' and octet_length(slides::text) <= 400000),
  created_at timestamptz not null default now()
);
create index if not exists resources_owner_idx on lessons.resources (owner_id, created_at desc);

-- Questions a teacher marked "Add to future retrieval" or "Flag for
-- reteaching", per class.
create table if not exists lessons.queue (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users (id) on delete cascade,
  class_id uuid references labs.classes (id) on delete cascade,
  kind text not null check (kind in ('retrieval', 'reteach')),
  question_id text references qbank.questions (id) on delete cascade,
  task jsonb not null,                -- enough to ask it again
  unit_id text, spec_ref text,
  title text not null default '',
  created_at timestamptz not null default now(),
  used_at timestamptz
);
create index if not exists queue_teacher_idx on lessons.queue (teacher_id, class_id, kind) where used_at is null;

-- ----------------------------------------------------------------- helpers

create or replace function lessons.fail(msg text) returns void
language plpgsql set search_path = '' as $$
begin raise exception using message = msg, errcode = 'P0001'; end $$;

create or replace function lessons.teacher() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_teacher() then
    perform lessons.fail('Teacher access is required.');
  end if;
  return auth.uid();
end $$;

create or replace function lessons.own_class(cid uuid) returns labs.classes
language plpgsql stable security definer set search_path = '' as $$
declare c labs.classes;
begin
  if cid is null then return null; end if;
  select * into c from labs.classes x where x.id = cid and x.teacher_id = lessons.teacher();
  if c.id is null then perform lessons.fail('Class not found.'); end if;
  return c;
end $$;

create or replace function lessons.text(value text, max_len int) returns text
language sql immutable set search_path = '' as $$
  select btrim(left(regexp_replace(coalesce(value, ''), '[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]', '', 'g'), max_len));
$$;

-- A teacher's own lesson, or a library lesson to read or copy.
create or replace function lessons.readable(lid uuid) returns lessons.lessons
language plpgsql stable security definer set search_path = '' as $$
declare l lessons.lessons; uid uuid := lessons.teacher();
begin
  select * into l from lessons.lessons x where x.id = lid
     and (x.owner_id = uid or (x.owner_id is null and x.status = 'published'));
  if l.id is null then perform lessons.fail('Lesson not found.'); end if;
  return l;
end $$;
create or replace function lessons.own(lid uuid) returns lessons.lessons
language plpgsql stable security definer set search_path = '' as $$
declare l lessons.lessons := lessons.readable(lid);
begin
  if l.owner_id is null then
    perform lessons.fail('This is a library lesson. Make your own copy to change it.');
  end if;
  return l;
end $$;

create or replace function lessons.lesson_json(l lessons.lessons) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', l.id, 'kind', l.kind, 'title', l.title, 'summary', l.summary, 'year_group', l.year_group,
    'course', l.course_id, 'unit', l.unit_id, 'specs', l.spec_refs, 'minutes', l.minutes, 'status', l.status,
    'version', l.version, 'library', l.owner_id is null, 'updated_at', l.updated_at,
    'blocks', (select count(*) from lessons.blocks b where b.lesson_id = l.id),
    'planned', (select coalesce(sum(b.minutes), 0) from lessons.blocks b where b.lesson_id = l.id));
$$;
create or replace function lessons.blocks_json(lid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'type', b.type, 'title', b.title, 'instructions', b.instructions,
      'minutes', b.minutes, 'content', b.content, 'tasks', b.tasks, 'notes', b.notes, 'settings', b.settings)
      order by b.position), '[]') from lessons.blocks b where b.lesson_id = lid;
$$;

-- A question a teacher wrote themselves: same shape as a bank question, and
-- the same rule that its pupil-facing part must not hold the answer.
create or replace function lessons.check_question(q jsonb) returns void
language plpgsql stable set search_path = '' as $$
declare t qbank.question_types; pth text; bad text[];
begin
  select * into t from qbank.question_types x where x.kind = q ->> 'kind' and x.active and x.protectable;
  if t.kind is null then perform lessons.fail('One of your questions has a type that cannot be used in class.'); end if;
  if btrim(coalesce(q ->> 'prompt', '')) = '' then perform lessons.fail('One of your questions has no wording.'); end if;
  if char_length(q ->> 'prompt') > 4000 or octet_length(q::text) > 60000 then perform lessons.fail('One of your questions is too long.'); end if;
  if coalesce(q ->> 'marks', '') !~ '^[0-9]{1,2}$' or (q ->> 'marks')::int not between 1 and 60 then
    perform lessons.fail('Give each question between 1 and 60 marks.');
  end if;
  bad := qbank.field_problems('content', t.content_fields, coalesce(q -> 'content', '{}'), true)
      || qbank.field_problems('answer', t.answer_fields, coalesce(q -> 'answer', '{}'), true);
  if cardinality(bad) > 0 then perform lessons.fail(left(q ->> 'prompt', 60) || ': ' || array_to_string(bad, ' ')); end if;
  foreach pth in array t.content_leaks loop
    if jsonb_path_exists(q -> 'content', pth::jsonpath) then
      perform lessons.fail('A question shows part of its own answer. Edit it and save again.');
    end if;
  end loop;
end $$;

create or replace function lessons.check_blocks(list jsonb) returns void
language plpgsql stable set search_path = '' as $$
declare b jsonb; t jsonb;
begin
  if jsonb_typeof(list) is distinct from 'array' then perform lessons.fail('The lesson has no activities.'); end if;
  if jsonb_array_length(list) > 60 then perform lessons.fail('A lesson can have up to 60 activities.'); end if;
  for b in select * from jsonb_array_elements(list) loop
    if not exists (select 1 from lessons.block_types x where x.type = b ->> 'type') then
      perform lessons.fail('Unknown activity type.');
    end if;
    if jsonb_typeof(coalesce(b -> 'tasks', '[]')) <> 'array' or jsonb_array_length(coalesce(b -> 'tasks', '[]')) > 40 then
      perform lessons.fail('An activity can have up to 40 tasks.');
    end if;
    for t in select * from jsonb_array_elements(coalesce(b -> 'tasks', '[]')) loop
      if t ->> 'kind' = 'own' then perform lessons.check_question(t -> 'q');
      elsif coalesce(t ->> 'kind', '') not in ('bank', 'sql', 'activity', 'craft', 'file', 'design') then
        perform lessons.fail('Unknown task type.');
      end if;
    end loop;
  end loop;
end $$;

create or replace function lessons.put_blocks(lid uuid, list jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform lessons.check_blocks(list);
  -- Blocks keep their ids when they still belong to this lesson.
  delete from lessons.blocks b where b.lesson_id = lid
     and not exists (select 1 from jsonb_array_elements(list) x where x ->> 'id' = b.id::text);
  insert into lessons.blocks as t (id, lesson_id, position, type, title, instructions, minutes, content, tasks, notes, settings)
  select case when x ->> 'id' ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
                   and not exists (select 1 from lessons.blocks b where b.id::text = x ->> 'id' and b.lesson_id <> lid)
              then (x ->> 'id')::uuid else gen_random_uuid() end,
         lid, n, x ->> 'type', lessons.text(x ->> 'title', 160), lessons.text(x ->> 'instructions', 2000),
         least(greatest(coalesce((x ->> 'minutes')::numeric, 5), 0), 300),
         coalesce(x -> 'content', '{}'), coalesce(x -> 'tasks', '[]'), coalesce(x -> 'notes', '{}'), coalesce(x -> 'settings', '{}')
    from jsonb_array_elements(list) with ordinality o(x, n)
  on conflict (id) do update set position = excluded.position, type = excluded.type, title = excluded.title,
    instructions = excluded.instructions, minutes = excluded.minutes, content = excluded.content, tasks = excluded.tasks,
    notes = excluded.notes, settings = excluded.settings;
end $$;

create or replace function lessons.copy_lesson(l lessons.lessons, uid uuid, new_title text, new_kind text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare nid uuid;
begin
  insert into lessons.lessons (owner_id, kind, title, summary, year_group, course_id, unit_id, spec_refs, minutes, copied_from)
  values (uid, coalesce(new_kind, l.kind), left(new_title, 120), l.summary, l.year_group, l.course_id, l.unit_id, l.spec_refs, l.minutes, l.id)
  returning id into nid;
  insert into lessons.blocks (lesson_id, position, type, title, instructions, minutes, content, tasks, notes, settings)
  select nid, b.position, b.type, b.title, b.instructions, b.minutes, b.content, b.tasks, b.notes, b.settings
    from lessons.blocks b where b.lesson_id = l.id;
  return nid;
end $$;

create or replace function lessons.keep_version(l lessons.lessons) returns void
language sql security definer set search_path = '' as $$
  insert into lessons.versions (lesson_id, version, snapshot)
  values (l.id, l.version, jsonb_build_object('title', l.title, 'minutes', l.minutes, 'blocks', lessons.blocks_json(l.id)))
  on conflict do nothing;
$$;

-- Bank questions a class can be asked live: published practice questions of a
-- type whose answer can be held back.
create or replace function lessons.usable(q qbank.questions) returns boolean
language sql stable set search_path = '' as $$
  select q.status = 'published' and q.visibility = 'practice'
     and exists (select 1 from qbank.question_types y where y.kind = q.kind and y.protectable and y.kind <> 'practical');
$$;

revoke all on all functions in schema lessons from public, anon, authenticated;
do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = 'lessons' loop
    execute format('alter table lessons.%I enable row level security', t.tablename);
  end loop;
end $$;
revoke all on all tables in schema lessons from public, anon, authenticated;
