-- Integrated teaching, part 3: half-term plans, curriculum pages, insights and
-- the public.lessons entry point. NOT APPLIED to production.

create table if not exists lessons.plans (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users (id) on delete cascade,
  class_id uuid not null references labs.classes (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),   -- "Autumn 2"
  start_date date not null,                                          -- a Monday
  weeks int not null default 6 check (weeks between 1 and 20),
  days int[] not null default '{1}' check (cardinality(days) between 1 and 10 and days <@ array[1,2,3,4,5,6,7]),  -- one entry per lesson
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists plans_teacher_idx on lessons.plans (teacher_id, start_date desc);
create index if not exists plans_class_idx on lessons.plans (class_id);

create table if not exists lessons.plan_items (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references lessons.plans (id) on delete cascade,
  week int not null check (week between 1 and 20),
  position int not null,
  kind text not null default 'lesson' check (kind in ('lesson', 'assessment', 'revision', 'homework', 'other')),
  lesson_id uuid references lessons.lessons (id) on delete set null,
  title text not null check (char_length(title) between 1 and 160),
  unit_id text references qbank.units (id) on delete set null,
  spec_refs text[] not null default '{}',
  note text not null default '' check (char_length(note) <= 1000),
  status text not null default 'planned' check (status in ('planned', 'done')),
  done_at timestamptz,
  session_id uuid references lessons.sessions (id) on delete set null
);
create index if not exists plan_items_idx on lessons.plan_items (plan_id, week, position);

-- Each planned item with its date. Lessons, assessments and revision take the
-- week's teaching days in order; homework and notes do not use one up.
create or replace view lessons.dated as
  select i.*, p.class_id, p.teacher_id, i.slot_no as slot,
         p.start_date + (i.week - 1) * 7 + p.days[least(i.slot_no, cardinality(p.days))] - 1 as on_date
    from (select x.*, greatest(1, count(*) filter (where x.kind in ('lesson', 'assessment', 'revision')) over (partition by x.plan_id, x.week order by x.position))::int as slot_no
            from lessons.plan_items x) i
    join lessons.plans p on p.id = i.plan_id;

-- Read and Learn. body is for everyone once published; guidance is for
-- teachers only and is never returned to a pupil.
create table if not exists lessons.topic_pages (
  unit_id text not null,
  spec_ref text not null,
  title text not null check (char_length(title) between 1 and 160),
  body jsonb not null default '{}',      -- {"intro", "sections":[{"heading","text","table"?,"art"?}], "vocab":[[term, meaning]], "links":[...]}
  guidance jsonb not null default '{}',  -- {"misconceptions":[...], "teaching":[...]}
  status text not null default 'draft' check (status in ('draft', 'published')),
  updated_at timestamptz not null default now(),
  primary key (unit_id, spec_ref),
  foreign key (unit_id, spec_ref) references qbank.spec_refs (unit_id, code)
);

-- Every marked first try in class and in homework, by specification point.
-- Independent practice (ExamPrep, the labs) is deliberately not here.
create or replace view lessons.scores as
  select s.teacher_id, s.class_id, a.user_id, i.unit_id, i.spec_ref, i.family_id, i.source_id, i.role, a.attempt,
         coalesce(a.teacher_marks, a.auto_marks) as got, i.marks, coalesce(a.submitted_at, a.touched_at) as at, 'lesson'::text as src
    from lessons.answers a join lessons.items i on i.id = a.item_id join lessons.sessions s on s.id = a.session_id
   where a.status = 'submitted' and i.marks > 0 and i.kind in ('question', 'sql') and coalesce(a.teacher_marks, a.auto_marks) is not null
  union all
  select h.teacher_id, h.class_id, t.user_id, i.body ->> 'unit', i.body ->> 'spec', q.family_id, i.ref, 'main', 1,
         coalesce(r.teacher_marks, r.auto_marks), i.marks, coalesce(t.submitted_at, r.saved_at), 'homework'
    from homework.responses r join homework.attempts t on t.id = r.attempt_id join homework.sets h on h.id = t.set_id
    join homework.items i on i.set_id = h.id and i.position = r.position and i.kind = 'question' and i.marks > 0
    left join qbank.questions q on q.id = i.ref
   where t.submitted_at is not null and coalesce(r.teacher_marks, r.auto_marks) is not null;

create or replace function lessons.brief(q qbank.questions) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', q.id, 'unit', q.unit_id, 'topic', q.topic_id, 'subtopic', q.subtopic_id, 'spec', q.spec_ref,
    'kind', q.kind, 'label', y.label, 'marks', q.marks, 'difficulty', q.difficulty, 'prompt', q.prompt,
    'scenario', q.scenario_id is not null, 'family', q.family_id, 'variant', q.variant)
    from qbank.question_types y where y.kind = q.kind;
$$;

create or replace function lessons.plan_json(x lessons.plans) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', x.id, 'class_id', x.class_id, 'class', (select c.name from labs.classes c where c.id = x.class_id),
    'title', x.title, 'start_date', x.start_date, 'weeks', x.weeks, 'days', x.days, 'updated_at', x.updated_at,
    'items', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'week', d.week, 'kind', d.kind, 'lesson_id', d.lesson_id, 'title', d.title,
        'unit', d.unit_id, 'specs', d.spec_refs, 'note', d.note, 'status', d.status, 'done_at', d.done_at, 'session_id', d.session_id, 'date', d.on_date)
        order by d.week, d.position), '[]') from lessons.dated d where d.plan_id = x.id));
$$;

create or replace function lessons.own_plan(pid uuid) returns lessons.plans
language plpgsql stable security definer set search_path = '' as $$
declare x lessons.plans;
begin
  select * into x from lessons.plans z where z.id = pid and z.teacher_id = lessons.teacher();
  if x.id is null then perform lessons.fail('Plan not found.'); end if;
  return x;
end $$;

-- Questions for a new starter.
--   topic          the chosen specification points
--   misconceptions what this class got wrong before, asked in a different way
--   mixed          topics this class met before, longest ago first
create or replace function lessons.pick(uid uuid, p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  cid uuid := (p ->> 'class_id')::uuid;
  want int := least(greatest(coalesce((p ->> 'count')::int, 5), 1), 20);
  mode text := coalesce(p ->> 'mode', 'topic');
  specs text[] := qbank.texts(p -> 'specs');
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

create or replace function lessons.insights(uid uuid, cid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'specs', (select coalesce(jsonb_agg(jsonb_build_object('unit', r.unit_id, 'spec', r.spec_ref, 'title', r.title, 'rate', r.rate, 'answers', r.n, 'last', r.last)
                order by r.rate, r.n desc), '[]') from (
        select c.unit_id, c.spec_ref, t.title, round(sum(c.got)::numeric / sum(c.marks), 3) as rate, count(*) as n, max(c.at) as last
          from lessons.scores c join qbank.spec_refs t on t.unit_id = c.unit_id and t.code = c.spec_ref
         where c.teacher_id = uid and c.class_id = cid and c.attempt = 1 and c.role = 'main' group by 1, 2, 3) r),
    -- Needs support: at least four marked first tries in 60 days, under half right.
    'pupils', (select coalesce(jsonb_agg(jsonb_build_object('id', m.user_id, 'name', homework.name_of(m.user_id), 'rate', r.rate, 'answers', coalesce(r.n, 0),
                 'support', coalesce(r.n >= 4 and r.rate < 0.5, false), 'weakest', w.title) order by r.rate nulls last, homework.name_of(m.user_id)), '[]')
        from labs.class_members m
        left join lateral (select round(sum(c.got)::numeric / sum(c.marks), 3) as rate, count(*) as n from lessons.scores c
              where c.user_id = m.user_id and c.teacher_id = uid and c.class_id = cid and c.attempt = 1 and c.role = 'main' and c.at > now() - interval '60 days') r on true
        left join lateral (select t.title from lessons.scores c join qbank.spec_refs t on t.unit_id = c.unit_id and t.code = c.spec_ref
              where c.user_id = m.user_id and c.teacher_id = uid and c.class_id = cid and c.attempt = 1 and c.at > now() - interval '60 days'
              group by t.title having sum(c.got)::numeric / sum(c.marks) < 0.5 order by sum(c.got)::numeric / sum(c.marks), count(*) desc limit 1) w on true
       where m.class_id = cid));
$$;

-- Points taught (a finished planned lesson, or a lesson run live) and planned.
create or replace function lessons.coverage(uid uuid, cid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with planned as (
    select i.unit_id, s.code, bool_or(i.status = 'done') as done from lessons.plans p join lessons.plan_items i on i.plan_id = p.id, unnest(i.spec_refs) s(code)
     where p.class_id = cid and p.teacher_id = uid and i.kind <> 'homework' group by 1, 2
  ), run as (
    select l.unit_id, s.code from lessons.sessions x join lessons.lessons l on l.id = x.lesson_id, unnest(l.spec_refs) s(code)
     where x.class_id = cid and x.teacher_id = uid and x.kind = 'lesson' and x.status = 'ended' group by 1, 2
  )
  select coalesce(jsonb_agg(jsonb_build_object('unit', t.unit_id, 'spec', t.code, 'title', t.title,
      'state', case when p.done or r.code is not null then 'taught' when p.code is not null then 'planned' else 'none' end) order by u.position, t.position), '[]')
    from qbank.spec_refs t join qbank.units u on u.id = t.unit_id
    left join planned p on p.unit_id = t.unit_id and p.code = t.code left join run r on r.unit_id = t.unit_id and r.code = t.code
   where t.unit_id in (select unit_id from planned union select unit_id from run
     union select z.id from qbank.units z where z.course_id = (select case c.qualification_id when 'ocr-j277' then 'j277' when 'ocr-j836' then 'j836-r050' when 'ks3' then 'ks3' end
                                                                  from labs.classes c where c.id = cid));
$$;

create or replace function public.lessons(action text, payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  p jsonb := coalesce(payload, '{}');
  uid uuid := lessons.teacher();
  l lessons.lessons;
  x lessons.plans;
  r lessons.resources;
  nid uuid;
  n int;
  j jsonb;
begin
  case action
  -- ------------------------------------------------------------- library
  when 'types' then
    return (select jsonb_agg(to_jsonb(t) - 'position' order by t.position) from lessons.block_types t);

  when 'list' then
    return (select coalesce(jsonb_agg(lessons.lesson_json(z) || jsonb_build_object('taught', (select max(s.started_at) from lessons.sessions s where s.lesson_id = z.id and s.teacher_id = uid))
              order by z.updated_at desc), '[]') from lessons.lessons z
             where (z.owner_id = uid or (z.owner_id is null and z.status = 'published'))
               and (z.archived_at is not null) = coalesce((p ->> 'archived')::boolean, false)
               and (p ->> 'kind' is null or z.kind = p ->> 'kind'));

  when 'get' then
    l := lessons.readable((p ->> 'id')::uuid);
    return lessons.lesson_json(l) || jsonb_build_object('list', lessons.blocks_json(l.id),
      -- Wording for the bank questions it uses, so the editor can show them.
      'bank', (select coalesce(jsonb_object_agg(q.id, lessons.brief(q)), '{}') from qbank.questions q where q.id in (
          select t ->> 'question' from lessons.blocks b, jsonb_array_elements(b.tasks) t where b.lesson_id = l.id and t ->> 'kind' = 'bank')));

  when 'save' then
    if lessons.text(p ->> 'title', 120) = '' then perform lessons.fail('Give the lesson a title.'); end if;
    if p ->> 'id' is not null then
      l := lessons.own((p ->> 'id')::uuid);
      -- Another tab or device saved since this one loaded.
      if p ->> 'seen' is not null and (p ->> 'seen')::timestamptz <> l.updated_at then
        return jsonb_build_object('conflict', true, 'updated_at', l.updated_at);
      end if;
      -- A version that has been taught stays as it was.
      n := l.version + exists (select 1 from lessons.versions v where v.lesson_id = l.id and v.version = l.version)::int;
    else
      if (select count(*) from lessons.lessons z where z.owner_id = uid) >= 1000 then perform lessons.fail('You have reached 1,000 lessons. Delete some first.'); end if;
      insert into lessons.lessons (owner_id, title, kind) values (uid, 'New', 'lesson') returning * into l;
      n := 1;
    end if;
    if p ? 'list' then perform lessons.put_blocks(l.id, p -> 'list'); end if;
    update lessons.lessons z set title = lessons.text(p ->> 'title', 120), summary = lessons.text(coalesce(p ->> 'summary', z.summary), 600),
      kind = coalesce(p ->> 'kind', z.kind), year_group = lessons.text(coalesce(p ->> 'year_group', z.year_group), 20),
      course_id = case when p ? 'course' then nullif(p ->> 'course', '') else z.course_id end, unit_id = case when p ? 'unit' then nullif(p ->> 'unit', '') else z.unit_id end,
      spec_refs = case when p ? 'specs' then coalesce(qbank.texts(p -> 'specs'), '{}') else z.spec_refs end,
      minutes = least(greatest(coalesce((p ->> 'minutes')::int, z.minutes), 1), 300), version = n, updated_at = clock_timestamp()
     where z.id = l.id returning * into l;
    return lessons.lesson_json(l);

  when 'duplicate' then
    l := lessons.readable((p ->> 'id')::uuid);
    nid := lessons.copy_lesson(l, uid, coalesce(nullif(lessons.text(p ->> 'title', 120), ''), left('Copy of ' || l.title, 120)), p ->> 'kind');
    select * into l from lessons.lessons z where z.id = nid;
    return lessons.lesson_json(l);

  -- Reversible: hidden from the list, kept with everything taught from it.
  when 'archive' then
    l := lessons.own((p ->> 'id')::uuid);
    update lessons.lessons set archived_at = case when coalesce((p ->> 'on')::boolean, true) then now() end where id = l.id;
    return jsonb_build_object('ok', true);

  when 'delete' then
    l := lessons.own((p ->> 'id')::uuid);
    if l.archived_at is null then perform lessons.fail('Archive the lesson first.'); end if;
    delete from lessons.lessons where id = l.id;
    return jsonb_build_object('deleted', true);

  when 'versions' then
    l := lessons.own((p ->> 'id')::uuid);
    return (select coalesce(jsonb_agg(jsonb_build_object('version', v.version, 'at', v.created_at, 'title', v.snapshot ->> 'title', 'blocks', jsonb_array_length(v.snapshot -> 'blocks'))
              order by v.version desc), '[]') from lessons.versions v where v.lesson_id = l.id);

  when 'restore' then
    l := lessons.own((p ->> 'id')::uuid);
    select v.snapshot into j from lessons.versions v where v.lesson_id = l.id and v.version = (p ->> 'version')::int;
    if j is null then perform lessons.fail('That version was not found.'); end if;
    perform lessons.keep_version(l);
    perform lessons.put_blocks(l.id, j -> 'blocks');
    update lessons.lessons z set title = j ->> 'title', version = (select max(v.version) + 1 from lessons.versions v where v.lesson_id = l.id), updated_at = clock_timestamp()
     where z.id = l.id returning * into l;
    return lessons.lesson_json(l);

  -- ----------------------------------------------------------- questions
  when 'bank' then
    return jsonb_build_object(
      'courses', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'title', case when c.id = 'ks3' then 'Key Stage 3' else y.code || coalesce(nullif(' ' || c.unit_label, ' '), '') end)
                    order by y.position, c.position), '[]') from qbank.courses c join qbank.qualifications y on y.id = c.qualification_id
                   where exists (select 1 from qbank.units u where u.course_id = c.id)),
      'units', (select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'course', u.course_id, 'code', u.code, 'title', u.title) order by u.position), '[]') from qbank.units u),
      'topics', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'unit', t.unit_id, 'code', t.code, 'title', t.title) order by t.unit_id, t.position), '[]') from qbank.topics t),
      'subtopics', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'topic', t.topic_id, 'code', t.code, 'title', t.title) order by t.topic_id, t.position), '[]') from qbank.subtopics t),
      'specs', (select coalesce(jsonb_agg(jsonb_build_object('unit', t.unit_id, 'topic', t.topic_id, 'code', t.code, 'title', t.title) order by t.unit_id, t.position), '[]') from qbank.spec_refs t),
      'types', (select jsonb_agg(jsonb_build_object('kind', y.kind, 'label', y.label) order by y.position) from qbank.question_types y where y.active and y.protectable and y.kind <> 'practical'),
      'questions', (select coalesce(jsonb_agg(lessons.brief(q) order by q.position, q.id), '[]') from qbank.questions q where lessons.usable(q)),
      'families', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'title', f.title, 'objective', f.objective, 'misconception', f.misconception) order by f.id), '[]') from qbank.families f),
      'activities', (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'version', v.version, 'lab', v.lab, 'title', v.title, 'summary', v.definition ->> 'summary', 'minutes', v.definition -> 'estimatedMinutes',
                       'marks', (select coalesce(sum((c ->> 'marks')::int), 0) from jsonb_array_elements(v.definition -> 'criteria') c)) order by v.lab, v.title), '[]')
          from labs.activities v where v.version = (select max(z.version) from labs.activities z where z.id = v.id)));

  -- One question in full, for preview.
  when 'question' then
    select qbank.question_json(q) || case when q.scenario_id is null then '{}' else jsonb_build_object('context', (select qbank.scenario_json(y) from qbank.scenarios y where y.id = q.scenario_id)) end
      into j from qbank.questions q where q.id = p ->> 'id' and lessons.usable(q);
    if j is null then perform lessons.fail('That question is no longer in the bank.'); end if;
    return j;

  when 'pick' then return lessons.pick(uid, p);

  when 'queue' then
    return (select coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'kind', z.kind, 'class_id', z.class_id, 'class', c.name, 'title', z.title, 'unit', z.unit_id, 'spec', z.spec_ref,
              'task', z.task - 'item', 'question', z.question_id, 'created_at', z.created_at) order by z.created_at desc), '[]')
              from lessons.queue z left join labs.classes c on c.id = z.class_id where z.teacher_id = uid and z.used_at is null
               and (p ->> 'class_id' is null or z.class_id = (p ->> 'class_id')::uuid));
  when 'queue_done' then
    update lessons.queue set used_at = now() where teacher_id = uid and id::text = any (qbank.texts(p -> 'ids'));
    return jsonb_build_object('ok', true);

  -- ------------------------------------------------------------- uploads
  when 'resources' then
    return (select coalesce(jsonb_agg(to_jsonb(z) - 'owner_id' order by z.created_at desc), '[]') from lessons.resources z where z.owner_id = uid);
  when 'save_resource' then
    if p ->> 'path' not like uid::text || '/%' then perform lessons.fail('That file is not in your folder.'); end if;
    if (select count(*) from lessons.resources z where z.owner_id = uid) >= 500 then perform lessons.fail('You have 500 uploads. Delete some first.'); end if;
    insert into lessons.resources as z (id, owner_id, name, kind, path, bytes, slides)
    values (coalesce((p ->> 'id')::uuid, gen_random_uuid()), uid, coalesce(nullif(lessons.text(p ->> 'name', 160), ''), 'File'), p ->> 'kind', p ->> 'path', coalesce((p ->> 'bytes')::int, 0), coalesce(p -> 'slides', '[]'))
    on conflict (id) do update set name = excluded.name, slides = excluded.slides where z.owner_id = uid returning * into r;
    if r.id is null then perform lessons.fail('File not found.'); end if;
    return to_jsonb(r) - 'owner_id';
  when 'delete_resource' then
    select * into r from lessons.resources z where z.id = (p ->> 'id')::uuid and z.owner_id = uid;
    if r.id is null then perform lessons.fail('File not found.'); end if;
    -- Lessons, and classes that already saw it, would lose their slides.
    if exists (select 1 from lessons.blocks b join lessons.lessons z on z.id = b.lesson_id where z.owner_id = uid and b.content::text like '%' || r.id || '%')
       or exists (select 1 from lessons.session_blocks b join lessons.sessions s on s.id = b.session_id where s.teacher_id = uid and b.content::text like '%' || r.id || '%') then
      perform lessons.fail('A lesson still uses this file. Remove its slides from the lesson first.');
    end if;
    delete from lessons.resources where id = r.id;
    return jsonb_build_object('deleted', true);

  -- ------------------------------------------------------------- planning
  when 'plans' then
    return (select coalesce(jsonb_agg(lessons.plan_json(z) order by z.start_date desc, z.created_at), '[]') from lessons.plans z where z.teacher_id = uid
             and (p ->> 'class_id' is null or z.class_id = (p ->> 'class_id')::uuid));
  when 'save_plan' then
    if lessons.text(p ->> 'title', 80) = '' then perform lessons.fail('Give the half-term a name, such as Autumn 2.'); end if;
    if p ->> 'id' is not null then
      x := lessons.own_plan((p ->> 'id')::uuid);
      if p ->> 'seen' is not null and (p ->> 'seen')::timestamptz <> x.updated_at then return jsonb_build_object('conflict', true); end if;
    else
      if (lessons.own_class((p ->> 'class_id')::uuid)).id is null then perform lessons.fail('Choose a class.'); end if;
      insert into lessons.plans (teacher_id, class_id, title, start_date) values (uid, (p ->> 'class_id')::uuid, lessons.text(p ->> 'title', 80), (p ->> 'start_date')::date) returning * into x;
    end if;
    update lessons.plans z set title = lessons.text(p ->> 'title', 80), start_date = date_trunc('week', (p ->> 'start_date')::date)::date,
      weeks = least(greatest(coalesce((p ->> 'weeks')::int, z.weeks), 1), 20),
      days = coalesce((select array_agg(d::int order by d::int) from jsonb_array_elements_text(p -> 'days') d), z.days), updated_at = clock_timestamp()
     where z.id = x.id returning * into x;
    if p ? 'items' then
      if jsonb_array_length(p -> 'items') > 200 then perform lessons.fail('A plan can hold up to 200 items.'); end if;
      delete from lessons.plan_items i where i.plan_id = x.id and not exists (select 1 from jsonb_array_elements(p -> 'items') e where e ->> 'id' = i.id::text);
      insert into lessons.plan_items as i (id, plan_id, week, position, kind, lesson_id, title, unit_id, spec_refs, note, status, done_at)
      select case when e ->> 'id' ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' and not exists (select 1 from lessons.plan_items o where o.id::text = e ->> 'id' and o.plan_id <> x.id)
                  then (e ->> 'id')::uuid else gen_random_uuid() end,
             x.id, least(greatest((e ->> 'week')::int, 1), x.weeks), o, coalesce(e ->> 'kind', 'lesson'),
             (select z.id from lessons.lessons z where z.id = (e ->> 'lesson_id')::uuid and (z.owner_id = uid or z.owner_id is null)),
             coalesce(nullif(lessons.text(e ->> 'title', 160), ''), 'Lesson'), nullif(e ->> 'unit', ''), coalesce(qbank.texts(e -> 'specs'), '{}'),
             lessons.text(e ->> 'note', 1000), coalesce(e ->> 'status', 'planned'), case when e ->> 'status' = 'done' then now() end
        from jsonb_array_elements(p -> 'items') with ordinality y(e, o)
      on conflict (id) do update set week = excluded.week, position = excluded.position, kind = excluded.kind, lesson_id = excluded.lesson_id, title = excluded.title,
        unit_id = excluded.unit_id, spec_refs = excluded.spec_refs, note = excluded.note, status = excluded.status,
        done_at = case when excluded.status = 'done' then coalesce(i.done_at, now()) end;
    end if;
    return lessons.plan_json(x);
  -- The same plan for another class, with its own progress from the start.
  when 'copy_plan' then
    x := lessons.own_plan((p ->> 'id')::uuid);
    if (lessons.own_class((p ->> 'class_id')::uuid)).id is null then perform lessons.fail('Choose a class.'); end if;
    insert into lessons.plans (teacher_id, class_id, title, start_date, weeks, days)
    values (uid, (p ->> 'class_id')::uuid, x.title, date_trunc('week', coalesce((p ->> 'start_date')::date, x.start_date))::date, x.weeks, x.days) returning id into nid;
    insert into lessons.plan_items (plan_id, week, position, kind, lesson_id, title, unit_id, spec_refs, note)
    select nid, i.week, i.position, i.kind, i.lesson_id, i.title, i.unit_id, i.spec_refs, i.note from lessons.plan_items i where i.plan_id = x.id;
    select * into x from lessons.plans z where z.id = nid;
    return lessons.plan_json(x);
  when 'delete_plan' then
    x := lessons.own_plan((p ->> 'id')::uuid);
    delete from lessons.plans where id = x.id;
    return jsonb_build_object('deleted', true);

  when 'class' then
    if (lessons.own_class((p ->> 'id')::uuid)).id is null then perform lessons.fail('Class not found.'); end if;
    return lessons.insights(uid, (p ->> 'id')::uuid) || jsonb_build_object('coverage', lessons.coverage(uid, (p ->> 'id')::uuid));

  -- The teacher's front page.
  when 'home' then
    return jsonb_build_object(
      'live', (select coalesce(jsonb_agg(lessons.session_json(s) order by s.started_at desc), '[]') from lessons.sessions s where s.teacher_id = uid and s.status = 'active' and s.expires_at > now()),
      'today', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'title', d.title, 'kind', d.kind, 'class_id', d.class_id, 'class', c.name, 'lesson_id', d.lesson_id, 'status', d.status, 'plan', d.plan_id)
                   order by c.name, d.slot), '[]') from lessons.dated d join labs.classes c on c.id = d.class_id
                  where d.teacher_id = uid and d.on_date = (now() at time zone 'Europe/London')::date and d.kind in ('lesson', 'assessment', 'revision')),
      'next', (select to_jsonb(z) from (select d.title, d.on_date as date, c.name as class from lessons.dated d join labs.classes c on c.id = d.class_id
                  where d.teacher_id = uid and d.status = 'planned' and d.on_date > (now() at time zone 'Europe/London')::date and d.kind in ('lesson', 'assessment', 'revision') order by d.on_date limit 1) z),
      'to_mark', (select count(*) from lessons.answers a join lessons.sessions s on s.id = a.session_id join lessons.items i on i.id = a.item_id
                   where s.teacher_id = uid and a.status = 'submitted' and a.auto_marks is null and a.teacher_marks is null and i.marks > 0 and s.started_at > now() - interval '30 days'),
      'queue', (select count(*) from lessons.queue z where z.teacher_id = uid and z.used_at is null),
      'classes', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name,
            'support', (select coalesce(jsonb_agg(e), '[]') from jsonb_array_elements(i.j -> 'pupils') e where (e ->> 'support')::boolean),
            'weakest', i.j -> 'specs' -> 0,
            'rate', (select round(sum(z.got)::numeric / nullif(sum(z.marks), 0), 3) from lessons.scores z where z.teacher_id = uid and z.class_id = c.id and z.attempt = 1 and z.role = 'main' and z.at > now() - interval '30 days'),
            'taught', (select count(*) from jsonb_array_elements(v.j) e where e ->> 'state' = 'taught'), 'points', jsonb_array_length(v.j)) order by c.name), '[]')
          from labs.classes c cross join lateral (select lessons.insights(uid, c.id) as j) i cross join lateral (select lessons.coverage(uid, c.id) as j) v where c.teacher_id = uid));

  else
    perform lessons.fail('Unknown action.');
  end case;
  return null;
end $$;

-- ---------------------------------------------------------- curriculum library
-- Open to everyone, like the site's Learning Hub. Questions are named by id
-- only and still come from examprep_questions, with its limits.
create or replace function public.curriculum(unit text default null, spec text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t lessons.topic_pages; staff boolean := auth.uid() is not null and public.is_teacher();
begin
  if unit is null then
    return jsonb_build_object(
      'courses', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'stage', case when c.id = 'ks3' then 'Key Stage 3' else 'Key Stage 4' end,
            'title', case when c.id = 'ks3' then 'KS3 Computing' else y.code || ' ' || y.title end, 'unit', c.unit_label) order by y.position, c.position), '[]')
          from qbank.courses c join qbank.qualifications y on y.id = c.qualification_id where exists (select 1 from qbank.units u where u.course_id = c.id)),
      'units', (select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'course', u.course_id, 'code', u.code, 'title', u.title) order by u.position), '[]') from qbank.units u),
      'topics', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'unit', o.unit_id, 'code', o.code, 'title', o.title) order by o.unit_id, o.position), '[]') from qbank.topics o),
      'points', (select coalesce(jsonb_agg(jsonb_build_object('unit', r.unit_id, 'topic', r.topic_id, 'code', r.code, 'title', r.title,
            'page', exists (select 1 from lessons.topic_pages g where g.unit_id = r.unit_id and g.spec_ref = r.code and g.status = 'published'),
            'questions', (select count(*) from qbank.questions q where q.unit_id = r.unit_id and q.spec_ref = r.code and q.status = 'published' and q.visibility = 'practice'),
            'lessons', case when staff then (select count(*) from lessons.lessons l where l.unit_id = r.unit_id and r.code = any (l.spec_refs) and l.archived_at is null and l.kind = 'lesson'
                                               and (l.owner_id = auth.uid() or (l.owner_id is null and l.status = 'published'))) else 0 end)
            order by r.unit_id, r.position), '[]') from qbank.spec_refs r));
  end if;
  select * into t from lessons.topic_pages g where g.unit_id = curriculum.unit and g.spec_ref = curriculum.spec and (g.status = 'published' or staff);
  return (select jsonb_build_object('unit', r.unit_id, 'code', r.code, 'title', r.title, 'topic', r.topic_id, 'course', u.course_id, 'elements', r.elements,
      'body', case when t.unit_id is not null then t.body end, 'status', t.status,
      'practice', (select coalesce(jsonb_agg(q.id order by q.position, q.id), '[]') from qbank.questions q where q.unit_id = r.unit_id and q.spec_ref = r.code
                     and lessons.usable(q) and q.scenario_id is null))
    || case when staff then jsonb_build_object('guidance', coalesce(t.guidance, '{}'),
      'lessons', (select coalesce(jsonb_agg(lessons.lesson_json(l) order by l.owner_id nulls first, l.title), '[]') from lessons.lessons l where l.unit_id = r.unit_id and r.code = any (l.spec_refs) and l.archived_at is null
                    and (l.owner_id = auth.uid() or (l.owner_id is null and l.status = 'published'))),
      'families', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'title', f.title, 'misconception', f.misconception) order by f.id), '[]') from qbank.families f where f.unit_id = r.unit_id and f.spec_ref = r.code)) else '{}' end
    from qbank.spec_refs r join qbank.units u on u.id = r.unit_id where r.unit_id = curriculum.unit and r.code = curriculum.spec);
end $$;

revoke all on all functions in schema lessons from public, anon, authenticated;
do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = 'lessons' loop
    execute format('alter table lessons.%I enable row level security', t.tablename);
  end loop;
end $$;
revoke all on all tables in schema lessons from public, anon, authenticated;
revoke all on function public.lessons(text, jsonb) from public, anon;
grant execute on function public.lessons(text, jsonb) to authenticated;
revoke all on function public.curriculum(text, text) from public;
grant execute on function public.curriculum(text, text) to anon, authenticated;
