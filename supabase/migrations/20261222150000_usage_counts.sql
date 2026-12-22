-- Usage summary for administrators. Holds totals only: no names, accounts,
-- addresses, device ids or page addresses. A browser sends one small summary
-- when the page is hidden, not one request per click, and each summary adds
-- to a few rows per day. Counts are estimates: anyone can call a public
-- function, so each summary is capped and so is the number taken per day.

create schema if not exists usage;
revoke all on schema usage from public, anon, authenticated;

create table if not exists usage.daily (
  day date not null,
  metric text not null check (metric ~ '^[a-z_:]{1,40}$'),
  -- Several rows per count, so a class finishing together does not queue
  -- for one row. Slot 0 holds the totals of finished days.
  slot smallint not null default 0,
  n bigint not null default 0,
  primary key (day, metric, slot)
);
alter table usage.daily enable row level security;
revoke all on usage.daily from public, anon, authenticated;

create or replace function public.usage_ping(payload jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Europe/London')::date;
  agent text := nullif(current_setting('request.headers', true), '')::jsonb ->> 'user-agent';
  spread smallint := 1 + floor(random() * 8);
  robot boolean;
  used bigint;
begin
  if payload is null or jsonb_typeof(payload) <> 'object' or octet_length(payload::text) > 1500 then return; end if;
  select coalesce(sum(n), 0) into used from usage.daily d where d.day = today and d.metric = 'pings';
  if used >= 50000 then return; end if;
  robot := coalesce(payload -> 'auto' = 'true', false)
    or coalesce(agent, '') ~* '(bot|crawl|spider|slurp|headless|lighthouse|preview|python|curl|wget|scan)';
  insert into usage.daily as d (day, metric, slot, n)
  select today, m.metric, spread, m.n from (
      select 'pings' as metric, 1 as n
      union all select case when robot then 'automated_sessions' when payload -> 'seen' = 'true' then 'sessions' else 'unconfirmed_sessions' end, 1
        where payload -> 'session' = 'true'
      union all select v.metric, 1 from (values ('visitors_day', 'day'), ('visitors_week', 'week'), ('visitors_month', 'month')) v(metric, field)
        where not robot and payload -> v.field = 'true'
      union all select 'page_views', least((payload ->> 'views')::int, 300)
        where not robot and payload ->> 'views' ~ '^[1-9][0-9]{0,4}$'
      union all select 'open:' || o.key, least(o.value::int, 30)
        from jsonb_each_text(case when jsonb_typeof(payload -> 'open') = 'object' then payload -> 'open' else '{}' end) o
        where not robot and o.value ~ '^[1-9][0-9]{0,2}$'
          and o.key in ('whiteboard', 'live', 'examprep', 'flashcards', 'logiccraft', 'systemscraft', 'networkcraft', 'cybercraft',
                        'sqlcraft', 'formcraft', 'designcraft', 'codecraft', 'iotcraft', 'homework', 'projects')
    ) m
  -- One order for everyone, so two summaries can never block each other.
  order by m.metric
  on conflict (day, metric, slot) do update set n = d.n + excluded.n;
end $$;
revoke execute on function public.usage_ping(jsonb) from public;
grant execute on function public.usage_ping(jsonb) to anon, authenticated;

-- Totals the server already knows. Counted from existing records, so nothing
-- extra is written while a class is working.
create or replace function usage.activity(d date) returns table (metric text, n bigint)
language sql stable security definer set search_path = '' as $$
  with t as (select (d::timestamp at time zone 'Europe/London') a, ((d + 1)::timestamp at time zone 'Europe/London') b)
  select 'new_accounts', count(*) from auth.users u, t where not coalesce(u.is_anonymous, false) and u.created_at >= t.a and u.created_at < t.b
  union all select 'whiteboards', count(*) from whiteboard.sessions s, t where s.created_at >= t.a and s.created_at < t.b
  union all select 'live_games', count(*) from itcraft_live.games g, t where g.created_at >= t.a and g.created_at < t.b
  union all select 'done_homework', count(*) from homework.attempts x, t where x.submitted_at >= t.a and x.submitted_at < t.b
  union all select 'done_exams', count(*) from examprep.attempts x, t where x.submitted_at >= t.a and x.submitted_at < t.b
  union all select 'done_labs', count(*) from labs.submissions x, t where x.submitted_at >= t.a and x.submitted_at < t.b
  union all select 'done_whiteboard', count(*) from whiteboard.responses x, t where x.status = 'submitted' and x.submitted_at >= t.a and x.submitted_at < t.b
$$;

-- Nightly: keep yesterday's totals (whiteboards and games are deleted later),
-- fold each finished day into one row per count, drop days over two years old.
create or replace function usage.roll() returns void
language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Europe/London')::date;
begin
  insert into usage.daily as d (day, metric, slot, n)
    select today - 1, a.metric, 0, a.n from usage.activity(today - 1) a where a.n > 0
  on conflict (day, metric, slot) do update set n = greatest(d.n, excluded.n);
  with spread as (delete from usage.daily x where x.day < today and x.slot > 0 returning x.day, x.metric, x.n)
  insert into usage.daily as d (day, metric, slot, n)
    select s.day, s.metric, 0, sum(s.n) from spread s group by s.day, s.metric
  on conflict (day, metric, slot) do update set n = d.n + excluded.n;
  delete from usage.daily x where x.day < today - 760;
end $$;

create or replace function public.usage_report(days integer default 90) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Europe/London')::date;
  span int := least(greatest(coalesce(days, 90), 1), 760);
begin
  if not public.is_content_admin() then
    raise exception 'Administrators only.' using errcode = 'P0001';
  end if;
  return jsonb_build_object(
    'today', today,
    'accounts', (select count(*) from auth.users u where not coalesce(u.is_anonymous, false) and u.email_confirmed_at is not null),
    'active_whiteboards', (select count(*) from whiteboard.sessions s where s.status = 'active' and s.expires_at > now()),
    'active_games', (select count(*) from itcraft_live.games g where g.state <> 'completed' and g.expires_at > now()),
    'days', (select coalesce(jsonb_object_agg(x.day, x.counts), '{}') from (
        select r.day, jsonb_object_agg(r.metric, r.n) counts from (
          select d.day, d.metric, sum(d.n) n from usage.daily d
           where d.day > today - span and d.metric <> 'pings' group by d.day, d.metric
          union all select today, a.metric, a.n from usage.activity(today) a where a.n > 0
        ) r group by r.day) x));
end $$;
revoke execute on function public.usage_report(integer) from public, anon;
grant execute on function public.usage_report(integer) to authenticated;
revoke execute on function usage.activity(date), usage.roll() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('usage-roll', '20 1 * * *', 'select usage.roll()');
  end if;
end $$;
