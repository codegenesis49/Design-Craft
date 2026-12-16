-- Digital Whiteboard: multiple-choice (diagnostic) questions.
--
-- A question can now be 'multiple_choice' with 2 to 6 options. Option text is
-- public once the question is published. Which options are correct, and the
-- teacher's explanation or action for each option, live in answer_keys and
-- reach a pupil only after the reveal (and then only the explanation for the
-- option that pupil chose). Multiple-choice answers are marked automatically;
-- the app labels that as automatic and the teacher can still assess.

alter table whiteboard.questions drop constraint if exists questions_response_type_check;
alter table whiteboard.questions add constraint questions_response_type_check
  check (response_type in ('free_text', 'multiple_choice'));
alter table whiteboard.questions add column options jsonb not null default '[]'::jsonb
  check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) <= 6);
alter table whiteboard.questions add constraint questions_options_match
  check ((response_type = 'multiple_choice') = (jsonb_array_length(options) >= 2));
alter table whiteboard.answer_keys add column option_keys jsonb not null default '[]'::jsonb
  check (jsonb_typeof(option_keys) = 'array');
-- Teachers see boards as pupils write by default (pupils are told).
alter table whiteboard.sessions alter column visibility set default 'live';
alter table whiteboard.responses add column choice int check (choice between 0 and 5);

-- Validate the editor's options: [{text, correct, feedback}, ...].
create or replace function whiteboard.clean_options(p jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  opts jsonb := coalesce(p -> 'options', '[]'::jsonb);
  texts jsonb := '[]'::jsonb;
  keys jsonb := '[]'::jsonb;
  o jsonb;
  t text;
begin
  if coalesce(p ->> 'type', 'free_text') <> 'multiple_choice' then
    return jsonb_build_object('type', 'free_text', 'options', '[]'::jsonb, 'keys', '[]'::jsonb);
  end if;
  if jsonb_typeof(opts) <> 'array' then perform whiteboard.fail('Add the answer options.'); end if;
  for o in select value from jsonb_array_elements(opts) loop
    t := btrim(whiteboard.clean_text(o ->> 'text', 300));
    if t = '' then perform whiteboard.fail('Every option needs some text.'); end if;
    texts := texts || to_jsonb(t);
    keys := keys || jsonb_build_object('correct', coalesce((o ->> 'correct')::boolean, false),
                                       'feedback', whiteboard.clean_text(o ->> 'feedback', 1000));
  end loop;
  if jsonb_array_length(texts) < 2 or jsonb_array_length(texts) > 6 then
    perform whiteboard.fail('A multiple-choice question needs 2 to 6 options.');
  end if;
  return jsonb_build_object('type', 'multiple_choice', 'options', texts, 'keys', keys);
end $$;

create or replace function whiteboard.key_json(qid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('model_answer', coalesce(k.model_answer, ''), 'explanation', coalesce(k.explanation, ''),
                            'option_keys', coalesce(k.option_keys, '[]'::jsonb))
    from (select 1) one left join whiteboard.answer_keys k on k.question_id = qid;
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
    'question', case when q.id is not null then jsonb_build_object('id', q.id, 'text', q.text, 'type', q.response_type, 'options', q.options) end,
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
      'choice', case when history or (r.responses_visible and (x.status = 'submitted' or s.visibility = 'live'))
                     then x.choice end,
      -- Automatic marking for multiple choice, labelled as automatic in the app.
      'auto_correct', case when x.choice is not null and (history or (r.responses_visible and x.status = 'submitted'))
                           then (select (k.option_keys -> x.choice ->> 'correct')::boolean
                                   from whiteboard.answer_keys k
                                  where k.question_id = r.question_id and jsonb_array_length(k.option_keys) > 0) end,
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
    'question', (select jsonb_build_object('id', q.id, 'text', q.text, 'type', q.response_type, 'origin', q.origin, 'options', q.options)
                        || whiteboard.key_json(q.id)
                   from whiteboard.questions q where q.id = r.question_id),
    'recipients', (select coalesce(jsonb_agg(x.participant_id), '[]'::jsonb)
                     from whiteboard.round_recipients x where x.round_id = r.id),
    'responses', whiteboard.teacher_responses(r, s, history));
$$;

-- What the classroom display shows: also pushed to pupils' screens when the
-- teacher shares it. No feedback, no assessments; names only when chosen.
create or replace function whiteboard.display_json(s whiteboard.sessions) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r whiteboard.rounds;
begin
  select * into r from whiteboard.rounds where id = s.current_round_id;
  return jsonb_build_object(
      'title', s.title, 'code', s.code, 'status', s.status, 'join_locked', s.join_locked,
      'round', case when r.id is not null then jsonb_build_object(
          'number', r.number, 'status', r.status,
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
  mc jsonb;
  pick int;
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
      case when p ->> 'visibility' in ('live', 'submitted', 'show_me') then p ->> 'visibility' else 'live' end,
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
          'id', x.id, 'text', x.text, 'status', x.status, 'type', x.response_type, 'options', x.options,
          'updated_at', x.updated_at)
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
    mc := whiteboard.clean_options(p);
    if p ? 'question_id' and p ->> 'question_id' is not null then
      select * into q from whiteboard.questions
       where id = (p ->> 'question_id')::uuid and session_id = s.id and origin = 'teacher';
      if q.id is null then perform whiteboard.fail('Question not found.'); end if;
      -- Published wording is fixed so recorded answers keep their question.
      update whiteboard.questions set
        text = case when status = 'draft' then whiteboard.clean_text(p ->> 'text', 2000) else text end,
        response_type = case when status = 'draft' then mc ->> 'type' else response_type end,
        options = case when status = 'draft' then mc -> 'options' else options end,
        updated_at = now()
       where id = q.id returning * into q;
    else
      if (select count(*) from whiteboard.questions where session_id = s.id) >= 200 then
        perform whiteboard.fail('This session has reached 200 questions.');
      end if;
      insert into whiteboard.questions (session_id, text, response_type, options)
      values (s.id, whiteboard.clean_text(p ->> 'text', 2000), mc ->> 'type', mc -> 'options') returning * into q;
    end if;
    -- The option count of a published question is fixed; only its keys change.
    if jsonb_array_length(mc -> 'keys') <> jsonb_array_length(q.options) then
      perform whiteboard.fail('A published question keeps its options. Create a new question to change them.');
    end if;
    insert into whiteboard.answer_keys (question_id, model_answer, explanation, option_keys)
    values (q.id, whiteboard.clean_text(p ->> 'model_answer', 2000), whiteboard.clean_text(p ->> 'explanation', 3000), mc -> 'keys')
    on conflict (question_id) do update set model_answer = excluded.model_answer, explanation = excluded.explanation,
      option_keys = excluded.option_keys;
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
      insert into whiteboard.responses (round_id, participant_id, attempt, content, choice)
      values (resp.round_id, resp.participant_id, resp.attempt + 1, resp.content, resp.choice);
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
        'show_names', coalesce((p ->> 'show_names')::boolean, false),
        'share', coalesce((p ->> 'share')::boolean, false))
     where id = s.id;
    perform whiteboard.nudge(s.teacher_topic, 'projection');
    perform whiteboard.nudge(s.class_topic, 'state');
    return jsonb_build_object('ok', true);

  when 'projection' then
    s := whiteboard.own((p ->> 'id')::uuid);
    return whiteboard.display_json(s) || jsonb_build_object('teacher_topic', s.teacher_topic);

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
      'display', case when pl.status = 'active' and s.status = 'active'
                       and coalesce((s.projection ->> 'share')::boolean, false)
                      then whiteboard.display_json(s) - 'code' end,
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
    -- Multiple choice: the server stores the chosen option and its text.
    select * into q from whiteboard.questions where id = r.question_id;
    pick := null;
    if q.response_type = 'multiple_choice' then
      pick := case when p ->> 'choice' ~ '^[0-9]+$' then (p ->> 'choice')::int end;
      if pick is not null and pick >= jsonb_array_length(q.options) then pick := null; end if;
      if action = 'submit' and pick is null then perform whiteboard.fail('Choose one of the answers.'); end if;
      body := coalesce(q.options ->> pick, '');
    end if;
    select * into resp from whiteboard.responses
     where round_id = r.id and participant_id = pl.id order by attempt desc limit 1 for update;
    if resp.id is not null and resp.status = 'submitted' then
      -- A repeated click or network retry of the same answer is not an error.
      if action = 'submit' and resp.content = body and resp.choice is not distinct from pick then
        return jsonb_build_object('saved', true, 'status', 'submitted', 'version', resp.version, 'attempt', resp.attempt);
      end if;
      perform whiteboard.fail('Your answer has already been submitted.');
    end if;
    if action = 'submit' and btrim(body) = '' then perform whiteboard.fail('Write your answer first.'); end if;
    if resp.id is null then
      insert into whiteboard.responses (round_id, participant_id, attempt, content, choice, status, submitted_at)
      values (r.id, pl.id, 1, body, pick, case when action = 'submit' then 'submitted' else 'draft' end,
              case when action = 'submit' then now() end)
      on conflict (round_id, participant_id, attempt) do update set
        content = excluded.content, choice = excluded.choice, status = excluded.status, submitted_at = excluded.submitted_at,
        version = whiteboard.responses.version + 1, updated_at = now()
        where whiteboard.responses.status = 'draft'
      returning * into resp;
      if resp.id is null then perform whiteboard.fail('Your answer has already been submitted.'); end if;
    else
      update whiteboard.responses set content = body, choice = pick,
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
revoke execute on function whiteboard.clean_options(jsonb) from public, anon, authenticated;
revoke execute on function whiteboard.display_json(whiteboard.sessions) from public, anon, authenticated;
revoke execute on function whiteboard.key_json(uuid) from public, anon, authenticated;
revoke execute on function whiteboard.pupil_round(whiteboard.rounds, uuid, text) from public, anon, authenticated;
revoke execute on function whiteboard.teacher_responses(whiteboard.rounds, whiteboard.sessions, boolean) from public, anon, authenticated;
revoke execute on function whiteboard.round_json(whiteboard.rounds, whiteboard.sessions, boolean) from public, anon, authenticated;
