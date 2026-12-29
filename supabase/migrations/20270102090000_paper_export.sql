-- Printing papers: Word and PDF copies of ExamPrep papers and of bank
-- questions, with their mark schemes, for teachers only.
--
-- The question bank stays the only copy of every question. Nothing here
-- changes a question, a paper or anything already set. The documents are made
-- in the teacher's browser; this function decides who may have the questions.
-- Run after 20270101090100_exam_assignments.sql. Safe to run twice.

-- ------------------------------------------------- what may be printed
-- A practice paper may be printed. A protected one may not until its feedback
-- is released. A row here overrides that, either way, and can also hold back
-- a single question, for example one with a copyright limit.
create table if not exists qbank.export_rules (
  entity text not null check (entity in ('paper', 'question')),
  entity_id text not null,
  allow boolean not null,
  reason text not null default '' check (char_length(reason) <= 200),
  updated_by uuid,
  updated_at timestamptz not null default now(),
  primary key (entity, entity_id)
);
-- A teacher's own look for printed work: school name, logo, font and so on.
create table if not exists lessons.paper_settings (
  teacher_id uuid primary key references auth.users (id) on delete cascade,
  look jsonb not null default '{}' check (jsonb_typeof(look) = 'object' and pg_column_size(look) <= 16384),
  logo text check (logo is null or char_length(logo) <= 700000),
  updated_at timestamptz not null default now()
);
-- Papers still being built. They are listed under Drafts until they are used.
create table if not exists lessons.paper_drafts (lesson_id uuid primary key references lessons.lessons (id) on delete cascade);
alter table lessons.paper_drafts enable row level security;
alter table qbank.export_rules enable row level security;
alter table lessons.paper_settings enable row level security;
revoke all on qbank.export_rules, lessons.paper_settings, lessons.paper_drafts from public, anon, authenticated;

create or replace function qbank.may_print(p qbank.papers) returns boolean
language sql stable set search_path = '' as $$
  select p.status = 'published' and coalesce((select r.allow from qbank.export_rules r where r.entity = 'paper' and r.entity_id = p.id),
         p.visibility = 'practice' or p.feedback_released_at is not null);
$$;
create or replace function qbank.may_print(q qbank.questions) returns boolean
language sql stable set search_path = '' as $$
  select coalesce((select r.allow from qbank.export_rules r where r.entity = 'question' and r.entity_id = q.id), true);
$$;
-- A PNG or JPEG only, checked by its own first bytes and not by its name.
create or replace function lessons.is_picture(t text) returns boolean
language plpgsql immutable set search_path = '' as $$
declare b bytea;
begin
  if t !~ '^data:image/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$' then return false; end if;
  b := decode(split_part(t, ',', 2), 'base64');
  return case when t like 'data:image/png%' then substring(b from 1 for 8) = '\x89504e470d0a1a0a'::bytea
              else substring(b from 1 for 3) = '\xffd8ff'::bytea end;
exception when others then return false;
end $$;
-- What the paper maker needs of one question. The bank's own notes stay here.
create or replace function qbank.print_json(q qbank.questions) returns jsonb
language sql stable set search_path = '' as $$
  select qbank.question_json(q) - array['provenance', 'reviewed_at', 'updated_at', 'position', 'improve'];
$$;

create or replace function public.paper_export(action text, payload jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p jsonb := coalesce(payload, '{}'); uid uuid := lessons.teacher();
  pp qbank.papers; n int; st lessons.paper_settings;
begin
  case action
  -- The papers this teacher may print.
  when 'papers' then
    return (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'version', x.version, 'unit', x.unit_id, 'series', x.series, 'number', x.number, 'title', x.title, 'marks', x.total_marks, 'minutes', x.minutes) order by x.position, x.id), '[]')
              from qbank.papers x where qbank.may_print(x));

  -- One whole paper with its answers.
  when 'paper' then
    select * into pp from qbank.papers x where x.id = p ->> 'id' and qbank.may_print(x);
    if pp.id is null then perform lessons.fail('That paper is not available to export.'); end if;
    return jsonb_build_object(
      'paper', qbank.paper_json(pp),
      'unit', (select jsonb_build_object('title', u.title, 'code', u.code, 'course', trim(coalesce(z.title, c.title) || ' ' || case when z.code is null then '' else '(' || z.code || ')' end))
                 from qbank.units u join qbank.courses c on c.id = u.course_id left join qbank.qualifications z on z.id = c.qualification_id where u.id = pp.unit_id),
      'questions', (select coalesce(jsonb_agg(qbank.print_json(q)), '[]') from qbank.questions q
                     where q.id in (select x.question_id from qbank.paper_questions x where x.paper_id = pp.id)
                       and q.status = 'published' and (q.visibility = 'practice' or pp.visibility = 'protected') and qbank.may_print(q)),
      'scenarios', (select coalesce(jsonb_agg(qbank.scenario_json(s)), '[]') from qbank.scenarios s
                     where s.id in (select x.scenario_id from qbank.paper_sections x where x.paper_id = pp.id
                                    union select q.scenario_id from qbank.questions q join qbank.paper_questions x on x.question_id = q.id where x.paper_id = pp.id)));

  -- Bank questions, and the teacher's own, by ID. `v` asks for the version a
  -- saved assessment was made with, so an old paper never changes by itself.
  when 'questions' then
    if jsonb_typeof(p -> 'list') is distinct from 'array' or jsonb_array_length(p -> 'list') > 200 then perform lessons.fail('Choose up to 200 questions.'); end if;
    return jsonb_build_object(
      'questions', (select coalesce(jsonb_agg(z.j), '[]') from (
          select distinct on (q.id) qbank.print_json(case when r.snapshot is null then q else jsonb_populate_record(null::qbank.questions, r.snapshot) end)
                   || jsonb_build_object('latest', q.version) as j
            from jsonb_array_elements(p -> 'list') w join qbank.questions q on q.id = w ->> 'id'
            left join lateral (select y.snapshot from qbank.revisions y where y.entity = 'question' and y.entity_id = q.id and w ->> 'v' ~ '^\d{1,6}$'
                                  and y.version = (w ->> 'v')::int and y.version <> q.version and y.snapshot ->> 'status' = 'published' order by y.id desc limit 1) r on true
           where w ->> 'mine' is distinct from 'true' and q.visibility = 'practice' and qbank.may_print(q)
             and (q.status = 'published' or r.snapshot is not null)) z),
      'scenarios', (select coalesce(jsonb_agg(qbank.scenario_json(s)), '[]') from qbank.scenarios s
                     where s.id in (select q.scenario_id from qbank.questions q join jsonb_array_elements(p -> 'list') w on w ->> 'id' = q.id where q.visibility = 'practice')),
      'mine', (select coalesce(jsonb_agg(coalesce(v.q, m.q) || jsonb_build_object('id', m.id, 'version', coalesce(v.version, m.version), 'latest', m.version)), '[]')
                 from jsonb_array_elements(p -> 'list') w join lessons.my_questions m on m.id::text = w ->> 'id' and m.owner_id = uid
                 left join lessons.my_question_versions v on v.question_id = m.id and w ->> 'v' ~ '^\d{1,6}$' and v.version = (w ->> 'v')::int
                where w ->> 'mine' = 'true'));

  -- What the paper builder's filters need: the section a question suits, whether
  -- it has a diagram, which questions belong together, and where it was used.
  when 'facts' then
    if nullif(p ->> 'class', '') is not null then perform lessons.own_class((p ->> 'class')::uuid); end if;
    return jsonb_build_object(
      'questions', (select coalesce(jsonb_object_agg(q.id, jsonb_strip_nulls(jsonb_build_object('v', q.version, 'section', q.section,
            'figure', case when jsonb_array_length(q.assets) > 0 or q.kind = 'label' then true end,
            'scene', q.scenario_id, 'set', case when q.group_label is not null and q.part_label is not null then regexp_replace(q.id, '[a-z]+$', '') || '|' || q.group_label end, 'part', q.part_label))), '{}')
          from qbank.questions q where q.status = 'published' and q.visibility = 'practice' and qbank.may_print(q)),
      -- Drawing tasks have no online version inside a lesson, so only this page lists them.
      'paper', (select coalesce(jsonb_agg(lessons.brief(q) order by q.position, q.id), '[]') from qbank.questions q where q.status = 'published' and q.visibility = 'practice' and q.kind = 'practical' and qbank.may_print(q)),
      'used', (select coalesce(jsonb_object_agg(z.id, z.at), '{}') from (select w.id, max(w.at) as at from (
            select t ->> 'question' as id, l.updated_at as at from lessons.lessons l join lessons.blocks b on b.lesson_id = l.id cross join jsonb_array_elements(b.tasks) t
             where l.owner_id = uid and l.archived_at is null and l.id::text is distinct from p ->> 'skip' and t ->> 'kind' in ('bank', 'mine')
            union all select i.source_id, s.started_at from lessons.sessions s join lessons.items i on i.session_id = s.id where s.teacher_id = uid and i.source_id is not null) w group by w.id) z where z.id is not null),
      'set', case when nullif(p ->> 'class', '') is null then '[]'::jsonb else (select coalesce(jsonb_agg(distinct z.id), '[]') from (
            select i.source_id as id from lessons.sessions s join lessons.items i on i.session_id = s.id where s.class_id = (p ->> 'class')::uuid and i.source_id is not null
            union all select h.ref from homework.sets y join homework.items h on h.set_id = y.id where y.class_id = (p ->> 'class')::uuid and h.ref is not null) z) end);

  -- A paper is a draft until it is saved on purpose, exported or assigned.
  when 'draft' then
    perform lessons.own((p ->> 'id')::uuid);
    if coalesce((p ->> 'on')::boolean, true) then insert into lessons.paper_drafts (lesson_id) values ((p ->> 'id')::uuid) on conflict do nothing;
    else delete from lessons.paper_drafts d where d.lesson_id = (p ->> 'id')::uuid; end if;
    return jsonb_build_object('ok', true);
  -- What the library shows beside each assessment.
  when 'library' then
    return (select coalesce(jsonb_object_agg(l.id, jsonb_strip_nulls(jsonb_build_object('draft', case when d.lesson_id is not null then true end, 'marks', m.marks,
              'assigned', (select count(*) from lessons.sessions s where s.lesson_id = l.id and s.class_id is not null)))), '{}')
              from lessons.lessons l left join lessons.paper_drafts d on d.lesson_id = l.id
              cross join lateral (select sum(coalesce(q.marks, (y.q ->> 'marks')::int, (t #>> '{q,marks}')::int, (t ->> 'marks')::int, 0)) as marks from lessons.blocks b cross join jsonb_array_elements(b.tasks) t
                     left join qbank.questions q on t ->> 'kind' = 'bank' and q.id = t ->> 'question' left join lessons.my_questions y on t ->> 'kind' = 'mine' and y.id::text = t ->> 'question' where b.lesson_id = l.id) m
             where l.owner_id = uid and l.kind = 'assessment');

  -- How this teacher's printed work looks.
  when 'settings' then
    select * into st from lessons.paper_settings x where x.teacher_id = uid;
    return jsonb_build_object('look', coalesce(st.look, '{}'), 'logo', st.logo);
  when 'save_settings' then
    if p ? 'look' and (jsonb_typeof(p -> 'look') is distinct from 'object' or char_length((p -> 'look')::text) > 12000) then perform lessons.fail('Those settings could not be saved.'); end if;
    if nullif(p ->> 'logo', '') is not null and (char_length(p ->> 'logo') > 700000 or not lessons.is_picture(p ->> 'logo')) then
      perform lessons.fail('Choose a PNG or JPEG picture smaller than 500 KB.');
    end if;
    insert into lessons.paper_settings as x (teacher_id, look, logo) values (uid, coalesce(p -> 'look', '{}') - 'logo', nullif(p ->> 'logo', ''))
      on conflict (teacher_id) do update set look = case when p ? 'look' then excluded.look else x.look end,
                                             logo = case when p ? 'logo' then excluded.logo else x.logo end, updated_at = now();
    return jsonb_build_object('ok', true);

  -- Content managers decide what may leave the site on paper.
  when 'rules' then
    if not public.is_content_admin() then perform lessons.fail('Administrator access is required.'); end if;
    return (select coalesce(jsonb_agg(jsonb_build_object('entity', r.entity, 'id', r.entity_id, 'allow', r.allow, 'reason', r.reason) order by r.entity, r.entity_id), '[]') from qbank.export_rules r);
  when 'set_rule' then
    if not public.is_content_admin() then perform lessons.fail('Administrator access is required.'); end if;
    if not (p ->> 'entity' = 'paper' and exists (select 1 from qbank.papers x where x.id = p ->> 'id')
         or p ->> 'entity' = 'question' and exists (select 1 from qbank.questions x where x.id = p ->> 'id')) then perform lessons.fail('Choose a paper or a question.'); end if;
    insert into qbank.export_rules (entity, entity_id, allow, reason, updated_by) values (p ->> 'entity', p ->> 'id', coalesce((p ->> 'allow')::boolean, true), left(coalesce(p ->> 'reason', ''), 200), uid)
      on conflict (entity, entity_id) do update set allow = excluded.allow, reason = excluded.reason, updated_by = uid, updated_at = now();
    return jsonb_build_object('ok', true);
  else perform lessons.fail('That is not available.');
  end case;
  return null;
end $$;

revoke all on function public.paper_export(text, jsonb) from public, anon;
grant execute on function public.paper_export(text, jsonb) to authenticated;
revoke all on function qbank.may_print(qbank.papers), qbank.may_print(qbank.questions), qbank.print_json(qbank.questions), lessons.is_picture(text) from public, anon, authenticated;
