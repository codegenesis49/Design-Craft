// Turns topic-aims.txt into the migration that adds lesson aims.
//   node --experimental-strip-types scripts/content/curriculum/topic-aims.ts
import fs from 'node:fs';
import path from 'node:path';

const KEYS = { O: 'objectives', C: 'criteria', Q: 'questions' } as const;
const text = fs.readFileSync(path.resolve(import.meta.dirname, 'topic-aims.txt'), 'utf8');
const list: { id: string; objectives: string[]; criteria: string[]; questions: string[] }[] = [];
for (const line of text.split('\n')) {
  const id = line.match(/^\[(.+)\]$/)?.[1], item = line.match(/^([OCQ]) (.+)$/);
  if (id) list.push({ id, objectives: [], criteria: [], questions: [] });
  else if (item) list.at(-1)![KEYS[item[1] as keyof typeof KEYS]].push(item[2].trim());
  else if (line && !line.startsWith('#')) throw new Error('Cannot read: ' + line);
}
const seed = list.map((x) => JSON.stringify(x)).join(',\n');
if (seed.includes('$seed$')) throw new Error('The text has the quote marker in it');

const sql = `-- Learning objectives, success criteria and key questions for every topic and
-- specification point, kept in the database so they can be improved without a
-- new version of the site. Planning a lesson fills them in; the teacher then
-- changes them for that lesson only.
-- Needs 20261231090000_teacher_workflow.sql. Applied to production on 28 December
-- 2026 in two parts: topic_aims, then topic_aims_content for the rows.
-- Written by scripts/content/curriculum/topic-aims.ts. Only adds what is
-- missing, so running it again never replaces an edit.

-- One row for a topic (t|topic), a specification point (s|unit|code) or a
-- teaching topic (b|subtopic). The three lists hold one sentence in each item.
create table if not exists lessons.topic_aims (
  id text primary key,
  unit_id text not null references qbank.units (id),
  topic_id text not null references qbank.topics (id),
  code text not null default '',
  title text not null,
  objectives text[] not null default '{}' check (cardinality(objectives) <= 12),
  success_criteria text[] not null default '{}' check (cardinality(success_criteria) <= 12),
  key_questions text[] not null default '{}' check (cardinality(key_questions) <= 12),
  version integer not null default 1,
  updated_at timestamptz not null default now()
);
comment on table lessons.topic_aims is 'Learning objectives, success criteria and key questions that fill in when a teacher plans a lesson. Safe to edit: every earlier wording is kept in lessons.topic_aims_history.';
create index if not exists topic_aims_topic_idx on lessons.topic_aims (topic_id);

create table if not exists lessons.topic_aims_history (
  aim_id text not null references lessons.topic_aims (id),
  version integer not null,
  objectives text[] not null,
  success_criteria text[] not null,
  key_questions text[] not null,
  replaced_at timestamptz not null default now(),
  replaced_by uuid,
  primary key (aim_id, version)
);

-- Keeps the earlier wording whoever changes it, in the site or with SQL.
create or replace function lessons.keep_aims() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (new.objectives, new.success_criteria, new.key_questions) is not distinct from (old.objectives, old.success_criteria, old.key_questions) then return new; end if;
  insert into lessons.topic_aims_history (aim_id, version, objectives, success_criteria, key_questions, replaced_by)
  values (old.id, old.version, old.objectives, old.success_criteria, old.key_questions, auth.uid());
  new.version := old.version + 1;
  new.updated_at := now();
  return new;
end $$;
create or replace trigger keep_aims before update on lessons.topic_aims for each row execute function lessons.keep_aims();

create or replace function lessons.aims_list() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'unit', a.unit_id, 'course', u.course_id, 'topic', a.topic_id, 'code', a.code, 'title', a.title,
      'objectives', a.objectives, 'criteria', a.success_criteria, 'questions', a.key_questions, 'version', a.version)
      order by u.position, u.id, t.position, a.id not like 't|%', a.code, a.id), '[]')
    from lessons.topic_aims a join qbank.units u on u.id = a.unit_id join qbank.topics t on t.id = a.topic_id;
$$;

-- For teachers, who plan with them.
create or replace function public.topic_aims() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not (public.is_teacher() or public.is_content_admin()) then perform qbank.fail('Teacher access is required.'); end if;
  return lessons.aims_list();
end $$;

-- For content administrators. Every change in the list is saved, or none is.
create or replace function public.topic_aims_save(list jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare x jsonb; a lessons.topic_aims; k text; lines text[];
begin
  if auth.uid() is null or not public.is_content_admin() then perform qbank.fail('Administrator access is required.'); end if;
  if jsonb_typeof(list) is distinct from 'array' or jsonb_array_length(list) not between 1 and 300 then perform qbank.fail('There is nothing to save.'); end if;
  for x in select value from jsonb_array_elements(list) loop
    select * into a from lessons.topic_aims z where z.id = x ->> 'id' for update;
    if a.id is null then perform qbank.fail(format('There is no topic called %s.', left(x ->> 'id', 80))); end if;
    if (x ->> 'version')::int is distinct from a.version then perform qbank.fail(format('Someone else changed %s. Reload the page before saving.', a.title)); end if;
    foreach k in array array['objectives', 'criteria', 'questions'] loop
      lines := (select coalesce(array_agg(btrim(y)), '{}') from unnest(qbank.texts(x -> k)) y);
      if cardinality(lines) not between 1 and 12 or exists (select 1 from unnest(lines) y where char_length(y) > 300) then
        perform qbank.fail(format('%s: write 1 to 12 lines in each box, each up to 300 characters.', a.title));
      end if;
    end loop;
    update lessons.topic_aims z set objectives = (select array_agg(lessons.text(y, 300)) from unnest(qbank.texts(x -> 'objectives')) y),
        success_criteria = (select array_agg(lessons.text(y, 300)) from unnest(qbank.texts(x -> 'criteria')) y),
        key_questions = (select array_agg(lessons.text(y, 300)) from unnest(qbank.texts(x -> 'questions')) y)
     where z.id = a.id;
  end loop;
  return lessons.aims_list();
end $$;

-- A lesson keeps its own copy, now with key questions.
create or replace function lessons.clean_details(d jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'topics', (select jsonb_agg(t.id order by t.code) from qbank.topics t where t.id = any (qbank.texts(d -> 'topics'))),
    'subtopics', (select jsonb_agg(t.id order by t.code, t.id) from qbank.subtopics t where t.id = any (qbank.texts(d -> 'subtopics'))),
    'objectives', (select jsonb_agg(lessons.text(x, 300)) from unnest((qbank.texts(d -> 'objectives'))[1:12]) x),
    'criteria', (select jsonb_agg(lessons.text(x, 300)) from unnest((qbank.texts(d -> 'criteria'))[1:12]) x),
    'key_questions', (select jsonb_agg(lessons.text(x, 300)) from unnest((qbank.texts(d -> 'key_questions'))[1:12]) x),
    'ready', case when jsonb_typeof(d -> 'ready') = 'boolean' then d -> 'ready' end));
$$;

insert into lessons.topic_aims (id, unit_id, topic_id, code, title, objectives, success_criteria, key_questions)
select x ->> 'id', p.unit_id, p.topic_id, p.code, p.title, qbank.texts(x -> 'objectives'), qbank.texts(x -> 'criteria'), qbank.texts(x -> 'questions')
  from jsonb_array_elements($seed$[${seed}]$seed$::jsonb) x
  join (select 't|' || t.id id, t.unit_id, t.id topic_id, t.code, t.title from qbank.topics t
        union all select 's|' || s.unit_id || '|' || s.code, s.unit_id, s.topic_id, s.code, s.title from qbank.spec_refs s
        union all select 'b|' || b.id, t.unit_id, t.id, b.code, b.title from qbank.subtopics b join qbank.topics t on t.id = b.topic_id) p on p.id = x ->> 'id'
on conflict (id) do nothing;

alter table lessons.topic_aims enable row level security;
alter table lessons.topic_aims_history enable row level security;
revoke all on lessons.topic_aims, lessons.topic_aims_history from public, anon, authenticated;
revoke all on function lessons.keep_aims(), lessons.aims_list(), lessons.clean_details(jsonb) from public, anon, authenticated;
revoke all on function public.topic_aims(), public.topic_aims_save(jsonb) from public, anon;
grant execute on function public.topic_aims(), public.topic_aims_save(jsonb) to authenticated;
`;
fs.writeFileSync(path.resolve(import.meta.dirname, '../../../supabase/migrations/20261231090200_topic_aims.sql'), sql);
console.log(list.length, 'rows,', Math.round(sql.length / 1024) + ' KB');
