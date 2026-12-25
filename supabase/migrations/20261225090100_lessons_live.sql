-- Integrated teaching, part 2: a running session (Do Now or whole lesson).
-- NOT APPLIED to production.
--
--   * Starting a session copies the blocks and freezes the questions, so later
--     edits to the lesson or the bank never change what a class was asked.
--   * An answer is one row per task, pupil and attempt. A reattempt is a new
--     row: the first answer and its mark are never overwritten.
--   * A variant is a new task that points at the original, so "better at the
--     same question" and "right on a different question" stay separate.
--   * Pupils receive only the current activity (and opened workbooks), without
--     keys, notes or anyone else's work. The projector receives the same, plus
--     the answers the teacher picked to show, without names.
--   * Timers are an end time on the server. Nothing is written while one runs.
--   * Whiteboard work uses the existing Digital Whiteboard: a linked session is
--     created and the class is placed in it, so pupils never type a code.
--   * After each change a small broadcast says "fetch again". It carries no
--     classroom data. Polling is the fallback, and a poll that finds nothing
--     new returns a few bytes.

create table if not exists lessons.sessions (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users (id) on delete cascade,
  class_id uuid references labs.classes (id) on delete set null,
  lesson_id uuid references lessons.lessons (id) on delete set null,
  lesson_version int,
  plan_item_id uuid,
  kind text not null default 'lesson' check (kind in ('do_now', 'lesson')),
  title text not null check (char_length(title) between 1 and 120),
  code text not null check (code ~ '^[0-9]{6}$'),
  guests boolean not null default false,        -- may people without an account join?
  join_locked boolean not null default false,
  status text not null default 'active' check (status in ('active', 'ended')),
  minutes int not null default 50,
  current_block uuid,
  view jsonb not null default '{}',             -- what the projector shows
  board_session uuid references whiteboard.sessions (id) on delete set null,
  board_open boolean not null default false,
  rev bigint not null default 1,
  class_topic text not null,
  teacher_topic text not null,
  teacher_seen timestamptz not null default now(),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  expires_at timestamptz not null default now() + interval '12 hours',
  work_until timestamptz                        -- workbooks stay open until then
);
create unique index if not exists sessions_code_idx on lessons.sessions (code) where status = 'active';
create index if not exists sessions_teacher_idx on lessons.sessions (teacher_id, started_at desc);
create index if not exists sessions_class_idx on lessons.sessions (class_id, started_at desc);

create table if not exists lessons.session_blocks (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references lessons.sessions (id) on delete cascade,
  position int not null,
  type text not null references lessons.block_types (type),
  title text not null default '',
  instructions text not null default '',
  minutes numeric(5, 1) not null default 5,
  content jsonb not null default '{}',
  notes jsonb not null default '{}',
  settings jsonb not null default '{}',
  timer jsonb not null default '{}',
  locked boolean not null default false,
  answers_out boolean not null default false,   -- answers released to everyone
  model_out boolean not null default false,     -- the activity's model answer
  steps int not null default 0,                 -- modelling steps revealed
  opened_at timestamptz,
  done_at timestamptz,
  unique (session_id, position)
);

create table if not exists lessons.items (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references lessons.sessions (id) on delete cascade,
  block_id uuid not null references lessons.session_blocks (id) on delete cascade,
  position numeric not null,
  kind text not null check (kind in ('question', 'sql', 'activity', 'craft', 'file', 'design')),
  body jsonb not null,
  extra jsonb not null default '{}',            -- pupil-facing help: example, scaffold, starter, stretch
  marks int not null default 1 check (marks between 0 and 100),
  source_id text,                               -- bank question id
  family_id text,
  unit_id text,
  spec_ref text,
  role text not null default 'main' check (role in ('main', 'variant')),
  variant text,
  parent_id uuid references lessons.items (id) on delete cascade,
  round int not null default 1,                 -- the attempt pupils are on now
  open boolean,                                 -- null: follows the block. true/false: opened or closed on its own
  revealed boolean not null default false,
  explained boolean not null default false,
  reteach boolean not null default false,
  retrieval boolean not null default false,
  taught_at timestamptz,                        -- the teacher taught it again
  created_at timestamptz not null default now()
);
create index if not exists items_session_idx on lessons.items (session_id, block_id, position);

create table if not exists lessons.participants (
  session_id uuid not null references lessons.sessions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  display_name text not null,
  guest boolean not null default false,
  removed boolean not null default false,
  joined_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  primary key (session_id, user_id)
);
create index if not exists participants_user_idx on lessons.participants (user_id);

create table if not exists lessons.answers (
  item_id uuid not null references lessons.items (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  attempt int not null default 1 check (attempt between 1 and 10),
  session_id uuid not null references lessons.sessions (id) on delete cascade,
  response jsonb check (octet_length(response::text) <= 200000),
  status text not null default 'draft' check (status in ('draft', 'submitted')),
  auto_in boolean not null default false,       -- handed in when the activity locked
  auto_marks int check (auto_marks >= 0),
  teacher_marks int check (teacher_marks >= 0), -- wins over auto_marks
  comment text not null default '' check (char_length(comment) <= 2000),
  returned boolean not null default false,      -- the teacher asked for corrections
  created_at timestamptz not null default now(),
  touched_at timestamptz not null default now(),
  submitted_at timestamptz,
  marked_at timestamptz,
  primary key (item_id, user_id, attempt)
);
create index if not exists answers_session_idx on lessons.answers (session_id, touched_at);
create index if not exists answers_user_idx on lessons.answers (user_id, session_id);

create table if not exists lessons.join_attempts (
  user_id uuid not null,
  at timestamptz not null default now()
);
create index if not exists lesson_join_idx on lessons.join_attempts (user_id, at);

-- ------------------------------------------------------------------ timers
-- {"stages":[{"title","text","seconds"}], "state":"idle|running|paused",
--  "ends_at":ts, "left":seconds, "hidden":bool}. Think, Pair, Share is three
-- stages on one clock: the stage follows from the time left.

create or replace function lessons.timer_total(t jsonb) returns numeric
language sql immutable set search_path = '' as $$
  select coalesce(sum((x ->> 'seconds')::numeric), 0) from jsonb_array_elements(coalesce(t -> 'stages', '[]')) x;
$$;
create or replace function lessons.timer_left(t jsonb) returns numeric
language sql stable set search_path = '' as $$
  select case t ->> 'state' when 'running' then extract(epoch from (t ->> 'ends_at')::timestamptz - now())
                            when 'paused' then (t ->> 'left')::numeric else lessons.timer_total(t) end;
$$;
create or replace function lessons.timer_stage(t jsonb, seconds_left numeric) returns int
language plpgsql immutable set search_path = '' as $$
declare after numeric := lessons.timer_total(t); n int := jsonb_array_length(coalesce(t -> 'stages', '[]'));
begin
  for i in 0..n - 1 loop
    after := after - (t -> 'stages' -> i ->> 'seconds')::numeric;
    if seconds_left > after then return i; end if;
  end loop;
  return greatest(n - 1, 0);
end $$;
create or replace function lessons.timer_new(b lessons.blocks) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('state', 'idle', 'hidden', false, 'stages',
    case when jsonb_typeof(b.content -> 'stages') = 'array' and jsonb_array_length(b.content -> 'stages') between 1 and 10
         then (select jsonb_agg(jsonb_build_object('title', left(coalesce(x ->> 'title', ''), 60), 'text', left(coalesce(x ->> 'text', ''), 400),
                 'seconds', least(greatest(coalesce((x ->> 'seconds')::int, 60), 5), 7200)) order by n)
                 from jsonb_array_elements(b.content -> 'stages') with ordinality o(x, n))
         else jsonb_build_array(jsonb_build_object('title', '', 'text', '', 'seconds', greatest(round(b.minutes * 60), 5))) end);
$$;

-- ----------------------------------------------------------------- helpers

create or replace function lessons.session(sid uuid) returns lessons.sessions
language plpgsql stable security definer set search_path = '' as $$
declare s lessons.sessions;
begin
  select * into s from lessons.sessions x where x.id = sid and x.teacher_id = lessons.teacher();
  if s.id is null then perform lessons.fail('Session not found.'); end if;
  return s;
end $$;

-- Is this task closed to answers right now? Workbooks stay open after the
-- lesson until work_until; everything else needs its activity to be on screen.
create or replace function lessons.closed(s lessons.sessions, b lessons.session_blocks, i lessons.items) returns boolean
language sql stable set search_path = '' as $$
  select case
    when b.opened_at is null then true
    when b.type = 'workbook' then b.locked or i.open is false
         or (s.status = 'ended' and coalesce(s.work_until, s.ended_at) <= now())
    when s.status = 'ended' or s.expires_at <= now() then true
    when i.open is not null then not i.open
    else b.locked or b.id is distinct from s.current_block
         -- Two seconds for an answer already on its way.
         or (coalesce((b.settings ->> 'autolock')::boolean, false) and b.timer ->> 'state' = 'running'
             and lessons.timer_left(b.timer) < -2)
  end;
$$;

-- Hands in what pupils had written when their task closed.
create or replace function lessons.settle(s lessons.sessions) returns void
language sql security definer set search_path = '' as $$
  update lessons.answers a set status = 'submitted', auto_in = true, submitted_at = now(), touched_at = clock_timestamp()
    from lessons.items i, lessons.session_blocks b
   where a.session_id = s.id and a.status = 'draft' and i.id = a.item_id and b.id = i.block_id and lessons.closed(s, b, i);
$$;

create or replace function lessons.bump(s lessons.sessions) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update lessons.sessions set rev = rev + 1 where id = s.id;
  perform whiteboard.nudge(s.class_topic, 'state');
  perform whiteboard.nudge(s.teacher_topic, 'state');
end $$;

-- The answer without its reasons, for "Reveal correct answer" on its own.
create or replace function lessons.without_reasons(q jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select (q - array['misconceptions', 'improve', 'provenance', 'source', 'hints', 'tags', 'status'])
      || jsonb_build_object('answer', case when jsonb_typeof(q -> 'answer') = 'object'
           then ((q -> 'answer') - array['why', 'traps']) || case when q -> 'answer' ? 'why' then '{"why":""}'::jsonb else '{}' end else '{}' end);
$$;

-- What a pupil or the projector may hold for a task.
create or replace function lessons.safe_body(i lessons.items, support boolean, shown boolean, reasons boolean) returns jsonb
language sql stable set search_path = '' as $$
  select case
    when i.kind <> 'question' then case when shown then i.body when i.body ? 'key' then i.body - 'key' else i.body end
    when shown and reasons then i.body - array['provenance', 'source']
    when shown then lessons.without_reasons(i.body)
    else qbank.redact(i.body)
      -- Guided work keeps its word bank (answers and distractors, unordered).
      || case when support and (i.body -> 'content') ? 'bank' then jsonb_build_object('content', i.body -> 'content') else '{}' end
  end;
$$;

create or replace function lessons.shown(b lessons.session_blocks, i lessons.items, done boolean, is_closed boolean) returns boolean
language sql immutable set search_path = '' as $$
  select i.revealed or b.answers_out
      or (b.settings ->> 'answers' = 'on_submit' and coalesce(done, false))
      or (b.settings ->> 'answers' = 'at_end' and is_closed and b.opened_at is not null and i.open is distinct from true);
$$;

-- One task, as rows for lessons.items. position is set by the caller.
create or replace function lessons.freeze_task(t jsonb) returns lessons.items
language plpgsql volatile security definer set search_path = '' as $$
declare i lessons.items; q qbank.questions; a labs.activities; body jsonb;
begin
  i.kind := case when t ->> 'kind' in ('bank', 'own') then 'question' else t ->> 'kind' end;
  i.extra := jsonb_strip_nulls(jsonb_build_object('example', left(t ->> 'example', 4000), 'help', left(t ->> 'help', 2000),
               'stretch', (t ->> 'stretch')::boolean, 'starter', t -> 'starter'));
  i.role := 'main'; i.round := 1; i.revealed := false; i.explained := false; i.reteach := false; i.retrieval := false;
  i.id := gen_random_uuid(); i.created_at := now();
  if t ->> 'kind' = 'bank' then
    select * into q from qbank.questions x where x.id = t ->> 'question' and lessons.usable(x);
    if q.id is null then return null; end if;
    body := qbank.question_json(q);
    i.source_id := q.id; i.family_id := q.family_id; i.variant := q.variant;
    i.unit_id := q.unit_id; i.spec_ref := q.spec_ref; i.marks := q.marks;
  elsif t ->> 'kind' = 'own' then
    perform lessons.check_question(t -> 'q');
    -- draft is the teacher's editing form, answers included.
    body := ((t -> 'q') - 'draft') || jsonb_build_object('id', 'own-' || i.id);
    i.marks := (body ->> 'marks')::int; i.unit_id := nullif(body ->> 'unit', ''); i.spec_ref := nullif(body ->> 'spec', '');
  elsif t ->> 'kind' = 'activity' then
    select * into a from labs.activities x where x.id = t ->> 'id' order by x.version desc limit 1;
    if a.id is null then return null; end if;
    body := jsonb_build_object('id', a.id, 'version', a.version, 'title', a.title, 'lab', a.lab, 'summary', a.definition ->> 'summary');
    i.marks := (select coalesce(sum((x ->> 'marks')::int), 0) from jsonb_array_elements(a.definition -> 'criteria') x);
  else
    body := (t - array['kind', 'example', 'help', 'stretch', 'starter']);
    i.marks := least(greatest(coalesce((t ->> 'marks')::int, 1), 0), 60);
    i.unit_id := t ->> 'unit'; i.spec_ref := t ->> 'spec';
  end if;
  if i.kind = 'question' then
    body := qbank.freeze(body) - array['provenance', 'reviewed_at', 'updated_at', 'position', 'status'];
    if body ? 'scenario' then
      body := body || coalesce((select jsonb_build_object('context', qbank.scenario_json(y)) from qbank.scenarios y where y.id = body ->> 'scenario'), '{}');
    end if;
  end if;
  i.body := body;
  return i;
end $$;

create or replace function lessons.add_item(i lessons.items, sid uuid, bid uuid, pos numeric) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  i.session_id := sid; i.block_id := bid; i.position := pos;
  insert into lessons.items select i.*;
  return i.id;
end $$;

create or replace function lessons.item_json(i lessons.items) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', i.id, 'block', i.block_id, 'position', i.position, 'kind', i.kind, 'body', i.body, 'extra', i.extra,
    'marks', i.marks, 'source', i.source_id, 'family', i.family_id, 'unit', i.unit_id, 'spec', i.spec_ref, 'role', i.role,
    'variant', i.variant, 'parent', i.parent_id, 'round', i.round, 'open', i.open, 'revealed', i.revealed,
    'explained', i.explained, 'reteach', i.reteach, 'retrieval', i.retrieval, 'taught_at', i.taught_at);
$$;

create or replace function lessons.session_json(s lessons.sessions) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', s.id, 'kind', s.kind, 'title', s.title, 'code', s.code, 'status',
    case when s.status = 'active' and s.expires_at <= now() then 'ended' else s.status end,
    'class_id', s.class_id, 'class', (select c.name from labs.classes c where c.id = s.class_id), 'lesson_id', s.lesson_id,
    'minutes', s.minutes, 'started_at', s.started_at, 'ended_at', s.ended_at, 'work_until', s.work_until,
    'guests', s.guests, 'join_locked', s.join_locked);
$$;

-- Same objective first, then the same specification point. seen: this class
-- has been asked it in a session or homework, or people here opened it in
-- ExamPrep this week.
create or replace function lessons.variants(s lessons.sessions, i lessons.items) returns table (
  id text, prompt text, kind text, marks int, difficulty int, variant text, family boolean, seen boolean, used boolean)
language sql stable security definer set search_path = '' as $$
  select q.id, q.prompt, y.label, q.marks, q.difficulty, q.variant,
         i.family_id is not null and q.family_id is not distinct from i.family_id,
         exists (select 1 from lessons.items x join lessons.sessions z on z.id = x.session_id
                  where x.source_id = q.id and z.id <> s.id and z.teacher_id = s.teacher_id and z.class_id is not distinct from s.class_id)
         or (s.class_id is not null and exists (select 1 from homework.items h join homework.sets w on w.id = h.set_id
                  where w.class_id = s.class_id and h.kind = 'question' and h.ref = q.id))
         or exists (select 1 from qbank.opened o join lessons.participants p on p.user_id = o.user_id and p.session_id = s.id
                     where o.question_id = q.id),
         exists (select 1 from lessons.items x where x.session_id = s.id and x.source_id = q.id)
    from qbank.questions q join qbank.question_types y on y.kind = q.kind
   where lessons.usable(q) and q.id is distinct from i.source_id
     and ((i.family_id is not null and q.family_id = i.family_id)
          or (q.unit_id = i.unit_id and q.spec_ref = i.spec_ref));
$$;

-- ------------------------------------------------------------- whiteboard
-- The linked Digital Whiteboard session. Everyone here is placed in it.
create or replace function lessons.seat(s lessons.sessions, uid uuid, wanted text) returns void
language plpgsql security definer set search_path = '' as $$
declare n int := 1; nm text := left(wanted, 40);
begin
  if exists (select 1 from whiteboard.participants x where x.session_id = s.board_session and x.user_id = uid and x.status <> 'removed') then return; end if;
  while exists (select 1 from whiteboard.participants x where x.session_id = s.board_session and lower(x.display_name) = lower(nm) and x.status <> 'removed') loop
    n := n + 1; nm := left(wanted, 40) || ' ' || n;
  end loop;
  insert into whiteboard.participants (session_id, user_id, display_name, token_hash)
  values (s.board_session, uid, nm, whiteboard.hash(whiteboard.secret()));
end $$;

create or replace function lessons.board(s lessons.sessions) returns lessons.sessions
language plpgsql security definer set search_path = '' as $$
declare w whiteboard.sessions;
begin
  select * into w from whiteboard.sessions x where x.id = s.board_session and x.status = 'active' and x.expires_at > now();
  if w.id is null then
    insert into whiteboard.sessions (teacher_id, title, class_name, topic, code, join_locked, participant_limit, visibility, class_topic, teacher_topic)
    values (s.teacher_id, left(s.title, 80), left(coalesce((select c.name from labs.classes c where c.id = s.class_id), ''), 60), '',
            whiteboard.random_code(), true, 100, 'live', 'wb-' || whiteboard.secret(), 'wbt-' || whiteboard.secret())
    returning * into w;
    update lessons.sessions set board_session = w.id where id = s.id returning * into s;
  end if;
  perform lessons.seat(s, p.user_id, p.display_name) from lessons.participants p where p.session_id = s.id and not p.removed;
  return s;
end $$;

-- ----------------------------------------------------------- pupil helpers

create or replace function lessons.block_public(b lessons.session_blocks) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', b.id, 'type', b.type, 'title', b.title, 'instructions', b.instructions,
    -- Modelling steps arrive as the teacher reveals them.
    'content', case when jsonb_typeof(b.content -> 'steps') = 'array'
       then jsonb_set(b.content, '{steps}', (select coalesce(jsonb_agg(x order by n) filter (where n <= b.steps), '[]')
              from jsonb_array_elements(b.content -> 'steps') with ordinality o(x, n)))
            || jsonb_build_object('step_count', jsonb_array_length(b.content -> 'steps')) else b.content end,
    'timer', b.timer, 'locked', b.locked, 'show', coalesce(b.settings ->> 'show', 'all'),
    'model', case when b.model_out then b.notes ->> 'model' end);
$$;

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
     where i.block_id = b.id) x;
$$;

-- ---------------------------------------------------------------- entry point

create or replace function public.lesson_live(action text, payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  p jsonb := coalesce(payload, '{}');
  uid uuid := auth.uid();
  s lessons.sessions;
  l lessons.lessons;
  b lessons.session_blocks;
  src lessons.blocks;
  i lessons.items;
  nw lessons.items;
  a lessons.answers;
  c labs.classes;
  part lessons.participants;
  t jsonb;
  tm jsonb;
  x jsonb;
  n int;
  k int;
  secs numeric;
  rest numeric;
  stamp text;
  tok text;
  nm text;
  since timestamptz;
  is_open boolean;
begin
  if uid is null then perform lessons.fail('Sign in first.'); end if;

  case action
  -- ------------------------------------------------------------- teacher
  when 'start' then
    l := lessons.readable((p ->> 'lesson')::uuid);
    c := lessons.own_class((p ->> 'class_id')::uuid);
    if not exists (select 1 from lessons.blocks z where z.lesson_id = l.id) then perform lessons.fail('Add at least one activity first.'); end if;
    if (select count(*) from lessons.sessions z where z.teacher_id = uid and z.started_at > now() - interval '1 hour') >= 40 then
      perform lessons.fail('Too many sessions started in the last hour.');
    end if;
    -- The same class cannot be in two lessons at once.
    if c.id is not null then
      select * into s from lessons.sessions z where z.class_id = c.id and z.teacher_id = uid and z.status = 'active' and z.expires_at > now() limit 1;
      if s.id is not null then
        if not coalesce((p ->> 'replace')::boolean, false) then
          return jsonb_build_object('running', s.id, 'title', s.title);
        end if;
        perform public.lesson_live('end', jsonb_build_object('id', s.id));
      end if;
    end if;
    if p ->> 'plan_item' is not null and not exists (select 1 from lessons.plan_items z join lessons.plans y on y.id = z.plan_id
        where z.id = (p ->> 'plan_item')::uuid and y.teacher_id = uid) then perform lessons.fail('That planned lesson was not found.'); end if;
    perform lessons.keep_version(l);
    for k in 1..60 loop
      tok := lpad((floor(random() * 900000) + 100000)::int::text, 6, '0');
      exit when not exists (select 1 from lessons.sessions z where z.code = tok and z.status = 'active');
    end loop;
    insert into lessons.sessions (teacher_id, class_id, lesson_id, lesson_version, plan_item_id, kind, title, code, guests, minutes, class_topic, teacher_topic)
    values (uid, c.id, l.id, l.version, (p ->> 'plan_item')::uuid, case when l.kind = 'starter' then 'do_now' else 'lesson' end,
            l.title, tok, coalesce((p ->> 'guests')::boolean, c.id is null), l.minutes, 'ls-' || whiteboard.secret(), 'lst-' || whiteboard.secret())
    returning * into s;
    for src in select * from lessons.blocks z where z.lesson_id = l.id order by z.position loop
      insert into lessons.session_blocks (session_id, position, type, title, instructions, minutes, content, notes, settings, timer)
      values (s.id, src.position, src.type, src.title, src.instructions, src.minutes, src.content, src.notes, src.settings, lessons.timer_new(src))
      returning * into b;
      n := 0;
      for t in select * from jsonb_array_elements(src.tasks) loop
        nw := lessons.freeze_task(t);
        if nw.id is null then continue; end if;  -- no longer in the bank
        n := n + 1;
        perform lessons.add_item(nw, s.id, b.id, n);
      end loop;
    end loop;
    select * into b from lessons.session_blocks z where z.session_id = s.id order by z.position limit 1;
    update lessons.session_blocks set opened_at = now(),
      timer = case when coalesce((b.settings ->> 'autostart')::boolean, false) then b.timer || jsonb_build_object('state', 'running',
                'ends_at', now() + make_interval(secs => lessons.timer_total(b.timer)::float8)) else timer end
     where id = b.id;
    update lessons.sessions set current_block = b.id where id = s.id;
    return jsonb_build_object('id', s.id, 'code', s.code);

  -- Everything the teacher screen needs. Blocks and tasks come only when rev
  -- has moved; answers only when they changed since the last call.
  when 'live' then
    s := lessons.session((p ->> 'id')::uuid);
    if s.status = 'active' and s.expires_at <= now() then
      perform public.lesson_live('end', jsonb_build_object('id', s.id));
      s := lessons.session(s.id);
    end if;
    if s.teacher_seen < now() - interval '20 seconds' and s.status = 'active' then
      update lessons.sessions set teacher_seen = now() where id = s.id;
    end if;
    perform lessons.settle(s);
    since := coalesce((p ->> 'since')::timestamptz, '-infinity');
    return jsonb_build_object('rev', s.rev, 'server_time', clock_timestamp(),
      'people', (select coalesce(jsonb_agg(jsonb_build_object('id', z.user_id, 'name', z.display_name, 'guest', z.guest,
                   'online', z.last_seen > now() - interval '45 seconds') order by z.display_name), '[]')
                   from lessons.participants z where z.session_id = s.id and not z.removed),
      'answers', (select coalesce(jsonb_agg(jsonb_build_object('item', z.item_id, 'user', z.user_id, 'attempt', z.attempt,
                   'response', z.response, 'status', z.status, 'auto_in', z.auto_in, 'auto', z.auto_marks, 'teacher', z.teacher_marks,
                   'comment', z.comment, 'returned', z.returned, 'at', z.submitted_at) order by z.touched_at), '[]')
                   from lessons.answers z where z.session_id = s.id and z.touched_at > since - interval '2 seconds'))
      || case when (p ->> 'rev')::bigint is not distinct from s.rev then '{}' else jsonb_build_object(
        'session', lessons.session_json(s) || jsonb_build_object('current', s.current_block, 'view', s.view, 'board', s.board_session,
                     'board_open', s.board_open, 'topic', s.teacher_topic),
        'absent', (select coalesce(jsonb_agg(homework.name_of(m.user_id) order by homework.name_of(m.user_id)), '[]') from labs.class_members m
                    where m.class_id = s.class_id and not exists (select 1 from lessons.participants z where z.session_id = s.id and z.user_id = m.user_id)),
        'blocks', (select jsonb_agg(jsonb_build_object('id', z.id, 'type', z.type, 'title', z.title, 'instructions', z.instructions, 'minutes', z.minutes,
                     'content', z.content, 'notes', z.notes, 'settings', z.settings, 'timer', z.timer, 'locked', z.locked, 'answers_out', z.answers_out,
                     'model_out', z.model_out, 'steps', z.steps, 'opened_at', z.opened_at, 'done_at', z.done_at) order by z.position)
                     from lessons.session_blocks z where z.session_id = s.id),
        'items', (select coalesce(jsonb_agg(lessons.item_json(z) order by z.position), '[]') from lessons.items z where z.session_id = s.id)) end;

  when 'go' then
    s := lessons.session((p ->> 'id')::uuid);
    if s.status <> 'active' then perform lessons.fail('This session has ended.'); end if;
    select * into b from lessons.session_blocks z where z.session_id = s.id and z.id = (p ->> 'block')::uuid;
    if b.id is null then perform lessons.fail('Activity not found.'); end if;
    if b.id = s.current_block then return jsonb_build_object('ok', true); end if;
    -- Pause a clock that would otherwise run on behind the scenes.
    update lessons.session_blocks z set done_at = now(),
      timer = case when z.timer ->> 'state' = 'running' then z.timer || jsonb_build_object('state', 'paused', 'left', greatest(lessons.timer_left(z.timer), 0)) else z.timer end
     where z.id = s.current_block;
    update lessons.items z set open = false where z.block_id = s.current_block and z.open;
    update lessons.session_blocks z set opened_at = coalesce(z.opened_at, now()), done_at = null,
      timer = case when z.opened_at is null and coalesce((z.settings ->> 'autostart')::boolean, false) then z.timer || jsonb_build_object('state', 'running',
                'ends_at', now() + make_interval(secs => lessons.timer_total(z.timer)::float8)) else z.timer end
     where z.id = b.id;
    update lessons.sessions set current_block = b.id, board_open = false, view = '{}' where id = s.id returning * into s;
    if b.type = 'whiteboard' then
      s := lessons.board(s);
      perform public.whiteboard('save_question', jsonb_build_object('id', s.board_session, 'publish', true,
        'text', coalesce(nullif(b.content ->> 'question', ''), nullif(b.instructions, ''), 'Write your answer on your whiteboard.'), 'model_answer', coalesce(b.notes ->> 'model', '')));
      update lessons.sessions set board_open = true where id = s.id;
    end if;
    perform lessons.settle(s);
    perform lessons.bump(s);
    return jsonb_build_object('ok', true);

  when 'timer' then
    s := lessons.session((p ->> 'id')::uuid);
    select * into b from lessons.session_blocks z where z.session_id = s.id and z.id = coalesce((p ->> 'block')::uuid, s.current_block) for update;
    if b.id is null or s.status <> 'active' then perform lessons.fail('This session has ended.'); end if;
    tm := b.timer;
    secs := (p ->> 'seconds')::numeric;
    rest := lessons.timer_left(tm);
    case p ->> 'op'
      when 'start' then
        if secs is not null and jsonb_array_length(tm -> 'stages') = 1 then
          tm := jsonb_set(tm, '{stages,0,seconds}', to_jsonb(least(greatest(secs, 5), 7200)));
        end if;
        rest := lessons.timer_total(tm);
        tm := tm || jsonb_build_object('state', 'running', 'ends_at', now() + make_interval(secs => rest::float8));
      when 'pause' then
        if tm ->> 'state' = 'running' then tm := tm || jsonb_build_object('state', 'paused', 'left', greatest(rest, 0)); end if;
      when 'resume' then
        if tm ->> 'state' = 'paused' then tm := tm || jsonb_build_object('state', 'running', 'ends_at', now() + make_interval(secs => rest::float8)); end if;
      when 'reset' then tm := tm || jsonb_build_object('state', 'idle');
      when 'add' then
        if secs is null or abs(secs) > 3600 then perform lessons.fail('Choose up to an hour.'); end if;
        -- Past zero, extra time counts from now.
        if tm ->> 'state' = 'running' then rest := greatest(rest, 0); end if;
        k := lessons.timer_stage(tm, rest);
        tm := jsonb_set(tm, array['stages', k::text, 'seconds'], to_jsonb(greatest((tm -> 'stages' -> k ->> 'seconds')::numeric + secs, 5)));
        if tm ->> 'state' = 'running' then tm := tm || jsonb_build_object('ends_at', now() + make_interval(secs => greatest(rest + secs, 0)::float8));
        elsif tm ->> 'state' = 'paused' then tm := tm || jsonb_build_object('left', greatest(rest + secs, 0)); end if;
      when 'skip' then
        -- To the start of the next stage, or to the end of the clock.
        k := lessons.timer_stage(tm, rest);
        rest := (select coalesce(sum((z ->> 'seconds')::numeric), 0) from jsonb_array_elements(tm -> 'stages') with ordinality o(z, m) where m > k + 1);
        if tm ->> 'state' = 'paused' then tm := tm || jsonb_build_object('left', rest);
        else tm := tm || jsonb_build_object('state', 'running', 'ends_at', now() + make_interval(secs => rest::float8)); end if;
      when 'hide' then tm := tm || '{"hidden":true}';
      when 'show' then tm := tm || '{"hidden":false}';
      else perform lessons.fail('Unknown timer action.');
    end case;
    update lessons.session_blocks set timer = tm where id = b.id;
    -- More time opens an activity that its own timer had closed.
    if p ->> 'op' in ('add', 'reset', 'start') and not b.locked and coalesce((b.settings ->> 'autolock')::boolean, false) then
      update lessons.answers z set status = 'draft', auto_in = false, submitted_at = null, touched_at = clock_timestamp()
        from lessons.items y where y.block_id = b.id and z.item_id = y.id and z.attempt = y.round and z.auto_in and not (y.revealed or b.answers_out);
    end if;
    perform lessons.bump(s);
    return jsonb_build_object('timer', tm, 'server_time', now());

  when 'block' then
    s := lessons.session((p ->> 'id')::uuid);
    select * into b from lessons.session_blocks z where z.session_id = s.id and z.id = coalesce((p ->> 'block')::uuid, s.current_block);
    if b.id is null then perform lessons.fail('Activity not found.'); end if;
    case p ->> 'op'
      when 'lock' then
        update lessons.session_blocks set locked = true where id = b.id;
        update lessons.items set open = null where block_id = b.id and open;
      when 'reopen' then
        update lessons.session_blocks set locked = false,
          timer = case when timer ->> 'state' = 'running' and lessons.timer_left(timer) <= 0 then timer || '{"state":"idle"}' else timer end where id = b.id;
        update lessons.items set open = null where block_id = b.id and open is false;
        -- Work the lock handed in can be finished. Work pupils sent stays sent.
        update lessons.answers z set status = 'draft', auto_in = false, submitted_at = null, touched_at = clock_timestamp()
          from lessons.items y where y.block_id = b.id and z.item_id = y.id and z.attempt = y.round and z.auto_in;
      when 'answers' then update lessons.session_blocks set answers_out = coalesce((p ->> 'on')::boolean, true) where id = b.id;
      when 'model' then update lessons.session_blocks set model_out = coalesce((p ->> 'on')::boolean, true) where id = b.id;
      when 'step' then update lessons.session_blocks set steps = least(greatest((p ->> 'to')::int, 0), 40) where id = b.id;
      else perform lessons.fail('Unknown action.');
    end case;
    perform lessons.settle(s);
    perform lessons.bump(s);
    return jsonb_build_object('ok', true);

  -- One question: what the class may see, and whether it can be answered again.
  when 'item' then
    s := lessons.session((p ->> 'id')::uuid);
    select * into i from lessons.items z where z.id = (p ->> 'item')::uuid and z.session_id = s.id;
    if i.id is null then perform lessons.fail('Question not found.'); end if;
    is_open := coalesce((p ->> 'on')::boolean, true);
    case p ->> 'op'
      when 'reveal' then update lessons.items set revealed = is_open, explained = explained and is_open where id = i.id;
      when 'explain' then update lessons.items set revealed = revealed or is_open, explained = is_open where id = i.id;
      when 'close' then update lessons.items set open = false where id = i.id;
      when 'open' then update lessons.items set open = true where id = i.id;
      when 'taught' then update lessons.items set taught_at = case when is_open then now() end where id = i.id;
      when 'reattempt' then
        if s.status <> 'active' then perform lessons.fail('This session has ended.'); end if;
        if i.round >= 10 then perform lessons.fail('This question has been tried 10 times.'); end if;
        -- Close the current try first, so it is kept exactly as it is.
        update lessons.answers set status = 'submitted', auto_in = true, submitted_at = now(), touched_at = clock_timestamp()
         where item_id = i.id and attempt = i.round and status = 'draft';
        update lessons.items set round = round + 1, open = true, revealed = false, explained = false where id = i.id;
        update lessons.sessions set view = jsonb_build_object('item', i.id) where id = s.id;
      when 'reteach', 'retrieval' then
        if p ->> 'op' = 'reteach' then update lessons.items set reteach = is_open where id = i.id;
        else update lessons.items set retrieval = is_open where id = i.id; end if;
        delete from lessons.queue z where z.teacher_id = uid and z.class_id is not distinct from s.class_id and z.kind = p ->> 'op' and z.used_at is null
           and (z.task ->> 'item' = i.id::text or (i.source_id is not null and z.question_id = i.source_id));
        if is_open then
          insert into lessons.queue (teacher_id, class_id, kind, question_id, task, unit_id, spec_ref, title)
          values (uid, s.class_id, p ->> 'op', i.source_id,
            case when i.source_id is not null then jsonb_build_object('kind', 'bank', 'question', i.source_id, 'item', i.id)
                 when i.kind = 'question' then jsonb_build_object('kind', 'own', 'q', i.body - array['id', 'context'], 'item', i.id)
                 else i.body || jsonb_build_object('kind', i.kind, 'marks', i.marks, 'item', i.id) end,
            i.unit_id, i.spec_ref, left(coalesce(i.body ->> 'prompt', i.body ->> 'title', ''), 200));
        end if;
      else perform lessons.fail('Unknown action.');
    end case;
    perform lessons.bump(s);
    return jsonb_build_object('ok', true);

  when 'variants' then
    s := lessons.session((p ->> 'id')::uuid);
    select * into i from lessons.items z where z.id = (p ->> 'item')::uuid and z.session_id = s.id;
    return (select coalesce(jsonb_agg(to_jsonb(v) order by v.used, not v.family, v.seen, abs(v.difficulty - coalesce((i.body ->> 'difficulty')::int, 1)), v.id), '[]')
              from lessons.variants(s, i) v);

  -- Asks a different question on the same idea. No question id: the best
  -- unseen match.
  when 'variant' then
    s := lessons.session((p ->> 'id')::uuid);
    if s.status <> 'active' then perform lessons.fail('This session has ended.'); end if;
    select * into i from lessons.items z where z.id = (p ->> 'item')::uuid and z.session_id = s.id;
    if i.id is null then perform lessons.fail('Question not found.'); end if;
    if i.parent_id is not null then select * into i from lessons.items z where z.id = i.parent_id; end if;
    if i.block_id is distinct from s.current_block then perform lessons.fail('Go back to that activity first.'); end if;
    select v.id into tok from lessons.variants(s, i) v
     where not v.used and (p ->> 'question' is null or v.id = p ->> 'question')
     order by not v.family, v.seen, abs(v.difficulty - coalesce((i.body ->> 'difficulty')::int, 1)), v.id limit 1;
    if tok is null then perform lessons.fail('There is no other question on this in the bank yet. Use Explain further, or Reattempt question.'); end if;
    nw := lessons.freeze_task(jsonb_build_object('kind', 'bank', 'question', tok));
    nw.role := 'variant'; nw.parent_id := i.id; nw.open := true;
    select count(*) into n from lessons.items z where z.parent_id = i.id;
    perform lessons.add_item(nw, s.id, i.block_id, i.position + (n + 1) / 100.0);
    update lessons.items set open = false where id = i.id and open;
    update lessons.sessions set view = jsonb_build_object('item', nw.id) where id = s.id;
    perform lessons.bump(s);
    return jsonb_build_object('item', nw.id, 'family', nw.family_id is not null and nw.family_id is not distinct from i.family_id);

  when 'followups' then
    s := lessons.session((p ->> 'id')::uuid);
    select * into i from lessons.items z where z.id = (p ->> 'item')::uuid and z.session_id = s.id;
    return coalesce((select f.followups from qbank.families f where f.id = i.family_id), '[]')
        || (select coalesce(jsonb_agg(jsonb_build_object('text', q.prompt, 'model', regexp_replace(coalesce(q.model_answer, ''), '\[\[([^|\]]*)\|[^\]]*\]\]', '\1', 'g')) order by q.position), '[]')
              from (select * from qbank.questions z where z.kind = 'written' and z.scenario_id is null and lessons.usable(z)
                     and z.unit_id = i.unit_id and z.spec_ref = i.spec_ref and z.id is distinct from i.source_id order by z.position limit 8) q);

  -- Explain further: the class writes on the Digital Whiteboard, in place.
  when 'board' then
    s := lessons.session((p ->> 'id')::uuid);
    if s.status <> 'active' then perform lessons.fail('This session has ended.'); end if;
    if p ->> 'op' = 'close' then
      update lessons.sessions set board_open = false where id = s.id;
    else
      s := lessons.board(s);
      if btrim(coalesce(p ->> 'text', '')) <> '' then
        perform public.whiteboard('save_question', jsonb_build_object('id', s.board_session, 'publish', true, 'text', p ->> 'text', 'model_answer', coalesce(p ->> 'model', '')));
      elsif p ->> 'op' = 'blank' then
        perform public.whiteboard('quick', jsonb_build_object('id', s.board_session));
      end if;
      update lessons.sessions set board_open = true, view = '{}' where id = s.id;
    end if;
    perform lessons.bump(s);
    return jsonb_build_object('board', s.board_session);

  -- What the projector shows. responses: [{item, user, attempt}].
  when 'project' then
    s := lessons.session((p ->> 'id')::uuid);
    update lessons.sessions set view = jsonb_strip_nulls(jsonb_build_object('item', p -> 'item', 'counts', p -> 'counts',
      'blank', p -> 'blank', 'terms', p -> 'terms',
      'responses', case when jsonb_typeof(p -> 'responses') = 'array' and jsonb_array_length(p -> 'responses') <= 12 then p -> 'responses' end))
     where id = s.id;
    perform lessons.bump(s);
    return jsonb_build_object('ok', true);

  when 'projector' then
    s := lessons.session((p ->> 'id')::uuid);
    select * into b from lessons.session_blocks z where z.id = s.current_block;
    select * into i from lessons.items z where z.id = (s.view ->> 'item')::uuid and z.session_id = s.id;
    select count(*) into n from lessons.participants z where z.session_id = s.id and not z.removed;
    return jsonb_build_object('rev', s.rev, 'server_time', now(), 'topic', s.teacher_topic, 'title', s.title, 'status', lessons.session_json(s) ->> 'status',
      'class', lessons.session_json(s) ->> 'class', 'code', case when s.join_locked then null else s.code end, 'guests', s.guests, 'people', n,
      'blank', coalesce((s.view ->> 'blank')::boolean, false), 'terms', coalesce(s.view -> 'terms', '[]'),
      'board', case when s.board_open then s.board_session end,
      'block', case when coalesce(b.settings ->> 'show', 'all') = 'teacher' then jsonb_build_object('id', b.id, 'type', b.type, 'title', '', 'instructions', '', 'content', '{}'::jsonb, 'timer', b.timer, 'show', 'teacher')
                    else lessons.block_public(b) end,
      'items', case when coalesce(b.settings ->> 'show', 'all') = 'teacher' then 0 else (select count(*) from lessons.items z where z.block_id = b.id and z.role = 'main') end,
      'finished', (select count(*) from (select z.user_id from lessons.answers z join lessons.items y on y.id = z.item_id and y.block_id = b.id and y.role = 'main' and z.attempt = 1
                     where z.status = 'submitted' group by z.user_id having count(*) >= (select count(*) from lessons.items w where w.block_id = b.id and w.role = 'main')) f),
      'item', case when i.id is not null then jsonb_build_object('id', i.id, 'kind', i.kind, 'marks', i.marks, 'role', i.role, 'round', i.round,
          'shown', i.revealed or b.answers_out, 'explained', i.explained,
          'body', lessons.safe_body(i, coalesce(b.settings ->> 'support' = 'full', false), i.revealed or b.answers_out, i.explained),
          'submitted', (select count(*) from lessons.answers z where z.item_id = i.id and z.attempt = i.round and z.status = 'submitted'),
          'number', (select count(*) from lessons.items z where z.block_id = i.block_id and z.role = 'main' and z.position <= i.position),
          -- Totals give the answer away, so they wait for the reveal.
          'choices', case when (i.revealed or b.answers_out) and i.body ->> 'kind' = 'choice' then
             (select coalesce(jsonb_object_agg(q.v, q.c), '{}') from (select z.response ->> 'value' v, count(*) c from lessons.answers z
                where z.item_id = i.id and z.attempt = i.round and z.status = 'submitted' and z.response ->> 'value' is not null group by 1) q) end) end,
      'responses', (select coalesce(jsonb_agg(jsonb_build_object('label', 'Response ' || chr(64 + o.m::int), 'response', z.response,
             'item', jsonb_build_object('id', y.id, 'kind', y.kind, 'marks', y.marks, 'body', lessons.safe_body(y, coalesce(b.settings ->> 'support' = 'full', false), y.revealed, y.explained))) order by o.m), '[]')
          from jsonb_array_elements(coalesce(s.view -> 'responses', '[]')) with ordinality o(r, m)
          join lessons.answers z on z.item_id = (o.r ->> 'item')::uuid and z.user_id = (o.r ->> 'user')::uuid and z.attempt = (o.r ->> 'attempt')::int and z.session_id = s.id
          join lessons.items y on y.id = z.item_id));

  -- Marks worked out from the key in the teacher's browser with ExamPrep's
  -- rules (auto), or the teacher's own mark and comment.
  when 'mark' then
    s := lessons.session((p ->> 'id')::uuid);
    for x in select * from jsonb_array_elements(p -> 'marks') loop
      select * into i from lessons.items z where z.id = (x ->> 'item')::uuid and z.session_id = s.id;
      if i.id is null then perform lessons.fail('Answer not found.'); end if;
      n := (x ->> 'marks')::int;
      if n is not null and n not between 0 and i.marks then perform lessons.fail('Marks out of range.'); end if;
      if coalesce((x ->> 'auto')::boolean, false) then
        update lessons.answers set auto_marks = n, touched_at = clock_timestamp(), marked_at = now()
         where item_id = i.id and user_id = (x ->> 'user')::uuid and attempt = (x ->> 'attempt')::int and status = 'submitted' and auto_marks is distinct from n;
      else
        update lessons.answers set teacher_marks = case when x ? 'marks' then n else teacher_marks end,
               comment = case when x ? 'comment' then lessons.text(x ->> 'comment', 2000) else comment end,
               returned = coalesce((x ->> 'returned')::boolean, returned),
               status = case when coalesce((x ->> 'returned')::boolean, false) then 'draft' else status end,
               touched_at = clock_timestamp(), marked_at = now()
         where item_id = i.id and user_id = (x ->> 'user')::uuid and attempt = (x ->> 'attempt')::int;
        get diagnostics k = row_count;
        if k = 0 then perform lessons.fail('This pupil has not started that task.'); end if;
      end if;
    end loop;
    -- Automatic marks arrive with the pupil's next check, so a class handing in
    -- together does not make every device ask again for every answer.
    if exists (select 1 from jsonb_array_elements(p -> 'marks') z where not coalesce((z ->> 'auto')::boolean, false)) then
      perform whiteboard.nudge(s.class_topic, 'marks');
    end if;
    return jsonb_build_object('saved', true);

  when 'settings' then
    s := lessons.session((p ->> 'id')::uuid);
    update lessons.sessions set join_locked = coalesce((p ->> 'join_locked')::boolean, join_locked), guests = coalesce((p ->> 'guests')::boolean, guests),
      work_until = case when p ? 'work_until' then least((p ->> 'work_until')::timestamptz, now() + interval '60 days') else work_until end where id = s.id;
    perform lessons.bump(s);
    return jsonb_build_object('ok', true);

  when 'remove' then
    s := lessons.session((p ->> 'id')::uuid);
    update lessons.participants set removed = true where session_id = s.id and user_id = (p ->> 'user')::uuid;
    update whiteboard.participants set status = 'removed' where session_id = s.board_session and user_id = (p ->> 'user')::uuid;
    perform lessons.bump(s);
    return jsonb_build_object('ok', true);

  when 'end' then
    s := lessons.session((p ->> 'id')::uuid);
    if s.status = 'active' then
      update lessons.sessions set status = 'ended', ended_at = now(), board_open = false, view = '{}', work_until = coalesce(work_until, now() + interval '7 days')
       where id = s.id returning * into s;
      update lessons.session_blocks set done_at = coalesce(done_at, now()) where id = s.current_block;
      update whiteboard.sessions set status = 'ended', ended_at = now() where id = s.board_session and status = 'active';
      update lessons.plan_items set status = 'done', done_at = now(), session_id = s.id where id = s.plan_item_id and status = 'planned';
      perform lessons.settle(s);
      perform lessons.bump(s);
    end if;
    return jsonb_build_object('ended', true);

  when 'sessions' then
    perform lessons.teacher();
    return (select coalesce(jsonb_agg(lessons.session_json(z) || jsonb_build_object(
        'people', (select count(*) from lessons.participants y where y.session_id = z.id and not y.removed),
        'answers', (select count(*) from lessons.answers y where y.session_id = z.id and y.status = 'submitted'),
        'to_mark', (select count(*) from lessons.answers y where y.session_id = z.id and y.status = 'submitted' and y.auto_marks is null and y.teacher_marks is null)
      ) order by z.started_at desc), '[]') from (select * from lessons.sessions z where z.teacher_id = uid order by z.started_at desc limit 60) z);

  when 'delete_session' then
    s := lessons.session((p ->> 'id')::uuid);
    delete from lessons.sessions where id = s.id;
    return jsonb_build_object('deleted', true);

  -- ------------------------------------------------------------- pupils
  -- By id for a class member, by code for anyone the teacher lets in.
  when 'join' then
    if public.is_teacher() then perform lessons.fail('You are signed in as a teacher. Pupils join with their own accounts.'); end if;
    if p ->> 'code' is not null then
      if (select count(*) from lessons.join_attempts z where z.user_id = uid and z.at > now() - interval '10 minutes') >= 12 then
        return jsonb_build_object('join_error', 'Too many attempts. Wait a few minutes and try again.');
      end if;
      select * into s from lessons.sessions z where z.code = regexp_replace(p ->> 'code', '\D', '', 'g') and z.status = 'active' and z.expires_at > now();
      if s.id is null then
        insert into lessons.join_attempts (user_id) values (uid);
        return jsonb_build_object('join_error', 'Check the code. No lesson is using that code now.');
      end if;
    else
      select * into s from lessons.sessions z where z.id = (p ->> 'id')::uuid;
    end if;
    select * into part from lessons.participants z where z.session_id = s.id and z.user_id = uid;
    if s.id is null or (part.user_id is null and p ->> 'code' is null
        and not exists (select 1 from labs.class_members m where m.class_id = s.class_id and m.user_id = uid)) then
      perform lessons.fail('Lesson not found. Ask your teacher for the code.');
    end if;
    if part.removed then return jsonb_build_object('join_error', 'Your teacher has removed you from this lesson.'); end if;
    if part.user_id is null then
      if s.status <> 'active' then return jsonb_build_object('join_error', 'This lesson has ended.'); end if;
      if s.join_locked then return jsonb_build_object('join_error', 'Your teacher has locked this lesson. Ask them to let you in.'); end if;
      if (select count(*) from lessons.participants z where z.session_id = s.id and not z.removed) >= 100 then
        return jsonb_build_object('join_error', 'This lesson is full.');
      end if;
      if exists (select 1 from auth.users z where z.id = uid and z.email_confirmed_at is not null and not z.is_anonymous) then
        nm := homework.name_of(homework.named());
      elsif s.guests then
        nm := whiteboard.clean_name(p ->> 'name');
        if exists (select 1 from lessons.participants z where z.session_id = s.id and lower(z.display_name) = lower(nm)) then
          return jsonb_build_object('join_error', 'Someone here already uses that name. Add an initial.');
        end if;
      else
        return jsonb_build_object('join_error', 'Sign in with your pupil account to join this lesson.', 'sign_in', true);
      end if;
      insert into lessons.participants (session_id, user_id, display_name, guest)
      values (s.id, uid, left(nm, 60), not exists (select 1 from auth.users z where z.id = uid and z.email_confirmed_at is not null))
      on conflict (session_id, user_id) do nothing;
      if s.board_session is not null then perform lessons.seat(s, uid, nm); end if;
      perform whiteboard.nudge(s.teacher_topic, 'joined');
    end if;
    return jsonb_build_object('id', s.id, 'title', s.title);

  when 'state' then
    select * into part from lessons.participants z where z.session_id = (p ->> 'id')::uuid and z.user_id = uid and not z.removed;
    if part.user_id is null then perform lessons.fail('You are not in this lesson. Join again.'); end if;
    select * into s from lessons.sessions z where z.id = part.session_id;
    if part.last_seen < now() - interval '20 seconds' then
      update lessons.participants set last_seen = now() where session_id = s.id and user_id = uid;
    end if;
    select * into b from lessons.session_blocks z where z.id = s.current_block;
    -- Changes when the teacher acts, marks this pupil's work, or a clock locks
    -- the activity. The pupil's own saves do not change it.
    stamp := s.rev || '.' || coalesce((select extract(epoch from max(z.marked_at))::text from lessons.answers z where z.session_id = s.id and z.user_id = uid), '')
          || '.' || (s.status = 'active' and s.expires_at > now())::int
          || '.' || (coalesce((b.settings ->> 'autolock')::boolean, false) and b.timer ->> 'state' = 'running' and lessons.timer_left(b.timer) < -2)::int;
    if stamp = p ->> 'stamp' then return jsonb_build_object('stamp', stamp, 'server_time', now(), 'teacher', s.teacher_seen > now() - interval '60 seconds'); end if;
    return jsonb_build_object('stamp', stamp, 'server_time', now(), 'teacher', s.teacher_seen > now() - interval '60 seconds', 'topic', s.class_topic,
      'id', s.id, 'title', s.title, 'kind', s.kind, 'status', lessons.session_json(s) ->> 'status', 'class', lessons.session_json(s) ->> 'class',
      'name', part.display_name, 'work_until', s.work_until,
      'step', (select count(*) from lessons.session_blocks z where z.session_id = s.id and z.position <= b.position),
      'steps', (select count(*) from lessons.session_blocks z where z.session_id = s.id),
      'focus', s.view -> 'item',
      'board', s.board_open and s.status = 'active',
      'block', case when s.status = 'active' then
          case when coalesce(b.settings ->> 'show', 'all') <> 'all' then jsonb_build_object('id', b.id, 'type', b.type, 'title', '', 'instructions', '', 'content', '{}'::jsonb, 'timer', b.timer, 'show', b.settings ->> 'show')
               else lessons.block_public(b) || jsonb_build_object('answers', coalesce(b.settings ->> 'answers', 'teacher'),
                      'can_edit', coalesce((b.settings ->> 'can_edit')::boolean, true) and coalesce(b.settings ->> 'answers', '') <> 'on_submit',
                      'support', coalesce(b.settings ->> 'support', 'none'), 'items', lessons.pupil_items(s, b, uid)) end end,
      'workbooks', (select coalesce(jsonb_agg(lessons.block_public(z) || jsonb_build_object('can_edit', true, 'answers', coalesce(z.settings ->> 'answers', 'teacher'),
                      'support', coalesce(z.settings ->> 'support', 'none'), 'items', lessons.pupil_items(s, z, uid)) order by z.position), '[]')
                      from lessons.session_blocks z where z.session_id = s.id and z.type = 'workbook' and z.opened_at is not null
                       and (z.id <> s.current_block or s.status = 'ended')));

  when 'save', 'submit' then
    select * into part from lessons.participants z where z.session_id = (p ->> 'id')::uuid and z.user_id = uid and not z.removed;
    if part.user_id is null then perform lessons.fail('You are not in this lesson. Join again.'); end if;
    select * into s from lessons.sessions z where z.id = part.session_id;
    select * into i from lessons.items z where z.id = (p ->> 'item')::uuid and z.session_id = s.id;
    if i.id is null then perform lessons.fail('Question not found.'); end if;
    select * into b from lessons.session_blocks z where z.id = i.block_id;
    if coalesce(b.settings ->> 'show', 'all') <> 'all' then perform lessons.fail('Question not found.'); end if;
    if (p ->> 'attempt')::int is distinct from i.round then perform lessons.fail('Your teacher has moved on. This page now shows the current question.'); end if;
    if lessons.closed(s, b, i) then perform lessons.fail('This activity is locked, so answers cannot change.'); end if;
    if octet_length((p -> 'response')::text) > 200000 or (i.kind in ('question', 'sql') and octet_length((p -> 'response')::text) > 20000) then
      perform lessons.fail('This answer is too large to save.');
    end if;
    select * into a from lessons.answers z where z.item_id = i.id and z.user_id = uid and z.attempt = i.round for update;
    if a.status = 'submitted' then
      -- A repeated click or a retry is not an error.
      if a.response = p -> 'response' then return jsonb_build_object('status', 'submitted'); end if;
      if lessons.shown(b, i, true, false) then perform lessons.fail('The answer has been shown, so this one cannot change.'); end if;
      if b.type <> 'workbook' and not coalesce((b.settings ->> 'can_edit')::boolean, true) then perform lessons.fail('Your answer has been sent, so it cannot change.'); end if;
    elsif i.revealed or b.answers_out then
      perform lessons.fail('The answer has been shown, so this one cannot change.');
    end if;
    -- LogicCraft circuits are marked again here. Other labs are marked in the
    -- pupil's browser, and the teacher's page says so.
    n := null;
    if i.kind = 'activity' and p #> '{response,result}' is not null then
      select z.key into x from labs.activity_keys z where z.activity_id = i.body ->> 'id' and z.version = (i.body ->> 'version')::int;
      n := least(i.marks, greatest(0, case when x ->> 'kind' = 'logic' then (labs.mark_logic(p #> '{response,artefact}', x) ->> 'score')::int
                                          else coalesce((p #>> '{response,result,score}')::int, 0) end));
    elsif i.kind = 'craft' and p #> '{response,score}' is not null then
      n := least(i.marks, greatest(0, coalesce((p #>> '{response,score}')::int, 0)));
    end if;
    insert into lessons.answers (item_id, user_id, attempt, session_id, response, status, submitted_at, auto_marks)
    values (i.id, uid, i.round, s.id, p -> 'response', case when action = 'submit' then 'submitted' else 'draft' end, case when action = 'submit' then now() end, n)
    on conflict (item_id, user_id, attempt) do update set response = excluded.response, status = excluded.status, submitted_at = excluded.submitted_at,
      auto_in = false, auto_marks = excluded.auto_marks, returned = case when excluded.status = 'submitted' then false else lessons.answers.returned end, touched_at = clock_timestamp();
    if action = 'submit' then perform whiteboard.nudge(s.teacher_topic, 'answer'); end if;
    -- On-submit feedback comes back with the reply.
    return jsonb_build_object('status', case when action = 'submit' then 'submitted' else 'draft' end)
      || case when action = 'submit' and lessons.shown(b, i, true, false) then jsonb_build_object('refresh', true) else '{}' end;

  -- This pupil's seat on the linked whiteboard, so there is no code to type.
  when 'seat' then
    select * into part from lessons.participants z where z.session_id = (p ->> 'id')::uuid and z.user_id = uid and not z.removed;
    if part.user_id is null then perform lessons.fail('You are not in this lesson. Join again.'); end if;
    select * into s from lessons.sessions z where z.id = part.session_id;
    if s.board_session is null or not s.board_open then return null; end if;
    perform lessons.seat(s, uid, part.display_name);
    tok := whiteboard.secret();
    update whiteboard.participants set token_hash = whiteboard.hash(tok), last_seen = now()
     where session_id = s.board_session and user_id = uid and status <> 'removed';
    return jsonb_build_object('token', tok, 'name', part.display_name, 'title', s.title);

  -- Everything for My classroom on the pupil dashboard.
  when 'mine' then
    return jsonb_build_object(
      'today', (select coalesce(jsonb_agg(jsonb_build_object('title', d.title, 'kind', d.kind, 'class', y.name, 'status', d.status) order by y.name, d.slot), '[]')
                  from lessons.dated d join labs.classes y on y.id = d.class_id join labs.class_members m on m.class_id = y.id and m.user_id = uid
                 where d.on_date = (now() at time zone 'Europe/London')::date and d.kind in ('lesson', 'assessment', 'revision')),
      'live', (select coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'title', z.title, 'kind', z.kind, 'class', y.name, 'started_at', z.started_at) order by z.started_at desc), '[]')
                 from lessons.sessions z join labs.classes y on y.id = z.class_id join labs.class_members m on m.class_id = y.id and m.user_id = uid
                where z.status = 'active' and z.expires_at > now()
                  and not exists (select 1 from lessons.participants q where q.session_id = z.id and q.user_id = uid and q.removed)),
      'previous', (select coalesce(jsonb_agg(q.j order by q.at desc), '[]') from (
          select z.started_at as at, jsonb_build_object('id', z.id, 'title', z.title, 'kind', z.kind, 'at', z.started_at,
              'class', (select y.name from labs.classes y where y.id = z.class_id), 'status', z.status,
              'workbook', exists (select 1 from lessons.session_blocks y where y.session_id = z.id and y.type = 'workbook' and y.opened_at is not null),
              'workbook_open', exists (select 1 from lessons.session_blocks y where y.session_id = z.id and y.type = 'workbook' and y.opened_at is not null and not y.locked)
                               and (z.status = 'active' or coalesce(z.work_until, z.ended_at) > now()),
              'work_until', z.work_until,
              'returned', (select count(*) from lessons.answers y where y.session_id = z.id and y.user_id = uid and y.returned),
              'comments', (select count(*) from lessons.answers y where y.session_id = z.id and y.user_id = uid and y.comment <> '')) as j
            from lessons.participants m join lessons.sessions z on z.id = m.session_id
           where m.user_id = uid and not m.removed order by z.started_at desc limit 40) q),
      'feedback', (select coalesce(jsonb_agg(q.j order by q.at desc), '[]') from (
          select z.marked_at as at, jsonb_build_object('session', z.session_id, 'title', y.title, 'task', left(coalesce(i.body ->> 'prompt', i.body ->> 'title', ''), 160),
              'comment', z.comment, 'returned', z.returned, 'at', z.marked_at) as j
            from lessons.answers z join lessons.items i on i.id = z.item_id join lessons.sessions y on y.id = z.session_id
           where z.user_id = uid and (z.comment <> '' or z.returned) order by z.marked_at desc limit 12) q));

  -- One finished lesson as the pupil may see it: their work, comments, and the
  -- answers that were released.
  when 'review' then
    select * into part from lessons.participants z where z.session_id = (p ->> 'id')::uuid and z.user_id = uid and not z.removed;
    if part.user_id is null then perform lessons.fail('Lesson not found.'); end if;
    select * into s from lessons.sessions z where z.id = part.session_id;
    return jsonb_build_object('id', s.id, 'title', s.title, 'at', s.started_at, 'class', lessons.session_json(s) ->> 'class', 'status', s.status,
      'blocks', (select coalesce(jsonb_agg(lessons.block_public(z) || jsonb_build_object('support', coalesce(z.settings ->> 'support', 'none'), 'can_edit', false,
           'answers', coalesce(z.settings ->> 'answers', 'teacher'), 'items', lessons.pupil_items(s, z, uid)) order by z.position), '[]')
         from lessons.session_blocks z where z.session_id = s.id and z.opened_at is not null and coalesce(z.settings ->> 'show', 'all') = 'all'
          and z.type not in ('title', 'homework')));

  else
    perform lessons.fail('Unknown action.');
  end case;
  return null;
end $$;

revoke all on all functions in schema lessons from public, anon, authenticated;
do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = 'lessons' loop
    execute format('alter table lessons.%I enable row level security', t.tablename);
  end loop;
end $$;
revoke all on all tables in schema lessons from public, anon, authenticated;
revoke all on function public.lesson_live(text, jsonb) from public, anon;
grant execute on function public.lesson_live(text, jsonb) to authenticated;

-- ----------------------------------------------------------------- storage
-- Private bucket.  <teacher>/<resource>/original.pptx, slide-1.webp ...
--                  work/<session>/<item>/<pupil>/<file>
-- Teachers reach their own folder. A pupil reads a file only while an activity
-- that shows it is open to them, so hidden and later slides stay private.
create or replace function public.lesson_file_visible(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from lessons.participants m join lessons.sessions s on s.id = m.session_id
      join lessons.session_blocks b on b.session_id = s.id and b.opened_at is not null and coalesce(b.settings ->> 'show', 'all') = 'all'
     where m.user_id = auth.uid() and not m.removed
       and (b.content #>> '{slide,path}' = path or b.content ->> 'image' = path
            or exists (select 1 from lessons.items i where i.block_id = b.id and i.body -> 'assets' @> jsonb_build_array(jsonb_build_object('src', 'lesson:' || path)))
            or exists (select 1 from jsonb_array_elements(case when jsonb_typeof(b.content -> 'links') = 'array' then b.content -> 'links' else '[]' end) f where f ->> 'path' = path)))
    or exists (select 1 from lessons.sessions s where s.teacher_id = auth.uid() and split_part(path, '/', 1) = 'work' and s.id::text = split_part(path, '/', 2));
$$;
create or replace function public.lesson_file_accepted(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select split_part(path, '/', 1) = 'work' and split_part(path, '/', 4) = auth.uid()::text and split_part(path, '/', 5) <> ''
     and exists (select 1 from lessons.items i join lessons.sessions s on s.id = i.session_id join lessons.session_blocks b on b.id = i.block_id
                  join lessons.participants m on m.session_id = s.id and m.user_id = auth.uid() and not m.removed
                 where s.id::text = split_part(path, '/', 2) and i.id::text = split_part(path, '/', 3) and i.kind = 'file' and not lessons.closed(s, b, i));
$$;
revoke all on function public.lesson_file_visible(text) from public, anon;
revoke all on function public.lesson_file_accepted(text) from public, anon;
grant execute on function public.lesson_file_visible(text), public.lesson_file_accepted(text) to authenticated;

do $$ begin
  if to_regclass('storage.buckets') is null then return; end if;
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('lesson-files', 'lesson-files', false, 41943040, array['application/pdf',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'image/png', 'image/jpeg', 'image/webp', 'text/plain', 'text/csv',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
  on conflict (id) do nothing;
  drop policy if exists "Lesson files: teachers keep their own" on storage.objects;
  create policy "Lesson files: teachers keep their own" on storage.objects for all to authenticated
    using (bucket_id = 'lesson-files' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.is_teacher()))
    with check (bucket_id = 'lesson-files' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.is_teacher()));
  drop policy if exists "Lesson files: seen in class" on storage.objects;
  create policy "Lesson files: seen in class" on storage.objects for select to authenticated
    using (bucket_id = 'lesson-files' and (public.lesson_file_visible(name) or (split_part(name, '/', 1) = 'work' and split_part(name, '/', 4) = (select auth.uid())::text)));
  drop policy if exists "Lesson files: pupils hand in work" on storage.objects;
  create policy "Lesson files: pupils hand in work" on storage.objects for insert to authenticated
    with check (bucket_id = 'lesson-files' and public.lesson_file_accepted(name));
end $$;

-- Retention: a session and its answers are removed a year after it ends.
create or replace function lessons.purge() returns void
language sql security definer set search_path = '' as $$
  delete from lessons.sessions where coalesce(ended_at, expires_at) < now() - interval '1 year';
  delete from lessons.join_attempts where at < now() - interval '1 day';
$$;
revoke all on function lessons.purge() from public, anon, authenticated;
-- Then schedule it once: select cron.schedule('lessons-retention', '50 3 * * *', 'select lessons.purge()');
