-- Security review (20 December 2026). Source: the reviewed staging package
-- (db/security-review.sql), checked line by line against the function bodies
-- in the earlier migrations: only the changes below differ.
--
-- 1. Teacher role. public.is_teacher() now trusts only the protected
--    app_metadata.itcraft_role (set by an administrator), never the profile
--    that the sign-up form chose. Sign-up as a teacher files a pending
--    request instead. BEFORE APPLYING, grant the role to every legitimate
--    teacher account, or they lose teacher tools:
--      update auth.users
--         set raw_app_meta_data = raw_app_meta_data || '{"itcraft_role":"teacher"}'
--       where id = '<verified teacher id>';
--      update public.teacher_access_requests
--         set status = 'approved', reviewed_at = now() where user_id = '<id>';
--    The teacher then signs out and in again to refresh the token.
-- 2. Failed PIN/code joins are now logged: both join actions return
--    {"join_error": ...} instead of raising, so the attempt row is no longer
--    rolled back and the rate limit sees it. Release with the matching
--    client (src/live/api.ts, src/whiteboard/api.ts).
-- 3. Guest whiteboard hosting. Signed-in users with a confirmed email, and
--    Supabase anonymous users, may host a whiteboard they own. Non-teachers
--    are capped at 4 hours, 40 pupils and 1-day retention. Needs Anonymous
--    sign-ins enabled in Supabase Auth (with CAPTCHA or rate limits) first.
--    The question library and ITCraft Live stay teacher-only.
-- 4. Private helper functions in the whiteboard and itcraft_live schemas are
--    no longer executable by clients; the public RPCs are the only entry.
--
-- NOTE: the unmerged whiteboard timer branch rewrites public.whiteboard. If
-- it merges later, carry changes 2 and 3 into its whiteboard.core.

BEGIN;
CREATE OR REPLACE FUNCTION public.is_teacher() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT EXISTS (SELECT 1 FROM auth.users u WHERE u.id=auth.uid()
 AND u.email_confirmed_at IS NOT NULL AND NOT u.is_anonymous
 AND u.raw_app_meta_data->>'itcraft_role'='teacher');
$$;
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  -- Every new account starts as a learner. Choosing "teacher" at sign-up
  -- files a pending request that an administrator reviews; it never grants
  -- the role by itself, because user metadata is written by the client.
  insert into public.profiles (id, display_name, account_type)
  values (
    new.id,
    left(coalesce(btrim(new.raw_user_meta_data ->> 'display_name'), ''), 60),
    'independent_learner'
  )
  on conflict (id) do nothing;
  if new.raw_user_meta_data ->> 'account_type' = 'teacher' then
    insert into public.teacher_access_requests (user_id, note)
    values (new.id, 'Requested at registration')
    on conflict (user_id) do nothing;
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION whiteboard.require_host() RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id=auth.uid() AND (u.is_anonymous OR u.email_confirmed_at IS NOT NULL)) THEN
  RAISE EXCEPTION 'Start a guest session or sign in first.' USING ERRCODE='P0001';
 END IF;
 RETURN auth.uid();
END;
$$;
REVOKE ALL ON FUNCTION whiteboard.require_host() FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION whiteboard.own(session_id uuid)
 RETURNS whiteboard.sessions
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s whiteboard.sessions;
begin
  select * into s from whiteboard.sessions x
   where x.id = session_id and x.teacher_id = whiteboard.require_host();
  if s.id is null then perform whiteboard.fail('Whiteboard session not found.'); end if;
  return whiteboard.tick(s);
end $function$;

CREATE OR REPLACE FUNCTION public.whiteboard(action text, payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    uid := whiteboard.require_host();
    IF NOT public.is_teacher() THEN
      p := p || jsonb_build_object('retention_days',1,'expires_hours',least(coalesce((p->>'expires_hours')::int,4),4),'participant_limit',least(coalesce((p->>'participant_limit')::int,40),40));
    END IF;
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
    uid := whiteboard.require_host();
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
      return jsonb_build_object('join_error','Check the code. No active whiteboard uses that code.');
    end if;
    if s.status <> 'active' then return jsonb_build_object('join_error','This whiteboard session has ended.'); end if;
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
$function$;

CREATE OR REPLACE FUNCTION public.itcraft_live(action text, payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    if g.id is null then return jsonb_build_object('join_error','Check the game PIN. That game was not found or has ended.'); end if;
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
$function$;
-- Existing anonymous join and participant RPC calls remain accessible.
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA whiteboard FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA itcraft_live FROM PUBLIC, anon, authenticated;
COMMIT;

