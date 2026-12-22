-- LogicCraft challenges managed from the database.
-- NOT APPLIED to production. Safe to run more than once: every object uses
-- "if not exists" / "or replace", and nothing existing is dropped or deleted.
-- Needs public.is_content_admin() from 20261222090000_question_bank.sql.
--
-- The 50 built-in challenges stay in the app's code and keep working when
-- this table is empty or the database cannot be reached. A row here:
--   * with a new number adds a challenge;
--   * with the number of a built-in challenge replaces it;
--   * with status 'hidden' removes that number from the list pupils see.
-- Drafts and archived rows are only visible to administrators. Nothing is
-- deleted: every change is kept in logicbank.revisions.
--
-- A challenge uses one of the animated scenes that exist in the app (for
-- example 'streetlight', 'restaurant', 'firealarm'). The app checks every row
-- against its scenes and skips a row that names an unknown scene, input or
-- output, or an expression it cannot read, so a mistake never breaks the page.
-- A brand-new kind of scene still needs code.
--
-- Same pattern as the question bank: the tables live in a private schema
-- that no client role can reach, and clients use two SECURITY DEFINER
-- functions:
--   public.logiccraft_challenges(known)       anyone: published and hidden rows
--   public.logiccraft_admin(action, payload)  content administrators only

create schema if not exists logicbank;
revoke all on schema logicbank from public, anon, authenticated;

create table if not exists logicbank.challenges (
  n integer primary key check (n between 1 and 999),
  status text not null default 'draft' check (status in ('draft', 'published', 'hidden', 'archived')),
  tier text not null check (tier in ('beginner', 'intermediate', 'advanced', 'mastery')),
  kind text not null check (kind in ('build', 'debug')),
  title text not null check (char_length(btrim(title)) between 3 and 120),
  brief text not null check (char_length(btrim(brief)) between 10 and 1000),
  env text not null check (env ~ '^[a-z][a-z0-9-]{1,39}$'),
  vars text[] not null check (cardinality(vars) between 1 and 4),
  output text not null check (output ~ '^[a-z][a-z0-9-]{0,39}$'),
  expected text not null check (char_length(expected) between 1 and 200),
  start_expression text check (start_expression is null or char_length(start_expression) between 1 and 200),
  hints text[] not null default '{}' check (cardinality(hints) <= 6),
  -- An exit question that replaces the generated one:
  -- {"prompt": text, "options": [text, ...], "answer": index, "explain": text}
  exit jsonb check (exit is null or (jsonb_typeof(exit -> 'options') = 'array'
                     and jsonb_array_length(exit -> 'options') between 2 and 5
                     and (exit ->> 'answer') ~ '^[0-9]$'
                     and (exit ->> 'answer')::int < jsonb_array_length(exit -> 'options')
                     and char_length(coalesce(exit ->> 'prompt', '')) between 5 and 300
                     and char_length(coalesce(exit ->> 'explain', '')) between 5 and 500)),
  -- Show it straight after this challenge number; otherwise at the end of its level.
  after integer check (after is null or after between 1 and 999),
  minutes integer check (minutes is null or minutes between 1 and 60),
  version integer not null default 1,
  created_by uuid,
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists logicbank.revisions (
  id bigint generated always as identity primary key,
  n integer not null,
  version integer not null,
  action text not null,
  snapshot jsonb not null,
  actor uuid,
  at timestamptz not null default now()
);
create index if not exists logic_revisions_n_idx on logicbank.revisions (n, id desc);

alter table logicbank.challenges enable row level security;
alter table logicbank.revisions enable row level security;
revoke all on all tables in schema logicbank from public, anon, authenticated;
revoke all on all sequences in schema logicbank from public, anon, authenticated;

create or replace function logicbank.fail(msg text) returns void
language plpgsql set search_path = '' as $$ begin raise exception using errcode = 'P0001', message = msg; end $$;

create or replace function logicbank.texts(j jsonb) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(btrim(x)) filter (where btrim(x) <> ''), '{}')
    from jsonb_array_elements_text(case when jsonb_typeof(j) = 'array' then j else '[]' end) x;
$$;

create or replace function logicbank.json(c logicbank.challenges) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('n', c.n, 'status', c.status, 'tier', c.tier, 'kind', c.kind, 'title', c.title,
    'brief', c.brief, 'env', c.env, 'vars', to_jsonb(c.vars), 'output', c.output, 'expected', c.expected,
    'start_expression', c.start_expression, 'hints', to_jsonb(c.hints), 'exit', c.exit, 'after', c.after,
    'minutes', c.minutes, 'version', c.version, 'updated_at', c.updated_at);
$$;

create or replace function logicbank.stamp() returns text
language sql stable set search_path = '' as $$
  select coalesce((select max(updated_at)::text || ':' || count(*) from logicbank.challenges), 'empty');
$$;

-- -------------------------------------------------------------- everyone
create or replace function public.logiccraft_challenges(known text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s text := logicbank.stamp();
begin
  if known is not null and known = s then return jsonb_build_object('unchanged', true, 'stamp', s); end if;
  return jsonb_build_object('stamp', s, 'challenges',
    (select coalesce(jsonb_agg(logicbank.json(c) order by c.n), '[]')
       from logicbank.challenges c where c.status in ('published', 'hidden')));
end $$;
revoke all on function public.logiccraft_challenges(text) from public;
grant execute on function public.logiccraft_challenges(text) to anon, authenticated;

-- ------------------------------------------------------- administrators
create or replace function public.logiccraft_admin(action text, payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p jsonb := coalesce(payload, '{}');
  d jsonb;
  c logicbank.challenges;
  old logicbank.challenges;
  num integer;
begin
  if not public.is_content_admin() then perform logicbank.fail('Administrator access is required.'); end if;

  case action
  when 'list' then
    return (select coalesce(jsonb_agg(logicbank.json(x) order by x.n), '[]') from logicbank.challenges x);

  -- Create or edit. "expected" is the version the editor opened (null for a
  -- new number), so two people cannot overwrite each other's changes.
  when 'save' then
    d := p -> 'challenge';
    if jsonb_typeof(d) is distinct from 'object' then perform logicbank.fail('No challenge was sent.'); end if;
    num := (d ->> 'n')::int;
    select * into old from logicbank.challenges where n = num for update;
    if old.n is not null and (p ->> 'expected') is null then
      perform logicbank.fail(format('Challenge %s is already in the database. Open it to edit it.', num));
    end if;
    if old.n is not null and old.version <> (p ->> 'expected')::int then
      perform logicbank.fail('Someone else changed this challenge. Close it and open it again.');
    end if;
    if old.n is null and (p ->> 'expected') is not null then
      perform logicbank.fail('This challenge was removed. Close it and open it again.');
    end if;
    if d ->> 'kind' = 'debug' and nullif(btrim(d ->> 'start_expression'), '') is null then
      perform logicbank.fail('A debugging challenge needs a faulty starting circuit.');
    end if;
    if (select count(distinct v) <> count(v) from unnest(logicbank.texts(d -> 'vars')) v) then
      perform logicbank.fail('Each input can only be used once.');
    end if;
    c.n := num;
    c.status := coalesce(old.status, 'draft');
    c.tier := d ->> 'tier';
    c.kind := coalesce(d ->> 'kind', 'build');
    c.title := btrim(d ->> 'title');
    c.brief := btrim(d ->> 'brief');
    c.env := d ->> 'env';
    c.vars := logicbank.texts(d -> 'vars');
    c.output := d ->> 'output';
    c.expected := btrim(d ->> 'expected');
    c.start_expression := case when c.kind = 'debug' then nullif(btrim(d ->> 'start_expression'), '') end;
    c.hints := logicbank.texts(d -> 'hints');
    c.exit := case when jsonb_typeof(d -> 'exit') = 'object' then d -> 'exit' end;
    c.after := nullif(d ->> 'after', '')::int;
    c.minutes := nullif(d ->> 'minutes', '')::int;
    c.version := coalesce(old.version, 0) + 1;
    c.created_by := coalesce(old.created_by, auth.uid());
    c.created_at := coalesce(old.created_at, now());
    c.updated_by := auth.uid();
    c.updated_at := now();
    insert into logicbank.challenges values (c.*)
      on conflict (n) do update set status = excluded.status, tier = excluded.tier, kind = excluded.kind,
        title = excluded.title, brief = excluded.brief, env = excluded.env, vars = excluded.vars,
        output = excluded.output, expected = excluded.expected, start_expression = excluded.start_expression,
        hints = excluded.hints, exit = excluded.exit, after = excluded.after, minutes = excluded.minutes,
        version = excluded.version, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
    insert into logicbank.revisions (n, version, action, snapshot, actor)
      values (c.n, c.version, case when old.n is null then 'created' else 'edited' end, logicbank.json(c), auth.uid());
    return logicbank.json(c);

  -- Publish, take back to draft, hide (for a built-in number) or archive.
  when 'status' then
    select * into old from logicbank.challenges where n = (p ->> 'n')::int for update;
    if old.n is null then perform logicbank.fail('Challenge not found.'); end if;
    if p ->> 'status' not in ('draft', 'published', 'hidden', 'archived') then perform logicbank.fail('Unknown status.'); end if;
    update logicbank.challenges set status = p ->> 'status', version = version + 1, updated_by = auth.uid(), updated_at = now()
     where n = old.n returning * into c;
    insert into logicbank.revisions (n, version, action, snapshot, actor) values (c.n, c.version, c.status, logicbank.json(c), auth.uid());
    return logicbank.json(c);

  when 'history' then
    return (select coalesce(jsonb_agg(jsonb_build_object('version', r.version, 'action', r.action, 'at', r.at, 'snapshot', r.snapshot) order by r.id desc), '[]')
      from logicbank.revisions r where r.n = (p ->> 'n')::int);

  else perform logicbank.fail('Unknown action.');
  end case;
  return null;
end $$;
revoke all on function public.logiccraft_admin(text, jsonb) from public, anon;
grant execute on function public.logiccraft_admin(text, jsonb) to authenticated;

revoke all on all functions in schema logicbank from public, anon, authenticated;
