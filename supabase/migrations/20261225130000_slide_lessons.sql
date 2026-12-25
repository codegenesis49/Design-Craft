-- Slide lessons: editable slides, themes, templates, folders, sharing, and
-- what live delivery needs to teach from them.
-- NOT APPLIED to production. Needs the four lessons migrations. Adds to them:
-- no table, lesson, session or answer is removed or rewritten.
--
-- A slide is an ordinary activity (lessons.blocks) whose content holds
-- `canvas`: {"v":1,"w","h","bg","o":[objects]}. Each object has an id, a kind,
-- a position and its content. `st` on an object, paragraph or table cell is the
-- click that reveals it. So order, timing, notes, questions, versions, copies
-- and class sessions work for slides exactly as they do for other activities.
--
-- The two earlier entry points move into the private schema unchanged, and the
-- public functions of the same name answer the new actions and pass everything
-- else on.

do $$ begin
  if to_regprocedure('lessons.lessons_base(text, jsonb)') is null then
    alter function public.lessons(text, jsonb) rename to lessons_base;
    alter function public.lessons_base(text, jsonb) set schema lessons;
  end if;
  if to_regprocedure('lessons.live_base(text, jsonb)') is null then
    alter function public.lesson_live(text, jsonb) rename to live_base;
    alter function public.live_base(text, jsonb) set schema lessons;
  end if;
end $$;

-- ------------------------------------------------------------------ tables

insert into lessons.block_types (type, label, grp, response, minutes, hint, position) values
  ('poll', 'Poll', 'Discuss', 'tasks', 2, 'What does the class think? There is no right answer.', 25),
  ('exam_question', 'Exam question', 'Check', 'tasks', 6, 'A question in exam style, with its marks.', 26),
  ('flashcards', 'Flashcards', 'Practise', 'none', 4, 'Pupils turn over cards and test themselves.', 27)
on conflict (type) do nothing;

alter table lessons.lessons add column if not exists design jsonb not null default '{}';
alter table lessons.lessons add column if not exists folder text not null default '';
-- A single slide kept for reuse is a lesson of kind 'slide' with one activity.
alter table lessons.lessons drop constraint if exists lessons_kind_check;
alter table lessons.lessons add constraint lessons_kind_check check (kind in ('lesson', 'starter', 'template', 'slide'));
alter table lessons.lessons drop constraint if exists lessons_design_check;
alter table lessons.lessons add constraint lessons_design_check check (jsonb_typeof(design) = 'object' and octet_length(design::text) <= 8000);
alter table lessons.lessons drop constraint if exists lessons_folder_check;
alter table lessons.lessons add constraint lessons_folder_check check (char_length(folder) <= 60);

alter table lessons.blocks drop constraint if exists blocks_content_check;
alter table lessons.blocks add constraint blocks_content_check check (jsonb_typeof(content) = 'object' and octet_length(content::text) <= 400000);
alter table lessons.blocks drop constraint if exists blocks_position_check;
alter table lessons.blocks add constraint blocks_position_check check (position between 1 and 150);

-- A teacher's own marks on a lesson, their own or shared with them.
create table if not exists lessons.marks (
  user_id uuid not null references auth.users (id) on delete cascade,
  lesson_id uuid not null references lessons.lessons (id) on delete cascade,
  starred boolean not null default false,
  opened_at timestamptz,
  primary key (user_id, lesson_id)
);
-- Shared by school email address, so nobody can use this to find out who has an
-- account. The other teacher can look and copy. They can never change it.
create table if not exists lessons.shares (
  lesson_id uuid not null references lessons.lessons (id) on delete cascade,
  email text not null check (email = lower(email) and char_length(email) between 5 and 200),
  created_at timestamptz not null default now(),
  primary key (lesson_id, email)
);
create index if not exists shares_email_idx on lessons.shares (email);

-- Folders of pictures a teacher may open because they copied a lesson that was
-- shared with them. Kept if the sharing stops, so their copy stays whole.
create table if not exists lessons.file_grants (
  user_id uuid not null references auth.users (id) on delete cascade,
  folder text not null,
  primary key (user_id, folder)
);

alter table lessons.sessions add column if not exists design jsonb not null default '{}';
-- What pupils may look back at afterwards. off: only their own work.
-- seen: what was shown. all: every hidden answer on those slides too.
alter table lessons.sessions add column if not exists revisit text not null default 'seen' check (revisit in ('off', 'seen', 'all'));
-- live: the class follows the teacher. set: pupils work through it on their own.
alter table lessons.sessions add column if not exists mode text not null default 'live' check (mode in ('live', 'set'));
alter table lessons.sessions add column if not exists here_since timestamptz;
alter table lessons.session_blocks add column if not exists held boolean not null default false; -- tasks wait for "Launch"
alter table lessons.session_blocks add column if not exists spent numeric not null default 0;     -- seconds taught
-- What the teacher draws over a slide. The slide itself never changes.
create table if not exists lessons.ink (
  block_id uuid primary key references lessons.session_blocks (id) on delete cascade,
  strokes jsonb not null default '[]' check (jsonb_typeof(strokes) = 'array' and octet_length(strokes::text) <= 300000),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------- helpers

-- A poll has no right answer, so there is nothing to mark or count.
create or replace function lessons.poll_marks() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from lessons.session_blocks b where b.id = new.block_id and b.type = 'poll') then new.marks := 0; end if;
  return new;
end $$;
create or replace trigger poll_marks before insert on lessons.items for each row execute function lessons.poll_marks();

create or replace function lessons.my_email() returns text
language sql stable security definer set search_path = '' as $$
  select lower(u.email) from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null;
$$;
create or replace function lessons.shared_with_me(lid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from lessons.shares s where s.lesson_id = lid and s.email = lessons.my_email());
$$;

create or replace function lessons.may_open(uid uuid, path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select split_part(path, '/', 1) = uid::text
      or exists (select 1 from lessons.file_grants g where g.user_id = uid and g.folder = split_part(path, '/', 1) || '/' || split_part(path, '/', 2));
$$;

create or replace function lessons.readable(lid uuid) returns lessons.lessons
language plpgsql stable security definer set search_path = '' as $$
declare l lessons.lessons; uid uuid := lessons.teacher();
begin
  select * into l from lessons.lessons x where x.id = lid
     and (x.owner_id = uid or (x.owner_id is null and x.status = 'published') or (x.archived_at is null and lessons.shared_with_me(x.id)));
  if l.id is null then perform lessons.fail('Lesson not found.'); end if;
  return l;
end $$;
create or replace function lessons.own(lid uuid) returns lessons.lessons
language plpgsql stable security definer set search_path = '' as $$
declare l lessons.lessons := lessons.readable(lid);
begin
  if l.owner_id is distinct from auth.uid() then
    perform lessons.fail(case when l.owner_id is null then 'This is a library lesson. Make your own copy to change it.'
                              else 'This lesson was shared with you. Make your own copy to change it.' end);
  end if;
  return l;
end $$;

create or replace function lessons.lesson_json(l lessons.lessons) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', l.id, 'kind', l.kind, 'title', l.title, 'summary', l.summary, 'year_group', l.year_group,
    'course', l.course_id, 'unit', l.unit_id, 'specs', l.spec_refs, 'minutes', l.minutes, 'status', l.status,
    'version', l.version, 'library', l.owner_id is null, 'updated_at', l.updated_at, 'design', l.design, 'folder', l.folder,
    'shared', l.owner_id is not null and l.owner_id is distinct from auth.uid(),
    'blocks', (select count(*) from lessons.blocks b where b.lesson_id = l.id),
    'planned', (select coalesce(sum(b.minutes), 0) from lessons.blocks b where b.lesson_id = l.id and not coalesce((b.settings ->> 'hidden')::boolean, false)));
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

create or replace function lessons.copy_lesson(l lessons.lessons, uid uuid, new_title text, new_kind text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare nid uuid;
begin
  insert into lessons.lessons (owner_id, kind, title, summary, year_group, course_id, unit_id, spec_refs, minutes, copied_from, design, folder)
  values (uid, coalesce(new_kind, l.kind), left(new_title, 120), l.summary, l.year_group, l.course_id, l.unit_id, l.spec_refs, l.minutes, l.id, l.design,
          case when l.owner_id = uid then l.folder else '' end)
  returning id into nid;
  insert into lessons.blocks (lesson_id, position, type, title, instructions, minutes, content, tasks, notes, settings)
  select nid, b.position, b.type, b.title, b.instructions, b.minutes, b.content, b.tasks, b.notes, b.settings
    from lessons.blocks b where b.lesson_id = l.id;
  if l.owner_id <> uid then
    insert into lessons.file_grants (user_id, folder)
    select distinct uid, m[1] || '/' || m[2] from lessons.blocks b, regexp_matches(b.content::text || b.tasks::text || l.design::text, '"(?:lesson:)?([0-9a-f-]{36})/([0-9a-z-]{4,40})/[^"/]+"', 'g') m
     where b.lesson_id = l.id and m[1] <> uid::text and lessons.may_open(l.owner_id, m[1] || '/' || m[2] || '/x')
    on conflict do nothing;
  end if;
  return nid;
end $$;
create or replace function lessons.keep_version(l lessons.lessons) returns void
language sql security definer set search_path = '' as $$
  insert into lessons.versions (lesson_id, version, snapshot)
  values (l.id, l.version, jsonb_build_object('title', l.title, 'minutes', l.minutes, 'design', l.design, 'blocks', lessons.blocks_json(l.id)))
  on conflict do nothing;
$$;

-- The slide as it stands after `steps` clicks. Whatever is still to come is
-- left out altogether, so an answer cannot be found by looking.
create or replace function lessons.canvas_at(c jsonb, steps int) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_set(c, '{o}', (
    select coalesce(jsonb_agg(case
        when x ->> 'k' = 'table' then jsonb_set(x, '{cells}', (
          select coalesce(jsonb_agg((select coalesce(jsonb_agg(case when coalesce((d ->> 'st')::int, 0) > steps then (d - 'st') || '{"p":[]}' else d end order by m), '[]')
                                       from jsonb_array_elements(r) with ordinality q(d, m)) order by k), '[]')
            from jsonb_array_elements(x -> 'cells') with ordinality z(r, k)))
        when jsonb_typeof(x -> 'p') = 'array' then jsonb_set(x, '{p}', (
          select coalesce(jsonb_agg(case when coalesce((d ->> 'st')::int, 0) > steps then (d - 'bu') || '{"r":[]}' else d end order by m), '[]')
            from jsonb_array_elements(x -> 'p') with ordinality q(d, m)))
        else x end order by n) filter (where coalesce((x ->> 'st')::int, 0) <= steps), '[]')
      from jsonb_array_elements(case when jsonb_typeof(c -> 'o') = 'array' then c -> 'o' else '[]' end) with ordinality o(x, n)))
    || jsonb_build_object('shown', steps);
$$;

create or replace function lessons.block_public(b lessons.session_blocks) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', b.id, 'type', b.type, 'title', b.title, 'instructions', b.instructions,
    -- Modelling steps and hidden parts of a slide arrive as the teacher reveals them.
    'content', (case when jsonb_typeof(b.content -> 'steps') = 'array'
       then jsonb_set(b.content, '{steps}', (select coalesce(jsonb_agg(x order by n) filter (where n <= b.steps), '[]')
              from jsonb_array_elements(b.content -> 'steps') with ordinality o(x, n)))
            || jsonb_build_object('step_count', jsonb_array_length(b.content -> 'steps')) else b.content end)
      || case when b.content ? 'canvas' then jsonb_build_object('canvas', lessons.canvas_at(b.content -> 'canvas', b.steps)) else '{}' end,
    'timer', b.timer, 'locked', b.locked, 'show', coalesce(b.settings ->> 'show', 'all'), 'held', b.held,
    'model', case when b.model_out then b.notes ->> 'model' end);
$$;

create or replace function lessons.closed(s lessons.sessions, b lessons.session_blocks, i lessons.items) returns boolean
language sql stable set search_path = '' as $$
  select case
    when b.opened_at is null or b.held then true
    when b.type = 'workbook' or s.mode = 'set' then b.locked or i.open is false
         or (s.status = 'ended' and coalesce(s.work_until, s.ended_at) <= now())
    when s.status = 'ended' or s.expires_at <= now() then true
    when i.open is not null then not i.open
    else b.locked or b.id is distinct from s.current_block
         -- Two seconds for an answer already on its way.
         or (coalesce((b.settings ->> 'autolock')::boolean, false) and b.timer ->> 'state' = 'running'
             and lessons.timer_left(b.timer) < -2)
  end;
$$;

-- As before, and nothing at all while the tasks are waiting to be launched.
create or replace function lessons.pupil_items(s lessons.sessions, b lessons.session_blocks, uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x.j order by x.o, x.position), '[]') from (
    select i.position,
      case when b.settings ->> 'order' = 'shuffle' and i.role = 'main' then md5(uid::text || i.id::text) else '' end as o,
      jsonb_build_object('id', i.id, 'kind', i.kind, 'marks', i.marks, 'role', i.role, 'parent', i.parent_id, 'round', i.round, 'extra', i.extra,
        'closed', lessons.closed(s, b, i), 'shown', v.shown, 'explained', v.reasons,
        'body', lessons.safe_body(i, coalesce(b.settings ->> 'support' = 'full', false), v.shown, v.reasons),
        'answers', (select coalesce(jsonb_agg(jsonb_build_object('attempt', a.attempt, 'response', a.response, 'status', a.status,
             'comment', a.comment, 'returned', a.returned, 'submitted_at', a.submitted_at)
             || case when v.shown or a.teacher_marks is not null then jsonb_build_object('marks', coalesce(a.teacher_marks, a.auto_marks)) else '{}' end
             order by a.attempt), '[]') from lessons.answers a where a.item_id = i.id and a.user_id = uid)) as j
      from lessons.items i
      left join lateral (select a.status = 'submitted' and not a.returned as done from lessons.answers a
                          where a.item_id = i.id and a.user_id = uid and a.attempt = i.round) m on true
      cross join lateral (select lessons.shown(b, i, m.done, lessons.closed(s, b, i)) as shown,
             i.explained or b.answers_out or coalesce(b.settings ->> 'answers', 'teacher') in ('on_submit', 'at_end') as reasons) v
     where i.block_id = b.id and not b.held) x;
$$;

-- Pictures on a slide, once the part they are in has been revealed.
create or replace function public.lesson_file_visible(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from lessons.participants m join lessons.sessions s on s.id = m.session_id
      join lessons.session_blocks b on b.session_id = s.id and b.opened_at is not null and coalesce(b.settings ->> 'show', 'all') = 'all'
     where m.user_id = auth.uid() and not m.removed
       and (b.content #>> '{slide,path}' = path or b.content ->> 'image' = path or b.content #>> '{canvas,bg,img}' = path or s.design ->> 'logo' = path
            or exists (select 1 from jsonb_array_elements(case when jsonb_typeof(b.content #> '{canvas,o}') = 'array' then b.content #> '{canvas,o}' else '[]' end) o
                        where o ->> 'src' = path and (coalesce((o ->> 'st')::int, 0) <= b.steps or (s.status = 'ended' and s.revisit = 'all')))
            or exists (select 1 from lessons.items i where i.block_id = b.id and not b.held and i.body -> 'assets' @> jsonb_build_array(jsonb_build_object('src', 'lesson:' || path)))
            or exists (select 1 from jsonb_array_elements(case when jsonb_typeof(b.content -> 'links') = 'array' then b.content -> 'links' else '[]' end) f where f ->> 'path' = path)))
    or exists (select 1 from lessons.sessions s where s.teacher_id = auth.uid() and split_part(path, '/', 1) = 'work' and s.id::text = split_part(path, '/', 2))
    -- A colleague looking inside a lesson shared with them, or a copy they made of it.
    or (public.is_teacher() and (lessons.may_open(auth.uid(), path) or exists (
         select 1 from lessons.lessons l join lessons.blocks b on b.lesson_id = l.id
          where lessons.shared_with_me(l.id) and l.archived_at is null and lessons.may_open(l.owner_id, path)
            and position('"' || path || '"' in b.content::text) > 0)));
$$;

-- ----------------------------------------------------------- lessons, again

create or replace function public.lessons(action text, payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  p jsonb := coalesce(payload, '{}');
  uid uuid := lessons.teacher();
  l lessons.lessons;
  out jsonb;
  addr text;
begin
  case action
  when 'list' then
    return (select coalesce(jsonb_agg(lessons.lesson_json(z) || jsonb_build_object(
                'taught', (select max(s.started_at) from lessons.sessions s where s.lesson_id = z.id and s.teacher_id = uid),
                'classes', (select coalesce(jsonb_agg(distinct s.class_id), '[]') from lessons.sessions s where s.lesson_id = z.id and s.teacher_id = uid and s.class_id is not null),
                'starred', coalesce(m.starred, false), 'opened', m.opened_at,
                'shares', case when z.owner_id = uid then (select count(*) from lessons.shares h where h.lesson_id = z.id) else 0 end)
              order by z.updated_at desc), '[]')
              from lessons.lessons z left join lessons.marks m on m.lesson_id = z.id and m.user_id = uid
             where (z.owner_id = uid or (z.owner_id is null and z.status = 'published') or (z.archived_at is null and lessons.shared_with_me(z.id)))
               and (z.archived_at is not null) = coalesce((p ->> 'archived')::boolean, false)
               and (p ->> 'kind' is null or z.kind = p ->> 'kind'));

  -- The first page of each lesson, for the pictures on My lessons.
  when 'covers' then
    return (select coalesce(jsonb_object_agg(z.id, jsonb_build_object('design', z.design, 'block', jsonb_build_object('type', b.type, 'title', b.title, 'content', b.content))), '{}')
              from lessons.lessons z join lateral (select * from lessons.blocks y where y.lesson_id = z.id order by y.position limit 1) b on true
             where z.id::text = any (qbank.texts(p -> 'ids')) and (z.owner_id = uid or (z.owner_id is null and z.status = 'published') or (z.archived_at is null and lessons.shared_with_me(z.id))));

  when 'get' then
    out := lessons.lessons_base(action, p);
    insert into lessons.marks (user_id, lesson_id, opened_at) values (uid, (p ->> 'id')::uuid, now())
      on conflict (user_id, lesson_id) do update set opened_at = now();
    return out;

  when 'save' then
    -- Only slides that changed are sent. The rest are named, and stay as they are.
    if p ? 'list' and p ->> 'id' is not null then
      l := lessons.own((p ->> 'id')::uuid);
      p := jsonb_set(p, '{list}', (select coalesce(jsonb_agg(case when x ? 'same' then
               (select jsonb_build_object('id', b.id, 'type', b.type, 'title', b.title, 'instructions', b.instructions, 'minutes', b.minutes,
                       'content', b.content, 'tasks', b.tasks, 'notes', b.notes, 'settings', b.settings)
                  from lessons.blocks b where b.lesson_id = l.id and b.id::text = x ->> 'same') else x end order by n), '[]')
             from jsonb_array_elements(p -> 'list') with ordinality o(x, n)));
      if exists (select 1 from jsonb_array_elements(p -> 'list') x where jsonb_typeof(x) = 'null') then return jsonb_build_object('resend', true); end if;
    end if;
    out := lessons.lessons_base(action, p);
    if (p ? 'design' or p ? 'folder') and out ? 'id' then
      update lessons.lessons z set design = coalesce(p -> 'design', z.design), folder = lessons.text(coalesce(p ->> 'folder', z.folder), 60)
       where z.id = (out ->> 'id')::uuid returning * into l;
      out := lessons.lesson_json(l);
    end if;
    return out;

  when 'restore' then
    out := lessons.lessons_base(action, p);
    update lessons.lessons z set design = coalesce((select v.snapshot -> 'design' from lessons.versions v where v.lesson_id = z.id and v.version = (p ->> 'version')::int), z.design)
     where z.id = (p ->> 'id')::uuid and z.owner_id = uid;
    return out;

  -- Name, folder and favourite, without opening the lesson.
  when 'tidy' then
    if p ? 'title' or p ? 'folder' then
      l := lessons.own((p ->> 'id')::uuid);
      if p ? 'title' and lessons.text(p ->> 'title', 120) = '' then perform lessons.fail('Give the lesson a title.'); end if;
      update lessons.lessons z set title = lessons.text(coalesce(p ->> 'title', z.title), 120), folder = lessons.text(coalesce(p ->> 'folder', z.folder), 60) where z.id = l.id;
    end if;
    if p ? 'starred' then
      l := lessons.readable((p ->> 'id')::uuid);
      insert into lessons.marks (user_id, lesson_id, starred) values (uid, l.id, (p ->> 'starred')::boolean)
        on conflict (user_id, lesson_id) do update set starred = excluded.starred;
    end if;
    return jsonb_build_object('ok', true);

  when 'shares' then
    l := lessons.own((p ->> 'id')::uuid);
    return (select coalesce(jsonb_agg(s.email order by s.email), '[]') from lessons.shares s where s.lesson_id = l.id);
  when 'share' then
    l := lessons.own((p ->> 'id')::uuid);
    addr := lower(btrim(coalesce(p ->> 'email', '')));
    if coalesce((p ->> 'on')::boolean, true) then
      if addr !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(addr) > 200 then perform lessons.fail('Enter your colleague’s email address.'); end if;
      if addr = lessons.my_email() then perform lessons.fail('That is your own address.'); end if;
      if (select count(*) from lessons.shares s where s.lesson_id = l.id) >= 60 then perform lessons.fail('A lesson can be shared with up to 60 people.'); end if;
      insert into lessons.shares (lesson_id, email) values (l.id, addr) on conflict do nothing;
    else
      delete from lessons.shares s where s.lesson_id = l.id and s.email = addr;
    end if;
    return public.lessons('shares', jsonb_build_object('id', l.id));
  else
    return lessons.lessons_base(action, p);
  end case;
end $$;

-- ------------------------------------------------------ live delivery, again

-- Adds the time since the teacher arrived to the slide they are on.
create or replace function lessons.count_time(s lessons.sessions) returns void
language sql security definer set search_path = '' as $$
  update lessons.session_blocks b set spent = b.spent + least(extract(epoch from now() - coalesce(s.here_since, s.started_at)), 7200) where b.id = s.current_block;
  update lessons.sessions set here_since = now() where id = s.id;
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
  c labs.classes;
  part lessons.participants;
  out jsonb;
begin
  if uid is null then perform lessons.fail('Sign in first.'); end if;
  case action
  when 'start' then
    l := lessons.readable((p ->> 'lesson')::uuid);
    if not exists (select 1 from lessons.blocks z where z.lesson_id = (p ->> 'lesson')::uuid and not coalesce((z.settings ->> 'hidden')::boolean, false)) then
      perform lessons.fail('Add at least one activity that is not hidden first.');
    end if;
    out := lessons.live_base(action, p);
    if out ? 'code' then
      select * into s from lessons.sessions z where z.id = (out ->> 'id')::uuid;
      select * into l from lessons.lessons z where z.id = s.lesson_id;
      delete from lessons.session_blocks z where z.session_id = s.id and coalesce((z.settings ->> 'hidden')::boolean, false);
      update lessons.session_blocks z set held = true
       where z.session_id = s.id and coalesce((z.settings ->> 'hold')::boolean, false) and exists (select 1 from lessons.items i where i.block_id = z.id);
      select * into b from lessons.session_blocks z where z.session_id = s.id order by z.position limit 1;
      update lessons.session_blocks z set opened_at = coalesce(z.opened_at, now()),
        timer = case when z.held then z.timer || '{"state":"idle"}' when z.opened_at is null and coalesce((z.settings ->> 'autostart')::boolean, false)
          then z.timer || jsonb_build_object('state', 'running', 'ends_at', now() + make_interval(secs => lessons.timer_total(z.timer)::float8)) else z.timer end
       where z.id = b.id;
      update lessons.sessions set design = l.design, here_since = now(), current_block = b.id where id = s.id;
    end if;
    return out;

  -- Set a lesson for a class to work through on their own by a date.
  when 'assign' then
    l := lessons.readable((p ->> 'lesson')::uuid);
    c := lessons.own_class((p ->> 'class_id')::uuid);
    if c.id is null then perform lessons.fail('Choose a class.'); end if;
    if coalesce((p ->> 'due')::timestamptz, now()) < now() + interval '1 hour' then perform lessons.fail('Choose a later date.'); end if;
    out := public.lesson_live('start', jsonb_build_object('lesson', l.id, 'guests', false));
    update lessons.sessions set class_id = c.id, mode = 'set', status = 'ended', ended_at = now(), revisit = 'seen', join_locked = true,
      work_until = least((p ->> 'due')::timestamptz, now() + interval '60 days') where id = (out ->> 'id')::uuid returning * into s;
    -- Worked steps can be read; hidden answers on slides stay hidden.
    update lessons.session_blocks set opened_at = now(), held = false, steps = case when content ? 'canvas' then 0 else 40 end where session_id = s.id;
    insert into lessons.participants (session_id, user_id, display_name)
      select s.id, m.user_id, left(homework.name_of(m.user_id), 60) from labs.class_members m where m.class_id = c.id on conflict do nothing;
    return jsonb_build_object('id', s.id);

  when 'go' then
    s := lessons.session((p ->> 'id')::uuid);
    if (p ->> 'block')::uuid is distinct from s.current_block then perform lessons.count_time(s); end if;
    -- On a slide the teacher explains first, then asks. Without one, boards open at once as before.
    update lessons.session_blocks z set type = 'slide' where z.id = (p ->> 'block')::uuid and z.session_id = s.id and z.type = 'whiteboard' and z.content ? 'canvas' returning * into b;
    out := lessons.live_base(action, p);
    update lessons.session_blocks z set type = 'whiteboard' where z.id = b.id;
    -- A clock never runs down while pupils are still waiting for the task.
    update lessons.session_blocks z set timer = z.timer || '{"state":"idle"}' where z.id = (p ->> 'block')::uuid and z.held and z.timer ->> 'state' = 'running';
    return out;

  when 'end' then
    s := lessons.session((p ->> 'id')::uuid);
    if s.status = 'active' then
      perform lessons.count_time(s);
      update lessons.sessions set revisit = coalesce(p ->> 'revisit', revisit) where id = s.id;
    end if;
    return lessons.live_base(action, p);

  when 'settings' then
    s := lessons.session((p ->> 'id')::uuid);
    if p ? 'revisit' then update lessons.sessions set revisit = p ->> 'revisit' where id = s.id; end if;
    return lessons.live_base(action, p);

  when 'block' then
    if p ->> 'op' in ('launch', 'hold') then
      s := lessons.session((p ->> 'id')::uuid);
      if s.status <> 'active' then perform lessons.fail('This session has ended.'); end if;
      select * into b from lessons.session_blocks z where z.session_id = s.id and z.id = coalesce((p ->> 'block')::uuid, s.current_block);
      if b.id is null then perform lessons.fail('Activity not found.'); end if;
      update lessons.session_blocks z set held = p ->> 'op' = 'hold', opened_at = coalesce(z.opened_at, now()),
        timer = case when p ->> 'op' = 'launch' and z.timer ->> 'state' = 'idle' and coalesce((z.settings ->> 'autostart')::boolean, false)
          then z.timer || jsonb_build_object('state', 'running', 'ends_at', now() + make_interval(secs => lessons.timer_total(z.timer)::float8)) else z.timer end
       where z.id = b.id;
      update lessons.sessions set board_open = false where id = s.id;
      perform lessons.settle(s);
      perform lessons.bump(s);
      return jsonb_build_object('ok', true);
    end if;
    return lessons.live_base(action, p);

  when 'ink' then
    s := lessons.session((p ->> 'id')::uuid);
    select * into b from lessons.session_blocks z where z.session_id = s.id and z.id = (p ->> 'block')::uuid;
    if b.id is null then perform lessons.fail('Slide not found.'); end if;
    if p ? 'strokes' then
      insert into lessons.ink (block_id, strokes) values (b.id, p -> 'strokes') on conflict (block_id) do update set strokes = excluded.strokes, updated_at = now();
      perform whiteboard.nudge(s.teacher_topic, 'ink');
      return jsonb_build_object('ok', true);
    end if;
    return (select coalesce((select z.strokes from lessons.ink z where z.block_id = b.id), '[]'));

  -- The slides themselves do not change during a lesson, so the teacher's page
  -- fetches them once and the live call leaves them out.
  when 'slides' then
    s := lessons.session((p ->> 'id')::uuid);
    return jsonb_build_object('design', s.design, 'canvas', (select coalesce(jsonb_object_agg(z.id, z.content -> 'canvas'), '{}') from lessons.session_blocks z
             where z.session_id = s.id and z.content ? 'canvas'));
  when 'live' then
    out := lessons.live_base(action, p);
    if out ? 'blocks' then
      select * into s from lessons.sessions z where z.id = (p ->> 'id')::uuid;
      out := out || jsonb_build_object(
        'session', out -> 'session' || jsonb_build_object('revisit', s.revisit, 'mode', s.mode, 'here_since', coalesce(s.here_since, s.started_at)),
        'blocks', (select coalesce(jsonb_agg(jsonb_set(x, '{content}', (x -> 'content') - 'canvas') || jsonb_build_object('held', z.held, 'spent', z.spent, 'slide', z.content ? 'canvas') order by n), '[]')
           from jsonb_array_elements(out -> 'blocks') with ordinality o(x, n) join lessons.session_blocks z on z.id = (x ->> 'id')::uuid));
    end if;
    return out;

  when 'projector' then
    out := lessons.live_base(action, p);
    s := lessons.session((p ->> 'id')::uuid);
    select * into b from lessons.session_blocks z where z.id = s.current_block;
    -- A poll has no right answer to give away, so its totals can be shown at once.
    if b.type = 'poll' and jsonb_typeof(out -> 'item') = 'object' then
      out := jsonb_set(out, '{item,choices}', (select coalesce(jsonb_object_agg(q.v, q.c), '{}') from (select z.response ->> 'value' v, count(*) c from lessons.answers z
        where z.item_id = (out -> 'item' ->> 'id')::uuid and z.status = 'submitted' and z.response ->> 'value' is not null group by 1) q));
    end if;
    return out || jsonb_build_object('design', s.design, 'step', (select count(*) from lessons.session_blocks z where z.session_id = s.id and z.position <= b.position),
        'ink', (select z.strokes from lessons.ink z where z.block_id = s.current_block and coalesce(b.settings ->> 'show', 'all') <> 'teacher'))
      || case when b.held then '{"items":0}'::jsonb else '{}' end;

  -- -------------------------------------------------------------- pupils
  when 'state' then
    out := lessons.live_base(action, p);
    if out ? 'title' then
      select * into s from lessons.sessions z where z.id = (p ->> 'id')::uuid;
      out := out || jsonb_build_object('design', s.design, 'mode', s.mode, 'revisit', s.revisit);
      if s.mode = 'set' then
        out := out || jsonb_build_object('block', null, 'workbooks', (select coalesce(jsonb_agg(lessons.block_public(z) || jsonb_build_object(
              'can_edit', true, 'answers', coalesce(z.settings ->> 'answers', 'teacher'), 'support', coalesce(z.settings ->> 'support', 'none'),
              'items', lessons.pupil_items(s, z, uid)) order by z.position), '[]')
            from lessons.session_blocks z where z.session_id = s.id and coalesce(z.settings ->> 'show', 'all') = 'all'));
      end if;
    end if;
    return out;

  when 'sessions' then
    return (select coalesce(jsonb_agg(x || jsonb_build_object('mode', z.mode, 'to_mark', (select count(*) from lessons.answers a join lessons.items i on i.id = a.item_id
        where a.session_id = z.id and a.status = 'submitted' and a.auto_marks is null and a.teacher_marks is null and i.marks > 0)) order by n), '[]')
      from jsonb_array_elements(lessons.live_base(action, p)) with ordinality o(x, n) join lessons.sessions z on z.id = (x ->> 'id')::uuid);

  when 'mine' then
    -- Lessons set before this pupil joined the class.
    insert into lessons.participants (session_id, user_id, display_name)
      select z.id, uid, left(homework.name_of(uid), 60) from lessons.sessions z join labs.class_members m on m.class_id = z.class_id and m.user_id = uid
       where z.mode = 'set' and z.work_until > now() on conflict do nothing;
    return lessons.live_base(action, p) || jsonb_build_object('set', (
      select coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'title', z.title, 'class', (select y.name from labs.classes y where y.id = z.class_id), 'due', z.work_until,
          'tasks', (select count(*) from lessons.items i where i.session_id = z.id),
          'done', (select count(*) from lessons.answers a where a.session_id = z.id and a.user_id = uid and a.status = 'submitted')) order by z.work_until), '[]')
        from lessons.participants m join lessons.sessions z on z.id = m.session_id where m.user_id = uid and not m.removed and z.mode = 'set' and z.work_until > now()));

  when 'review' then
    out := lessons.live_base(action, p);
    select * into s from lessons.sessions z where z.id = (p ->> 'id')::uuid;
    if s.revisit = 'off' then
      -- Their own work stays. The teaching slides do not.
      out := jsonb_set(out, '{blocks}', (select coalesce(jsonb_agg(jsonb_set(x, '{content}', (x -> 'content') - 'canvas') order by n) filter (where jsonb_array_length(x -> 'items') > 0), '[]')
               from jsonb_array_elements(out -> 'blocks') with ordinality o(x, n)));
    elsif s.revisit = 'all' and s.status = 'ended' then
      out := jsonb_set(out, '{blocks}', (select coalesce(jsonb_agg(case when z.content ? 'canvas' then jsonb_set(x, '{content,canvas}', lessons.canvas_at(z.content -> 'canvas', 999)) else x end order by n), '[]')
               from jsonb_array_elements(out -> 'blocks') with ordinality o(x, n) join lessons.session_blocks z on z.id = (x ->> 'id')::uuid));
    end if;
    return out || jsonb_build_object('design', s.design, 'revisit', s.revisit);
  else
    return lessons.live_base(action, p);
  end case;
end $$;

revoke all on all functions in schema lessons from public, anon, authenticated;
do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = 'lessons' loop
    execute format('alter table lessons.%I enable row level security', t.tablename);
  end loop;
end $$;
revoke all on all tables in schema lessons from public, anon, authenticated;
revoke all on function public.lessons(text, jsonb), public.lesson_live(text, jsonb) from public, anon;
grant execute on function public.lessons(text, jsonb), public.lesson_live(text, jsonb) to authenticated;
revoke all on function public.lesson_file_visible(text) from public, anon;
grant execute on function public.lesson_file_visible(text) to authenticated;
