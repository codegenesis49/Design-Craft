-- CraftMark, second version: the model's meaning vectors are now worked out
-- from the words themselves (concepts, word pairs, word fragments) every time
-- an answer is marked. Supabase's built-in neural model ran out of compute
-- time on longer answers and is due to be retired, so nothing is stored or
-- downloaded any more.
--
-- Also: the settings update gets its WHERE clause (Supabase rejects an UPDATE
-- without one from the browser), marks are released only at 0.9 confidence or
-- above by default, and the schedule runs only when answers are waiting.

drop trigger if exists craftmark_forget on craftmark.examples;
drop function if exists craftmark.forget_vectors();
drop table if exists craftmark.vectors;
drop index if exists craftmark.examples_pending;
alter table craftmark.examples drop column if exists embedded;
drop extension if exists vector;

alter table craftmark.settings alter column min_confidence set default 0.9;
update craftmark.settings set min_confidence = 0.9 where id and min_confidence = 0.8;

-- The trigger no longer has an "embedded" flag to keep.
create or replace function craftmark.capture_homework() returns trigger
language plpgsql security definer set search_path = '' as $$
declare it homework.items; ans text; q jsonb;
begin
  if tg_op = 'INSERT' and new.teacher_marks is null then return new; end if;
  if tg_op = 'UPDATE' and new.teacher_marks is not distinct from old.teacher_marks then return new; end if;
  select i.* into it from homework.items i
    join homework.attempts a on a.set_id = i.set_id
   where a.id = new.attempt_id and i.position = new.position;
  if it.set_id is null or it.kind <> 'question' or it.body ->> 'kind' not in ('written', 'short') then return new; end if;
  if new.teacher_marks is null then
    delete from craftmark.examples e where e.origin ->> 'source' = 'homework'
       and e.origin ->> 'attempt' = new.attempt_id::text and e.origin ->> 'position' = new.position::text;
    return new;
  end if;
  ans := craftmark.answer_text(it.body ->> 'kind', new.response);
  if ans = '' or char_length(ans) > 6000 then return new; end if;
  q := it.body;
  insert into craftmark.examples (question_id, answer, marks, points, source, origin, created_by)
  values (it.ref, ans, least(new.teacher_marks, coalesce((q ->> 'marks')::int, new.teacher_marks)),
          craftmark.implied_points(q, new.teacher_marks), 'teacher',
          jsonb_build_object('source', 'homework', 'attempt', new.attempt_id, 'position', new.position),
          auth.uid())
  on conflict ((origin ->> 'source'), (origin ->> 'attempt'), (origin ->> 'position')) where origin is not null
  do update set answer = excluded.answer, marks = excluded.marks,
                points = case when craftmark.examples.points is not null
                                and (select count(*) from jsonb_each(craftmark.examples.points) x where x.value = 'true'::jsonb)
                                    >= least(excluded.marks, 1) and excluded.marks > 0
                              then craftmark.examples.points else excluded.points end,
                updated_at = now();
  return new;
end $$;
revoke all on function craftmark.capture_homework() from public, anon, authenticated;

select cron.unschedule('craftmark-sweep') where exists (select 1 from cron.job where jobname = 'craftmark-sweep');
select cron.schedule('craftmark-sweep', '* * * * *', $job$
  select craftmark.call('{"action":"sweep"}'::jsonb)
   where (select enabled from craftmark.settings) and exists (select 1 from craftmark.pending);
$job$);

create or replace function public.craftmark(action text, payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p jsonb := coalesce(payload, '{}');
  uid uuid;
  st craftmark.settings;
  a homework.attempts;
  s homework.sets;
  it homework.items;
  n int;
  e craftmark.examples;
  admin boolean := public.is_content_admin();
begin
  case action

  when 'overview' then
    uid := craftmark.teacher();
    select * into st from craftmark.settings;
    return jsonb_build_object(
      'admin', admin,
      'settings', jsonb_build_object('enabled', st.enabled, 'auto_release', st.auto_release,
                    'release_levels', st.release_levels, 'min_confidence', st.min_confidence,
                    'updated_at', st.updated_at),
      'model', (select jsonb_build_object('id', m.id, 'metrics', m.metrics, 'examples', m.examples,
                  'created_at', m.created_at, 'version', m.params ->> 'version')
                  from craftmark.models m where m.active),
      'history', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'metrics', m.metrics,
                    'examples', m.examples, 'active', m.active, 'created_at', m.created_at) order by m.id desc), '[]')
                    from (select * from craftmark.models order by id desc limit 20) m),
      'examples', jsonb_build_object(
          'total', (select count(*) from craftmark.examples),
          'teacher', (select count(*) from craftmark.examples where source = 'teacher'),
          'exemplar', (select count(*) from craftmark.examples where source = 'exemplar'),
          'starter', (select count(*) from craftmark.examples where source = 'starter'),
          'questions', (select count(distinct question_id) from craftmark.examples)),
      'queue', (select count(*) from homework.responses r
                  join homework.attempts a on a.id = r.attempt_id
                  join homework.sets s on s.id = a.set_id
                 where s.teacher_id = uid and r.ai_suggestion is not null
                   and r.teacher_marks is null and r.auto_marks is null),
      'released', (select count(*) from homework.responses r
                  join homework.attempts a on a.id = r.attempt_id
                  join homework.sets s on s.id = a.set_id
                 where s.teacher_id = uid and r.ai_suggestion is not null
                   and r.teacher_marks is null and r.auto_marks is not null),
      'waiting', (select count(*) from craftmark.pending x where x.teacher_id = uid));

  -- Answers the model has suggested marks for. 'flagged' (default) waits for a
  -- teacher; 'released' were marked automatically and can be spot-checked.
  when 'queue' then
    uid := craftmark.teacher();
    return (select coalesce(jsonb_agg(x order by x ->> 'submitted_at', x ->> 'position'), '[]') from (
      select jsonb_build_object(
        'attempt', r.attempt_id, 'position', r.position, 'set', s.id, 'set_title', s.title,
        'pupil', homework.name_of(a.user_id), 'submitted_at', a.submitted_at,
        'question_id', i.ref, 'question', i.body, 'response', r.response,
        'auto_marks', r.auto_marks, 'suggestion', r.ai_suggestion) x
        from homework.responses r
        join homework.attempts a on a.id = r.attempt_id
        join homework.sets s on s.id = a.set_id
        join homework.items i on i.set_id = s.id and i.position = r.position
       where s.teacher_id = uid and r.ai_suggestion is not null and r.teacher_marks is null
         and (case when p ->> 'view' = 'released' then r.auto_marks is not null else r.auto_marks is null end)
         and (p ->> 'set' is null or s.id = (p ->> 'set')::uuid)
       order by a.submitted_at desc
       limit least(coalesce((p ->> 'limit')::int, 60), 200)) q);

  -- A teacher's mark for one answer. It is saved on the homework like any
  -- other teacher mark, and the trigger turns it into training data.
  when 'confirm' then
    uid := craftmark.teacher();
    select * into a from homework.attempts x where x.id = (p ->> 'attempt')::uuid;
    select * into s from homework.sets x where x.id = a.set_id and x.teacher_id = uid;
    if s.id is null then perform craftmark.fail('Answer not found.'); end if;
    if a.submitted_at is null then perform craftmark.fail('This pupil has not handed in yet.'); end if;
    select * into it from homework.items i where i.set_id = s.id and i.position = (p ->> 'position')::int;
    n := (p ->> 'marks')::int;
    if it.set_id is null then perform craftmark.fail('Answer not found.'); end if;
    if n is null or n not between 0 and it.marks then perform craftmark.fail('Marks out of range.'); end if;
    insert into homework.responses (attempt_id, position, teacher_marks, comment)
    values (a.id, it.position, n, left(coalesce(p ->> 'comment', ''), 2000))
    on conflict (attempt_id, position) do update
      set teacher_marks = excluded.teacher_marks,
          comment = case when p ? 'comment' then excluded.comment else homework.responses.comment end;
    if jsonb_typeof(p -> 'points') = 'object' then
      update craftmark.examples x set points = p -> 'points', updated_at = now()
       where x.origin ->> 'source' = 'homework' and x.origin ->> 'attempt' = a.id::text
         and x.origin ->> 'position' = it.position::text;
    end if;
    return jsonb_build_object('saved', true);

  -- Written and short questions in the bank, with how much training data each has.
  when 'questions' then
    uid := craftmark.teacher();
    return (select coalesce(jsonb_agg(jsonb_build_object(
              'id', q.id, 'kind', q.kind, 'marks', q.marks, 'prompt', q.prompt, 'unit', q.unit_id,
              'topic', q.topic_id, 'source', q.source, 'levels', q.answer ? 'levels',
              'examples', (select count(*) from craftmark.examples e where e.question_id = q.id),
              'teacher', (select count(*) from craftmark.examples e where e.question_id = q.id and e.source = 'teacher'))
              order by q.unit_id, q.position, q.id), '[]')
              from qbank.questions q
             where q.kind in ('written', 'short') and q.status <> 'archived'
               and (p ->> 'search' is null or q.prompt ilike '%' || (p ->> 'search') || '%' or q.id ilike (p ->> 'search') || '%'
                    or coalesce(q.source, '') ilike '%' || (p ->> 'search') || '%'));

  when 'question' then
    uid := craftmark.teacher();
    return (select qbank.question_json(q) || jsonb_build_object(
              'scenario_json', (select qbank.scenario_json(y) from qbank.scenarios y where y.id = q.scenario_id),
              'examples', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'answer', e.answer, 'marks', e.marks,
                    'points', e.points, 'source', e.source, 'note', e.note, 'created_at', e.created_at)
                    order by e.marks desc, e.id), '[]')
                    from craftmark.examples e where e.question_id = q.id))
              from qbank.questions q where q.id = p ->> 'id');

  when 'add_example', 'update_example' then
    uid := craftmark.admin();
    if action = 'update_example' then
      select * into e from craftmark.examples x where x.id = (p ->> 'id')::bigint;
      if e.id is null then perform craftmark.fail('Example not found.'); end if;
    else
      if not exists (select 1 from qbank.questions q where q.id = p ->> 'question_id' and q.kind in ('written', 'short')) then
        perform craftmark.fail('Choose a written or short-answer question.');
      end if;
    end if;
    n := (p ->> 'marks')::int;
    if n is null or n < 0 or n > (select q.marks from qbank.questions q where q.id = coalesce(e.question_id, p ->> 'question_id')) then
      perform craftmark.fail('Marks out of range.');
    end if;
    if btrim(coalesce(p ->> 'answer', '')) = '' then perform craftmark.fail('Write the example answer.'); end if;
    if action = 'add_example' then
      insert into craftmark.examples (question_id, answer, marks, points, source, note, created_by)
      values (p ->> 'question_id', left(btrim(p ->> 'answer'), 6000), n,
              case when jsonb_typeof(p -> 'points') = 'object' then p -> 'points' end,
              case when p ->> 'source' = 'starter' then 'starter' else 'exemplar' end,
              nullif(left(coalesce(p ->> 'note', ''), 500), ''), uid)
      returning * into e;
    else
      update craftmark.examples set answer = left(btrim(p ->> 'answer'), 6000), marks = n,
             points = case when jsonb_typeof(p -> 'points') = 'object' then p -> 'points' end,
             note = nullif(left(coalesce(p ->> 'note', ''), 500), ''), updated_at = now()
       where id = e.id returning * into e;
    end if;
    return jsonb_build_object('id', e.id);

  when 'delete_example' then
    uid := craftmark.admin();
    delete from craftmark.examples where id = (p ->> 'id')::bigint;
    get diagnostics n = row_count;
    return jsonb_build_object('deleted', n);

  -- Clears every starter example (the samples shipped to train the first model).
  when 'delete_starters' then
    uid := craftmark.admin();
    delete from craftmark.examples where source = 'starter';
    get diagnostics n = row_count;
    return jsonb_build_object('deleted', n);

  when 'settings' then
    uid := craftmark.admin();
    update craftmark.settings set
      enabled = coalesce((p ->> 'enabled')::boolean, enabled),
      auto_release = coalesce((p ->> 'auto_release')::boolean, auto_release),
      release_levels = coalesce((p ->> 'release_levels')::boolean, release_levels),
      min_confidence = least(1, greatest(0.5, coalesce((p ->> 'min_confidence')::numeric, min_confidence))),
      updated_by = uid, updated_at = now()
     where id;
    return public.craftmark('overview', '{}');

  -- Go back to an earlier training run.
  when 'activate_model' then
    uid := craftmark.admin();
    if not exists (select 1 from craftmark.models where id = (p ->> 'id')::bigint) then
      perform craftmark.fail('Model not found.');
    end if;
    update craftmark.models set active = false where active;
    update craftmark.models set active = true where id = (p ->> 'id')::bigint;
    return public.craftmark('overview', '{}');

  else
    perform craftmark.fail('Unknown action.');
  end case;
  return null;
end $$;

revoke all on function public.craftmark(text, jsonb) from public;
grant execute on function public.craftmark(text, jsonb) to authenticated;
