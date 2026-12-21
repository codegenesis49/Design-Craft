-- ExamPrep round 3 (PROPOSED, NOT APPLIED). Builds on
-- 20261220090000_examprep_assessments.sql, which is also not applied yet.
-- Nothing here drops a table or a column, and no curriculum table is
-- duplicated: question content stays in the versioned app bank and
-- assigned exams keep using examprep.items / examprep.keys.
--
-- 1. Public, versioned item config: support level and content version per
--    assigned question (examprep.items). Private marking config (policies,
--    accepted answers, many-to-one keys) stays in examprep.keys, which is
--    never returned to a pupil before the teacher releases results.
-- 2. Server marking mirrors the app: classification policies and
--    distractors, strict short-answer matching with plurals and
--    abbreviations, many-to-one line matching.
-- 3. Who marked each response: auto, teacher or a CraftMark AI suggestion
--    (no AI provider is enabled; the column is ready for one).
-- 4. Flashcard progress for registered (non-guest) accounts, through its
--    own SECURITY DEFINER function. Guests keep progress in the browser.

-- ------------------------------------------------------------ 1. config
alter table examprep.exams
  add column if not exists series text not null default 'independent'
    check (series in ('guided','intermediate','independent','mock','mastery')),
  add column if not exists support text not null default 'none'
    check (support in ('full','reduced','none')),
  add column if not exists difficulty text not null default 'standard'
    check (difficulty in ('foundation','standard','challenging'));

alter table examprep.items
  add column if not exists content_version integer not null default 1
    check (content_version between 1 and 1000);

-- ------------------------------------------------- 3. marking source
alter table examprep.responses
  add column if not exists marked_by text
    check (marked_by in ('auto','teacher','ai')),
  add column if not exists ai_suggestion jsonb
    check (ai_suggestion is null or octet_length(ai_suggestion::text) <= 8000);

-- ------------------------------------------------------- 2. marking
-- Canonical form of a short answer: lower case, no punctuation, singular
-- words and expanded abbreviations. Mirrors src/examprep/answers.ts for the
-- common cases; anything it cannot match is left for the teacher.
create or replace function examprep.canon(s text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  t text := lower(coalesce(s, ''));
  w text;
  out text[] := '{}';
  keep text[] := array['virus','analysis','access','process','business','address',
    'wireless','bus','gas','this','us','is','was','has','its','yes','less','loss',
    'series','status','campus','basis','news','class','pass','glass','cross',
    'progress','success','kiosk'];
begin
  t := regexp_replace(t, '[''’`]', '', 'g');
  t := regexp_replace(t, '&', ' and ', 'g');
  t := btrim(regexp_replace(t, '[^a-z0-9%]+', ' ', 'g'));
  if t = '' then return ''; end if;
  foreach w in array string_to_array(t, ' ') loop
    if length(w) > 3 and not (w = any(keep)) then
      if w ~ 'ies$' and length(w) > 4 then w := left(w, -3) || 'y';
      elsif w ~ 'uses$' and left(w, -2) = any(keep) then w := left(w, -2);
      elsif w ~ '(ches|shes|sses|xes|zes)$' then w := left(w, -2);
      elsif w ~ '(ss|us|is)$' then null;
      elsif w ~ 's$' then w := left(w, -1);
      end if;
    end if;
    out := out || w;
  end loop;
  t := ' ' || array_to_string(out, ' ') || ' ';
  t := replace(t, ' 2fa ', ' two factor authentication ');
  t := replace(t, ' mfa ', ' multi factor authentication ');
  t := replace(t, ' nas ', ' network attached storage ');
  t := replace(t, ' dos ', ' denial of service ');
  t := replace(t, ' hdd ', ' hard disk drive ');
  t := replace(t, ' ssd ', ' solid state drive ');
  t := replace(t, ' cma ', ' computer misuse act ');
  t := replace(t, ' dpa ', ' data protection act ');
  t := replace(t, ' gdpr ', ' data protection act ');
  t := replace(t, ' foi ', ' freedom of information act ');
  t := replace(t, ' foia ', ' freedom of information act ');
  t := replace(t, ' cdpa ', ' copyright design and patent act ');
  t := replace(t, ' hswa ', ' health and safety at work act ');
  t := replace(t, ' wi fi ', ' wifi ');
  t := replace(t, ' e mail ', ' email ');
  t := replace(t, ' fire wall ', ' firewall ');
  t := replace(t, ' anti viru ', ' antivirus ');
  return btrim(t);
end $$;

create or replace function examprep.auto_mark(kind text, marks integer, key jsonb, response jsonb)
returns integer language plpgsql immutable set search_path = '' as $$
declare
  right_count integer := 0; total integer := 0; k text; ci integer;
  wrong_distractors integer := 0; ok boolean; pick text; want text;
  used integer[] := '{}'; seen text[] := '{}'; g integer; a text; unmatched boolean := false;
begin
  if kind = 'choice' then
    return case when jsonb_typeof(response -> 'value') = 'number'
      and (response ->> 'value')::int = (key ->> 'answer')::int then marks else 0 end;
  elsif kind = 'multi' then
    if jsonb_typeof(response -> 'value') <> 'array'
       or jsonb_array_length(response -> 'value') > jsonb_array_length(key -> 'answers') then
      return 0;
    end if;
    select count(distinct v) into right_count
      from jsonb_array_elements_text(response -> 'value') v
     where v in (select jsonb_array_elements_text(key -> 'answers'));
    return least(right_count, marks);
  elsif kind = 'match' then
    -- One mark per correct line; several terms may share a description.
    total := jsonb_array_length(key -> 'pairs');
    for i in 0 .. total - 1 loop
      if (response -> 'value' ->> i::text) = (key -> 'pairs' ->> i) then right_count := right_count + 1; end if;
    end loop;
    return least(right_count, marks);
  elsif kind = 'categorise' then
    -- key: {"cards":[category or -1 for a distractor], "policy": "scaled"|"per-card"|"per-category"}
    total := jsonb_array_length(key -> 'cards');
    for i in 0 .. total - 1 loop
      pick := response -> 'value' ->> i::text;
      want := key -> 'cards' ->> i;
      if want = '-1' then
        if pick is not null then wrong_distractors := wrong_distractors + 1; end if;
      elsif pick = want then right_count := right_count + 1;
      end if;
    end loop;
    if coalesce(key ->> 'policy', 'scaled') = 'per-category' then
      right_count := 0;
      for ci in select distinct (c)::int from jsonb_array_elements_text(key -> 'cards') c where c <> '-1' loop
        ok := true;
        for i in 0 .. total - 1 loop
          pick := response -> 'value' ->> i::text;
          want := key -> 'cards' ->> i;
          if (want = ci::text and pick is distinct from ci::text)
             or (want <> ci::text and pick = ci::text) then ok := false; end if;
        end loop;
        if ok then right_count := right_count + 1; end if;
      end loop;
      return least(right_count, marks);
    elsif key ->> 'policy' = 'per-card' then
      return least(greatest(0, right_count - wrong_distractors), marks);
    end if;
    select count(*) into total from jsonb_array_elements_text(key -> 'cards') c where c <> '-1';
    return case when total = 0 then 0
      else round(greatest(0, right_count - wrong_distractors)::numeric / total * marks)::int end;
  elsif kind = 'label' then
    for k in select jsonb_object_keys(key -> 'labels') loop
      if exists (select 1 from jsonb_array_elements_text(key -> 'labels' -> k) x
                 where examprep.canon(x) = examprep.canon(response -> 'value' ->> k)) then
        right_count := right_count + 1;
      end if;
    end loop;
    return least(right_count, marks);
  elsif kind = 'short' then
    -- key: {"accept":[["firewall"],["encryption","encrypt"]], "reject":[...]}
    -- response: {"value":{"answers":["Firewalls","..."]}}
    -- Exact canonical matches only, one mark per synonym group, no repeat
    -- credit. Any answer it cannot match goes to the teacher (null).
    for a in select jsonb_array_elements_text(coalesce(response -> 'value' -> 'answers', '[]')) loop
      if examprep.canon(a) = '' then continue; end if;
      if examprep.canon(a) = any(seen) then continue; end if;
      seen := seen || examprep.canon(a);
      if exists (select 1 from jsonb_array_elements_text(coalesce(key -> 'reject', '[]')) r
                 where examprep.canon(r) = examprep.canon(a)) then continue; end if;
      select min(ord - 1) into g
        from jsonb_array_elements(key -> 'accept') with ordinality grp(arr, ord)
       where exists (select 1 from jsonb_array_elements_text(grp.arr) syn
                      where examprep.canon(syn) = examprep.canon(a));
      if g is null then unmatched := true;
      elsif not (g = any(used)) then used := used || g; right_count := right_count + 1;
      end if;
    end loop;
    if unmatched then return null; end if;
    return least(right_count, marks);
  end if;
  return null; -- teacher marks it
end $$;

create or replace function examprep.finish(a examprep.attempts) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update examprep.responses r
     set auto_marks = examprep.auto_mark(i.kind, i.marks, k.key, r.response),
         marked_by = case when examprep.auto_mark(i.kind, i.marks, k.key, r.response) is null
                          then null else 'auto' end
    from examprep.items i join examprep.keys k on k.exam_id = i.exam_id and k.position = i.position
   where r.attempt_id = a.id and i.exam_id = a.exam_id and i.position = r.position;
  update examprep.attempts set submitted_at = coalesce(submitted_at, now()) where id = a.id;
end $$;

revoke all on function examprep.canon(text) from public, anon, authenticated;
revoke all on function examprep.auto_mark(text, integer, jsonb, jsonb) from public, anon, authenticated;
revoke all on function examprep.finish(examprep.attempts) from public, anon, authenticated;

-- -------------------------------------------- 4. flashcard progress
create table if not exists examprep.card_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  card text not null check (card ~ '^[a-z0-9.-]{1,60}@[0-9]{1,4}$'), -- id@version
  state jsonb not null check (jsonb_typeof(state) = 'object' and octet_length(state::text) <= 600),
  updated_at timestamptz not null default now(),
  primary key (user_id, card)
);
alter table examprep.card_progress enable row level security;
revoke all on examprep.card_progress from public, anon, authenticated;

-- Registered accounts only: anonymous guests keep progress in the browser,
-- so a shared school computer never mixes two pupils' progress.
create or replace function public.examprep_cards(action text, payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  p jsonb := coalesce(payload, '{}');
  n integer;
begin
  if uid is null or not exists (
    select 1 from auth.users u where u.id = uid
      and not coalesce(u.is_anonymous, false) and u.email_confirmed_at is not null) then
    perform examprep.fail('Sign in with a confirmed account to save flashcard progress.');
  end if;
  case action
  when 'get' then
    return coalesce((select jsonb_object_agg(card, state) from examprep.card_progress
                      where user_id = uid), '{}'::jsonb);
  when 'save' then
    -- payload: {"cards": {"fc-worm@1": {...}, ...}}, at most 200 per call.
    if jsonb_typeof(p -> 'cards') <> 'object' then perform examprep.fail('Nothing to save.'); end if;
    select count(*) into n from jsonb_object_keys(p -> 'cards');
    if n > 200 then perform examprep.fail('Too many cards in one save.'); end if;
    insert into examprep.card_progress (user_id, card, state, updated_at)
    select uid, key, value, now() from jsonb_each(p -> 'cards')
    on conflict (user_id, card) do update set state = excluded.state, updated_at = now();
    select count(*) into n from examprep.card_progress where user_id = uid;
    if n > 2000 then perform examprep.fail('Flashcard progress limit reached.'); end if;
    return jsonb_build_object('saved', true);
  when 'reset' then
    delete from examprep.card_progress where user_id = uid;
    return jsonb_build_object('reset', true);
  else
    perform examprep.fail('Unknown action.');
  end case;
  return null;
end $$;

revoke all on function public.examprep_cards(text, jsonb) from public, anon;
grant execute on function public.examprep_cards(text, jsonb) to authenticated;
