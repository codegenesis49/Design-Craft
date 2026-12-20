-- Digital Whiteboard: question timer and extension challenges.
--
-- Timer: each round can carry a countdown (set, extended or stopped by the
-- teacher). Clients get the end time and the server time, so every screen
-- counts down to the same moment and shows the overrun once it passes zero.
--
-- Extension challenge: a follow-up question sent to the pupils who submitted
-- before the timer ran out (or to every pupil who submitted, when no timer
-- was set). It uses the follow-up machinery with question origin 'extension'.
--
-- public.whiteboard is now a small dispatcher for new actions in front of the
-- existing function, which moves to whiteboard.core and is not callable by
-- clients directly.

alter table whiteboard.rounds add column timer_seconds int check (timer_seconds between 5 and 7200);
alter table whiteboard.rounds add column timer_started_at timestamptz;
alter table whiteboard.rounds add column timer_ends_at timestamptz;
alter table whiteboard.questions drop constraint if exists questions_origin_check;
alter table whiteboard.questions add constraint questions_origin_check
  check (origin in ('teacher', 'followup', 'extension'));

create or replace function whiteboard.timer_json(r whiteboard.rounds) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when r.timer_ends_at is null then null else jsonb_build_object(
    'seconds', r.timer_seconds, 'started_at', r.timer_started_at, 'ends_at', r.timer_ends_at,
    'server_time', now()) end;
$$;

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
    'question', case when q.id is not null then jsonb_build_object('id', q.id, 'text', q.text, 'type', q.response_type, 'options', q.options, 'origin', q.origin) end,
    'timer', whiteboard.timer_json(r),
    -- After reveal: the model answer, which options are correct, and the
    -- teacher's explanation for the option this pupil chose (not the others).
    'answer', case when revealed then (
        select jsonb_build_object('model_answer', coalesce(k.model_answer, ''), 'explanation', coalesce(k.explanation, ''),
          'correct_options', coalesce((select jsonb_agg(o.i - 1 order by o.i)
                                         from jsonb_array_elements(k.option_keys) with ordinality o(v, i)
                                        where (o.v ->> 'correct')::boolean), '[]'::jsonb),
          'choice_feedback', case when mine.choice is not null then coalesce(k.option_keys -> mine.choice ->> 'feedback', '') end,
          'choice_correct', case when mine.choice is not null and jsonb_array_length(k.option_keys) > 0
                                 then coalesce((k.option_keys -> mine.choice ->> 'correct')::boolean, false) end)
          from (select 1) one left join whiteboard.answer_keys k on k.question_id = q.id) end,
    'response', case when mine.id is not null then jsonb_build_object(
        'id', mine.id, 'attempt', mine.attempt, 'content', mine.content, 'choice', mine.choice, 'status', mine.status,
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

create or replace function whiteboard.round_json(r whiteboard.rounds, s whiteboard.sessions, history boolean)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', r.id, 'number', r.number, 'kind', r.kind, 'status', r.status,
    'responses_visible', r.responses_visible, 'answer_revealed', r.answer_revealed,
    'opened_at', r.opened_at, 'parent_response_id', r.parent_response_id,
    'timer', whiteboard.timer_json(r),
    'question', (select jsonb_build_object('id', q.id, 'text', q.text, 'type', q.response_type, 'origin', q.origin, 'options', q.options)
                        || whiteboard.key_json(q.id)
                   from whiteboard.questions q where q.id = r.question_id),
    'recipients', (select coalesce(jsonb_agg(x.participant_id), '[]'::jsonb)
                     from whiteboard.round_recipients x where x.round_id = r.id),
    'responses', whiteboard.teacher_responses(r, s, history));
$$;

create or replace function whiteboard.display_json(s whiteboard.sessions) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r whiteboard.rounds;
begin
  select * into r from whiteboard.rounds where id = s.current_round_id;
  return jsonb_build_object(
      'title', s.title, 'code', s.code, 'status', s.status, 'join_locked', s.join_locked,
      'round', case when r.id is not null then jsonb_build_object(
          'number', r.number, 'status', r.status, 'timer', whiteboard.timer_json(r),
          'question', (select q2.text from whiteboard.questions q2 where q2.id = r.question_id),
          'options', (select q2.options from whiteboard.questions q2 where q2.id = r.question_id),
          'answer', case when r.answer_revealed and coalesce((s.projection ->> 'show_answer')::boolean, false)
                         then (select jsonb_build_object('model_answer', k.model_answer, 'explanation', k.explanation,
                                 'correct_options', coalesce((select jsonb_agg(o.i - 1 order by o.i)
                                    from jsonb_array_elements(k.option_keys) with ordinality o(v, i)
                                   where (o.v ->> 'correct')::boolean), '[]'::jsonb),
                                 'counts', (select coalesce(jsonb_agg(c.n order by c.i), '[]'::jsonb) from (
                                    select o.i, (select count(*) from whiteboard.responses x
                                                  join whiteboard.participants y on y.id = x.participant_id
                                                 where x.round_id = r.id and x.status = 'submitted' and y.status = 'active'
                                                   and x.choice = o.i - 1) n
                                      from jsonb_array_elements(k.option_keys) with ordinality o(v, i)) c))
                                 from whiteboard.answer_keys k where k.question_id = r.question_id) end,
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
end $$;

alter function public.whiteboard(text, jsonb) rename to core;
alter function public.core(text, jsonb) set schema whiteboard;
revoke execute on function whiteboard.core(text, jsonb) from public, anon, authenticated;

create function public.whiteboard(action text, payload jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  p jsonb := coalesce(payload, '{}'::jsonb);
  s whiteboard.sessions;
  r whiteboard.rounds;
  q whiteboard.questions;
  ids uuid[];
  secs int;
begin
  case action

  -- start: a new countdown on the current round; add: more (or less) time;
  -- stop: remove the timer.
  when 'timer' then
    s := whiteboard.own((p ->> 'id')::uuid);
    if s.status <> 'active' then perform whiteboard.fail('This session has ended.'); end if;
    select * into r from whiteboard.rounds where id = s.current_round_id;
    if r.id is null then perform whiteboard.fail('There is no open round.'); end if;
    secs := case when p ->> 'seconds' ~ '^-?[0-9]{1,5}$' then (p ->> 'seconds')::int end;
    case p ->> 'op'
      when 'start' then
        if secs is null or secs < 5 or secs > 7200 then
          perform whiteboard.fail('Choose a time between 5 seconds and 2 hours.');
        end if;
        update whiteboard.rounds set timer_seconds = secs, timer_started_at = now(),
               timer_ends_at = now() + make_interval(secs => secs)
         where id = r.id;
      when 'add' then
        if r.timer_ends_at is null then perform whiteboard.fail('Start the timer first.'); end if;
        if secs is null or abs(secs) > 3600 then perform whiteboard.fail('Choose up to an hour.'); end if;
        update whiteboard.rounds set
               timer_ends_at = greatest(now(), timer_ends_at) + make_interval(secs => secs),
               timer_seconds = least(greatest(timer_seconds + secs, 5), 7200)
         where id = r.id;
      when 'stop' then
        update whiteboard.rounds set timer_seconds = null, timer_started_at = null, timer_ends_at = null
         where id = r.id;
      else perform whiteboard.fail('Unknown timer action.');
    end case;
    perform whiteboard.nudge(s.class_topic, 'state');
    perform whiteboard.nudge(s.teacher_topic, 'projection');
    return jsonb_build_object('ok', true);

  when 'extension' then
    s := whiteboard.own((p ->> 'id')::uuid);
    if s.status <> 'active' then perform whiteboard.fail('This session has ended.'); end if;
    if btrim(coalesce(p ->> 'text', '')) = '' then perform whiteboard.fail('Type the extension challenge.'); end if;
    select * into r from whiteboard.rounds where id = s.current_round_id;
    if r.id is null then perform whiteboard.fail('There is no open round.'); end if;
    -- Pupils whose latest answer was submitted before the timer ran out.
    select coalesce(array_agg(x.participant_id), '{}') into ids
      from (select distinct on (y.participant_id) y.participant_id, y.status, y.submitted_at
              from whiteboard.responses y
             where y.round_id = r.id
             order by y.participant_id, y.attempt desc) x
      join whiteboard.participants z on z.id = x.participant_id and z.status = 'active'
     where x.status = 'submitted'
       and (r.timer_ends_at is null or x.submitted_at <= r.timer_ends_at);
    if cardinality(ids) = 0 then
      perform whiteboard.fail('No pupil has finished yet, so nobody would get the challenge.');
    end if;
    insert into whiteboard.questions (session_id, origin, text, status, published_at)
    values (s.id, 'extension', whiteboard.clean_text(p ->> 'text', 2000), 'published', now()) returning * into q;
    insert into whiteboard.answer_keys (question_id, model_answer, explanation)
    values (q.id, whiteboard.clean_text(p ->> 'model_answer', 2000), whiteboard.clean_text(p ->> 'explanation', 3000));
    insert into whiteboard.rounds (session_id, number, kind, question_id, responses_visible)
    values (s.id, coalesce((select max(number) from whiteboard.rounds where session_id = s.id), 0) + 1,
            'followup', q.id, true)
    returning * into r;
    insert into whiteboard.round_recipients (round_id, participant_id) select r.id, unnest(ids);
    perform whiteboard.nudge(s.class_topic, 'state');
    return jsonb_build_object('round_id', r.id, 'count', cardinality(ids));

  else
    return whiteboard.core(action, p);
  end case;
end;
$$;

revoke execute on function public.whiteboard(text, jsonb) from public;
grant execute on function public.whiteboard(text, jsonb) to anon, authenticated;
revoke execute on function whiteboard.timer_json(whiteboard.rounds) from public, anon, authenticated;
revoke execute on function whiteboard.pupil_round(whiteboard.rounds, uuid, text) from public, anon, authenticated;
revoke execute on function whiteboard.round_json(whiteboard.rounds, whiteboard.sessions, boolean) from public, anon, authenticated;
revoke execute on function whiteboard.display_json(whiteboard.sessions) from public, anon, authenticated;
