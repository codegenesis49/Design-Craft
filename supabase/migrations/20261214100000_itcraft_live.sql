-- ITCraft Live and the reusable question bank.
--
-- Every table lives in the private itcraft_live schema, which is not exposed
-- through the Data API. RLS is enabled with no client policies, so the only
-- way in is public.itcraft_live(action, payload): a SECURITY DEFINER function
-- with an empty search path that checks the caller on every request.
--   * Teachers (public.is_teacher()) manage their own questions and host
--     their own games.
--   * Players join with a PIN and a fictional nickname. They receive a random
--     participant token; only its SHA-256 hash is stored. The token identifies
--     the player for one game only.
--   * Correct answers are never returned to players before the reveal.
--   * Scores are calculated here from the stored answer and server time.

create schema if not exists itcraft_live;
revoke all on schema itcraft_live from public, anon, authenticated;

-- ------------------------------------------------------------------ content
create table itcraft_live.qualifications (
  id text primary key,
  title text not null,
  spec_version text not null,
  sort int not null default 0
);

create table itcraft_live.topics (
  id text primary key,
  qualification_id text not null references itcraft_live.qualifications (id),
  parent_id text references itcraft_live.topics (id),
  code text not null,          -- the official specification reference
  title text not null,
  sort int not null default 0
);
create index on itcraft_live.topics (qualification_id);

create table itcraft_live.questions (
  id uuid primary key default gen_random_uuid(),
  qualification_id text not null references itcraft_live.qualifications (id),
  spec_version text not null,
  topic_id text not null references itcraft_live.topics (id),
  subtopic text not null default '',
  kind text not null check (kind in ('multiple_choice', 'true_false')),
  difficulty text not null check (difficulty in ('foundation', 'intermediate', 'higher')),
  text text not null check (char_length(text) between 5 and 600),
  code text not null default '' check (char_length(code) <= 1200),
  options jsonb not null check (jsonb_typeof(options) = 'array'
    and jsonb_array_length(options) between 2 and 4),
  correct int not null check (correct >= 0 and correct < 4),
  explanation text not null default '' check (char_length(explanation) <= 800),
  marks int not null default 1 check (marks between 1 and 5),
  misconceptions jsonb not null default '[]'::jsonb,
  author_id uuid references auth.users (id) on delete cascade, -- null: platform content
  source text not null default 'teacher' check (source in ('teacher', 'platform_draft', 'import')),
  review_status text not null default 'draft'
    check (review_status in ('draft', 'awaiting_review', 'reviewed')),
  published boolean not null default false,
  version int not null default 1,
  copied_from uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (correct < jsonb_array_length(options)),
  check (not published or review_status = 'reviewed')
);
create index on itcraft_live.questions (topic_id) where published;
create index on itcraft_live.questions (author_id);

create table itcraft_live.content_admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create table itcraft_live.quiz_sets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  created_at timestamptz not null default now()
);
create table itcraft_live.quiz_set_questions (
  set_id uuid not null references itcraft_live.quiz_sets (id) on delete cascade,
  question_id uuid not null references itcraft_live.questions (id) on delete cascade,
  position int not null,
  primary key (set_id, question_id)
);

-- ------------------------------------------------------------------ games
create table itcraft_live.games (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  pin text not null check (pin ~ '^[0-9]{6}$'),
  state text not null default 'lobby' check (state in
    ('lobby', 'question_open', 'question_closed', 'answer_revealed', 'leaderboard', 'completed')),
  settings jsonb not null,
  current_index int not null default -1,
  question_opened_at timestamptz,
  question_deadline timestamptz,
  paused_remaining interval,
  locked boolean not null default false,
  show_leaderboard boolean not null default false,
  created_at timestamptz not null default now(),
  ended_at timestamptz,
  expires_at timestamptz not null default now() + interval '12 hours'
);
create unique index games_active_pin on itcraft_live.games (pin) where state <> 'completed';
create index on itcraft_live.games (host_id, created_at desc);

create table itcraft_live.game_questions (
  game_id uuid not null references itcraft_live.games (id) on delete cascade,
  position int not null,
  question_id uuid not null references itcraft_live.questions (id),
  question_version int not null,
  option_order int[] not null,
  primary key (game_id, position)
);

create table itcraft_live.participants (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references itcraft_live.games (id) on delete cascade,
  nickname text not null,
  token_hash bytea not null unique,
  removed boolean not null default false,
  joined_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);
create unique index participants_nickname on itcraft_live.participants (game_id, lower(nickname)) where not removed;

create table itcraft_live.responses (
  game_id uuid not null references itcraft_live.games (id) on delete cascade,
  participant_id uuid not null references itcraft_live.participants (id) on delete cascade,
  position int not null,
  choice int not null,         -- index into the question's stored options
  correct boolean not null,
  points int not null,
  response_ms int not null,
  answered_at timestamptz not null default now(),
  primary key (participant_id, position)
);
create index on itcraft_live.responses (game_id, position);

create table itcraft_live.join_attempts (
  id bigserial primary key,
  client text not null,
  ok boolean not null,
  at timestamptz not null default now()
);
create index on itcraft_live.join_attempts (client, at);

do $$
declare t text;
begin
  foreach t in array array['qualifications', 'topics', 'questions', 'content_admins', 'quiz_sets',
    'quiz_set_questions', 'games', 'game_questions', 'participants', 'responses', 'join_attempts']
  loop
    execute format('alter table itcraft_live.%I enable row level security', t);
    execute format('revoke all on itcraft_live.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- ------------------------------------------------------------------ helpers
create or replace function itcraft_live.fail(message text) returns void
language plpgsql set search_path = '' as $$
begin
  raise exception '%', message using errcode = 'P0001';
end $$;

create or replace function itcraft_live.require_teacher() returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_teacher() then
    perform itcraft_live.fail('Teacher access is required.');
  end if;
  return auth.uid();
end $$;

create or replace function itcraft_live.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from itcraft_live.content_admins where user_id = auth.uid());
$$;

-- Questions a teacher may use: published platform content and their own.
create or replace function itcraft_live.visible(q itcraft_live.questions, uid uuid) returns boolean
language sql stable set search_path = '' as $$
  select q.author_id = uid or (q.author_id is null and (q.published or itcraft_live.is_admin()));
$$;

create or replace function itcraft_live.question_json(q itcraft_live.questions, with_answer boolean)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', q.id, 'qualification_id', q.qualification_id, 'spec_version', q.spec_version,
    'topic_id', q.topic_id, 'subtopic', q.subtopic, 'kind', q.kind, 'difficulty', q.difficulty,
    'text', q.text, 'code', q.code, 'options', q.options, 'marks', q.marks,
    'review_status', q.review_status, 'published', q.published, 'version', q.version,
    'source', q.source, 'mine', q.author_id = auth.uid(), 'platform', q.author_id is null,
    'updated_at', q.updated_at)
  || case when with_answer then jsonb_build_object('correct', q.correct,
       'explanation', q.explanation, 'misconceptions', q.misconceptions) else '{}'::jsonb end;
$$;

create or replace function itcraft_live.clean_question(p jsonb) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  opts jsonb := p -> 'options';
  kind text := coalesce(p ->> 'kind', 'multiple_choice');
  n int;
  i int;
begin
  if not exists (select 1 from itcraft_live.topics t where t.id = p ->> 'topic_id') then
    perform itcraft_live.fail('Choose a valid topic.');
  end if;
  if kind = 'true_false' then opts := '["True", "False"]'::jsonb; end if;
  if jsonb_typeof(opts) <> 'array' then perform itcraft_live.fail('Add answer options.'); end if;
  n := jsonb_array_length(opts);
  if kind = 'multiple_choice' and (n < 2 or n > 4) then
    perform itcraft_live.fail('Multiple-choice questions need 2 to 4 options.');
  end if;
  for i in 0 .. n - 1 loop
    if jsonb_typeof(opts -> i) <> 'string' or btrim(opts ->> i) = '' or char_length(opts ->> i) > 200 then
      perform itcraft_live.fail('Each option needs text (200 characters maximum).');
    end if;
  end loop;
  if (p ->> 'correct') is null or (p ->> 'correct')::int < 0 or (p ->> 'correct')::int >= n then
    perform itcraft_live.fail('Choose the correct answer.');
  end if;
  if char_length(btrim(coalesce(p ->> 'text', ''))) < 5 then
    perform itcraft_live.fail('Write the question text.');
  end if;
  return jsonb_build_object(
    'topic_id', p ->> 'topic_id', 'subtopic', left(coalesce(p ->> 'subtopic', ''), 120),
    'kind', kind, 'difficulty', coalesce(nullif(p ->> 'difficulty', ''), 'foundation'),
    'text', btrim(p ->> 'text'), 'code', left(coalesce(p ->> 'code', ''), 1200), 'options', opts,
    'correct', (p ->> 'correct')::int, 'explanation', left(coalesce(p ->> 'explanation', ''), 800),
    'marks', least(greatest(coalesce((p ->> 'marks')::int, 1), 1), 5),
    'misconceptions', coalesce(p -> 'misconceptions', '[]'::jsonb));
end $$;

create or replace function itcraft_live.hash(token text) returns bytea
language sql immutable set search_path = '' as $$
  select pg_catalog.sha256(pg_catalog.convert_to(coalesce(token, ''), 'UTF8'));
$$;

create or replace function itcraft_live.player(token text) returns itcraft_live.participants
language plpgsql security definer set search_path = '' as $$
declare p itcraft_live.participants;
begin
  select * into p from itcraft_live.participants
   where token_hash = itcraft_live.hash(token) and not removed;
  if p.id is null then perform itcraft_live.fail('This game session has ended or you were removed. Join again with the PIN.'); end if;
  update itcraft_live.participants set last_seen = now() where id = p.id;
  return p;
end $$;

-- Close a timed question automatically once its deadline has passed.
create or replace function itcraft_live.tick(g itcraft_live.games) returns itcraft_live.games
language plpgsql security definer set search_path = '' as $$
begin
  if g.state = 'question_open' and g.question_deadline is not null and now() > g.question_deadline then
    update itcraft_live.games set state = 'question_closed' where id = g.id returning * into g;
  end if;
  if g.state <> 'completed' and now() > g.expires_at then
    update itcraft_live.games set state = 'completed', ended_at = coalesce(ended_at, now())
     where id = g.id returning * into g;
  end if;
  return g;
end $$;

create or replace function itcraft_live.leaderboard(gid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(row_to_json(x) order by x.points desc, x.correct desc, x.nickname), '[]'::jsonb)
  from (
    select p.id, p.nickname,
           coalesce(sum(r.points), 0)::int as points,
           count(r.*) filter (where r.correct)::int as correct,
           count(r.*)::int as answered,
           rank() over (order by coalesce(sum(r.points), 0) desc) as position
      from itcraft_live.participants p
      left join itcraft_live.responses r on r.participant_id = p.id
     where p.game_id = gid and not p.removed
     group by p.id
  ) x;
$$;

-- The current question as a player may see it.
create or replace function itcraft_live.public_question(g itcraft_live.games, reveal boolean)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'position', gq.position, 'kind', q.kind, 'text', q.text, 'code', q.code, 'marks', q.marks,
    'topic', t.title,
    'options', (select jsonb_agg(q.options -> o order by i) from unnest(gq.option_order) with ordinality u(o, i)))
    || case when reveal then jsonb_build_object(
         'correct', array_position(gq.option_order, q.correct) - 1,
         'explanation', case when coalesce((g.settings ->> 'show_explanations')::boolean, true) then q.explanation else '' end)
       else '{}'::jsonb end
  from itcraft_live.game_questions gq
  join itcraft_live.questions q on q.id = gq.question_id
  join itcraft_live.topics t on t.id = q.topic_id
  where gq.game_id = g.id and gq.position = g.current_index;
$$;

create or replace function itcraft_live.random_pin() returns text
language plpgsql set search_path = '' as $$
declare candidate text;
begin
  for i in 1 .. 50 loop
    candidate := lpad((floor(random() * 900000) + 100000)::int::text, 6, '0');
    if not exists (select 1 from itcraft_live.games g where g.pin = candidate and g.state <> 'completed') then
      return candidate;
    end if;
  end loop;
  perform itcraft_live.fail('Could not create a game PIN. Try again.');
end $$;

create or replace function itcraft_live.clean_nickname(name text) returns text
language plpgsql immutable set search_path = '' as $$
declare n text := regexp_replace(btrim(coalesce(name, '')), '\s+', ' ', 'g');
begin
  if char_length(n) < 2 or char_length(n) > 20 or n !~ '^[A-Za-z0-9 _-]+$' then
    perform itcraft_live.fail('Use a fictional nickname of 2 to 20 letters, numbers or spaces.');
  end if;
  if lower(n) ~ '(fuck|shit|cunt|bitch|bastard|wank|dick|piss|slag|twat|nigg|fag|retard|porn|sex)' then
    perform itcraft_live.fail('Choose a different nickname.');
  end if;
  return n;
end $$;

-- ------------------------------------------------------------------ API
create or replace function public.itcraft_live(action text, payload jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  p jsonb := coalesce(payload, '{}'::jsonb);
  g itcraft_live.games;
  pl itcraft_live.participants;
  q itcraft_live.questions;
  gq itcraft_live.game_questions;
  clean jsonb;
  result jsonb;
  n int;
  total int;
  ids uuid[];
  caller text;
  new_id uuid;
  token text;
  elapsed int;
  limit_s int;
  picked int;
  earned int;
begin
  case action

  -- ---------------------------------------------------------- question bank
  when 'catalog' then
    perform itcraft_live.require_teacher();
    return jsonb_build_object(
      'qualifications', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'title', x.title,
          'spec_version', x.spec_version,
          'published', (select count(*) from itcraft_live.questions q2
                          where q2.qualification_id = x.id and q2.published and itcraft_live.visible(q2, uid)))
          order by x.sort), '[]'::jsonb) from itcraft_live.qualifications x),
      'topics', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'qualification_id', t.qualification_id,
          'parent_id', t.parent_id, 'code', t.code, 'title', t.title,
          'published', (select count(*) from itcraft_live.questions q2
                          where q2.topic_id = t.id and q2.published and itcraft_live.visible(q2, uid)))
          order by t.sort, t.code), '[]'::jsonb) from itcraft_live.topics t),
      'admin', itcraft_live.is_admin());

  when 'questions' then
    perform itcraft_live.require_teacher();
    return (select coalesce(jsonb_agg(itcraft_live.question_json(x, true)
        || jsonb_build_object('adopted', exists (select 1 from itcraft_live.questions c
                                                  where c.copied_from = x.id and c.author_id = uid))
        order by x.topic_id, x.created_at), '[]'::jsonb)
      from itcraft_live.questions x
      where (itcraft_live.visible(x, uid)
             -- Teachers may read platform drafts to review them into their own bank;
             -- drafts stay unusable in games until reviewed.
             or (coalesce((p ->> 'include_drafts')::boolean, false) and x.author_id is null))
        and (p ->> 'qualification_id' is null or x.qualification_id = p ->> 'qualification_id')
        and (p -> 'topic_ids' is null or x.topic_id in (select jsonb_array_elements_text(p -> 'topic_ids'))));

  when 'save_question' then
    perform itcraft_live.require_teacher();
    clean := itcraft_live.clean_question(p);
    if p ->> 'id' is not null then
      select * into q from itcraft_live.questions where id = (p ->> 'id')::uuid for update;
      if q.id is null or not (q.author_id = uid or (q.author_id is null and itcraft_live.is_admin())) then
        perform itcraft_live.fail('You can only edit your own questions.');
      end if;
      update itcraft_live.questions set
        topic_id = clean ->> 'topic_id',
        qualification_id = (select qualification_id from itcraft_live.topics where id = clean ->> 'topic_id'),
        subtopic = clean ->> 'subtopic', kind = clean ->> 'kind', difficulty = clean ->> 'difficulty',
        text = clean ->> 'text', code = clean ->> 'code', options = clean -> 'options',
        correct = (clean ->> 'correct')::int, explanation = clean ->> 'explanation',
        marks = (clean ->> 'marks')::int, misconceptions = clean -> 'misconceptions',
        version = version + 1, updated_at = now(),
        -- An edited platform draft goes back to review; a teacher's own edit stays theirs.
        published = case when author_id is null then false else published end,
        review_status = case when author_id is null then 'awaiting_review' else review_status end
      where id = q.id returning * into q;
    else
      insert into itcraft_live.questions (qualification_id, spec_version, topic_id, subtopic, kind, difficulty,
        text, code, options, correct, explanation, marks, misconceptions, author_id, source, review_status)
      select t.qualification_id, x.spec_version, t.id, clean ->> 'subtopic', clean ->> 'kind',
        clean ->> 'difficulty', clean ->> 'text', clean ->> 'code', clean -> 'options',
        (clean ->> 'correct')::int, clean ->> 'explanation', (clean ->> 'marks')::int,
        clean -> 'misconceptions', uid, 'teacher', 'draft'
      from itcraft_live.topics t join itcraft_live.qualifications x on x.id = t.qualification_id
      where t.id = clean ->> 'topic_id'
      returning * into q;
    end if;
    return itcraft_live.question_json(q, true);

  when 'publish_question' then
    perform itcraft_live.require_teacher();
    select * into q from itcraft_live.questions where id = (p ->> 'id')::uuid for update;
    if q.id is null then perform itcraft_live.fail('Question not found.'); end if;
    if q.author_id is null and not itcraft_live.is_admin() then
      perform itcraft_live.fail('Platform questions are published by a content reviewer. Use "Review and add to my bank" instead.');
    end if;
    if q.author_id is not null and q.author_id <> uid then perform itcraft_live.fail('You can only publish your own questions.'); end if;
    update itcraft_live.questions
       set published = coalesce((p ->> 'published')::boolean, true),
           review_status = case when coalesce((p ->> 'published')::boolean, true) then 'reviewed' else review_status end,
           updated_at = now()
     where id = q.id returning * into q;
    return itcraft_live.question_json(q, true);

  -- A teacher reviews a platform draft and keeps a published copy in their own bank.
  when 'adopt_question' then
    perform itcraft_live.require_teacher();
    select * into q from itcraft_live.questions where id = (p ->> 'id')::uuid;
    if q.id is null or not itcraft_live.visible(q, uid) and q.author_id is not null then
      perform itcraft_live.fail('Question not found.');
    end if;
    if exists (select 1 from itcraft_live.questions where copied_from = q.id and author_id = uid) then
      perform itcraft_live.fail('This question is already in your bank.');
    end if;
    insert into itcraft_live.questions (qualification_id, spec_version, topic_id, subtopic, kind, difficulty,
      text, code, options, correct, explanation, marks, misconceptions, author_id, source, review_status,
      published, copied_from)
    values (q.qualification_id, q.spec_version, q.topic_id, q.subtopic, q.kind, q.difficulty, q.text, q.code,
      q.options, q.correct, q.explanation, q.marks, q.misconceptions, uid, 'teacher', 'reviewed', true, q.id)
    returning * into q;
    return itcraft_live.question_json(q, true);

  when 'delete_question' then
    perform itcraft_live.require_teacher();
    delete from itcraft_live.questions
     where id = (p ->> 'id')::uuid and author_id = uid
       and not exists (select 1 from itcraft_live.game_questions where question_id = questions.id);
    get diagnostics n = row_count;
    if n = 0 then perform itcraft_live.fail('Only your own questions that have not been used in a game can be deleted. Unpublish it instead.'); end if;
    return jsonb_build_object('deleted', n);

  when 'import_questions' then
    perform itcraft_live.require_teacher();
    if jsonb_typeof(p -> 'rows') <> 'array' or jsonb_array_length(p -> 'rows') > 200 then
      perform itcraft_live.fail('Import between 1 and 200 questions at a time.');
    end if;
    result := '[]'::jsonb;
    total := 0;
    for i in 0 .. jsonb_array_length(p -> 'rows') - 1 loop
      begin
        clean := itcraft_live.clean_question(p -> 'rows' -> i);
        insert into itcraft_live.questions (qualification_id, spec_version, topic_id, subtopic, kind, difficulty,
          text, code, options, correct, explanation, marks, misconceptions, author_id, source, review_status)
        select t.qualification_id, x.spec_version, t.id, clean ->> 'subtopic', clean ->> 'kind',
          clean ->> 'difficulty', clean ->> 'text', clean ->> 'code', clean -> 'options',
          (clean ->> 'correct')::int, clean ->> 'explanation', (clean ->> 'marks')::int,
          clean -> 'misconceptions', uid, 'import', 'draft'
        from itcraft_live.topics t join itcraft_live.qualifications x on x.id = t.qualification_id
        where t.id = clean ->> 'topic_id';
        total := total + 1;
      exception when others then
        result := result || jsonb_build_object('row', i + 1, 'error', sqlerrm);
      end;
    end loop;
    return jsonb_build_object('imported', total, 'errors', result);

  when 'save_quiz_set' then
    perform itcraft_live.require_teacher();
    insert into itcraft_live.quiz_sets (owner_id, title)
    values (uid, left(coalesce(nullif(btrim(p ->> 'title'), ''), 'Quiz set'), 80))
    returning id into new_id;
    insert into itcraft_live.quiz_set_questions (set_id, question_id, position)
    select new_id, x.id, o.n
      from jsonb_array_elements_text(p -> 'question_ids') with ordinality o(qid, n)
      join itcraft_live.questions x on x.id = o.qid::uuid
     where itcraft_live.visible(x, uid) and x.published
    on conflict do nothing;
    return jsonb_build_object('id', new_id);

  when 'quiz_sets' then
    perform itcraft_live.require_teacher();
    return (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title, 'created_at', s.created_at,
        'question_ids', (select coalesce(jsonb_agg(question_id order by position), '[]'::jsonb)
                           from itcraft_live.quiz_set_questions where set_id = s.id)) order by s.created_at desc), '[]'::jsonb)
      from itcraft_live.quiz_sets s where s.owner_id = uid);

  -- ---------------------------------------------------------- hosting
  when 'create_game' then
    perform itcraft_live.require_teacher();
    total := coalesce((p ->> 'count')::int, 10);
    if total not in (5, 10, 15, 20, 25) then perform itcraft_live.fail('Choose 5, 10, 15, 20 or 25 questions.'); end if;
    if p ->> 'time_limit' is not null and (p ->> 'time_limit')::int not in (15, 20, 30, 45, 60) then
      perform itcraft_live.fail('Choose 15, 20, 30, 45 or 60 seconds, or untimed.');
    end if;
    if (select count(*) from itcraft_live.games where host_id = uid and state <> 'completed') >= 5 then
      perform itcraft_live.fail('End one of your active games before creating another.');
    end if;
    select array_agg(x.id order by case when coalesce((p ->> 'randomise_questions')::boolean, true) then random() else 0 end, x.topic_id, x.created_at)
      into ids
      from itcraft_live.questions x
     where x.published and itcraft_live.visible(x, uid)
       and (p -> 'question_ids' is null or x.id in (select (jsonb_array_elements_text(p -> 'question_ids'))::uuid))
       and (p -> 'topic_ids' is null or x.topic_id in (select jsonb_array_elements_text(p -> 'topic_ids')))
       and (p -> 'difficulty' is null or jsonb_array_length(p -> 'difficulty') = 0
            or x.difficulty in (select jsonb_array_elements_text(p -> 'difficulty')));
    n := coalesce(array_length(ids, 1), 0);
    if n = 0 then perform itcraft_live.fail('No published questions match these topics.'); end if;
    if n < total and not coalesce((p ->> 'allow_repeat')::boolean, false) then
      perform itcraft_live.fail(format('Only %s published questions match. Choose fewer questions or allow repetition.', n));
    end if;
    insert into itcraft_live.games (host_id, title, pin, settings)
    values (uid, left(coalesce(nullif(btrim(p ->> 'title'), ''), 'ITCraft Live'), 80), itcraft_live.random_pin(),
      jsonb_build_object(
        'count', total,
        'time_limit', (p ->> 'time_limit')::int,
        'randomise_questions', coalesce((p ->> 'randomise_questions')::boolean, true),
        'randomise_answers', coalesce((p ->> 'randomise_answers')::boolean, true),
        'show_explanations', coalesce((p ->> 'show_explanations')::boolean, true),
        'leaderboard', coalesce((p ->> 'leaderboard')::boolean, true),
        'scoring', case when p ->> 'scoring' = 'speed' and p ->> 'time_limit' is not null then 'speed' else 'accuracy' end,
        'allow_repeat', coalesce((p ->> 'allow_repeat')::boolean, false)))
    returning * into g;
    insert into itcraft_live.game_questions (game_id, position, question_id, question_version, option_order)
    select g.id, s.i - 1, x.id, x.version,
      (select array_agg(o order by case when (g.settings ->> 'randomise_answers')::boolean and x.kind = 'multiple_choice' then random() else o end)
         from generate_series(0, jsonb_array_length(x.options) - 1) o)
      from generate_series(1, total) s(i)
      join itcraft_live.questions x on x.id = ids[((s.i - 1) % n) + 1];
    return jsonb_build_object('id', g.id, 'pin', g.pin);

  when 'host_state', 'next', 'close', 'reveal', 'show_leaderboard', 'end', 'lock', 'remove_player',
       'pause', 'resume', 'share_leaderboard' then
    perform itcraft_live.require_teacher();
    select * into g from itcraft_live.games where id = (p ->> 'game_id')::uuid and host_id = uid for update;
    if g.id is null then perform itcraft_live.fail('Game not found.'); end if;
    g := itcraft_live.tick(g);
    total := (g.settings ->> 'count')::int;
    limit_s := (g.settings ->> 'time_limit')::int;
    if action = 'next' then
      if g.state = 'completed' then perform itcraft_live.fail('This game has ended.'); end if;
      if g.state = 'question_open' then perform itcraft_live.fail('Close the current question first.'); end if;
      if g.current_index + 1 >= total then
        update itcraft_live.games set state = 'completed', ended_at = now() where id = g.id returning * into g;
      else
        update itcraft_live.games set state = 'question_open', current_index = current_index + 1,
          question_opened_at = now(), paused_remaining = null,
          question_deadline = case when limit_s is null then null else now() + make_interval(secs => limit_s) end
        where id = g.id returning * into g;
      end if;
    elsif action = 'close' then
      if g.state <> 'question_open' then perform itcraft_live.fail('No question is open.'); end if;
      update itcraft_live.games set state = 'question_closed', question_deadline = least(coalesce(question_deadline, now()), now())
       where id = g.id returning * into g;
    elsif action = 'pause' then
      if g.state <> 'question_open' or g.question_deadline is null then perform itcraft_live.fail('Only a timed open question can be paused.'); end if;
      update itcraft_live.games set state = 'question_closed', paused_remaining = greatest(question_deadline - now(), interval '0')
       where id = g.id returning * into g;
    elsif action = 'resume' then
      if g.state <> 'question_closed' or g.paused_remaining is null then perform itcraft_live.fail('The question is not paused.'); end if;
      update itcraft_live.games set state = 'question_open', question_deadline = now() + paused_remaining, paused_remaining = null
       where id = g.id returning * into g;
    elsif action = 'reveal' then
      if g.state not in ('question_open', 'question_closed') then perform itcraft_live.fail('Open a question first.'); end if;
      update itcraft_live.games set state = 'answer_revealed', paused_remaining = null,
        question_deadline = least(coalesce(question_deadline, now()), now())
       where id = g.id returning * into g;
    elsif action = 'show_leaderboard' then
      if g.state not in ('answer_revealed', 'leaderboard') then perform itcraft_live.fail('Reveal the answer first.'); end if;
      update itcraft_live.games set state = 'leaderboard' where id = g.id returning * into g;
    elsif action = 'share_leaderboard' then
      update itcraft_live.games set show_leaderboard = coalesce((p ->> 'value')::boolean, not show_leaderboard)
       where id = g.id returning * into g;
    elsif action = 'end' then
      update itcraft_live.games set state = 'completed', ended_at = coalesce(ended_at, now()) where id = g.id returning * into g;
    elsif action = 'lock' then
      update itcraft_live.games set locked = coalesce((p ->> 'value')::boolean, not locked) where id = g.id returning * into g;
    elsif action = 'remove_player' then
      update itcraft_live.participants set removed = true
       where id = (p ->> 'participant_id')::uuid and game_id = g.id;
    end if;
    select * into gq from itcraft_live.game_questions where game_id = g.id and position = g.current_index;
    select * into q from itcraft_live.questions where id = gq.question_id;
    return jsonb_build_object(
      'id', g.id, 'title', g.title, 'pin', g.pin, 'state', g.state, 'settings', g.settings,
      'locked', g.locked, 'show_leaderboard', g.show_leaderboard,
      'index', g.current_index, 'total', total, 'server_time', now(),
      'deadline', g.question_deadline, 'paused', g.paused_remaining is not null,
      'remaining_ms', case when g.paused_remaining is not null then (extract(epoch from g.paused_remaining) * 1000)::int
                           when g.question_deadline is not null then greatest(0, (extract(epoch from g.question_deadline - now()) * 1000)::int) end,
      'question', case when g.current_index >= 0 and g.state <> 'completed'
                       then itcraft_live.public_question(g, true) || jsonb_build_object('topic_id', q.topic_id) end,
      'answers', (select count(*) from itcraft_live.responses r join itcraft_live.participants x on x.id = r.participant_id
                   where r.game_id = g.id and r.position = g.current_index and not x.removed),
      'distribution', (select coalesce(jsonb_agg(c order by i), '[]'::jsonb) from (
          select u.i, (select count(*) from itcraft_live.responses r where r.game_id = g.id
                        and r.position = g.current_index and r.choice = u.o) as c
          from unnest(gq.option_order) with ordinality u(o, i)) d),
      'players', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'nickname', x.nickname,
          'connected', x.last_seen > now() - interval '20 seconds',
          'answered', exists (select 1 from itcraft_live.responses r where r.participant_id = x.id and r.position = g.current_index))
          order by x.joined_at), '[]'::jsonb)
        from itcraft_live.participants x where x.game_id = g.id and not x.removed),
      'leaderboard', itcraft_live.leaderboard(g.id));

  when 'games' then
    perform itcraft_live.require_teacher();
    return (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'title', x.title, 'pin', x.pin,
        'state', case when x.state <> 'completed' and now() > x.expires_at then 'completed' else x.state end,
        'created_at', x.created_at, 'ended_at', x.ended_at,
        'players', (select count(*) from itcraft_live.participants y where y.game_id = x.id and not y.removed),
        'questions', (x.settings ->> 'count')::int) order by x.created_at desc), '[]'::jsonb)
      from itcraft_live.games x where x.host_id = uid and x.created_at > now() - interval '90 days');

  when 'report' then
    perform itcraft_live.require_teacher();
    select * into g from itcraft_live.games where id = (p ->> 'game_id')::uuid and host_id = uid;
    if g.id is null then perform itcraft_live.fail('Game not found.'); end if;
    total := (select count(*) from itcraft_live.participants where game_id = g.id and not removed);
    return jsonb_build_object(
      'title', g.title, 'state', g.state, 'created_at', g.created_at, 'ended_at', g.ended_at,
      'participants', total,
      'questions_asked', greatest(g.current_index + 1, 0),
      'responses', (select count(*) from itcraft_live.responses r join itcraft_live.participants x on x.id = r.participant_id
                     where r.game_id = g.id and not x.removed),
      'leaderboard', itcraft_live.leaderboard(g.id),
      'questions', (select coalesce(jsonb_agg(jsonb_build_object(
          'position', gq2.position, 'text', q2.text, 'topic', t.title, 'topic_code', t.code,
          'options', q2.options, 'correct', q2.correct,
          'attempted', (select count(*) from itcraft_live.responses r join itcraft_live.participants x on x.id = r.participant_id
                         where r.game_id = g.id and r.position = gq2.position and not x.removed),
          'correct_count', (select count(*) from itcraft_live.responses r join itcraft_live.participants x on x.id = r.participant_id
                         where r.game_id = g.id and r.position = gq2.position and r.correct and not x.removed),
          'choices', (select coalesce(jsonb_agg(jsonb_build_object('choice', r.choice, 'count', r.c)), '[]'::jsonb) from (
               select r.choice, count(*) c from itcraft_live.responses r join itcraft_live.participants x on x.id = r.participant_id
                where r.game_id = g.id and r.position = gq2.position and not x.removed group by r.choice) r),
          'misconceptions', q2.misconceptions) order by gq2.position), '[]'::jsonb)
        from itcraft_live.game_questions gq2
        join itcraft_live.questions q2 on q2.id = gq2.question_id
        join itcraft_live.topics t on t.id = q2.topic_id
        where gq2.game_id = g.id and gq2.position <= g.current_index),
      'responses_by_player', (select coalesce(jsonb_agg(jsonb_build_object('nickname', x.nickname,
          'answers', (select coalesce(jsonb_agg(jsonb_build_object('position', r.position, 'choice', r.choice,
                        'correct', r.correct, 'points', r.points, 'response_ms', r.response_ms) order by r.position), '[]'::jsonb)
                        from itcraft_live.responses r where r.participant_id = x.id)) order by x.nickname), '[]'::jsonb)
        from itcraft_live.participants x where x.game_id = g.id and not x.removed));

  -- ---------------------------------------------------------- players
  when 'join' then
    caller := left(coalesce(btrim(split_part(current_setting('request.headers', true)::jsonb ->> 'x-forwarded-for', ',', 1)), 'unknown'), 64);
    if (select count(*) from itcraft_live.join_attempts a
         where a.client = caller and a.at > now() - interval '1 minute') >= 30
       or (select count(*) from itcraft_live.join_attempts a
            where a.client = caller and not a.ok and a.at > now() - interval '10 minutes') >= 15 then
      perform itcraft_live.fail('Too many attempts. Wait a few minutes and try again.');
    end if;
    select * into g from itcraft_live.games
     where pin = regexp_replace(coalesce(p ->> 'pin', ''), '\D', '', 'g') and state <> 'completed' and expires_at > now();
    insert into itcraft_live.join_attempts (client, ok) values (caller, g.id is not null);
    if g.id is null then perform itcraft_live.fail('Check the game PIN. That game was not found or has ended.'); end if;
    if g.locked then perform itcraft_live.fail('The teacher has locked this game.'); end if;
    if (select count(*) from itcraft_live.participants where game_id = g.id and not removed) >= 200 then
      perform itcraft_live.fail('This game is full.');
    end if;
    token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
    begin
      insert into itcraft_live.participants (game_id, nickname, token_hash)
      values (g.id, itcraft_live.clean_nickname(p ->> 'nickname'), itcraft_live.hash(token))
      returning * into pl;
    exception when unique_violation then
      perform itcraft_live.fail('That nickname is already taken in this game. Choose another.');
    end;
    return jsonb_build_object('token', token, 'participant_id', pl.id, 'nickname', pl.nickname, 'title', g.title);

  when 'player_state' then
    pl := itcraft_live.player(p ->> 'token');
    select * into g from itcraft_live.games where id = pl.game_id;
    g := itcraft_live.tick(g);
    return jsonb_build_object(
      'title', g.title, 'state', g.state, 'nickname', pl.nickname, 'index', g.current_index,
      'total', (g.settings ->> 'count')::int, 'scoring', g.settings ->> 'scoring',
      'time_limit', (g.settings ->> 'time_limit')::int,
      'remaining_ms', case when g.state = 'question_open' and g.question_deadline is not null
                           then greatest(0, (extract(epoch from g.question_deadline - now()) * 1000)::int) end,
      'paused', g.paused_remaining is not null,
      'question', case when g.current_index >= 0 and g.state in ('question_open', 'question_closed', 'answer_revealed', 'leaderboard')
                       then itcraft_live.public_question(g, g.state in ('answer_revealed', 'leaderboard')) end,
      'answer', (select jsonb_build_object('choice', array_position(gq2.option_order, r.choice) - 1)
                   || case when g.state in ('answer_revealed', 'leaderboard', 'completed')
                           then jsonb_build_object('correct', r.correct, 'points', r.points) else '{}'::jsonb end
                   from itcraft_live.responses r
                   join itcraft_live.game_questions gq2 on gq2.game_id = r.game_id and gq2.position = r.position
                  where r.participant_id = pl.id and r.position = g.current_index),
      'score', (select coalesce(sum(r.points), 0) from itcraft_live.responses r where r.participant_id = pl.id),
      'correct', (select count(*) from itcraft_live.responses where participant_id = pl.id and correct),
      'leaderboard', case when g.show_leaderboard and coalesce((g.settings ->> 'leaderboard')::boolean, true)
                          then (select coalesce(jsonb_agg(jsonb_build_object('nickname', top.entry ->> 'nickname', 'points', (top.entry ->> 'points')::int)), '[]'::jsonb)
                                  from (select x.value as entry from jsonb_array_elements(itcraft_live.leaderboard(g.id)) x limit 3) top) end);

  when 'answer' then
    pl := itcraft_live.player(p ->> 'token');
    select * into g from itcraft_live.games where id = pl.game_id for update;
    g := itcraft_live.tick(g);
    if g.state <> 'question_open' or g.current_index <> coalesce((p ->> 'position')::int, -1) then
      perform itcraft_live.fail('This question is closed.');
    end if;
    -- Allow a short grace period for network delay; the server clock decides.
    if g.question_deadline is not null and now() > g.question_deadline + interval '1.5 seconds' then
      perform itcraft_live.fail('Time is up for this question.');
    end if;
    select * into gq from itcraft_live.game_questions where game_id = g.id and position = g.current_index;
    select * into q from itcraft_live.questions where id = gq.question_id;
    picked := (p ->> 'choice')::int;
    if picked is null or picked < 0 or picked >= array_length(gq.option_order, 1) then
      perform itcraft_live.fail('Choose one of the answers.');
    end if;
    picked := gq.option_order[picked + 1];
    elapsed := greatest(0, (extract(epoch from now() - g.question_opened_at) * 1000)::int);
    limit_s := (g.settings ->> 'time_limit')::int;
    earned := case when picked <> q.correct then 0
                   when g.settings ->> 'scoring' = 'speed' and limit_s is not null
                     then 100 + greatest(0, round(50 * (1 - elapsed / (limit_s * 1000.0))))::int
                   else 100 end;
    begin
      insert into itcraft_live.responses (game_id, participant_id, position, choice, correct, points, response_ms)
      values (g.id, pl.id, g.current_index, picked, picked = q.correct, earned, elapsed);
    exception when unique_violation then
      perform itcraft_live.fail('You have already answered this question.');
    end;
    return jsonb_build_object('submitted', true);

  when 'leave' then
    pl := itcraft_live.player(p ->> 'token');
    update itcraft_live.participants set removed = true where id = pl.id;
    return jsonb_build_object('left', true);

  else
    perform itcraft_live.fail('Unknown action.');
  end case;
  return null;
end;
$$;

revoke execute on function public.itcraft_live(text, jsonb) from public;
grant execute on function public.itcraft_live(text, jsonb) to anon, authenticated;

-- Retention: remove nicknames and answers from finished games after 30 days.
-- Schedule with pg_cron, for example daily:
--   select cron.schedule('itcraft-live-retention', '15 3 * * *', 'select itcraft_live.purge()');
create or replace function itcraft_live.purge() returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  delete from itcraft_live.games
   where (state = 'completed' or expires_at < now()) and created_at < now() - interval '30 days';
  get diagnostics n = row_count;
  delete from itcraft_live.join_attempts where at < now() - interval '1 day';
  return n;
end $$;
revoke execute on function itcraft_live.purge() from public, anon, authenticated;
