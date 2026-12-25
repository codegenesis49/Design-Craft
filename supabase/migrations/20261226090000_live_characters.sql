-- ITCraft Live: characters pupils choose, and scores held until the reveal.
--
-- Adds one column and two actions' worth of behaviour. Nothing is removed and
-- existing games carry on: a player without a chosen character keeps the one
-- worked out from their nickname.
--
-- public.itcraft_live is long and has been replaced before, so this edits the
-- version that is actually installed instead of pasting another copy of it.
-- Each edit must match exactly once, otherwise the whole migration stops.

alter table itcraft_live.participants add column if not exists look jsonb;

-- Five small numbers and nothing else, so no text or markup can get through.
create or replace function itcraft_live.clean_look(value jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  k text;
  n numeric;
  out jsonb := '{}'::jsonb;
begin
  if value is null or jsonb_typeof(value) <> 'object' then return null; end if;
  foreach k in array array['c', 'h', 'a', 'f', 'm'] loop
    if jsonb_typeof(value -> k) is distinct from 'number' then return null; end if;
    n := (value ->> k)::numeric;
    if n <> trunc(n) or n < 0 or n > 63 then return null; end if;
    out := out || jsonb_build_object(k, n::int);
  end loop;
  return out;
end $$;

-- Characters can change while the game waits to start, then they are fixed.
create or replace function itcraft_live.set_look(token text, value jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  pl itcraft_live.participants := itcraft_live.player(token);
  clean jsonb := itcraft_live.clean_look(value);
begin
  if clean is null then perform itcraft_live.fail('Choose a character from the list.'); end if;
  if (select g.state from itcraft_live.games g where g.id = pl.game_id) <> 'lobby' then
    perform itcraft_live.fail('The game has started, so characters are fixed.');
  end if;
  update itcraft_live.participants set look = clean where id = pl.id and look is distinct from clean;
  return jsonb_build_object('look', clean);
end $$;

create or replace function itcraft_live.leaderboard(gid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(row_to_json(x) order by x.points desc, x.correct desc, x.nickname), '[]'::jsonb)
  from (
    select p.id, p.nickname, p.look,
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

revoke all on function itcraft_live.clean_look(jsonb), itcraft_live.set_look(text, jsonb),
  itcraft_live.leaderboard(uuid) from public, anon, authenticated;

do $migration$
declare
  source text := pg_get_functiondef('public.itcraft_live(text, jsonb)'::regprocedure);
  edits text[][] := array[
    -- The new action.
    [$a$  when 'leave' then$a$,
     $b$  when 'set_look' then
    return itcraft_live.set_look(p ->> 'token', p -> 'look');

  when 'leave' then$b$],
    -- A player joins with a character straight away.
    [$a$insert into itcraft_live.participants (game_id, nickname, token_hash)$a$,
     $b$insert into itcraft_live.participants (look, game_id, nickname, token_hash)$b$],
    [$a$values (g.id, itcraft_live.clean_nickname(p ->> 'nickname'), itcraft_live.hash(token))$a$,
     $b$values (itcraft_live.clean_look(p -> 'look'), g.id, itcraft_live.clean_nickname(p ->> 'nickname'), itcraft_live.hash(token))$b$],
    -- The player's own device and its top three.
    [$a$'nickname', pl.nickname, 'index', g.current_index,$a$,
     $b$'nickname', pl.nickname, 'look', pl.look, 'index', g.current_index,$b$],
    [$a$jsonb_build_object('nickname', top.entry ->> 'nickname', 'points'$a$,
     $b$jsonb_build_object('nickname', top.entry ->> 'nickname', 'look', top.entry -> 'look', 'points'$b$],
    -- A new total before the reveal would say whether the answer was right.
    [$a$from itcraft_live.responses r where r.participant_id = pl.id),$a$,
     $b$from itcraft_live.responses r where r.participant_id = pl.id
                  and (r.position <> g.current_index or g.state in ('answer_revealed', 'leaderboard', 'completed'))),$b$],
    [$a$from itcraft_live.responses where participant_id = pl.id and correct),$a$,
     $b$from itcraft_live.responses r where r.participant_id = pl.id and r.correct
                  and (r.position <> g.current_index or g.state in ('answer_revealed', 'leaderboard', 'completed'))),$b$]
  ];
  i int;
  found int;
begin
  for i in 1 .. array_length(edits, 1) loop
    found := (length(source) - length(replace(source, edits[i][1], ''))) / length(edits[i][1]);
    if found <> 1 then
      raise exception 'itcraft_live has changed: edit % matched % times. Nothing was applied.', i, found;
    end if;
    source := replace(source, edits[i][1], edits[i][2]);
  end loop;
  execute source;
end $migration$;
