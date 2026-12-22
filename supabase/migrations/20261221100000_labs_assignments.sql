-- Labs: shared curriculum objectives, versioned activity registry, classes,
-- mixed-lab assignments and structured submissions.
--
-- PROPOSED, NOT APPLIED. Additive only: one new schema (labs), new topic rows
-- in itcraft_live.topics, no changes to existing tables.
--
-- Security model (same pattern as itcraft_live and whiteboard):
-- * Every table has RLS enabled and no policies, and the schema is not
--   granted to anon/authenticated, so tables cannot be read directly.
-- * All access goes through public.labs(action, payload), a SECURITY
--   DEFINER function that checks the caller on every action.
-- * Teachers (public.is_teacher()) manage only classes they own.
-- * Pupils are signed-in users who joined a class with its code. They see
--   only published assignments of their classes and only their own work.
-- * Marking keys live in labs.activity_keys and are never returned.
-- * LogicCraft submissions are re-marked on the server from the saved
--   circuit graph; the client's score is not trusted for them. Other labs
--   are stored as marked_by = 'client' until a server marker exists.
-- * The feedback policy of each item is applied on the server when results
--   are returned to pupils ('none' hides results until released).

create schema if not exists labs;
revoke all on schema labs from public, anon, authenticated;

-- Curriculum topics the labs need that the question bank seed does not have.
insert into itcraft_live.topics (id, qualification_id, parent_id, code, title, sort) values
  ('j836-r050', 'ocr-j836', null, 'R050', 'IT in the digital world', 100),
  ('j836-r050-ta5', 'ocr-j836', 'j836-r050', 'TA5', 'Cyber-security and legislation', 105),
  ('j836-r050-ta6', 'ocr-j836', 'j836-r050', 'TA6', 'The internet of everything', 106),
  ('ks3-comp', 'ks3', null, 'KS3', 'Computing', 200),
  ('ks3-logic', 'ks3', 'ks3-comp', 'KS3.L', 'Simple Boolean logic', 201),
  ('ks3-prog', 'ks3', 'ks3-comp', 'KS3.P', 'Programming with a textual language', 202)
on conflict (id) do nothing;

create table labs.objectives (
  id text primary key,
  topic_id text not null references itcraft_live.topics (id),
  text text not null,
  level text not null check (level in ('core', 'enrichment')),
  sort int not null default 0
);

create table labs.activities (
  id text not null,
  version int not null check (version > 0),
  lab text not null check (lab in ('logiccraft', 'codecraft', 'embedded', 'iot', 'networkcraft', 'cybercraft', 'designcraft', 'sqlcraft', 'formcraft')),
  title text not null,
  objectives text[] not null default '{}',
  -- Pupil-facing definition: summary, requirements, criteria labels and marks.
  definition jsonb not null,
  created_at timestamptz not null default now(),
  primary key (id, version)
);

create table labs.activity_keys (
  activity_id text not null,
  version int not null,
  key jsonb not null,
  primary key (activity_id, version),
  foreign key (activity_id, version) references labs.activities (id, version) on delete cascade
);

create table labs.classes (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  qualification_id text not null references itcraft_live.qualifications (id),
  join_code text not null unique,
  created_at timestamptz not null default now()
);
create index on labs.classes (teacher_id);

create table labs.class_members (
  class_id uuid not null references labs.classes (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  joined_at timestamptz not null default now(),
  primary key (class_id, user_id)
);
create index on labs.class_members (user_id);

create table labs.assignments (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references labs.classes (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  kind text not null check (kind in ('classwork', 'homework', 'assessment')),
  instructions text not null default '' check (char_length(instructions) <= 2000),
  due date,
  gamified boolean not null default false,
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on labs.assignments (class_id);

create table labs.assignment_items (
  assignment_id uuid not null references labs.assignments (id) on delete cascade,
  position int not null check (position >= 0),
  activity_id text not null,
  activity_version int not null,
  mode text not null check (mode in ('demonstration', 'guided', 'independent', 'exam')),
  feedback text not null check (feedback in ('full', 'criteria', 'score', 'none')),
  stage text check (stage in ('do-now', 'i-do', 'we-do', 'you-do', 'exit', 'homework')),
  primary key (assignment_id, position),
  foreign key (activity_id, activity_version) references labs.activities (id, version)
);

create table labs.submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null,
  position int not null,
  pupil_id uuid not null references auth.users (id) on delete cascade,
  activity_id text not null,
  activity_version int not null,
  -- The structured artefact: circuit graph, source code, configuration.
  artefact jsonb not null check (octet_length(artefact::text) <= 200000),
  result jsonb not null,
  score int not null,
  max int not null,
  marked_by text not null check (marked_by in ('client', 'server', 'teacher')),
  attempt int not null,
  submitted_at timestamptz not null default now(),
  foreign key (assignment_id, position) references labs.assignment_items (assignment_id, position) on delete cascade
);
create index on labs.submissions (assignment_id, pupil_id);

alter table labs.objectives enable row level security;
alter table labs.activities enable row level security;
alter table labs.activity_keys enable row level security;
alter table labs.classes enable row level security;
alter table labs.class_members enable row level security;
alter table labs.assignments enable row level security;
alter table labs.assignment_items enable row level security;
alter table labs.submissions enable row level security;

-- ------------------------------------------------------------------ helpers

create or replace function labs.fail(message text) returns void
language plpgsql set search_path = '' as $$
begin
  raise exception '%', message using errcode = 'P0001';
end $$;

create or replace function labs.require_teacher() returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_teacher() then
    perform labs.fail('Teacher access is required.');
  end if;
  return auth.uid();
end $$;

create or replace function labs.clean(value text, max_len int) returns text
language sql immutable set search_path = '' as $$
  select left(regexp_replace(btrim(coalesce(value, '')), '[[:cntrl:]]', '', 'g'), max_len)
$$;

create or replace function labs.random_code() returns text
language plpgsql set search_path = '' as $$
declare
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  c text;
begin
  loop
    c := '';
    for i in 1..6 loop
      c := c || substr(alphabet, 1 + floor(random() * 32)::int, 1);
    end loop;
    exit when not exists (select 1 from labs.classes where join_code = c);
  end loop;
  return c;
end $$;

-- Evaluates a LogicCraft circuit graph for one set of input values and
-- returns the value arriving at the first output node of the given type.
create or replace function labs.logic_output(graph jsonb, env jsonb, output_type text) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  drivers jsonb;
  ports jsonb := '{}'::jsonb;
  n jsonb;
  t text;
  a boolean;
  b boolean;
  o boolean;
  v text;
  changed boolean;
  target text;
begin
  select coalesce(jsonb_object_agg((w->'to'->>'node') || '.' || (w->'to'->>'port'), (w->'from'->>'node') || '.out'), '{}'::jsonb)
    into drivers from jsonb_array_elements(coalesce(graph->'wires', '[]'::jsonb)) w;
  for i in 1..64 loop
    changed := false;
    for n in select x from jsonb_array_elements(coalesce(graph->'nodes', '[]'::jsonb)) x loop
      t := n->>'type';
      a := coalesce((ports->>(drivers->>((n->>'id') || '.a')))::boolean, false);
      b := coalesce((ports->>(drivers->>((n->>'id') || '.b')))::boolean, false);
      -- Output devices (shared catalogue, src/labs/core/devices.ts) only receive.
      if t in ('lamp', 'led', 'streetlight', 'buzzer', 'siren', 'fan', 'motor', 'door', 'autodoor', 'vent', 'smartwindow', 'pump', 'sprinkler', 'heater', 'traffic', 'crossing', 'garage', 'conveyor', 'display', 'lock', 'tv', 'camera', 'dispenser', 'ride', 'warning') then
        continue;
      elsif t = 'and' then o := a and b;
      elsif t = 'or' then o := a or b;
      elsif t = 'not' then o := not a;
      elsif t = 'xor' then o := a <> b;
      elsif t = 'nand' then o := not (a and b);
      elsif t = 'nor' then o := not (a or b);
      elsif t = 'xnor' then o := a = b;
      else
        v := coalesce(n->'props'->>'var', case t
          when 'switch' then n->>'id' when 'ldr' then 'dark' when 'pir' then 'motion'
          when 'proximity' then 'near' when 'thermo' then 'hot' when 'window' then 'open'
          when 'rain' then 'rain' when 'armed' then 'armed' else n->>'id' end);
        o := coalesce((env->>v)::boolean, coalesce((n->'props'->>'on')::boolean, false));
      end if;
      if (ports->>((n->>'id') || '.out')) is distinct from o::text then
        ports := ports || jsonb_build_object((n->>'id') || '.out', o);
        changed := true;
      end if;
    end loop;
    exit when not changed;
  end loop;
  select x->>'id' into target from jsonb_array_elements(coalesce(graph->'nodes', '[]'::jsonb)) x where x->>'type' = output_type limit 1;
  if target is null then return false; end if;
  return coalesce((ports->>(drivers->>(target || '.in')))::boolean, false);
end $$;

-- Server-side marking of a LogicCraft artefact against its private key.
-- Mirrors the four client criteria: connected, on, off, tested.
create or replace function labs.mark_logic(artefact jsonb, k jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  vars text[] := array(select jsonb_array_elements_text(k->'variables'));
  nvars int := array_length(vars, 1);
  rows int := 1 << nvars;
  env jsonb;
  outs boolean[] := '{}';
  want boolean;
  on_ok boolean := true;
  off_ok boolean := true;
  connected boolean := true;
  tested boolean := true;
  combo text;
  flipped int;
begin
  for r in 0..rows - 1 loop
    env := '{}'::jsonb;
    combo := '';
    for j in 1..nvars loop
      env := env || jsonb_build_object(vars[j], (r & (1 << (nvars - j))) <> 0);
      combo := combo || case when (r & (1 << (nvars - j))) <> 0 then '1' else '0' end;
    end loop;
    outs := outs || labs.logic_output(artefact->'circuit', env, k->>'output');
    want := (k->'expected'->>r)::boolean;
    if want and not outs[r + 1] then on_ok := false; end if;
    if not want and outs[r + 1] then off_ok := false; end if;
    if not coalesce(artefact->'tested' ? combo, false) then tested := false; end if;
  end loop;
  -- Every variable must change the output for at least one pair of rows.
  for j in 1..nvars loop
    flipped := 0;
    for r in 0..rows - 1 loop
      if outs[r + 1] <> outs[(r # (1 << (nvars - j))) + 1] then flipped := flipped + 1; end if;
    end loop;
    if flipped = 0 then connected := false; end if;
  end loop;
  return jsonb_build_object('connected', connected, 'on', on_ok, 'off', off_ok, 'tested', tested,
    'score', connected::int + on_ok::int + off_ok::int + tested::int, 'max', 4);
end $$;

-- Applies an item's feedback policy to a stored result for a pupil.
create or replace function labs.pupil_result(result jsonb, policy text) returns jsonb
language sql immutable set search_path = '' as $$
  select case policy
    when 'none' then null
    when 'score' then jsonb_build_object('score', result->'score', 'max', result->'max', 'criteria', '[]'::jsonb, 'method', result->'method')
    when 'criteria' then result || jsonb_build_object('criteria',
      coalesce((select jsonb_agg(c - 'hint') from jsonb_array_elements(result->'criteria') c), '[]'::jsonb))
    else result end
$$;

create or replace function labs.assignment_json(a labs.assignments) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', a.id, 'classId', a.class_id, 'title', a.title, 'kind', a.kind,
    'instructions', a.instructions, 'due', a.due, 'gamified', a.gamified, 'status', a.status, 'createdAt', a.created_at,
    'items', coalesce((select jsonb_agg(jsonb_build_object('activityId', i.activity_id, 'version', i.activity_version,
        'mode', i.mode, 'feedback', i.feedback, 'stage', i.stage) order by i.position)
      from labs.assignment_items i where i.assignment_id = a.id), '[]'::jsonb))
$$;

create or replace function labs.class_json(c labs.classes, with_pupils boolean) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'name', c.name, 'qualification', c.qualification_id,
    'joinCode', case when with_pupils then c.join_code end, 'createdAt', c.created_at,
    'pupils', case when with_pupils then coalesce((select jsonb_agg(jsonb_build_object('id', m.user_id, 'name', m.display_name)
        order by m.display_name) from labs.class_members m where m.class_id = c.id), '[]'::jsonb) else '[]'::jsonb end)
$$;

-- ------------------------------------------------------------------- RPC

create or replace function public.labs(action text, payload jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  p jsonb := coalesce(payload, '{}'::jsonb);
  c labs.classes;
  a labs.assignments;
  it labs.assignment_items;
  k jsonb;
  srv jsonb;
  res jsonb;
  n int;
  item jsonb;
  pos int;
  sid uuid;
begin
  if uid is null then perform labs.fail('Sign in first.'); end if;

  case action
  when 'classes' then
    if public.is_teacher() then
      return coalesce((select jsonb_agg(labs.class_json(x, true) order by x.created_at) from labs.classes x where x.teacher_id = uid), '[]'::jsonb);
    end if;
    return coalesce((select jsonb_agg(labs.class_json(x, false)) from labs.classes x
      join labs.class_members m on m.class_id = x.id and m.user_id = uid), '[]'::jsonb);

  when 'create_class' then
    perform labs.require_teacher();
    if not exists (select 1 from itcraft_live.qualifications q where q.id = p->>'qualification') then
      perform labs.fail('Choose a specification.');
    end if;
    if (select count(*) from labs.classes x where x.teacher_id = uid) >= 60 then
      perform labs.fail('Class limit reached.');
    end if;
    insert into labs.classes (teacher_id, name, qualification_id, join_code)
      values (uid, coalesce(nullif(labs.clean(p->>'name', 80), ''), 'New class'), p->>'qualification', labs.random_code())
      returning * into c;
    return labs.class_json(c, true);

  when 'join_class' then
    select * into c from labs.classes x where x.join_code = upper(labs.clean(p->>'code', 6));
    if c.id is null then perform labs.fail('Class code not recognised.'); end if;
    insert into labs.class_members (class_id, user_id, display_name)
      values (c.id, uid, coalesce(nullif(labs.clean(p->>'name', 40), ''), 'Pupil'))
      on conflict (class_id, user_id) do update set display_name = excluded.display_name;
    return labs.class_json(c, false);

  when 'save_assignment' then
    perform labs.require_teacher();
    select * into c from labs.classes x where x.id = (p->>'classId')::uuid and x.teacher_id = uid;
    if c.id is null then perform labs.fail('Class not found.'); end if;
    if jsonb_typeof(p->'items') <> 'array' or jsonb_array_length(p->'items') not between 1 and 30 then
      perform labs.fail('An assignment needs between 1 and 30 activities.');
    end if;
    if p ? 'id' and p->>'id' is not null then
      select * into a from labs.assignments x where x.id = (p->>'id')::uuid and x.class_id in (select id from labs.classes where teacher_id = uid);
      if a.id is null then perform labs.fail('Assignment not found.'); end if;
      if exists (select 1 from labs.submissions s where s.assignment_id = a.id) and
         (select jsonb_agg(jsonb_build_array(i.activity_id, i.activity_version) order by i.position) from labs.assignment_items i where i.assignment_id = a.id)
         is distinct from (select jsonb_agg(jsonb_build_array(x->>'activityId', (x->>'version')::int)) from jsonb_array_elements(p->'items') x) then
        perform labs.fail('Pupils have already submitted work, so the activities cannot be changed.');
      end if;
      update labs.assignments set class_id = c.id, title = labs.clean(p->>'title', 120), kind = p->>'kind',
        instructions = labs.clean(p->>'instructions', 2000), due = nullif(p->>'due', '')::date,
        gamified = coalesce((p->>'gamified')::boolean, false), status = p->>'status', updated_at = now()
        where id = a.id returning * into a;
    else
      insert into labs.assignments (class_id, title, kind, instructions, due, gamified, status)
        values (c.id, labs.clean(p->>'title', 120), p->>'kind', labs.clean(p->>'instructions', 2000),
          nullif(p->>'due', '')::date, coalesce((p->>'gamified')::boolean, false), p->>'status')
        returning * into a;
    end if;
    if not exists (select 1 from labs.submissions s where s.assignment_id = a.id) then
      delete from labs.assignment_items where assignment_id = a.id;
      pos := 0;
      for item in select x from jsonb_array_elements(p->'items') x loop
        insert into labs.assignment_items (assignment_id, position, activity_id, activity_version, mode, feedback, stage)
          values (a.id, pos, item->>'activityId', (item->>'version')::int, item->>'mode', item->>'feedback', nullif(item->>'stage', ''));
        pos := pos + 1;
      end loop;
    end if;
    return labs.assignment_json(a);

  when 'assignments' then
    return coalesce((select jsonb_agg(labs.assignment_json(x) order by x.created_at desc) from labs.assignments x
      join labs.classes cl on cl.id = x.class_id
      where (p->>'class_id' is null or x.class_id = (p->>'class_id')::uuid)
        and (cl.teacher_id = uid or (x.status = 'published' and exists
          (select 1 from labs.class_members m where m.class_id = cl.id and m.user_id = uid)))), '[]'::jsonb);

  when 'assignment' then
    select x.* into a from labs.assignments x join labs.classes cl on cl.id = x.class_id
      where x.id = (p->>'id')::uuid and (cl.teacher_id = uid or (x.status = 'published' and exists
        (select 1 from labs.class_members m where m.class_id = cl.id and m.user_id = uid)));
    if a.id is null then return null; end if;
    return labs.assignment_json(a);

  when 'submit' then
    select x.* into a from labs.assignments x
      where x.id = (p->>'assignmentId')::uuid and x.status = 'published'
        and exists (select 1 from labs.class_members m where m.class_id = x.class_id and m.user_id = uid);
    if a.id is null then perform labs.fail('Assignment not found.'); end if;
    select * into it from labs.assignment_items i
      where i.assignment_id = a.id and i.activity_id = p->>'activityId' and i.activity_version = (p->>'version')::int
      order by i.position limit 1;
    if it.assignment_id is null then perform labs.fail('That activity is not part of this assignment.'); end if;
    if octet_length((p->'artefact')::text) > 200000 then perform labs.fail('Saved work is too large.'); end if;
    select count(*) into n from labs.submissions s where s.assignment_id = a.id and s.pupil_id = uid and s.position = it.position;
    if n >= 50 then perform labs.fail('Attempt limit reached for this activity.'); end if;
    res := coalesce(p->'result', '{}'::jsonb);
    select key into k from labs.activity_keys ak where ak.activity_id = it.activity_id and ak.version = it.activity_version;
    if k is not null and k->>'kind' = 'logic' then
      srv := labs.mark_logic(p->'artefact', k);
      -- Criteria come from the stored definition; the client's text is kept
      -- only where it agrees with the server's verdict.
      res := jsonb_build_object('score', srv->'score', 'max', srv->'max', 'method', 'deterministic',
        'criteria', coalesce((select jsonb_agg(dc || jsonb_build_object(
            'met', (srv->>(dc->>'id'))::boolean,
            'awarded', case when (srv->>(dc->>'id'))::boolean then (dc->>'marks')::int else 0 end,
            'feedback', coalesce((select cc->>'feedback' from jsonb_array_elements(coalesce(res->'criteria', '[]'::jsonb)) cc
                where cc->>'id' = dc->>'id' and (cc->>'met')::boolean = (srv->>(dc->>'id'))::boolean limit 1),
              case when (srv->>(dc->>'id'))::boolean then 'Met.' else 'Not met yet.' end),
            'hint', (select cc->>'hint' from jsonb_array_elements(coalesce(res->'criteria', '[]'::jsonb)) cc
                where cc->>'id' = dc->>'id' and not (srv->>(dc->>'id'))::boolean limit 1),
            'misconception', (select cc->>'misconception' from jsonb_array_elements(coalesce(res->'criteria', '[]'::jsonb)) cc
                where cc->>'id' = dc->>'id' and not (srv->>(dc->>'id'))::boolean limit 1)))
          from labs.activities ad, jsonb_array_elements(ad.definition->'criteria') dc
          where ad.id = it.activity_id and ad.version = it.activity_version), '[]'::jsonb));
    end if;
    insert into labs.submissions (assignment_id, position, pupil_id, activity_id, activity_version, artefact, result, score, max, marked_by, attempt)
      values (a.id, it.position, uid, it.activity_id, it.activity_version, p->'artefact', res,
        greatest(0, coalesce((res->>'score')::int, 0)), greatest(0, coalesce((res->>'max')::int, 0)),
        case when srv is null then 'client' else 'server' end, n + 1)
      returning id into sid;
    return jsonb_build_object('id', sid, 'assignmentId', a.id, 'activityId', it.activity_id, 'version', it.activity_version,
      'pupilId', uid, 'attempt', n + 1, 'submittedAt', now(), 'artefact', p->'artefact',
      'result', labs.pupil_result(res, it.feedback));

  when 'submissions' then
    select x.* into a from labs.assignments x where x.id = (p->>'assignment_id')::uuid;
    if a.id is null then return '[]'::jsonb; end if;
    if exists (select 1 from labs.classes cl where cl.id = a.class_id and cl.teacher_id = uid) then
      return coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'assignmentId', s.assignment_id, 'activityId', s.activity_id,
          'version', s.activity_version, 'pupilId', s.pupil_id, 'artefact', s.artefact, 'result', s.result,
          'markedBy', s.marked_by, 'attempt', s.attempt, 'submittedAt', s.submitted_at) order by s.submitted_at)
        from labs.submissions s where s.assignment_id = a.id), '[]'::jsonb);
    end if;
    return coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'assignmentId', s.assignment_id, 'activityId', s.activity_id,
        'version', s.activity_version, 'pupilId', s.pupil_id, 'artefact', s.artefact,
        'result', labs.pupil_result(s.result, i.feedback), 'attempt', s.attempt, 'submittedAt', s.submitted_at) order by s.submitted_at)
      from labs.submissions s join labs.assignment_items i on i.assignment_id = s.assignment_id and i.position = s.position
      where s.assignment_id = a.id and s.pupil_id = uid), '[]'::jsonb);

  else
    perform labs.fail('Unknown action.');
  end case;
  return null;
end $$;

revoke execute on function public.labs(text, jsonb) from public, anon;
grant execute on function public.labs(text, jsonb) to authenticated;
revoke execute on all functions in schema labs from public, anon, authenticated;

-- ------------------------------------------------------------------- seed
insert into labs.objectives (id, topic_id, text, level, sort) values
  ('j277-1.1.emb-purpose', 'j277-1.1', 'Describe the purpose and characteristics of embedded systems.', 'core', 0),
  ('j277-1.1.emb-ipo', 'j277-1.1', 'Identify the inputs, processes and outputs of an embedded system.', 'core', 1),
  ('j277-2.4.gates', 'j277-2.4', 'Use AND, OR and NOT gates and their truth tables.', 'core', 2),
  ('j277-2.4.combine', 'j277-2.4', 'Combine gates into circuits with two levels of logic to solve problems.', 'core', 3),
  ('j277-2.4.truth', 'j277-2.4', 'Complete truth tables for logic circuits with up to three inputs.', 'core', 4),
  ('j277-2.2.sequence', 'j277-2.2', 'Use sequence, selection and iteration in a program.', 'core', 5),
  ('j277-2.2.io', 'j277-2.2', 'Use inputs and outputs to control a system.', 'core', 6),
  ('j277-2.1.search', 'j277-2.1', 'Write a linear search.', 'core', 7),
  ('j277-2.2.data', 'j277-2.2', 'Use variables, data types and casting.', 'core', 8),
  ('j277-2.2.strings', 'j277-2.2', 'Manipulate strings, including length, characters and case.', 'core', 9),
  ('j277-2.2.arrays', 'j277-2.2', 'Use one-dimensional arrays (lists) to store and process data.', 'core', 10),
  ('j277-2.2.subprograms', 'j277-2.2', 'Write and call functions that take parameters and return values.', 'core', 11),
  ('j277-2.3.test', 'j277-2.3', 'Test a program against requirements using suitable test data.', 'core', 12),
  ('j277-2.3.validation', 'j277-2.3', 'Use input validation to make a program robust.', 'core', 13),
  ('j836-ta6.ioe-pillars', 'j836-r050-ta6', 'Explain the four pillars of the IoE: people, processes, data and things.', 'core', 14),
  ('j836-ta6.automation', 'j836-r050-ta6', 'Explain how sensors, rules and actuators automate an IoT system.', 'core', 15),
  ('j836-ta6.uses', 'j836-r050-ta6', 'Describe uses of IoT in agriculture and the environment.', 'core', 16),
  ('j836-ta5.risk', 'j836-r050-ta5', 'Explain security risks of connected devices and how to reduce them.', 'core', 17),
  ('ks3.logic.basic', 'ks3-logic', 'Understand simple Boolean logic (AND, OR and NOT).', 'core', 18),
  ('ks3.prog.text', 'ks3-prog', 'Write programs in a textual language that use selection and repetition.', 'core', 19)
on conflict (id) do nothing;

insert into labs.activities (id, version, lab, title, objectives, definition) values
  ('logic.streetlight', 1, 'logiccraft', 'Smart streetlight', array['j277-2.4.gates', 'j277-2.4.combine', 'j277-2.4.truth']::text[], '{"summary":"Light the street only when it is dark and something moves.","requirements":["The streetlight must switch on only when it is dark AND movement is detected.","In daylight the light stays off, even when something moves.","Test every combination of the two sensors."],"criteria":[{"id":"connected","label":"Every required sensor or switch is used","marks":1,"objective":"j277-2.4.gates"},{"id":"on","label":"The streetlight is on when it should be","marks":1,"objective":"j277-2.4.combine"},{"id":"off","label":"The streetlight stays off in every other case","marks":1,"objective":"j277-2.4.combine"},{"id":"tested","label":"Every input combination was tested","marks":1,"objective":"j277-2.4.truth"}],"allowed":["Darkness sensor","Motion sensor","AND gate","OR gate","NOT gate","Streetlight"],"route":"/systemscraft/logic/streetlight","defaultMode":"guided","defaultFeedback":"full","estimatedMinutes":10}'::jsonb),
  ('logic.alarm', 1, 'logiccraft', 'Home security alarm', array['j277-2.4.gates', 'j277-2.4.combine', 'j277-2.4.truth']::text[], '{"summary":"Sound the alarm when it is set and a window opens or someone moves.","requirements":["The alarm sounds only when the alarm is set.","When set, it sounds if a window is opened OR movement is detected.","Test all eight combinations."],"criteria":[{"id":"connected","label":"Every required sensor or switch is used","marks":1,"objective":"j277-2.4.gates"},{"id":"on","label":"The alarm is sounding when it should be","marks":1,"objective":"j277-2.4.combine"},{"id":"off","label":"The alarm stays silent in every other case","marks":1,"objective":"j277-2.4.combine"},{"id":"tested","label":"Every input combination was tested","marks":1,"objective":"j277-2.4.truth"}],"allowed":["Alarm set switch","Window sensor","Motion sensor","AND gate","OR gate","NOT gate","Alarm"],"route":"/systemscraft/logic/alarm","defaultMode":"guided","defaultFeedback":"full","estimatedMinutes":10}'::jsonb),
  ('logic.door', 1, 'logiccraft', 'Automatic shop door', array['j277-2.4.gates', 'j277-2.4.combine', 'j277-2.4.truth']::text[], '{"summary":"Open the door when a customer is near, unless the shop is locked.","requirements":["The door opens when the proximity sensor detects a person.","When the night lock switch is on, the door never opens.","Test all four combinations."],"criteria":[{"id":"connected","label":"Every required sensor or switch is used","marks":1,"objective":"j277-2.4.gates"},{"id":"on","label":"The door is open when it should be","marks":1,"objective":"j277-2.4.combine"},{"id":"off","label":"The door stays closed in every other case","marks":1,"objective":"j277-2.4.combine"},{"id":"tested","label":"Every input combination was tested","marks":1,"objective":"j277-2.4.truth"}],"allowed":["Proximity sensor","Night lock switch","AND gate","OR gate","NOT gate","Door motor"],"route":"/systemscraft/logic/door","defaultMode":"guided","defaultFeedback":"full","estimatedMinutes":10}'::jsonb),
  ('logic.machine', 1, 'logiccraft', 'Two-key safety press', array['j277-2.4.gates', 'j277-2.4.combine', 'j277-2.4.truth']::text[], '{"summary":"A workshop press may only run when two authorised keys are turned.","requirements":["The motor runs only when key A AND key B are both turned.","One key on its own must never start the motor.","Test all four combinations."],"criteria":[{"id":"connected","label":"Every required sensor or switch is used","marks":1,"objective":"j277-2.4.gates"},{"id":"on","label":"The motor is running when it should be","marks":1,"objective":"j277-2.4.combine"},{"id":"off","label":"The motor stays stopped in every other case","marks":1,"objective":"j277-2.4.combine"},{"id":"tested","label":"Every input combination was tested","marks":1,"objective":"j277-2.4.truth"}],"allowed":["Key switch A","Key switch B","AND gate","OR gate","NOT gate","Motor"],"route":"/systemscraft/logic/machine","defaultMode":"guided","defaultFeedback":"full","estimatedMinutes":10}'::jsonb),
  ('logic.greenhouse', 1, 'logiccraft', 'Greenhouse roof vent', array['j277-2.4.gates', 'j277-2.4.combine', 'j277-2.4.truth']::text[], '{"summary":"Open the vent when it is too hot, but keep it shut in the rain.","requirements":["The vent opens when the temperature sensor reports it is too hot.","If it is raining, the vent stays closed.","Test all four combinations."],"criteria":[{"id":"connected","label":"Every required sensor or switch is used","marks":1,"objective":"j277-2.4.gates"},{"id":"on","label":"The vent is open when it should be","marks":1,"objective":"j277-2.4.combine"},{"id":"off","label":"The vent stays closed in every other case","marks":1,"objective":"j277-2.4.combine"},{"id":"tested","label":"Every input combination was tested","marks":1,"objective":"j277-2.4.truth"}],"allowed":["Temperature sensor","Rain sensor","AND gate","OR gate","NOT gate","Vent motor"],"route":"/systemscraft/logic/greenhouse","defaultMode":"guided","defaultFeedback":"full","estimatedMinutes":10}'::jsonb),
  ('code.traffic-sequence', 1, 'codecraft', 'Control the traffic', array['j277-2.2.sequence', 'j277-2.3.test', 'ks3.prog.text']::text[], '{"summary":"Program a UK traffic light sequence and make it repeat.","requirements":["Show red, then red and amber, then green, then amber, then red again.","Red and green last at least 5 seconds. Red and amber lasts 2 seconds and amber lasts 3 seconds.","Repeat the whole sequence at least 3 times, using a loop."],"criteria":[{"id":"order","label":"The colours follow the UK order: red, red and amber, green, amber, red","marks":2,"objective":"j277-2.2.sequence"},{"id":"timing","label":"Red and green last at least 5 s, red and amber 1 to 3 s, amber 2 to 4 s","marks":1,"objective":"j277-2.2.sequence"},{"id":"repeat","label":"The full cycle repeats at least 3 times","marks":1,"objective":"j277-2.2.sequence"},{"id":"loop","label":"The program uses a loop instead of copying code","marks":1,"objective":"j277-2.2.sequence"},{"id":"safe","label":"Green is never shown together with red or amber","marks":1,"objective":"j277-2.3.test"}],"allowed":["lights.show(pattern)","red.on() / red.off()","wait(seconds)","for / while loops"],"route":"/codecraft/traffic/sequence","defaultMode":"guided","defaultFeedback":"full","estimatedMinutes":20}'::jsonb),
  ('code.traffic-sensor', 1, 'codecraft', 'Sensor-controlled junction', array['j277-2.2.io', 'j277-2.2.sequence', 'j277-2.3.test']::text[], '{"summary":"Keep the side-road light red until a car is detected, then let it through.","requirements":["Keep the light red while no car is waiting.","When car_waiting() is True, show red and amber, green for at least 5 seconds, amber, then red.","Check the sensor with an if statement inside a loop."],"criteria":[{"id":"quiet","label":"With no cars, the lights stay red","marks":1,"objective":"j277-2.2.io"},{"id":"busy","label":"When a car waits, the lights turn green within 3 seconds","marks":2,"objective":"j277-2.2.io"},{"id":"order","label":"Each change follows the UK order","marks":1,"objective":"j277-2.2.sequence"},{"id":"select","label":"The program uses selection (if) on the sensor","marks":1,"objective":"j277-2.2.sequence"},{"id":"tested","label":"Both test scenarios ran without errors","marks":1,"objective":"j277-2.3.test"}],"allowed":["lights.show(pattern)","wait(seconds)","car_waiting()","if / while"],"route":"/codecraft/traffic/sensor","defaultMode":"independent","defaultFeedback":"criteria","estimatedMinutes":25}'::jsonb),
  ('embedded.thermostat', 1, 'embedded', 'Keep it cosy: smart thermostat', array['j277-1.1.emb-ipo', 'j277-1.1.emb-purpose']::text[], '{"summary":"Identify the parts of a thermostat, then configure it to keep a home warm without wasting energy.","requirements":["Sort each part of the thermostat into input, process or output.","Keep the living room between 19 °C and 22 °C from 07:30 to 22:00 on a cold day.","Let the house cool to 18 °C or below overnight (23:00 to 06:00).","Avoid switching the boiler on and off rapidly: no more than 4 switch-ons in any hour."],"criteria":[{"id":"ipo","label":"Inputs, processes and outputs are identified correctly","marks":2,"objective":"j277-1.1.emb-ipo"},{"id":"comfort","label":"From 07:30 to 22:00 the room stays between 19 °C and 22 °C","marks":1,"objective":"j277-1.1.emb-ipo"},{"id":"night","label":"Between 23:00 and 06:00 the room is kept at 18 °C or below to save energy","marks":1,"objective":"j277-1.1.emb-ipo"},{"id":"wear","label":"The heating never switches on more than 4 times in an hour","marks":1,"objective":"j277-1.1.emb-ipo"},{"id":"purpose","label":"Explain why the thermostat is an embedded system","marks":1,"objective":"j277-1.1.emb-purpose"}],"allowed":["Day target","Night target","Switching margin","Day and night start times"],"route":"/systemscraft/embedded/thermostat","defaultMode":"guided","defaultFeedback":"full","estimatedMinutes":15}'::jsonb),
  ('iot.greenhouse', 2, 'iot', 'Automate the greenhouse', array['j836-ta6.automation', 'j836-ta6.uses', 'j836-ta6.ioe-pillars', 'j836-ta5.risk']::text[], '{"summary":"Place sensors and actuators in a greenhouse that ventilates and waters itself, then send its data safely to the cloud.","requirements":["Drag the sensors and actuators you need from the tray into the greenhouse and connect each one to the hub.","Write automation rules so the greenhouse stays below 30 °C on a sunny day.","Keep the soil between 30 % and 80 % without running the pump for 4 hours or more.","Send the readings to a cloud dashboard through a gateway, and secure the gateway.","Match each example to a pillar of the Internet of Everything."],"criteria":[{"id":"built","label":"A temperature sensor inside, a soil moisture sensor in a bed, the roof vent motor and the water pump are placed and connected","marks":1,"objective":"j836-ta6.automation"},{"id":"cool","label":"The greenhouse is above 30 °C for no more than 20 minutes","marks":1,"objective":"j836-ta6.automation"},{"id":"water","label":"Soil moisture stays between 30 % and 80 % all day","marks":1,"objective":"j836-ta6.uses"},{"id":"efficient","label":"The pump runs for less than 4 hours in total","marks":1,"objective":"j836-ta6.uses"},{"id":"cloud","label":"Readings reach the cloud dashboard through the gateway","marks":1,"objective":"j836-ta6.automation"},{"id":"secure","label":"The default password is replaced and Wi-Fi encryption is on","marks":1,"objective":"j836-ta5.risk"},{"id":"ioe","label":"Each example is matched to a pillar of the Internet of Everything","marks":1,"objective":"j836-ta6.ioe-pillars"}],"allowed":["Temperature sensor","Soil moisture sensor","Light sensor","Humidity sensor","Roof vent motor","Water pump","Fan","Grow light","Wi-Fi gateway","Cloud dashboard"],"route":"/emerging/iot/greenhouse","defaultMode":"guided","defaultFeedback":"full","estimatedMinutes":25}'::jsonb),
  ('iot.smarthome', 2, 'iot', 'Automate the smart home', array['j836-ta6.automation', 'j836-ta6.uses', 'j836-ta6.ioe-pillars', 'j836-ta5.risk']::text[], '{"summary":"Place smart devices around a house, then make the hall light, the heating and a phone alert work on their own during a winter day.","requirements":["Drag the devices you need from the tray into the right rooms and connect them to the hub.","Switch the hall light on when someone is in the hall, and off when they leave.","Keep the living room between 18 °C and 22 °C in the evening.","Send an alert to the phone when the parcel is delivered.","Secure the router and match each example to a pillar of the Internet of Everything."],"criteria":[{"id":"built","label":"A motion sensor and a light in the hall, and a temperature sensor and radiator valve in the living room, all connected","marks":1,"objective":"j836-ta6.automation"},{"id":"light","label":"The hall light is on whenever someone is in the hall and goes off once they leave","marks":1,"objective":"j836-ta6.automation"},{"id":"warm","label":"The living room stays between 18 °C and 22 °C from 17:40 to 22:30","marks":1,"objective":"j836-ta6.uses"},{"id":"alert","label":"The phone gets an alert when the parcel is delivered at 13:00","marks":1,"objective":"j836-ta6.uses"},{"id":"secure","label":"The router password is changed and Wi-Fi encryption is on","marks":1,"objective":"j836-ta5.risk"},{"id":"ioe","label":"Each example is matched to a pillar of the Internet of Everything","marks":1,"objective":"j836-ta6.ioe-pillars"}],"allowed":["Motion sensor","Door sensor","Temperature sensor","Video doorbell","Security camera","Smoke alarm","Smart fridge","Smart bulb","Smart radiator valve","Smart plug","Smart speaker","Wi-Fi router","Cloud service","Phone app"],"route":"/emerging/iot/smart-home","defaultMode":"guided","defaultFeedback":"full","estimatedMinutes":25}'::jsonb),
  ('code.py.greeting', 1, 'codecraft', 'Say hello', array['j277-2.2.io', 'ks3.prog.text']::text[], '{"summary":"Ask the user for their name. Then say hello to them by name.","requirements":["Ask the user for their name.","Then say hello to them by name."],"criteria":[{"id":"test-sam","label":"Test: Name Sam","marks":1,"objective":"j277-2.2.io"},{"id":"test-aisha","label":"Test: Name Aisha","marks":1,"objective":"j277-2.2.io"}],"allowed":["Python"],"route":"/codecraft/challenge/greeting","defaultMode":"guided","defaultFeedback":"full","estimatedMinutes":5}'::jsonb),
  ('code.py.next-birthday', 1, 'codecraft', 'Next birthday', array['j277-2.2.data']::text[], '{"summary":"Ask the user how old they are. Print how old they will be next year.","requirements":["Ask the user how old they are.","Print how old they will be next year."],"criteria":[{"id":"test-thirteen","label":"Test: Age 13","marks":1,"objective":"j277-2.2.data"},{"id":"test-fifteen","label":"Test: Age 15","marks":1,"objective":"j277-2.2.data"}],"allowed":["Python"],"route":"/codecraft/challenge/next-birthday","defaultMode":"guided","defaultFeedback":"full","estimatedMinutes":5}'::jsonb),
  ('code.py.pass-or-fail', 1, 'codecraft', 'Pass or fail', array['j277-2.2.sequence', 'j277-2.3.test']::text[], '{"summary":"Ask for a test mark out of 100. Print Pass if the mark is 50 or more. Otherwise print Fail.","requirements":["Ask for a test mark out of 100.","Print Pass if the mark is 50 or more.","Otherwise print Fail."],"criteria":[{"id":"test-high","label":"Test: Mark 80","marks":1,"objective":"j277-2.2.sequence"},{"id":"test-boundary","label":"Test: Mark 50 (boundary)","marks":1,"objective":"j277-2.2.sequence"},{"id":"test-low","label":"Test: Mark 49 (boundary)","marks":1,"objective":"j277-2.2.sequence"},{"id":"feature-0","label":"Uses an if statement","marks":1,"objective":"j277-2.3.test"}],"allowed":["Python"],"route":"/codecraft/challenge/pass-or-fail","defaultMode":"guided","defaultFeedback":"full","estimatedMinutes":8}'::jsonb),
  ('code.py.medals', 1, 'codecraft', 'Medal table', array['j277-2.2.sequence', 'j277-2.3.test']::text[], '{"summary":"Ask for a score out of 100. 90 or more wins Gold. 70 or more wins Silver. 50 or more wins Bronze. Anything else: Try again.","requirements":["Ask for a score out of 100.","90 or more wins Gold. 70 or more wins Silver.","50 or more wins Bronze. Anything else: Try again."],"criteria":[{"id":"test-gold","label":"Test: Score 95","marks":1,"objective":"j277-2.2.sequence"},{"id":"test-silver","label":"Test: Score 70 (boundary)","marks":1,"objective":"j277-2.2.sequence"},{"id":"test-bronze","label":"Test: Score 50 (boundary)","marks":1,"objective":"j277-2.2.sequence"},{"id":"test-none","label":"Test: Score 12","marks":1,"objective":"j277-2.2.sequence"},{"id":"feature-0","label":"Uses if, elif and else","marks":1,"objective":"j277-2.3.test"}],"allowed":["Python"],"route":"/codecraft/challenge/medals","defaultMode":"guided","defaultFeedback":"full","estimatedMinutes":10}'::jsonb),
  ('code.py.times-table', 1, 'codecraft', 'Times table', array['j277-2.2.sequence', 'ks3.prog.text']::text[], '{"summary":"Ask for a number. Print its times table from 1 to 10. Each line looks like 3 x 7 = 21.","requirements":["Ask for a number.","Print its times table from 1 to 10.","Each line looks like 3 x 7 = 21."],"criteria":[{"id":"test-seven","label":"Test: The 7 times table","marks":1,"objective":"j277-2.2.sequence"},{"id":"test-three","label":"Test: The 3 times table","marks":1,"objective":"j277-2.2.sequence"},{"id":"feature-0","label":"Uses a for loop","marks":1,"objective":"ks3.prog.text"}],"allowed":["Python"],"route":"/codecraft/challenge/times-table","defaultMode":"guided","defaultFeedback":"full","estimatedMinutes":8}'::jsonb),
  ('code.py.password', 1, 'codecraft', 'Three tries', array['j277-2.2.sequence', 'j277-2.3.test']::text[], '{"summary":"The password is letmein. Give the user up to 3 tries. Print Access granted if they get it right. Print Locked out after 3 wrong tries.","requirements":["The password is letmein.","Give the user up to 3 tries.","Print Access granted if they get it right.","Print Locked out after 3 wrong tries."],"criteria":[{"id":"test-first","label":"Test: Right first time","marks":1,"objective":"j277-2.2.sequence"},{"id":"test-second","label":"Test: Right on the second try","marks":1,"objective":"j277-2.2.sequence"},{"id":"test-locked","label":"Test: Three wrong tries","marks":1,"objective":"j277-2.2.sequence"},{"id":"feature-0","label":"Uses a while loop","marks":1,"objective":"j277-2.3.test"}],"allowed":["Python"],"route":"/codecraft/challenge/password","defaultMode":"guided","defaultFeedback":"full","estimatedMinutes":12}'::jsonb),
  ('code.py.running-total', 1, 'codecraft', 'Running total', array['j277-2.2.sequence', 'j277-2.2.data']::text[], '{"summary":"Keep asking for numbers. Stop when the user types 0. Then print Total: and the sum.","requirements":["Keep asking for numbers.","Stop when the user types 0.","Then print Total: and the sum."],"criteria":[{"id":"test-three","label":"Test: 5, 3 then 0","marks":1,"objective":"j277-2.2.sequence"},{"id":"test-zero","label":"Test: Just 0","marks":1,"objective":"j277-2.2.sequence"},{"id":"test-many","label":"Test: 10, 20, 30, 40 then 0","marks":1,"objective":"j277-2.2.sequence"},{"id":"feature-0","label":"Uses a while loop","marks":1,"objective":"j277-2.2.data"}],"allowed":["Python"],"route":"/codecraft/challenge/running-total","defaultMode":"guided","defaultFeedback":"full","estimatedMinutes":10}'::jsonb),
  ('code.py.vowels', 1, 'codecraft', 'Count the vowels', array['j277-2.2.strings']::text[], '{"summary":"Ask for a word. Count the vowels: a, e, i, o and u. Capital letters count too.","requirements":["Ask for a word.","Count the vowels: a, e, i, o and u.","Capital letters count too."],"criteria":[{"id":"test-banana","label":"Test: banana","marks":1,"objective":"j277-2.2.strings"},{"id":"test-python","label":"Test: Python","marks":1,"objective":"j277-2.2.strings"},{"id":"test-caps","label":"Test: AEIOU","marks":1,"objective":"j277-2.2.strings"},{"id":"feature-0","label":"Uses a loop","marks":1,"objective":"j277-2.2.strings"}],"allowed":["Python"],"route":"/codecraft/challenge/vowels","defaultMode":"guided","defaultFeedback":"full","estimatedMinutes":10}'::jsonb),
  ('code.py.highest-score', 1, 'codecraft', 'Highest score', array['j277-2.2.arrays']::text[], '{"summary":"Ask for 5 scores and store them in a list. Print the highest score. Do it without max().","requirements":["Ask for 5 scores and store them in a list.","Print the highest score.","Do it without max()."],"criteria":[{"id":"test-middle","label":"Test: Highest in the middle","marks":1,"objective":"j277-2.2.arrays"},{"id":"test-last","label":"Test: Highest at the end","marks":1,"objective":"j277-2.2.arrays"},{"id":"test-first","label":"Test: Highest first","marks":1,"objective":"j277-2.2.arrays"},{"id":"feature-0","label":"Uses a list","marks":1,"objective":"j277-2.2.arrays"},{"id":"feature-1","label":"Does not use max()","marks":1,"objective":"j277-2.2.arrays"}],"allowed":["Python"],"route":"/codecraft/challenge/highest-score","defaultMode":"guided","defaultFeedback":"full","estimatedMinutes":12}'::jsonb),
  ('code.py.linear-search', 1, 'codecraft', 'Find a name', array['j277-2.1.search', 'j277-2.2.arrays']::text[], '{"summary":"The list names is given. Ask for a name and search the list one item at a time. Print Found at index and its position, or Not found.","requirements":["The list names is given.","Ask for a name and search the list one item at a time.","Print Found at index and its position, or Not found."],"criteria":[{"id":"test-found","label":"Test: Cai is in the list","marks":1,"objective":"j277-2.1.search"},{"id":"test-first","label":"Test: Ali is first","marks":1,"objective":"j277-2.1.search"},{"id":"test-missing","label":"Test: Zoe is not in the list","marks":1,"objective":"j277-2.1.search"},{"id":"feature-0","label":"Uses a loop","marks":1,"objective":"j277-2.2.arrays"},{"id":"feature-1","label":"Does not use .index()","marks":1,"objective":"j277-2.2.arrays"}],"allowed":["Python"],"route":"/codecraft/challenge/linear-search","defaultMode":"guided","defaultFeedback":"full","estimatedMinutes":15}'::jsonb),
  ('code.py.area-function', 1, 'codecraft', 'Area function', array['j277-2.2.subprograms']::text[], '{"summary":"Write a function area that takes a width and a height. It returns the area. Ask for both values and print Area: and the answer.","requirements":["Write a function area that takes a width and a height.","It returns the area.","Ask for both values and print Area: and the answer."],"criteria":[{"id":"test-small","label":"Test: 3 by 4","marks":1,"objective":"j277-2.2.subprograms"},{"id":"test-big","label":"Test: 10 by 25","marks":1,"objective":"j277-2.2.subprograms"},{"id":"feature-0","label":"Uses a function (def)","marks":1,"objective":"j277-2.2.subprograms"},{"id":"feature-1","label":"Uses return","marks":1,"objective":"j277-2.2.subprograms"}],"allowed":["Python"],"route":"/codecraft/challenge/area-function","defaultMode":"guided","defaultFeedback":"full","estimatedMinutes":10}'::jsonb),
  ('code.py.validation', 1, 'codecraft', 'Number between 1 and 10', array['j277-2.3.validation', 'j277-2.3.test']::text[], '{"summary":"Ask for a number from 1 to 10. If it is outside the range, print Try again and ask again. When it is valid, print Thank you.","requirements":["Ask for a number from 1 to 10.","If it is outside the range, print Try again and ask again.","When it is valid, print Thank you."],"criteria":[{"id":"test-valid","label":"Test: Valid first time (5)","marks":1,"objective":"j277-2.3.validation"},{"id":"test-twice","label":"Test: 0, 11 then 5","marks":1,"objective":"j277-2.3.validation"},{"id":"test-edges","label":"Test: Boundaries 1 and 10","marks":1,"objective":"j277-2.3.validation"},{"id":"feature-0","label":"Uses a while loop","marks":1,"objective":"j277-2.3.test"}],"allowed":["Python"],"route":"/codecraft/challenge/validation","defaultMode":"guided","defaultFeedback":"full","estimatedMinutes":10}'::jsonb)
on conflict (id, version) do nothing;

-- Private marking keys: never returned to pupils.
insert into labs.activity_keys (activity_id, version, key) values
  ('logic.streetlight', 1, '{"kind":"logic","variables":["dark","motion"],"output":"lamp","expected":[false,false,false,true]}'::jsonb),
  ('logic.alarm', 1, '{"kind":"logic","variables":["armed","open","motion"],"output":"buzzer","expected":[false,false,false,false,false,true,true,true]}'::jsonb),
  ('logic.door', 1, '{"kind":"logic","variables":["near","locked"],"output":"door","expected":[false,false,true,false]}'::jsonb),
  ('logic.machine', 1, '{"kind":"logic","variables":["keyA","keyB"],"output":"motor","expected":[false,false,false,true]}'::jsonb),
  ('logic.greenhouse', 1, '{"kind":"logic","variables":["hot","rain"],"output":"vent","expected":[false,false,true,false]}'::jsonb)
on conflict (activity_id, version) do nothing;
