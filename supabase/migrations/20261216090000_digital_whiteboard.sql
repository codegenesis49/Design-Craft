-- Digital Whiteboard (Phase 1): live classroom mini-whiteboards.
--
-- Same security model as ITCraft Live. Every table lives in the private
-- whiteboard schema, which is not exposed through the Data API. RLS is enabled
-- with no client policies, so the only way in is public.whiteboard(action,
-- payload): a SECURITY DEFINER function with an empty search path that checks
-- the caller on every request.
--   * Teachers (public.is_teacher()) create and control only their own sessions.
--   * Pupils join with a six-digit code and a display name. They receive a
--     random participant token; only its SHA-256 hash is stored. The token,
--     never the display name, identifies the pupil, and only for one session.
--   * Pupils receive only the current published question, their own response,
--     their own feedback and, once revealed, the model answer. Draft
--     questions, answer keys, other pupils' answers and assessments never
--     leave the server for a pupil.
--   * Responses are stored per round and per attempt. Clearing boards opens a
--     new round; a revision opens a new attempt. Nothing is overwritten.
--   * Real-time: the function sends small "something changed" broadcasts on
--     unguessable channel names (no data in the message); clients then fetch
--     their state through this function. Polling remains as the fallback.

create schema if not exists whiteboard;
revoke all on schema whiteboard from public, anon, authenticated;

create table whiteboard.sessions (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  class_name text not null default '' check (char_length(class_name) <= 60),
  subject text not null default '' check (char_length(subject) <= 60),
  topic text not null default '' check (char_length(topic) <= 120),
  code text not null check (code ~ '^[0-9]{6}$'),
  status text not null default 'active' check (status in ('active', 'ended')),
  join_locked boolean not null default false,
  approval_required boolean not null default false,
  participant_limit int not null default 40 check (participant_limit between 1 and 100),
  -- live: teacher sees boards as pupils type; submitted: teacher sees answers
  -- once submitted; show_me: answers stay hidden until Show Responses.
  visibility text not null default 'submitted' check (visibility in ('live', 'submitted', 'show_me')),
  reveal_policy text not null default 'teacher' check (reveal_policy in ('teacher', 'all_submitted', 'individual')),
  retention_days int not null default 30 check (retention_days between 1 and 365),
  current_round_id uuid,
  projection jsonb not null default '{}'::jsonb,
  class_topic text not null,
  teacher_topic text not null,
  teacher_seen timestamptz not null default now(),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '12 hours',
  ended_at timestamptz
);
create unique index sessions_active_code on whiteboard.sessions (code) where status = 'active';
create index on whiteboard.sessions (teacher_id, created_at desc);

create table whiteboard.participants (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references whiteboard.sessions (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  display_name text not null,
  token_hash bytea not null unique,
  status text not null default 'active' check (status in ('pending', 'active', 'removed')),
  joined_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);
create index on whiteboard.participants (session_id);
create unique index participants_name on whiteboard.participants (session_id, lower(display_name)) where status <> 'removed';
create unique index participants_user on whiteboard.participants (session_id, user_id) where user_id is not null and status <> 'removed';

create table whiteboard.questions (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references whiteboard.sessions (id) on delete cascade,
  origin text not null default 'teacher' check (origin in ('teacher', 'followup')),
  text text not null check (char_length(text) between 1 and 2000),
  response_type text not null default 'free_text' check (response_type in ('free_text')),
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz
);
create index on whiteboard.questions (session_id);

-- Kept apart from questions so that no pupil-facing query can select it by accident.
create table whiteboard.answer_keys (
  question_id uuid primary key references whiteboard.questions (id) on delete cascade,
  model_answer text not null default '' check (char_length(model_answer) <= 2000),
  explanation text not null default '' check (char_length(explanation) <= 3000)
);

create table whiteboard.rounds (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references whiteboard.sessions (id) on delete cascade,
  number int not null,
  kind text not null default 'class' check (kind in ('class', 'followup')),
  question_id uuid references whiteboard.questions (id) on delete set null,  -- null: blank Quick Whiteboard
  parent_response_id uuid,
  status text not null default 'open' check (status in ('open', 'locked', 'closed')),
  responses_visible boolean not null default true,
  answer_revealed boolean not null default false,
  opened_at timestamptz not null default now(),
  locked_at timestamptz,
  closed_at timestamptz,
  unique (session_id, number)
);
alter table whiteboard.sessions
  add constraint sessions_current_round foreign key (current_round_id)
  references whiteboard.rounds (id) on delete set null deferrable initially deferred;

create table whiteboard.round_recipients (
  round_id uuid not null references whiteboard.rounds (id) on delete cascade,
  participant_id uuid not null references whiteboard.participants (id) on delete cascade,
  primary key (round_id, participant_id)
);
create index on whiteboard.round_recipients (participant_id);

create table whiteboard.responses (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references whiteboard.rounds (id) on delete cascade,
  participant_id uuid not null references whiteboard.participants (id) on delete cascade,
  attempt int not null default 1 check (attempt between 1 and 20),
  content text not null default '' check (char_length(content) <= 5000),
  status text not null default 'draft' check (status in ('draft', 'submitted')),
  version int not null default 1,
  updated_at timestamptz not null default now(),
  submitted_at timestamptz,
  unique (round_id, participant_id, attempt)
);
alter table whiteboard.rounds
  add constraint rounds_parent_response foreign key (parent_response_id)
  references whiteboard.responses (id) on delete set null;

create table whiteboard.feedback (
  response_id uuid primary key references whiteboard.responses (id) on delete cascade,
  assessment text not null default 'not_assessed'
    check (assessment in ('not_assessed', 'correct', 'partial', 'incorrect', 'probe')),
  comment text not null default '' check (char_length(comment) <= 1000),
  revision_note text not null default '' check (char_length(revision_note) <= 1000),
  updated_at timestamptz not null default now()
);

create table whiteboard.join_attempts (
  id bigserial primary key,
  client text not null,
  ok boolean not null,
  at timestamptz not null default now()
);
create index on whiteboard.join_attempts (client, at);

do $$
declare t text;
begin
  foreach t in array array['sessions', 'participants', 'questions', 'answer_keys', 'rounds',
    'round_recipients', 'responses', 'feedback', 'join_attempts']
  loop
    execute format('alter table whiteboard.%I enable row level security', t);
    execute format('revoke all on whiteboard.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- ------------------------------------------------------------------ helpers
create or replace function whiteboard.fail(message text) returns void
language plpgsql set search_path = '' as $$
begin
  raise exception '%', message using errcode = 'P0001';
end $$;

create or replace function whiteboard.hash(token text) returns bytea
language sql immutable set search_path = '' as $$
  select pg_catalog.sha256(pg_catalog.convert_to(coalesce(token, ''), 'UTF8'));
$$;

create or replace function whiteboard.secret() returns text
language sql volatile set search_path = '' as $$
  select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
$$;

create or replace function whiteboard.clean_name(name text) returns text
language plpgsql immutable set search_path = '' as $$
declare n text := regexp_replace(btrim(coalesce(name, '')), '\s+', ' ', 'g');
begin
  if char_length(n) < 2 or char_length(n) > 24 or n !~ '^[[:alpha:][:digit:] ._''-]+$' then
    perform whiteboard.fail('Use a name of 2 to 24 letters, numbers or spaces.');
  end if;
  if lower(n) ~ '(fuck|shit|cunt|bitch|bastard|wank|dick|piss|slag|twat|nigg|fag|retard|porn|sex)' then
    perform whiteboard.fail('Choose a different name.');
  end if;
  return n;
end $$;

create or replace function whiteboard.clean_text(value text, max_len int) returns text
language sql immutable set search_path = '' as $$
  -- Strip control characters other than tab and newline; keep the text as typed.
  select left(regexp_replace(coalesce(value, ''), '[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]', '', 'g'), max_len);
$$;

-- Best-effort "state changed" broadcast. Carries no classroom data.
create or replace function whiteboard.nudge(topic text, event text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if to_regprocedure('realtime.send(jsonb, text, text, boolean)') is not null then
    execute 'select realtime.send($1, $2, $3, false)'
      using jsonb_build_object('at', extract(epoch from now())), event, topic;
  end if;
exception when others then
  null; -- clients keep polling, so a failed nudge only delays an update
end $$;

create or replace function whiteboard.require_teacher() returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_teacher() then
    perform whiteboard.fail('Teacher access is required.');
  end if;
  return auth.uid();
end $$;

create or replace function whiteboard.tick(s whiteboard.sessions) returns whiteboard.sessions
language plpgsql security definer set search_path = '' as $$
begin
  if s.status = 'active' and now() > s.expires_at then
    update whiteboard.rounds set status = 'closed', closed_at = coalesce(closed_at, now())
     where session_id = s.id and status <> 'closed';
    update whiteboard.sessions set status = 'ended', ended_at = coalesce(ended_at, now())
     where id = s.id returning * into s;
  end if;
  return s;
end $$;

-- The caller's own session (teachers only).
create or replace function whiteboard.own(session_id uuid) returns whiteboard.sessions
language plpgsql security definer set search_path = '' as $$
declare s whiteboard.sessions;
begin
  select * into s from whiteboard.sessions x
   where x.id = session_id and x.teacher_id = whiteboard.require_teacher();
  if s.id is null then perform whiteboard.fail('Whiteboard session not found.'); end if;
  return whiteboard.tick(s);
end $$;

create or replace function whiteboard.pupil(token text) returns whiteboard.participants
language plpgsql security definer set search_path = '' as $$
declare p whiteboard.participants;
begin
  select * into p from whiteboard.participants
   where token_hash = whiteboard.hash(token) and status <> 'removed';
  if p.id is null then
    perform whiteboard.fail('You are no longer in this whiteboard session. Join again with the code.');
  end if;
  if p.last_seen < now() - interval '3 seconds' then
    update whiteboard.participants set last_seen = now() where id = p.id;
  end if;
  return p;
end $$;

create or replace function whiteboard.random_code() returns text
language plpgsql set search_path = '' as $$
declare candidate text;
begin
  for i in 1..50 loop
    candidate := lpad((floor(random() * 900000) + 100000)::int::text, 6, '0');
    if not exists (select 1 from whiteboard.sessions s where s.code = candidate and s.status = 'active') then
      return candidate;
    end if;
  end loop;
  perform whiteboard.fail('Could not create a join code. Try again.');
end $$;

-- Pupils who should answer a round: recipients for a follow-up, everyone
-- active for a class round.
create or replace function whiteboard.audience(r whiteboard.rounds) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select p.id from whiteboard.participants p
   where p.session_id = r.session_id and p.status = 'active'
     and (r.kind = 'class' or exists (select 1 from whiteboard.round_recipients x
                                        where x.round_id = r.id and x.participant_id = p.id));
$$;

-- "Reveal after all active pupils submit": every connected pupil in the
-- audience has submitted. Disconnected pupils do not block the reveal.
create or replace function whiteboard.maybe_reveal(rid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r whiteboard.rounds; s whiteboard.sessions; waiting int; done int;
begin
  select * into r from whiteboard.rounds where id = rid;
  select * into s from whiteboard.sessions where id = r.session_id;
  if r.id is null or r.answer_revealed or s.reveal_policy <> 'all_submitted' or r.question_id is null then return; end if;
  select count(*) filter (where not submitted and connected), count(*) filter (where submitted)
    into waiting, done
    from (select a.id,
                 p.last_seen > now() - interval '20 seconds' as connected,
                 exists (select 1 from whiteboard.responses x where x.round_id = r.id and x.participant_id = a.id
                           and x.status = 'submitted'
                           and x.attempt = (select max(y.attempt) from whiteboard.responses y
                                             where y.round_id = r.id and y.participant_id = a.id)) as submitted
            from whiteboard.audience(r) a(id) join whiteboard.participants p on p.id = a.id) t;
  if done > 0 and waiting = 0 then
    update whiteboard.rounds set answer_revealed = true where id = r.id;
    perform whiteboard.nudge(s.class_topic, 'state');
  end if;
end $$;

create or replace function whiteboard.key_json(qid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('model_answer', coalesce(k.model_answer, ''), 'explanation', coalesce(k.explanation, ''))
    from (select 1) one left join whiteboard.answer_keys k on k.question_id = qid;
$$;

-- What one pupil may see of one round.
create or replace function whiteboard.pupil_round(r whiteboard.rounds, pid uuid, policy text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  q whiteboard.questions;
  mine whiteboard.responses;
  fb whiteboard.feedback;
  revealed boolean;
begin
  if r.id is null then return null; end if;
  select * into q from whiteboard.questions where id = r.question_id and status = 'published';
  select * into mine from whiteboard.responses
   where round_id = r.id and participant_id = pid order by attempt desc limit 1;
  select * into fb from whiteboard.feedback where response_id = mine.id;
  revealed := q.id is not null and (r.answer_revealed
              or (policy = 'individual' and mine.status = 'submitted'));
  return jsonb_build_object(
    'id', r.id, 'number', r.number, 'kind', r.kind, 'status', r.status,
    'question', case when q.id is not null then jsonb_build_object('id', q.id, 'text', q.text, 'type', q.response_type) end,
    'answer', case when revealed then whiteboard.key_json(q.id) end,
    'response', case when mine.id is not null then jsonb_build_object(
        'id', mine.id, 'attempt', mine.attempt, 'content', mine.content, 'status', mine.status,
        'version', mine.version, 'submitted_at', mine.submitted_at,
        'original', case when mine.attempt > 1 then (select x.content from whiteboard.responses x
                     where x.round_id = r.id and x.participant_id = pid and x.attempt = 1) end) end,
    -- Only private feedback written for this pupil; never the assessment label.
    'feedback', coalesce((select jsonb_agg(jsonb_build_object('attempt', x.attempt, 'comment', f.comment,
                     'revision_note', f.revision_note) order by x.attempt)
                   from whiteboard.responses x join whiteboard.feedback f on f.response_id = x.id
                  where x.round_id = r.id and x.participant_id = pid
                    and (f.comment <> '' or f.revision_note <> '')), '[]'::jsonb));
end $$;

-- Every attempt of every pupil in a round, as the teacher sees it.
create or replace function whiteboard.teacher_responses(r whiteboard.rounds, s whiteboard.sessions, history boolean)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', x.id, 'participant_id', x.participant_id, 'attempt', x.attempt, 'status', x.status,
      'version', x.version, 'updated_at', x.updated_at, 'submitted_at', x.submitted_at,
      'writing', x.status = 'draft' and x.content <> '' and x.updated_at > now() - interval '6 seconds',
      'length', char_length(x.content),
      -- Hidden (Show Me) responses send status only. Drafts are shown only in Live Writing.
      'content', case when history or (r.responses_visible and (x.status = 'submitted' or s.visibility = 'live'))
                      then x.content end,
      'assessment', coalesce(f.assessment, 'not_assessed'),
      'comment', coalesce(f.comment, ''),
      'revision_note', coalesce(f.revision_note, ''))
    order by x.participant_id, x.attempt), '[]'::jsonb)
  from whiteboard.responses x left join whiteboard.feedback f on f.response_id = x.id
  where x.round_id = r.id;
$$;

create or replace function whiteboard.round_json(r whiteboard.rounds, s whiteboard.sessions, history boolean)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', r.id, 'number', r.number, 'kind', r.kind, 'status', r.status,
    'responses_visible', r.responses_visible, 'answer_revealed', r.answer_revealed,
    'opened_at', r.opened_at, 'parent_response_id', r.parent_response_id,
    'question', (select jsonb_build_object('id', q.id, 'text', q.text, 'type', q.response_type, 'origin', q.origin)
                        || whiteboard.key_json(q.id)
                   from whiteboard.questions q where q.id = r.question_id),
    'recipients', (select coalesce(jsonb_agg(x.participant_id), '[]'::jsonb)
                     from whiteboard.round_recipients x where x.round_id = r.id),
    'responses', whiteboard.teacher_responses(r, s, history));
$$;

create or replace function whiteboard.open_round(s whiteboard.sessions, qid uuid) returns whiteboard.rounds
language plpgsql security definer set search_path = '' as $$
declare r whiteboard.rounds;
begin
  update whiteboard.rounds set status = 'closed', closed_at = now()
   where session_id = s.id and kind = 'class' and status <> 'closed';
  insert into whiteboard.rounds (session_id, number, kind, question_id, responses_visible)
  values (s.id, coalesce((select max(number) from whiteboard.rounds where session_id = s.id), 0) + 1,
          'class', qid, s.visibility <> 'show_me')
  returning * into r;
  update whiteboard.sessions set current_round_id = r.id where id = s.id;
  return r;
end $$;

create or replace function whiteboard.session_json(s whiteboard.sessions) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', s.id, 'title', s.title, 'class_name', s.class_name, 'subject', s.subject, 'topic', s.topic,
    'code', s.code, 'status', s.status, 'join_locked', s.join_locked,
    'approval_required', s.approval_required, 'participant_limit', s.participant_limit,
    'visibility', s.visibility, 'reveal_policy', s.reveal_policy, 'retention_days', s.retention_days,
    'created_at', s.created_at, 'expires_at', s.expires_at, 'ended_at', s.ended_at,
    'projection', s.projection);
$$;

-- ------------------------------------------------------------------ API
create or replace function public.whiteboard(action text, payload jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  p jsonb := coalesce(payload, '{}'::jsonb);
  s whiteboard.sessions;
  r whiteboard.rounds;
  pl whiteboard.participants;
  q whiteboard.questions;
  resp whiteboard.responses;
  caller text;
  token text;
  name text;
  body text;
  n int;
  ids uuid[];
begin
  case action

  -- ---------------------------------------------------------- teacher
  when 'create_session' then
    uid := whiteboard.require_teacher();
    if (select count(*) from whiteboard.sessions where teacher_id = uid and created_at > now() - interval '1 hour') >= 30 then
      perform whiteboard.fail('Too many sessions created in the last hour.');
    end if;
    -- One active session per teacher keeps codes scarce; end the older ones.
    update whiteboard.rounds set status = 'closed', closed_at = now()
     where status <> 'closed' and session_id in (select id from whiteboard.sessions where teacher_id = uid and status = 'active');
    update whiteboard.sessions set status = 'ended', ended_at = now() where teacher_id = uid and status = 'active';
    insert into whiteboard.sessions (teacher_id, title, class_name, subject, topic, code, approval_required,
                                     participant_limit, visibility, reveal_policy, retention_days,
                                     class_topic, teacher_topic, expires_at)
    values (uid,
      left(coalesce(nullif(btrim(whiteboard.clean_text(p ->> 'title', 80)), ''), 'Whiteboard ' || to_char(now(), 'DD Mon HH24:MI')), 80),
      btrim(whiteboard.clean_text(p ->> 'class_name', 60)),
      btrim(whiteboard.clean_text(p ->> 'subject', 60)),
      btrim(whiteboard.clean_text(p ->> 'topic', 120)),
      whiteboard.random_code(),
      coalesce((p ->> 'approval_required')::boolean, false),
      least(greatest(coalesce((p ->> 'participant_limit')::int, 40), 1), 100),
      case when p ->> 'visibility' in ('live', 'submitted', 'show_me') then p ->> 'visibility' else 'submitted' end,
      case when p ->> 'reveal_policy' in ('teacher', 'all_submitted', 'individual') then p ->> 'reveal_policy' else 'teacher' end,
      least(greatest(coalesce((p ->> 'retention_days')::int, 30), 1), 365),
      'wb-' || whiteboard.secret(), 'wbt-' || whiteboard.secret(),
      now() + make_interval(hours => least(greatest(coalesce((p ->> 'expires_hours')::int, 12), 1), 24)))
    returning * into s;
    perform whiteboard.open_round(s, null);
    return jsonb_build_object('id', s.id, 'code', s.code);

  when 'sessions' then
    uid := whiteboard.require_teacher();
    return (select coalesce(jsonb_agg(jsonb_build_object(
        'id', x.id, 'title', x.title, 'class_name', x.class_name, 'topic', x.topic, 'code', x.code,
        'status', case when x.status = 'active' and x.expires_at < now() then 'ended' else x.status end,
        'created_at', x.created_at, 'ended_at', x.ended_at,
        'participants', (select count(*) from whiteboard.participants y where y.session_id = x.id and y.status <> 'removed'),
        'questions', (select count(*) from whiteboard.rounds y where y.session_id = x.id and y.question_id is not null))
      order by x.created_at desc), '[]'::jsonb)
      from (select * from whiteboard.sessions where teacher_id = uid order by created_at desc limit 50) x);

  when 'teacher_state' then
    s := whiteboard.own((p ->> 'id')::uuid);
    if s.teacher_seen < now() - interval '5 seconds' then
      update whiteboard.sessions set teacher_seen = now() where id = s.id;
    end if;
    select * into r from whiteboard.rounds where id = s.current_round_id;
    if r.id is not null and s.status = 'active' then
      perform whiteboard.maybe_reveal(r.id);
      select * into r from whiteboard.rounds where id = r.id;
    end if;
    return jsonb_build_object(
      'session', whiteboard.session_json(s),
      'teacher_topic', s.teacher_topic,
      'server_time', now(),
      'round', case when r.id is not null then whiteboard.round_json(r, s, false) end,
      'participants', (select coalesce(jsonb_agg(jsonb_build_object(
          'id', x.id, 'name', x.display_name, 'status', x.status, 'signed_in', x.user_id is not null,
          'connected', x.last_seen > now() - interval '15 seconds', 'joined_at', x.joined_at)
        order by x.joined_at), '[]'::jsonb)
        from whiteboard.participants x where x.session_id = s.id and x.status <> 'removed'),
      'questions', (select coalesce(jsonb_agg(jsonb_build_object(
          'id', x.id, 'text', x.text, 'status', x.status, 'type', x.response_type, 'updated_at', x.updated_at)
          || whiteboard.key_json(x.id) order by x.created_at), '[]'::jsonb)
        from whiteboard.questions x where x.session_id = s.id and x.origin = 'teacher'),
      'followups', (select coalesce(jsonb_agg(whiteboard.round_json(x, s, false) order by x.number), '[]'::jsonb)
        from whiteboard.rounds x where x.session_id = s.id and x.kind = 'followup' and x.status <> 'closed'));

  when 'update_session' then
    s := whiteboard.own((p ->> 'id')::uuid);
    if s.status <> 'active' then perform whiteboard.fail('This session has ended.'); end if;
    update whiteboard.sessions set
      title = coalesce(nullif(btrim(whiteboard.clean_text(p ->> 'title', 80)), ''), title),
      join_locked = coalesce((p ->> 'join_locked')::boolean, join_locked),
      approval_required = coalesce((p ->> 'approval_required')::boolean, approval_required),
      participant_limit = least(greatest(coalesce((p ->> 'participant_limit')::int, participant_limit), 1), 100),
      visibility = case when p ->> 'visibility' in ('live', 'submitted', 'show_me') then p ->> 'visibility' else visibility end,
      reveal_policy = case when p ->> 'reveal_policy' in ('teacher', 'all_submitted', 'individual') then p ->> 'reveal_policy' else reveal_policy end
     where id = s.id returning * into s;
    perform whiteboard.nudge(s.class_topic, 'state');
    return whiteboard.session_json(s);

  when 'save_question' then
    s := whiteboard.own((p ->> 'id')::uuid);
    if s.status <> 'active' then perform whiteboard.fail('This session has ended.'); end if;
    if btrim(coalesce(p ->> 'text', '')) = '' then perform whiteboard.fail('Type the question.'); end if;
    if p ? 'question_id' and p ->> 'question_id' is not null then
      select * into q from whiteboard.questions
       where id = (p ->> 'question_id')::uuid and session_id = s.id and origin = 'teacher';
      if q.id is null then perform whiteboard.fail('Question not found.'); end if;
      -- Published wording is fixed so recorded answers keep their question.
      update whiteboard.questions set
        text = case when status = 'draft' then whiteboard.clean_text(p ->> 'text', 2000) else text end,
        updated_at = now()
       where id = q.id returning * into q;
    else
      if (select count(*) from whiteboard.questions where session_id = s.id) >= 200 then
        perform whiteboard.fail('This session has reached 200 questions.');
      end if;
      insert into whiteboard.questions (session_id, text)
      values (s.id, whiteboard.clean_text(p ->> 'text', 2000)) returning * into q;
    end if;
    insert into whiteboard.answer_keys (question_id, model_answer, explanation)
    values (q.id, whiteboard.clean_text(p ->> 'model_answer', 2000), whiteboard.clean_text(p ->> 'explanation', 3000))
    on conflict (question_id) do update set model_answer = excluded.model_answer, explanation = excluded.explanation;
    if coalesce((p ->> 'publish')::boolean, false) then
      update whiteboard.questions set status = 'published', published_at = now() where id = q.id;
      r := whiteboard.open_round(s, q.id);
      perform whiteboard.nudge(s.class_topic, 'state');
    end if;
    return jsonb_build_object('question_id', q.id);

  when 'delete_question' then
    s := whiteboard.own((p ->> 'id')::uuid);
    delete from whiteboard.questions
     where id = (p ->> 'question_id')::uuid and session_id = s.id and status = 'draft';
    get diagnostics n = row_count;
    if n = 0 then perform whiteboard.fail('Only unpublished questions can be deleted.'); end if;
    return jsonb_build_object('deleted', true);

  when 'publish' then
    s := whiteboard.own((p ->> 'id')::uuid);
    if s.status <> 'active' then perform whiteboard.fail('This session has ended.'); end if;
    select * into q from whiteboard.questions
     where id = (p ->> 'question_id')::uuid and session_id = s.id and origin = 'teacher';
    if q.id is null then perform whiteboard.fail('Question not found.'); end if;
    update whiteboard.questions set status = 'published', published_at = coalesce(published_at, now()) where id = q.id;
    r := whiteboard.open_round(s, q.id);
    perform whiteboard.nudge(s.class_topic, 'state');
    return jsonb_build_object('round_id', r.id);

  when 'quick', 'clear' then
    -- quick: a blank board for a spoken question. clear: a new response round
    -- for the current question. Earlier rounds and responses are kept.
    s := whiteboard.own((p ->> 'id')::uuid);
    if s.status <> 'active' then perform whiteboard.fail('This session has ended.'); end if;
    select * into r from whiteboard.rounds where id = s.current_round_id;
    r := whiteboard.open_round(s, case when action = 'clear' then r.question_id end);
    perform whiteboard.nudge(s.class_topic, 'state');
    return jsonb_build_object('round_id', r.id);

  when 'lock', 'unlock', 'show', 'hide', 'reveal' then
    s := whiteboard.own((p ->> 'id')::uuid);
    if s.status <> 'active' then perform whiteboard.fail('This session has ended.'); end if;
    select * into r from whiteboard.rounds
     where id = coalesce((p ->> 'round_id')::uuid, s.current_round_id) and session_id = s.id and status <> 'closed';
    if r.id is null then perform whiteboard.fail('There is no open round.'); end if;
    if action = 'reveal' and r.question_id is null then
      perform whiteboard.fail('A Quick Whiteboard round has no model answer to reveal.');
    end if;
    update whiteboard.rounds set
      status = case action when 'lock' then 'locked' when 'unlock' then 'open' else status end,
      locked_at = case when action = 'lock' then now() else locked_at end,
      responses_visible = case action when 'show' then true when 'hide' then false else responses_visible end,
      answer_revealed = answer_revealed or action = 'reveal'
     where id = r.id;
    perform whiteboard.nudge(s.class_topic, 'state');
    return jsonb_build_object('ok', true);

  when 'feedback', 'request_revision' then
    select x.* into resp from whiteboard.responses x
      join whiteboard.rounds y on y.id = x.round_id
     where x.id = (p ->> 'response_id')::uuid;
    select * into r from whiteboard.rounds where id = resp.round_id;
    s := whiteboard.own(r.session_id);
    if resp.id is null then perform whiteboard.fail('Response not found.'); end if;
    insert into whiteboard.feedback (response_id, assessment, comment, revision_note)
    values (resp.id,
      case when p ->> 'assessment' in ('not_assessed', 'correct', 'partial', 'incorrect', 'probe') then p ->> 'assessment' else 'not_assessed' end,
      whiteboard.clean_text(p ->> 'comment', 1000),
      case when action = 'request_revision' then whiteboard.clean_text(p ->> 'note', 1000) else '' end)
    on conflict (response_id) do update set
      assessment = case when p ? 'assessment' and p ->> 'assessment' in ('not_assessed', 'correct', 'partial', 'incorrect', 'probe')
                        then p ->> 'assessment' else whiteboard.feedback.assessment end,
      comment = case when p ? 'comment' then excluded.comment else whiteboard.feedback.comment end,
      revision_note = case when action = 'request_revision' then excluded.revision_note else whiteboard.feedback.revision_note end,
      updated_at = now();
    if action = 'request_revision' then
      if s.status <> 'active' or r.status = 'closed' then
        perform whiteboard.fail('Revisions can only be requested in the current round.');
      end if;
      if resp.status <> 'submitted' or exists (select 1 from whiteboard.responses
           where round_id = resp.round_id and participant_id = resp.participant_id and attempt > resp.attempt) then
        perform whiteboard.fail('Request a revision of the latest submitted answer.');
      end if;
      -- A new attempt starting from the original text; the original is kept.
      insert into whiteboard.responses (round_id, participant_id, attempt, content)
      values (resp.round_id, resp.participant_id, resp.attempt + 1, resp.content);
    end if;
    perform whiteboard.nudge(s.class_topic, 'state');
    return jsonb_build_object('ok', true);

  when 'followup' then
    s := whiteboard.own((p ->> 'id')::uuid);
    if s.status <> 'active' then perform whiteboard.fail('This session has ended.'); end if;
    if btrim(coalesce(p ->> 'text', '')) = '' then perform whiteboard.fail('Type the follow-up question.'); end if;
    select coalesce(array_agg(x.id), '{}') into ids from whiteboard.participants x
     where x.session_id = s.id and x.status = 'active'
       and x.id::text in (select jsonb_array_elements_text(coalesce(p -> 'participant_ids', '[]'::jsonb)));
    if cardinality(ids) = 0 then perform whiteboard.fail('Choose at least one pupil.'); end if;
    insert into whiteboard.questions (session_id, origin, text, status, published_at)
    values (s.id, 'followup', whiteboard.clean_text(p ->> 'text', 2000), 'published', now()) returning * into q;
    insert into whiteboard.answer_keys (question_id, model_answer, explanation)
    values (q.id, whiteboard.clean_text(p ->> 'model_answer', 2000), whiteboard.clean_text(p ->> 'explanation', 3000));
    insert into whiteboard.rounds (session_id, number, kind, question_id, parent_response_id, responses_visible)
    values (s.id, coalesce((select max(number) from whiteboard.rounds where session_id = s.id), 0) + 1,
            'followup', q.id,
            (select x.id from whiteboard.responses x join whiteboard.rounds y on y.id = x.round_id
              where x.id = (p ->> 'response_id')::uuid and y.session_id = s.id),
            true)
    returning * into r;
    insert into whiteboard.round_recipients (round_id, participant_id) select r.id, unnest(ids);
    perform whiteboard.nudge(s.class_topic, 'state');
    return jsonb_build_object('round_id', r.id);

  when 'close_followup' then
    select * into r from whiteboard.rounds where id = (p ->> 'round_id')::uuid and kind = 'followup';
    s := whiteboard.own(r.session_id);
    update whiteboard.rounds set status = 'closed', closed_at = now() where id = r.id;
    perform whiteboard.nudge(s.class_topic, 'state');
    return jsonb_build_object('ok', true);

  when 'participant' then
    s := whiteboard.own((p ->> 'id')::uuid);
    select * into pl from whiteboard.participants
     where id = (p ->> 'participant_id')::uuid and session_id = s.id and status <> 'removed';
    if pl.id is null then perform whiteboard.fail('Pupil not found.'); end if;
    case p ->> 'op'
      when 'approve' then update whiteboard.participants set status = 'active' where id = pl.id;
      when 'remove' then update whiteboard.participants set status = 'removed' where id = pl.id;
      when 'rename' then
        begin
          update whiteboard.participants set display_name = whiteboard.clean_name(p ->> 'name') where id = pl.id;
        exception when unique_violation then
          perform whiteboard.fail('Another pupil already uses that name.');
        end;
      else perform whiteboard.fail('Unknown pupil action.');
    end case;
    perform whiteboard.nudge(s.class_topic, 'state');
    return jsonb_build_object('ok', true);

  when 'project' then
    s := whiteboard.own((p ->> 'id')::uuid);
    update whiteboard.sessions set projection = jsonb_build_object(
        'response_ids', coalesce((select jsonb_agg(x.id) from whiteboard.responses x
                                    join whiteboard.rounds y on y.id = x.round_id
                                   where y.session_id = s.id
                                     and x.id::text in (select jsonb_array_elements_text(coalesce(p -> 'response_ids', '[]'::jsonb)))), '[]'::jsonb),
        'show_answer', coalesce((p ->> 'show_answer')::boolean, false),
        'show_names', coalesce((p ->> 'show_names')::boolean, false))
     where id = s.id;
    perform whiteboard.nudge(s.teacher_topic, 'projection');
    return jsonb_build_object('ok', true);

  when 'projection' then
    -- The classroom display: no private feedback, no assessments, names only
    -- when the teacher chose to show them.
    s := whiteboard.own((p ->> 'id')::uuid);
    select * into r from whiteboard.rounds where id = s.current_round_id;
    return jsonb_build_object(
      'title', s.title, 'code', s.code, 'status', s.status, 'join_locked', s.join_locked,
      'teacher_topic', s.teacher_topic,
      'round', case when r.id is not null then jsonb_build_object(
          'number', r.number, 'status', r.status,
          'question', (select q2.text from whiteboard.questions q2 where q2.id = r.question_id),
          'answer', case when r.answer_revealed and coalesce((s.projection ->> 'show_answer')::boolean, false)
                         then whiteboard.key_json(r.question_id) end,
          'submitted', (select count(distinct x.participant_id) from whiteboard.responses x
                          join whiteboard.participants y on y.id = x.participant_id
                         where x.round_id = r.id and x.status = 'submitted' and y.status = 'active'),
          'participants', (select count(*) from whiteboard.participants y where y.session_id = s.id and y.status = 'active')) end,
      'responses', (select coalesce(jsonb_agg(jsonb_build_object(
            'label', case when coalesce((s.projection ->> 'show_names')::boolean, false) then y.display_name
                          else 'Response ' || chr(64 + o.i::int) end,
            'content', x.content) order by o.i), '[]'::jsonb)
          from jsonb_array_elements_text(coalesce(s.projection -> 'response_ids', '[]'::jsonb)) with ordinality o(rid, i)
          join whiteboard.responses x on x.id = o.rid::uuid
          join whiteboard.participants y on y.id = x.participant_id
         where o.i <= 26));

  when 'end' then
    s := whiteboard.own((p ->> 'id')::uuid);
    update whiteboard.rounds set status = 'closed', closed_at = coalesce(closed_at, now())
     where session_id = s.id and status <> 'closed';
    update whiteboard.sessions set status = 'ended', ended_at = coalesce(ended_at, now()) where id = s.id;
    perform whiteboard.nudge(s.class_topic, 'state');
    return jsonb_build_object('ended', true);

  when 'report' then
    s := whiteboard.own((p ->> 'id')::uuid);
    return jsonb_build_object(
      'session', whiteboard.session_json(s),
      'participants', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.display_name, 'status', x.status)
                         order by x.joined_at), '[]'::jsonb)
                       from whiteboard.participants x where x.session_id = s.id),
      'rounds', (select coalesce(jsonb_agg(whiteboard.round_json(x, s, true) order by x.number), '[]'::jsonb)
                   from whiteboard.rounds x where x.session_id = s.id
                    and (x.question_id is not null or exists (select 1 from whiteboard.responses y where y.round_id = x.id))));

  when 'delete_session' then
    s := whiteboard.own((p ->> 'id')::uuid);
    delete from whiteboard.sessions where id = s.id;
    perform whiteboard.nudge(s.class_topic, 'state');
    return jsonb_build_object('deleted', true);

  -- ---------------------------------------------------------- pupils
  when 'join' then
    caller := left(coalesce(btrim(split_part(current_setting('request.headers', true)::jsonb ->> 'x-forwarded-for', ',', 1)), 'unknown'), 64);
    -- A whole school can share one public address, so the limits allow
    -- several classes joining at once while stopping code guessing.
    if (select count(*) from whiteboard.join_attempts a
         where a.client = caller and a.at > now() - interval '1 minute') >= 200
       or (select count(*) from whiteboard.join_attempts a
            where a.client = caller and not a.ok and a.at > now() - interval '10 minutes') >= 60 then
      perform whiteboard.fail('Too many attempts. Wait a few minutes and try again.');
    end if;
    select * into s from whiteboard.sessions
     where code = regexp_replace(coalesce(p ->> 'code', ''), '\D', '', 'g') and status = 'active';
    if s.id is not null then s := whiteboard.tick(s); end if;
    insert into whiteboard.join_attempts (client, ok) values (caller, s.id is not null and s.status = 'active');
    if s.id is null then
      perform whiteboard.fail('Check the code. No active whiteboard uses that code.');
    end if;
    if s.status <> 'active' then perform whiteboard.fail('This whiteboard session has ended.'); end if;
    token := whiteboard.secret();
    -- A signed-in pupil returning on another device keeps their board.
    if uid is not null and not public.is_teacher() then
      update whiteboard.participants set token_hash = whiteboard.hash(token), last_seen = now()
       where session_id = s.id and user_id = uid and status <> 'removed'
      returning * into pl;
    end if;
    if pl.id is null then
      if s.join_locked then perform whiteboard.fail('Your teacher has locked this session. Ask them to let you in.'); end if;
      if (select count(*) from whiteboard.participants where session_id = s.id and status <> 'removed') >= s.participant_limit then
        perform whiteboard.fail('This session is full.');
      end if;
      name := whiteboard.clean_name(p ->> 'name');
      begin
        insert into whiteboard.participants (session_id, user_id, display_name, token_hash, status)
        values (s.id, case when uid is not null and not public.is_teacher() then uid end, name,
                whiteboard.hash(token), case when s.approval_required then 'pending' else 'active' end)
        returning * into pl;
      exception when unique_violation then
        perform whiteboard.fail('Someone in this session already uses that name. Add an initial or choose another.');
      end;
      perform whiteboard.nudge(s.teacher_topic, 'joined');
    end if;
    return jsonb_build_object('token', token, 'name', pl.display_name, 'title', s.title, 'status', pl.status);

  when 'pupil_state' then
    pl := whiteboard.pupil(p ->> 'token');
    select * into s from whiteboard.sessions where id = pl.session_id;
    s := whiteboard.tick(s);
    select * into r from whiteboard.rounds where id = s.current_round_id;
    return jsonb_build_object(
      'title', s.title, 'status', s.status, 'name', pl.display_name, 'membership', pl.status,
      'class_topic', s.class_topic,
      'visibility', s.visibility, 'reveal_policy', s.reveal_policy,
      'teacher_connected', s.teacher_seen > now() - interval '20 seconds',
      'round', case when pl.status = 'active' and s.status = 'active' then whiteboard.pupil_round(r, pl.id, s.reveal_policy) end,
      'followups', case when pl.status = 'active' and s.status = 'active' then
          (select coalesce(jsonb_agg(whiteboard.pupil_round(x, pl.id, s.reveal_policy) order by x.number), '[]'::jsonb)
             from whiteboard.rounds x join whiteboard.round_recipients y on y.round_id = x.id
            where x.session_id = s.id and x.kind = 'followup' and x.status <> 'closed' and y.participant_id = pl.id)
          else '[]'::jsonb end);

  when 'save', 'submit' then
    pl := whiteboard.pupil(p ->> 'token');
    if pl.status <> 'active' then perform whiteboard.fail('Wait for your teacher to let you in.'); end if;
    select * into s from whiteboard.sessions where id = pl.session_id;
    s := whiteboard.tick(s);
    if s.status <> 'active' then perform whiteboard.fail('This whiteboard session has ended.'); end if;
    select * into r from whiteboard.rounds where id = (p ->> 'round_id')::uuid and session_id = s.id for share;
    if r.id is null or r.status = 'closed'
       or (r.kind = 'class' and r.id is distinct from s.current_round_id)
       or (r.kind = 'followup' and not exists (select 1 from whiteboard.round_recipients x
                                                 where x.round_id = r.id and x.participant_id = pl.id)) then
      perform whiteboard.fail('Your teacher has moved on. Your board now shows the current question.');
    end if;
    if r.status = 'locked' then perform whiteboard.fail('Your teacher has locked the boards.'); end if;
    body := whiteboard.clean_text(p ->> 'content', 5000);
    if char_length(coalesce(p ->> 'content', '')) > 5000 then
      perform whiteboard.fail('Your answer is too long (5,000 characters at most).');
    end if;
    select * into resp from whiteboard.responses
     where round_id = r.id and participant_id = pl.id order by attempt desc limit 1 for update;
    if resp.id is not null and resp.status = 'submitted' then
      -- A repeated click or network retry of the same answer is not an error.
      if action = 'submit' and resp.content = body then
        return jsonb_build_object('saved', true, 'status', 'submitted', 'version', resp.version, 'attempt', resp.attempt);
      end if;
      perform whiteboard.fail('Your answer has already been submitted.');
    end if;
    if action = 'submit' and btrim(body) = '' then perform whiteboard.fail('Write your answer first.'); end if;
    if resp.id is null then
      insert into whiteboard.responses (round_id, participant_id, attempt, content, status, submitted_at)
      values (r.id, pl.id, 1, body, case when action = 'submit' then 'submitted' else 'draft' end,
              case when action = 'submit' then now() end)
      on conflict (round_id, participant_id, attempt) do update set
        content = excluded.content, status = excluded.status, submitted_at = excluded.submitted_at,
        version = whiteboard.responses.version + 1, updated_at = now()
        where whiteboard.responses.status = 'draft'
      returning * into resp;
      if resp.id is null then perform whiteboard.fail('Your answer has already been submitted.'); end if;
    else
      update whiteboard.responses set content = body,
             status = case when action = 'submit' then 'submitted' else 'draft' end,
             submitted_at = case when action = 'submit' then now() end,
             version = version + 1, updated_at = now()
       where id = resp.id returning * into resp;
    end if;
    if action = 'submit' then
      perform whiteboard.nudge(s.teacher_topic, 'submitted');
      perform whiteboard.maybe_reveal(r.id);
    end if;
    return jsonb_build_object('saved', true, 'status', resp.status, 'version', resp.version, 'attempt', resp.attempt);

  when 'leave' then
    pl := whiteboard.pupil(p ->> 'token');
    update whiteboard.participants set status = 'removed' where id = pl.id;
    return jsonb_build_object('left', true);

  else
    perform whiteboard.fail('Unknown action.');
  end case;
  return null;
end;
$$;

revoke execute on function public.whiteboard(text, jsonb) from public;
grant execute on function public.whiteboard(text, jsonb) to anon, authenticated;
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'whiteboard'
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end $$;

-- Retention: delete sessions (and with them every response) once their
-- retention period has passed. Schedule daily with pg_cron:
--   select cron.schedule('whiteboard-retention', '30 3 * * *', 'select whiteboard.purge()');
create or replace function whiteboard.purge() returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  delete from whiteboard.sessions
   where coalesce(ended_at, expires_at) < now() - make_interval(days => retention_days);
  get diagnostics n = row_count;
  delete from whiteboard.join_attempts where at < now() - interval '1 day';
  return n;
end $$;
revoke execute on function whiteboard.purge() from public, anon, authenticated;
