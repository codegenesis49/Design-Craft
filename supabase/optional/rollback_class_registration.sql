-- Puts back every function that 20270101090000_class_registration.sql and
-- 20270101090100_exam_assignments.sql changed, exactly as it was before them,
-- and removes their triggers. Deletes no data: classes, students, answers and
-- the whole classroom schema stay, so both migrations can be run again later.
-- Not a migration. Put the earlier site and this script live together, and
-- read docs/class-registration.md ("Going back") first.
--
-- Students waiting, suspended or removed stay out of their classes, because
-- only approved students are in labs.class_members.

begin;
drop trigger if exists classroom_keep_code on labs.classes;
drop trigger if exists classroom_check_approved on labs.class_members;
revoke all on function public.classroom(text, jsonb) from anon, authenticated;
revoke all on function public.classroom_service(text, jsonb) from service_role;
revoke all on function public.exam_papers() from authenticated;

CREATE OR REPLACE FUNCTION homework.class_json(c labs.classes)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object('id', c.id, 'name', c.name, 'qualification', c.qualification_id, 'code', c.join_code,
    'pupils', (select coalesce(jsonb_agg(jsonb_build_object('id', m.user_id, 'name', homework.name_of(m.user_id),
                 'joined_at', m.joined_at) order by homework.name_of(m.user_id)), '[]')
                 from labs.class_members m where m.class_id = c.id));
$function$
;

CREATE OR REPLACE FUNCTION public.homework(action text, payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  p jsonb := coalesce(payload, '{}');
  uid uuid;
  s homework.sets;
  a homework.attempts;
  c labs.classes;
  it homework.items;
  act labs.activities;
  part whiteboard.participants;
  wb whiteboard.sessions;
  pp qbank.papers;
  ids text[];
  item jsonb;
  k jsonb;
  n int;
  ends timestamptz;
begin
  if action = 'peek' then
    select * into s from homework.sets where code = upper(p ->> 'code');
    if s.id is null then return null; end if;
    return jsonb_build_object('title', s.title, 'kind', s.kind, 'expires_at', s.expires_at,
      'expired', s.expires_at <= now(), 'server_time', now());
  end if;
  if auth.uid() is null then perform homework.fail('Sign in first.'); end if;

  case action

  -- ----------------------------------------------------------- teachers
  when 'classes' then
    uid := homework.teacher();
    return (select coalesce(jsonb_agg(homework.class_json(x) order by x.created_at), '[]')
              from labs.classes x where x.teacher_id = uid);

  when 'save_class' then
    uid := homework.teacher();
    if homework.clean(p ->> 'name', 80) = '' then perform homework.fail('Give the class a name.'); end if;
    if p ->> 'id' is not null then
      c := homework.own_class((p ->> 'id')::uuid);
      update labs.classes set name = homework.clean(p ->> 'name', 80) where id = c.id returning * into c;
    else
      if (select count(*) from labs.classes x where x.teacher_id = uid) >= 60 then perform homework.fail('Class limit reached.'); end if;
      if not exists (select 1 from itcraft_live.qualifications q where q.id = p ->> 'qualification') then
        perform homework.fail('Choose a course.');
      end if;
      insert into labs.classes (teacher_id, name, qualification_id, join_code)
      values (uid, homework.clean(p ->> 'name', 80), p ->> 'qualification', homework.secret(6)) returning * into c;
    end if;
    return homework.class_json(c);

  when 'new_class_code' then
    c := homework.own_class((p ->> 'id')::uuid);
    update labs.classes set join_code = homework.secret(6) where id = c.id returning * into c;
    return homework.class_json(c);

  when 'remove_pupil' then
    c := homework.own_class((p ->> 'id')::uuid);
    delete from labs.class_members where class_id = c.id and user_id = (p ->> 'pupil')::uuid;
    return homework.class_json(c);

  when 'delete_class' then
    c := homework.own_class((p ->> 'id')::uuid);
    delete from labs.classes where id = c.id;
    return jsonb_build_object('deleted', true);

  -- What homework can be built from. Hierarchy answers are their own layout,
  -- and design tasks stay in the pupil's browser, so neither can be set.
  when 'bank' then
    perform homework.teacher();
    return jsonb_build_object(
      'courses', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'title', y.code || coalesce(nullif(' ' || x.unit_label, ' '), ''))
                    order by y.position, x.position), '[]') from qbank.courses x join qbank.qualifications y on y.id = x.qualification_id
                   where exists (select 1 from qbank.units u join qbank.questions q on q.unit_id = u.id
                                  where u.course_id = x.id and q.status = 'published' and q.visibility = 'practice')),
      'topics', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'course', u.course_id, 'code', t.code, 'title', t.title)
                   order by u.position, t.position), '[]') from qbank.topics t join qbank.units u on u.id = t.unit_id),
      'questions', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'topic', q.topic_id, 'spec', q.spec_ref,
                     'kind', y.label, 'marks', q.marks, 'difficulty', q.difficulty, 'prompt', q.prompt,
                     'scenario', q.scenario_id is not null) order by q.position, q.id), '[]')
          from qbank.questions q join qbank.question_types y on y.kind = q.kind
         where q.status = 'published' and q.visibility = 'practice' and y.protectable and q.kind <> 'practical'),
      'papers', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'course', x.course_id, 'series', x.series,
                     'number', x.number, 'title', x.title, 'marks', x.total_marks, 'minutes', x.minutes,
                     'left_out', (select count(*) from qbank.paper_questions pq join qbank.questions q on q.id = pq.question_id
                                   where pq.paper_id = x.id and q.kind in ('hierarchy', 'practical')))
                     order by x.position, x.series, x.number), '[]')
          from qbank.papers x where x.status = 'published' and x.visibility = 'practice'),
      -- The Python challenges have their own editor page and cannot be embedded yet.
      'activities', (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'version', v.version, 'lab', v.lab, 'title', v.title,
                       'summary', v.definition ->> 'summary', 'minutes', v.definition -> 'estimatedMinutes',
                       'marks', (select coalesce(sum((x ->> 'marks')::int), 0) from jsonb_array_elements(v.definition -> 'criteria') x))
                       order by v.lab, v.title), '[]')
          from labs.activities v where v.id not like 'code.py.%'
           and v.version = (select max(z.version) from labs.activities z where z.id = v.id)));

  when 'create' then
    uid := homework.teacher();
    if homework.clean(p ->> 'title', 120) = '' then perform homework.fail('Give the homework a title.'); end if;
    ends := (p ->> 'expires_at')::timestamptz;
    if ends is null or ends <= now() + interval '1 minute' then perform homework.fail('Choose an expiry time in the future.'); end if;
    if ends > now() + interval '1 year' then perform homework.fail('The link can last up to one year.'); end if;
    if (select count(*) from homework.sets x where x.teacher_id = uid and x.created_at > now() - interval '1 day') >= 100 then
      perform homework.fail('Too much homework created today. Try again tomorrow.');
    end if;
    if p ->> 'class_id' is not null then c := homework.own_class((p ->> 'class_id')::uuid); end if;
    ids := qbank.texts(p -> 'questions');
    if p ->> 'paper' is not null then
      select * into pp from qbank.papers x where x.id = p ->> 'paper' and x.status = 'published' and x.visibility = 'practice';
      if pp.id is null then perform homework.fail('That paper is not available.'); end if;
      select array_agg(x.question_id order by x.section, x.position) into ids
        from qbank.paper_questions x where x.paper_id = pp.id;
    end if;
    insert into homework.sets (teacher_id, class_id, kind, title, instructions, code, expires_at, feedback, paper)
    values (uid, c.id, coalesce(p ->> 'kind', 'homework'), homework.clean(p ->> 'title', 120),
            left(btrim(coalesce(p ->> 'instructions', '')), 2000), homework.secret(16), ends,
            coalesce(p ->> 'feedback', 'after_expiry'), case when pp.id is not null then qbank.paper_json(pp) end)
    returning * into s;
    insert into homework.items (set_id, position, kind, ref, marks, body)
    select s.id, row_number() over (order by w.o), 'question', q.id, q.marks,
           qbank.freeze(qbank.question_json(q)) - array['provenance', 'reviewed_at', 'updated_at', 'position']
      from unnest(ids) with ordinality w(id, o)
      join qbank.questions q on q.id = w.id
      join qbank.question_types y on y.kind = q.kind
     where q.status = 'published' and q.visibility = 'practice' and y.protectable and q.kind <> 'practical';
    get diagnostics n = row_count;
    if pp.id is null and n <> coalesce(cardinality(ids), 0) then
      perform homework.fail('One of the questions is no longer available. Reload the page and choose again.');
    end if;
    for item in select * from jsonb_array_elements(case when jsonb_typeof(p -> 'activities') = 'array' then p -> 'activities' else '[]' end) loop
      select * into act from labs.activities v where v.id = item ->> 'id' and v.version = (item ->> 'version')::int;
      if act.id is null then perform homework.fail('One of the activities is not available.'); end if;
      n := n + 1;
      insert into homework.items (set_id, position, kind, ref, marks, body)
      values (s.id, n, 'activity', act.id,
        (select coalesce(sum((x ->> 'marks')::int), 0) from jsonb_array_elements(act.definition -> 'criteria') x),
        jsonb_build_object('id', act.id, 'version', act.version, 'title', act.title, 'lab', act.lab,
                           'summary', act.definition ->> 'summary'));
    end loop;
    if n = 0 then perform homework.fail('Choose at least one question or activity.'); end if;
    if n > 100 then perform homework.fail('Choose 100 tasks or fewer.'); end if;
    update homework.sets set scenarios = (select coalesce(jsonb_agg(qbank.scenario_json(y)), '[]') from qbank.scenarios y
        where y.id in (select i.body ->> 'scenario' from homework.items i where i.set_id = s.id))
     where id = s.id;
    return jsonb_build_object('id', s.id, 'code', s.code);

  when 'list' then
    uid := homework.teacher();
    perform homework.settle(x.id) from homework.sets x where x.teacher_id = uid and x.expires_at <= now();
    return (select coalesce(jsonb_agg(homework.set_json(x) || jsonb_build_object('code', x.code,
        'pupils', (select count(*) from labs.class_members m where m.class_id = x.class_id),
        'started', (select count(*) from homework.attempts y where y.set_id = x.id),
        'submitted', (select count(*) from homework.attempts y where y.set_id = x.id and y.submitted_at is not null))
        order by x.created_at desc), '[]') from homework.sets x where x.teacher_id = uid);

  when 'results' then
    s := homework.own((p ->> 'id')::uuid);
    perform homework.settle(s.id);
    return homework.set_json(s) || jsonb_build_object('code', s.code, 'scenarios', s.scenarios,
      'items', (select coalesce(jsonb_agg(jsonb_build_object('position', i.position, 'kind', i.kind, 'marks', i.marks, 'body', i.body)
                  order by i.position), '[]') from homework.items i where i.set_id = s.id),
      -- Everyone who opened the link, and class members who have not.
      'pupils', (select coalesce(jsonb_agg(jsonb_build_object('id', w.uid, 'name', homework.name_of(w.uid), 'attempt', y.id,
                  'started_at', y.started_at, 'submitted_at', y.submitted_at, 'auto_submitted', y.auto_submitted,
                  'in_class', exists (select 1 from labs.class_members m where m.class_id = s.class_id and m.user_id = w.uid),
                  'responses', (select coalesce(jsonb_object_agg(r.position::text, to_jsonb(r) - 'attempt_id' - 'position'), '{}')
                                  from homework.responses r where r.attempt_id = y.id)) order by homework.name_of(w.uid)), '[]')
                from (select y.user_id as uid from homework.attempts y where y.set_id = s.id
                      union select m.user_id from labs.class_members m where m.class_id = s.class_id) w
                left join homework.attempts y on y.set_id = s.id and y.user_id = w.uid));

  when 'update' then
    s := homework.own((p ->> 'id')::uuid);
    ends := coalesce((p ->> 'expires_at')::timestamptz, s.expires_at);
    if ends <> s.expires_at and ends > now() + interval '1 year' then perform homework.fail('The link can last up to one year.'); end if;
    -- Bringing the expiry forward to the past means "now".
    if ends <> s.expires_at then ends := greatest(ends, now()); end if;
    perform homework.settle(s.id);
    update homework.sets set expires_at = ends,
      title = coalesce(nullif(homework.clean(p ->> 'title', 120), ''), title),
      instructions = coalesce(left(p ->> 'instructions', 2000), instructions)
     where id = s.id returning * into s;
    -- More time: work the old expiry handed in is open again, unless that
    -- pupil has already seen the answers.
    if s.expires_at > now() then
      update homework.attempts set submitted_at = null, auto_submitted = false
       where set_id = s.id and auto_submitted and answers_seen_at is null;
    end if;
    perform homework.settle(s.id);
    return homework.set_json(s);

  when 'release' then
    s := homework.own((p ->> 'id')::uuid);
    update homework.sets set released_at = coalesce(released_at, now()) where id = s.id returning * into s;
    return homework.set_json(s);

  when 'new_link' then
    s := homework.own((p ->> 'id')::uuid);
    update homework.sets set code = homework.secret(16) where id = s.id returning * into s;
    return jsonb_build_object('code', s.code);

  when 'delete' then
    s := homework.own((p ->> 'id')::uuid);
    delete from homework.sets where id = s.id;
    return jsonb_build_object('deleted', true);

  -- auto: marks worked out from the answer key in the teacher's browser with
  -- the same rules ExamPrep uses. Otherwise the teacher's own mark.
  when 'mark' then
    s := homework.own((p ->> 'id')::uuid);
    for item in select * from jsonb_array_elements(p -> 'marks') loop
      select * into a from homework.attempts x where x.id = (item ->> 'attempt')::uuid and x.set_id = s.id;
      select * into it from homework.items i where i.set_id = s.id and i.position = (item ->> 'position')::int;
      if a.id is null or it.set_id is null then perform homework.fail('Answer not found.'); end if;
      if a.submitted_at is null then perform homework.fail('This pupil has not handed in yet.'); end if;
      n := (item ->> 'marks')::int;
      if n is not null and n not between 0 and it.marks then perform homework.fail('Marks out of range.'); end if;
      if coalesce((item ->> 'auto')::boolean, false) then
        update homework.responses set auto_marks = n
         where attempt_id = a.id and position = it.position and it.kind = 'question';
      else
        insert into homework.responses (attempt_id, position, teacher_marks, comment)
        values (a.id, it.position, n, left(coalesce(item ->> 'comment', ''), 2000))
        on conflict (attempt_id, position) do update
          set teacher_marks = excluded.teacher_marks, comment = excluded.comment;
      end if;
    end loop;
    return jsonb_build_object('saved', true);

  -- ------------------------------------------------------------- pupils
  when 'me' then
    uid := homework.member();
    perform homework.settle(x.set_id) from homework.attempts x where x.user_id = uid and x.submitted_at is null;
    return jsonb_build_object(
      'first_name', (select first_name from public.profiles where id = uid),
      'last_name', (select last_name from public.profiles where id = uid),
      'classes', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'qualification', x.qualification_id,
                    'joined_at', m.joined_at) order by x.name), '[]')
                    from labs.class_members m join labs.classes x on x.id = m.class_id where m.user_id = uid),
      'work', (select coalesce(jsonb_agg(homework.work_json(x, uid) order by x.expires_at desc), '[]') from homework.sets x
                where exists (select 1 from homework.attempts y where y.set_id = x.id and y.user_id = uid)
                   or exists (select 1 from labs.class_members m where m.class_id = x.class_id and m.user_id = uid
                               and x.expires_at > m.joined_at)),
      'whiteboards', (select coalesce(jsonb_agg(w.j order by w.at desc), '[]') from (
          select x.joined_at as at, jsonb_build_object('id', x.id, 'title', b.title, 'class', b.class_name, 'topic', b.topic,
              'joined_at', x.joined_at, 'active', b.status = 'active' and b.expires_at > now(),
              'answers', (select count(distinct r.round_id) from whiteboard.responses r where r.participant_id = x.id and r.status = 'submitted'),
              'kept_until', coalesce(b.ended_at, b.expires_at) + make_interval(days => b.retention_days)) as j
            from whiteboard.participants x join whiteboard.sessions b on b.id = x.session_id
           where x.user_id = uid and (x.status = 'active'
              or exists (select 1 from whiteboard.responses r where r.participant_id = x.id))
           order by x.joined_at desc limit 100) w));

  when 'whiteboard' then
    uid := homework.member();
    select * into part from whiteboard.participants x where x.id = (p ->> 'id')::uuid and x.user_id = uid and x.status <> 'pending';
    if part.id is null then perform homework.fail('Whiteboard not found.'); end if;
    select * into wb from whiteboard.sessions where id = part.session_id;
    return jsonb_build_object('title', wb.title, 'class', wb.class_name, 'topic', wb.topic, 'joined_at', part.joined_at,
      'kept_until', coalesce(wb.ended_at, wb.expires_at) + make_interval(days => wb.retention_days),
      'rounds', (select coalesce(jsonb_agg(whiteboard.pupil_round(r, part.id, wb.reveal_policy) order by r.number), '[]')
          from whiteboard.rounds r where r.session_id = wb.id
           and exists (select 1 from whiteboard.responses y where y.round_id = r.id and y.participant_id = part.id
                        and (y.status = 'submitted' or y.content <> '' or y.choice is not null))));

  when 'set_name' then
    uid := homework.member();
    if homework.clean(p ->> 'first_name', 40) !~ '[[:alpha:]]' or homework.clean(p ->> 'last_name', 40) !~ '[[:alpha:]]' then
      perform homework.fail('Enter your first name and last name.');
    end if;
    insert into public.profiles (id, first_name, last_name)
    values (uid, homework.clean(p ->> 'first_name', 40), homework.clean(p ->> 'last_name', 40))
    on conflict (id) do update set first_name = excluded.first_name, last_name = excluded.last_name, updated_at = now();
    return jsonb_build_object('saved', true);

  when 'join_class' then
    uid := homework.named();
    if (select count(*) from homework.code_attempts x where x.user_id = uid and x.at > now() - interval '10 minutes') >= 10 then
      return jsonb_build_object('join_error', 'Too many attempts. Wait a few minutes and try again.');
    end if;
    select * into c from labs.classes x
     where x.join_code = upper(regexp_replace(coalesce(p ->> 'code', ''), '\s', '', 'g'));
    if c.id is null then
      -- Returned, not raised, so that this row is kept and counted.
      insert into homework.code_attempts (user_id) values (uid);
      return jsonb_build_object('join_error', 'Check the code. No class uses that code.');
    end if;
    insert into labs.class_members (class_id, user_id, display_name) values (c.id, uid, 'Pupil')
    on conflict (class_id, user_id) do nothing;
    return jsonb_build_object('id', c.id, 'name', c.name);

  when 'leave_class' then
    uid := homework.member();
    delete from labs.class_members where class_id = (p ->> 'id')::uuid and user_id = uid;
    return jsonb_build_object('left', true);

  -- Opens work by link (code), or by id for class members and work already
  -- started. Starts an attempt when there is none and time remains.
  when 'open' then
    uid := homework.named();
    if p ->> 'code' is not null then
      select * into s from homework.sets where code = upper(p ->> 'code');
    else
      select * into s from homework.sets x where x.id = (p ->> 'id')::uuid
         and (exists (select 1 from labs.class_members m where m.class_id = x.class_id and m.user_id = uid)
           or exists (select 1 from homework.attempts y where y.set_id = x.id and y.user_id = uid));
    end if;
    if s.id is null then perform homework.fail('This homework was not found. Ask your teacher for the link.'); end if;
    if s.teacher_id = uid then perform homework.fail('This is your own homework. Open it from Homework.'); end if;
    perform homework.settle(s.id);
    select * into a from homework.attempts where set_id = s.id and user_id = uid;
    if a.id is null then
      if s.expires_at <= now() then perform homework.fail('This link has expired, so work can no longer be handed in.'); end if;
      if (select count(*) from homework.attempts where set_id = s.id) >= 500 then perform homework.fail('This homework is full.'); end if;
      insert into homework.attempts (set_id, user_id) values (s.id, uid)
      on conflict (set_id, user_id) do nothing;
      select * into a from homework.attempts where set_id = s.id and user_id = uid;
      if s.class_id is not null then
        insert into labs.class_members (class_id, user_id, display_name) values (s.class_id, uid, 'Pupil')
        on conflict (class_id, user_id) do nothing;
      end if;
    end if;
    if homework.visible(s, a) and a.answers_seen_at is null then
      update homework.attempts set answers_seen_at = now() where id = a.id returning * into a;
    end if;
    return homework.attempt_json(s, a);

  when 'save', 'submit' then
    uid := homework.member();
    -- The lock makes a save and a hand-in at the same moment take turns.
    select * into a from homework.attempts where id = (p ->> 'attempt')::uuid and user_id = uid for update;
    if a.id is null then perform homework.fail('Homework not found.'); end if;
    select * into s from homework.sets where id = a.set_id;
    if a.submitted_at is not null then perform homework.fail('This work has been handed in, so answers cannot change.'); end if;
    if s.expires_at <= now() then perform homework.fail('This link has expired. The answers you saved have been handed in.'); end if;
    if action = 'submit' then
      update homework.attempts set submitted_at = now(),
             answers_seen_at = case when s.feedback = 'on_submit' or s.released_at is not null then now() end
       where id = a.id returning * into a;
      return homework.attempt_json(s, a);
    end if;
    select * into it from homework.items where set_id = s.id and position = (p ->> 'position')::int;
    if it.set_id is null then perform homework.fail('Question not found.'); end if;
    if octet_length((p -> 'response')::text) > 200000
       or (it.kind = 'question' and octet_length((p -> 'response')::text) > 20000) then
      perform homework.fail('This answer is too large to save.');
    end if;
    n := null;
    if it.kind = 'activity' then
      -- LogicCraft circuits are marked again here. Other labs are marked in
      -- the pupil's browser, and the teacher's page says so.
      select key into k from labs.activity_keys x where x.activity_id = it.ref and x.version = (it.body ->> 'version')::int;
      n := least(it.marks, greatest(0, case when k ->> 'kind' = 'logic'
             then (labs.mark_logic(p -> 'response' -> 'artefact', k) ->> 'score')::int
             else coalesce((p -> 'response' -> 'result' ->> 'score')::int, 0) end));
      -- Keep the pupil's best try.
      if n < (select r.auto_marks from homework.responses r where r.attempt_id = a.id and r.position = it.position) then
        return jsonb_build_object('saved', true, 'kept_best', true);
      end if;
    end if;
    insert into homework.responses (attempt_id, position, response, auto_marks)
    values (a.id, it.position, p -> 'response', n)
    on conflict (attempt_id, position) do update
      set response = excluded.response, auto_marks = excluded.auto_marks, saved_at = now();
    return jsonb_build_object('saved', true);

  else
    perform homework.fail('Unknown action.');
  end case;
  return null;
end $function$
;

CREATE OR REPLACE FUNCTION public.labs(action text, payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := auth.uid();
  p jsonb := coalesce(payload, '{}'::jsonb);
  c labs.classes;
  a labs.assignments;
  it labs.assignment_items;
  k jsonb;
  srv jsonb;
  res jsonb;
  n int;
  item jsonb;
  pos int;
  sid uuid;
begin
  if uid is null then perform labs.fail('Sign in first.'); end if;

  case action
  when 'classes' then
    if public.is_teacher() then
      return coalesce((select jsonb_agg(labs.class_json(x, true) order by x.created_at) from labs.classes x where x.teacher_id = uid), '[]'::jsonb);
    end if;
    return coalesce((select jsonb_agg(labs.class_json(x, false)) from labs.classes x
      join labs.class_members m on m.class_id = x.id and m.user_id = uid), '[]'::jsonb);

  when 'create_class' then
    perform labs.require_teacher();
    if not exists (select 1 from itcraft_live.qualifications q where q.id = p->>'qualification') then
      perform labs.fail('Choose a specification.');
    end if;
    if (select count(*) from labs.classes x where x.teacher_id = uid) >= 60 then
      perform labs.fail('Class limit reached.');
    end if;
    insert into labs.classes (teacher_id, name, qualification_id, join_code)
      values (uid, coalesce(nullif(labs.clean(p->>'name', 80), ''), 'New class'), p->>'qualification', labs.random_code())
      returning * into c;
    return labs.class_json(c, true);

  when 'join_class' then
    if (select count(*) from homework.code_attempts x where x.user_id = uid and x.at > now() - interval '10 minutes') >= 10 then
      return jsonb_build_object('join_error', 'Too many attempts. Wait a few minutes and try again.');
    end if;
    select * into c from labs.classes x where x.join_code = upper(labs.clean(p->>'code', 6));
    if c.id is null then
      insert into homework.code_attempts (user_id) values (uid);
      return jsonb_build_object('join_error', 'Class code not recognised.');
    end if;
    insert into labs.class_members (class_id, user_id, display_name)
      values (c.id, uid, coalesce(nullif(labs.clean(p->>'name', 40), ''), 'Pupil'))
      on conflict (class_id, user_id) do update set display_name = excluded.display_name;
    return labs.class_json(c, false);

  when 'save_assignment' then
    perform labs.require_teacher();
    select * into c from labs.classes x where x.id = (p->>'classId')::uuid and x.teacher_id = uid;
    if c.id is null then perform labs.fail('Class not found.'); end if;
    if jsonb_typeof(p->'items') <> 'array' or jsonb_array_length(p->'items') not between 1 and 30 then
      perform labs.fail('An assignment needs between 1 and 30 activities.');
    end if;
    if p ? 'id' and p->>'id' is not null then
      select * into a from labs.assignments x where x.id = (p->>'id')::uuid and x.class_id in (select id from labs.classes where teacher_id = uid);
      if a.id is null then perform labs.fail('Assignment not found.'); end if;
      if exists (select 1 from labs.submissions s where s.assignment_id = a.id) and
         (select jsonb_agg(jsonb_build_array(i.activity_id, i.activity_version) order by i.position) from labs.assignment_items i where i.assignment_id = a.id)
         is distinct from (select jsonb_agg(jsonb_build_array(x->>'activityId', (x->>'version')::int)) from jsonb_array_elements(p->'items') x) then
        perform labs.fail('Pupils have already submitted work, so the activities cannot be changed.');
      end if;
      update labs.assignments set class_id = c.id, title = labs.clean(p->>'title', 120), kind = p->>'kind',
        instructions = labs.clean(p->>'instructions', 2000), due = nullif(p->>'due', '')::date,
        gamified = coalesce((p->>'gamified')::boolean, false), status = p->>'status', updated_at = now()
        where id = a.id returning * into a;
    else
      insert into labs.assignments (class_id, title, kind, instructions, due, gamified, status)
        values (c.id, labs.clean(p->>'title', 120), p->>'kind', labs.clean(p->>'instructions', 2000),
          nullif(p->>'due', '')::date, coalesce((p->>'gamified')::boolean, false), p->>'status')
        returning * into a;
    end if;
    if not exists (select 1 from labs.submissions s where s.assignment_id = a.id) then
      delete from labs.assignment_items where assignment_id = a.id;
      pos := 0;
      for item in select x from jsonb_array_elements(p->'items') x loop
        insert into labs.assignment_items (assignment_id, position, activity_id, activity_version, mode, feedback, stage)
          values (a.id, pos, item->>'activityId', (item->>'version')::int, item->>'mode', item->>'feedback', nullif(item->>'stage', ''));
        pos := pos + 1;
      end loop;
    end if;
    return labs.assignment_json(a);

  when 'assignments' then
    return coalesce((select jsonb_agg(labs.assignment_json(x) order by x.created_at desc) from labs.assignments x
      join labs.classes cl on cl.id = x.class_id
      where (p->>'class_id' is null or x.class_id = (p->>'class_id')::uuid)
        and (cl.teacher_id = uid or (x.status = 'published' and exists
          (select 1 from labs.class_members m where m.class_id = cl.id and m.user_id = uid)))), '[]'::jsonb);

  when 'assignment' then
    select x.* into a from labs.assignments x join labs.classes cl on cl.id = x.class_id
      where x.id = (p->>'id')::uuid and (cl.teacher_id = uid or (x.status = 'published' and exists
        (select 1 from labs.class_members m where m.class_id = cl.id and m.user_id = uid)));
    if a.id is null then return null; end if;
    return labs.assignment_json(a);

  when 'submit' then
    select x.* into a from labs.assignments x
      where x.id = (p->>'assignmentId')::uuid and x.status = 'published'
        and exists (select 1 from labs.class_members m where m.class_id = x.class_id and m.user_id = uid);
    if a.id is null then perform labs.fail('Assignment not found.'); end if;
    select * into it from labs.assignment_items i
      where i.assignment_id = a.id and i.activity_id = p->>'activityId' and i.activity_version = (p->>'version')::int
      order by i.position limit 1;
    if it.assignment_id is null then perform labs.fail('That activity is not part of this assignment.'); end if;
    if octet_length((p->'artefact')::text) > 200000 then perform labs.fail('Saved work is too large.'); end if;
    select count(*) into n from labs.submissions s where s.assignment_id = a.id and s.pupil_id = uid and s.position = it.position;
    if n >= 50 then perform labs.fail('Attempt limit reached for this activity.'); end if;
    res := coalesce(p->'result', '{}'::jsonb);
    select key into k from labs.activity_keys ak where ak.activity_id = it.activity_id and ak.version = it.activity_version;
    if k is not null and k->>'kind' = 'logic' then
      srv := labs.mark_logic(p->'artefact', k);
      -- Criteria come from the stored definition; the client's text is kept
      -- only where it agrees with the server's verdict.
      res := jsonb_build_object('score', srv->'score', 'max', srv->'max', 'method', 'deterministic',
        'criteria', coalesce((select jsonb_agg(dc || jsonb_build_object(
            'met', (srv->>(dc->>'id'))::boolean,
            'awarded', case when (srv->>(dc->>'id'))::boolean then (dc->>'marks')::int else 0 end,
            'feedback', coalesce((select cc->>'feedback' from jsonb_array_elements(coalesce(res->'criteria', '[]'::jsonb)) cc
                where cc->>'id' = dc->>'id' and (cc->>'met')::boolean = (srv->>(dc->>'id'))::boolean limit 1),
              case when (srv->>(dc->>'id'))::boolean then 'Met.' else 'Not met yet.' end),
            'hint', (select cc->>'hint' from jsonb_array_elements(coalesce(res->'criteria', '[]'::jsonb)) cc
                where cc->>'id' = dc->>'id' and not (srv->>(dc->>'id'))::boolean limit 1),
            'misconception', (select cc->>'misconception' from jsonb_array_elements(coalesce(res->'criteria', '[]'::jsonb)) cc
                where cc->>'id' = dc->>'id' and not (srv->>(dc->>'id'))::boolean limit 1)))
          from labs.activities ad, jsonb_array_elements(ad.definition->'criteria') dc
          where ad.id = it.activity_id and ad.version = it.activity_version), '[]'::jsonb));
    end if;
    insert into labs.submissions (assignment_id, position, pupil_id, activity_id, activity_version, artefact, result, score, max, marked_by, attempt)
      values (a.id, it.position, uid, it.activity_id, it.activity_version, p->'artefact', res,
        greatest(0, coalesce((res->>'score')::int, 0)), greatest(0, coalesce((res->>'max')::int, 0)),
        case when srv is null then 'client' else 'server' end, n + 1)
      returning id into sid;
    return jsonb_build_object('id', sid, 'assignmentId', a.id, 'activityId', it.activity_id, 'version', it.activity_version,
      'pupilId', uid, 'attempt', n + 1, 'submittedAt', now(), 'artefact', p->'artefact',
      'result', labs.pupil_result(res, it.feedback));

  when 'submissions' then
    select x.* into a from labs.assignments x where x.id = (p->>'assignment_id')::uuid;
    if a.id is null then return '[]'::jsonb; end if;
    if exists (select 1 from labs.classes cl where cl.id = a.class_id and cl.teacher_id = uid) then
      return coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'assignmentId', s.assignment_id, 'activityId', s.activity_id,
          'version', s.activity_version, 'pupilId', s.pupil_id, 'artefact', s.artefact, 'result', s.result,
          'markedBy', s.marked_by, 'attempt', s.attempt, 'submittedAt', s.submitted_at) order by s.submitted_at)
        from labs.submissions s where s.assignment_id = a.id), '[]'::jsonb);
    end if;
    return coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'assignmentId', s.assignment_id, 'activityId', s.activity_id,
        'version', s.activity_version, 'pupilId', s.pupil_id, 'artefact', s.artefact,
        'result', labs.pupil_result(s.result, i.feedback), 'attempt', s.attempt, 'submittedAt', s.submitted_at) order by s.submitted_at)
      from labs.submissions s join labs.assignment_items i on i.assignment_id = s.assignment_id and i.position = s.position
      where s.assignment_id = a.id and s.pupil_id = uid), '[]'::jsonb);

  else
    perform labs.fail('Unknown action.');
  end case;
  return null;
end $function$
;

CREATE OR REPLACE FUNCTION public.lesson_file_visible(path text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from lessons.participants m join lessons.sessions s on s.id = m.session_id
      join lessons.session_blocks b on b.session_id = s.id and b.opened_at is not null and coalesce(b.settings ->> 'show', 'all') = 'all'
     where m.user_id = auth.uid() and not m.removed
       and (b.content #>> '{slide,path}' = path or b.content ->> 'image' = path or b.content #>> '{canvas,bg,img}' = path or s.design ->> 'logo' = path
            or exists (select 1 from jsonb_array_elements(case when jsonb_typeof(b.content #> '{canvas,o}') = 'array' then b.content #> '{canvas,o}' else '[]' end) o
                        where o ->> 'src' = path and (coalesce((o ->> 'st')::int, 0) <= b.steps or (s.status = 'ended' and s.revisit = 'all')))
            or exists (select 1 from lessons.items i where i.block_id = b.id and not b.held and i.body -> 'assets' @> jsonb_build_array(jsonb_build_object('src', 'lesson:' || path)))
            or exists (select 1 from jsonb_array_elements(case when jsonb_typeof(b.content -> 'links') = 'array' then b.content -> 'links' else '[]' end) f where f ->> 'path' = path)))
    or exists (select 1 from lessons.sessions s where s.teacher_id = auth.uid() and split_part(path, '/', 1) = 'work' and s.id::text = split_part(path, '/', 2))
    -- A colleague looking inside a lesson shared with them, or a copy they made of it.
    or (public.is_teacher() and (lessons.may_open(auth.uid(), path) or exists (
         select 1 from lessons.lessons l join lessons.blocks b on b.lesson_id = l.id
          where lessons.shared_with_me(l.id) and l.archived_at is null and lessons.may_open(l.owner_id, path)
            and position('"' || path || '"' in b.content::text) > 0)));
$function$
;

CREATE OR REPLACE FUNCTION public.lesson_file_accepted(path text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select split_part(path, '/', 1) = 'work' and split_part(path, '/', 4) = auth.uid()::text and split_part(path, '/', 5) <> ''
     and exists (select 1 from lessons.items i join lessons.sessions s on s.id = i.session_id join lessons.session_blocks b on b.id = i.block_id
                  join lessons.participants m on m.session_id = s.id and m.user_id = auth.uid() and not m.removed
                 where s.id::text = split_part(path, '/', 2) and i.id::text = split_part(path, '/', 3) and i.kind = 'file' and not lessons.closed(s, b, i));
$function$
;

CREATE OR REPLACE FUNCTION public.request_teacher_access(school text, note text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := auth.uid();
  answer text;
begin
  if uid is null then
    raise exception 'Sign in first.' using errcode = 'P0001';
  end if;
  if public.is_teacher() then
    return 'approved';
  end if;
  if not exists (select 1 from auth.users u where u.id = uid
                  and u.email_confirmed_at is not null and not coalesce(u.is_anonymous, false)) then
    raise exception 'Verify your email address first.' using errcode = 'P0001';
  end if;
  insert into public.teacher_access_requests as t (user_id, school, note)
  values (uid, left(coalesce(btrim(school), ''), 120), left(coalesce(btrim(note), ''), 500))
  on conflict (user_id) do update
    set school = excluded.school, note = excluded.note, status = 'pending',
        created_at = now(), reviewed_at = null
    where t.status = 'pending'
       or (t.status = 'declined' and coalesce(t.reviewed_at, t.created_at) < now() - interval '30 days');
  select r.status into answer from public.teacher_access_requests r where r.user_id = uid;
  return answer;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.lesson_live(action text, payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
declare
  p jsonb := coalesce(payload, '{}');
  uid uuid := auth.uid();
  s lessons.sessions;
  b lessons.session_blocks;
  l lessons.lessons;
  i lessons.items;
  out jsonb;
  d jsonb;
  t jsonb;
  x jsonb;
  mark text;
  given text[];
  due timestamptz;
begin
  if uid is null then perform lessons.fail('Sign in first.'); end if;
  case action
  when 'start' then
    out := lessons.live_v3(action, p);
    if out ? 'code' then
      update lessons.sessions z set delivery = y.delivery from lessons.lessons y where z.id = (out ->> 'id')::uuid and y.id = z.lesson_id returning z.* into s;
      if p ->> 'timetable' is not null then
        update lessons.timetable z set session_id = s.id, updated_at = now() where z.id = (p ->> 'timetable')::uuid and z.teacher_id = uid and z.status = 'planned';
      end if;
      if s.delivery ? 'shuffle_questions' then update lessons.session_blocks z set settings = z.settings || '{"order":"shuffle"}' where z.session_id = s.id; end if;
    end if;
    return out;

  when 'end' then
    out := lessons.live_v3(action, p);
    update lessons.timetable z set status = 'done', updated_at = now() where z.session_id = (p ->> 'id')::uuid and z.teacher_id = uid;
    return out;

  -- One lesson or assessment, for one or more classes, each with its own dates.
  when 'assign' then
    if jsonb_typeof(p -> 'classes') = 'array' then
      if jsonb_array_length(p -> 'classes') not between 1 and 20 then perform lessons.fail('Choose at least one class.'); end if;
      out := '[]';
      for x in select * from jsonb_array_elements(p -> 'classes') loop
        out := out || jsonb_build_array(public.lesson_live('assign', (p - 'classes') || x) ->> 'id');
      end loop;
      return jsonb_build_object('id', out ->> 0, 'ids', out);
    end if;
    l := lessons.readable((p ->> 'lesson')::uuid);
    d := lessons.clean_delivery(coalesce(p -> 'delivery', l.delivery));
    due := (p ->> 'due')::timestamptz;
    if (p ->> 'opens')::timestamptz >= due then perform lessons.fail('The work must open before it is due.'); end if;
    out := lessons.live_v3(action, p || jsonb_build_object('due', due + make_interval(days => coalesce((d ->> 'late_days')::int, 0))));
    update lessons.sessions z set delivery = d, opens_at = (p ->> 'opens')::timestamptz, due_at = due where z.id = (out ->> 'id')::uuid returning * into s;
    -- A live game cannot be played alone.
    delete from lessons.session_blocks z where z.session_id = s.id and z.type = 'game' and exists (select 1 from lessons.session_blocks y where y.session_id = s.id and y.type <> 'game');
    update lessons.session_blocks z set settings = z.settings || case when d ? 'feedback' then jsonb_build_object('answers', d ->> 'feedback') else '{}' end
           || case when d ? 'shuffle_questions' then '{"order":"shuffle"}'::jsonb else '{}' end where z.session_id = s.id;
    return out;

  -- ------------------------------------------------ changing a lesson live
  -- The order of the activities from now on. The saved lesson stays as it is.
  -- The aims of the lesson, for the teacher's own panel.
  when 'live' then
    out := lessons.live_v3(action, p);
    if out ? 'blocks' then
      out := out || jsonb_build_object('details', (select z.details from lessons.lessons z join lessons.sessions y on y.lesson_id = z.id where y.id = (p ->> 'id')::uuid));
    end if;
    return out;

  when 'reorder' then
    s := lessons.session((p ->> 'id')::uuid);
    if s.status <> 'active' then perform lessons.fail('This session has ended.'); end if;
    given := qbank.texts(p -> 'order');
    if (select count(*) from lessons.session_blocks z where z.session_id = s.id) <> cardinality(given)
       or exists (select 1 from lessons.session_blocks z where z.session_id = s.id and not z.id::text = any (given)) then
      perform lessons.fail('The activities have changed. Try again.');
    end if;
    update lessons.session_blocks z set position = -array_position(given, z.id::text) where z.session_id = s.id;
    update lessons.session_blocks z set position = -z.position where z.session_id = s.id;
    perform lessons.bump(s);
    return jsonb_build_object('ok', true);

  when 'block' then
    if p ->> 'op' in ('skip', 'unskip') then
      s := lessons.session((p ->> 'id')::uuid);
      if s.status <> 'active' then perform lessons.fail('This session has ended.'); end if;
      update lessons.session_blocks z set settings = case when p ->> 'op' = 'skip' then z.settings || '{"skipped":true}' else z.settings - 'skipped' end
       where z.session_id = s.id and z.id = (p ->> 'block')::uuid and (p ->> 'op' = 'unskip' or z.id is distinct from s.current_block) returning * into b;
      if b.id is null then perform lessons.fail('Move to another activity before skipping this one.'); end if;
      perform lessons.bump(s);
      return jsonb_build_object('ok', true);
    end if;
    return lessons.live_v3(action, p);

  -- Earlier attempts at work that is set, for the teacher.
  when 'past' then
    s := lessons.session((p ->> 'id')::uuid);
    return (select coalesce(jsonb_agg(jsonb_build_object('user', z.user_id, 'n', z.n, 'at', z.ended_at, 'answers', z.answers) order by z.n), '[]') from lessons.past_tries z where z.session_id = s.id);

  -- -------------------------------------------------------------- pupils
  when 'mine' then
    return lessons.live_v3(action, p) || jsonb_build_object('set', (
      select coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'title', z.title, 'class', (select y.name from labs.classes y where y.id = z.class_id), 'assess', z.assess,
          'tasks', (select count(*) from lessons.items i where i.session_id = z.id),
          'done', (select count(*) from lessons.answers a where a.session_id = z.id and a.user_id = uid and a.status = 'submitted')) || lessons.my_try(z, uid) order by coalesce(z.due_at, z.work_until)), '[]')
        from lessons.participants m join lessons.sessions z on z.id = m.session_id where m.user_id = uid and not m.removed and z.mode = 'set' and z.work_until > now()));

  -- A timed attempt starts when the pupil is ready.
  when 'begin' then
    select z.* into s from lessons.sessions z join lessons.participants m on m.session_id = z.id and m.user_id = uid and not m.removed where z.id = (p ->> 'id')::uuid and z.mode = 'set';
    if s.id is null then perform lessons.fail('You are not in this lesson. Join again.'); end if;
    if s.opens_at > now() then perform lessons.fail('This work is not open yet.'); end if;
    if s.work_until <= now() then perform lessons.fail('This work has closed.'); end if;
    insert into lessons.tries (session_id, user_id) values (s.id, uid) on conflict do nothing;
    return jsonb_build_object('ok', true);

  -- Another attempt. The one before is kept whole for the teacher.
  when 'again' then
    select z.* into s from lessons.sessions z join lessons.participants m on m.session_id = z.id and m.user_id = uid and not m.removed where z.id = (p ->> 'id')::uuid and z.mode = 'set';
    if s.id is null then perform lessons.fail('You are not in this lesson. Join again.'); end if;
    t := lessons.my_try(s, uid);
    if s.work_until <= now() then perform lessons.fail('This work has closed.'); end if;
    if (t ->> 'of')::int <> 0 and (t ->> 'n')::int >= (t ->> 'of')::int or (t ->> 'n')::int >= 50 then perform lessons.fail('You have used all your attempts.'); end if;
    if not exists (select 1 from lessons.answers a where a.session_id = s.id and a.user_id = uid and a.status = 'submitted') then perform lessons.fail('Hand in this attempt first.'); end if;
    insert into lessons.past_tries (session_id, user_id, n, answers)
      select s.id, uid, (t ->> 'n')::int, jsonb_agg(jsonb_build_object('item', a.item_id, 'attempt', a.attempt, 'response', a.response, 'status', a.status, 'auto', a.auto_marks, 'teacher', a.teacher_marks, 'comment', a.comment, 'at', a.submitted_at))
        from lessons.answers a where a.session_id = s.id and a.user_id = uid
      on conflict do nothing;
    update lessons.answers a set response = 'null', status = 'draft', auto_in = false, auto_marks = null, teacher_marks = null, comment = '', returned = false, submitted_at = null, marked_at = now(), touched_at = clock_timestamp()
     where a.session_id = s.id and a.user_id = uid;
    insert into lessons.tries as z (session_id, user_id, n) values (s.id, uid, (t ->> 'n')::int + 1) on conflict (session_id, user_id) do update set n = excluded.n, started_at = now();
    perform whiteboard.nudge(s.teacher_topic, 'answer');
    return jsonb_build_object('ok', true);

  when 'state' then
    select * into s from lessons.sessions z where z.id = (p ->> 'id')::uuid and z.mode = 'set';
    if s.id is null then
      out := lessons.live_v3(action, p);
      if out ? 'title' then
        select * into s from lessons.sessions z where z.id = (p ->> 'id')::uuid;
        out := out || jsonb_build_object('shuffle_answers', s.delivery ? 'shuffle_answers',
          -- Skipped activities are not counted as part of the lesson.
          'step', (select count(*) from lessons.session_blocks z where z.session_id = s.id and not z.settings ? 'skipped' and z.position <= (select y.position from lessons.session_blocks y where y.id = s.current_block)),
          'steps', (select count(*) from lessons.session_blocks z where z.session_id = s.id and not z.settings ? 'skipped'));
      end if;
      return out;
    end if;
    t := lessons.my_try(s, uid);
    -- What was written when the time ran out is handed in.
    if (t ->> 'over')::boolean then
      update lessons.answers a set status = 'submitted', auto_in = true, submitted_at = now(), touched_at = clock_timestamp()
       where a.session_id = s.id and a.user_id = uid and a.status = 'draft' and a.response is not null and a.response <> 'null' and not a.returned;
    end if;
    mark := concat_ws('.', t ->> 'n', t ->> 'started', t ->> 'over', t ->> 'open');
    out := lessons.live_v3(action, p || jsonb_build_object('stamp', case when split_part(coalesce(p ->> 'stamp', ''), '|', 2) = mark then split_part(p ->> 'stamp', '|', 1) end));
    out := out || jsonb_build_object('stamp', (out ->> 'stamp') || '|' || mark);
    if out ? 'title' then
      out := out || jsonb_build_object('try', t, 'shuffle_answers', t -> 'shuffle_answers');
      if not (t ->> 'open')::boolean or (t ->> 'limit' is not null and not (t ->> 'started')::boolean and s.work_until > now()) then
        -- The questions stay on the server until the work opens and a timed attempt starts.
        out := out || jsonb_build_object('workbooks', '[]'::jsonb, 'tasks', (select count(*) from lessons.items z where z.session_id = s.id));
      elsif (t ->> 'over')::boolean then
        out := jsonb_set(out, '{workbooks}', (select coalesce(jsonb_agg(w || jsonb_build_object('can_edit', false, 'items', (select coalesce(jsonb_agg(y || '{"closed":true}' order by k), '[]') from jsonb_array_elements(w -> 'items') with ordinality r(y, k))) order by n), '[]')
           from jsonb_array_elements(out -> 'workbooks') with ordinality o(w, n)));
      end if;
    end if;
    return out;

  when 'save', 'submit' then
    select * into s from lessons.sessions z where z.id = (p ->> 'id')::uuid and z.mode = 'set';
    if s.id is not null then
      t := lessons.my_try(s, uid);
      if not (t ->> 'open')::boolean then perform lessons.fail('This work is not open yet.'); end if;
      -- A few seconds for the last change on its way.
      if t ->> 'limit' is not null and (not (t ->> 'started')::boolean or now() > (t ->> 'ends')::timestamptz + interval '15 seconds') then perform lessons.fail('Your time is up, so answers cannot change. What you wrote has been handed in.'); end if;
      if not (t ->> 'resubmit')::boolean and exists (select 1 from lessons.answers a where a.item_id = (p ->> 'item')::uuid and a.user_id = uid and a.status = 'submitted' and a.response is distinct from p -> 'response') then
        perform lessons.fail('You have handed this in, so it cannot change.');
      end if;
    end if;
    return lessons.live_v3(action, p);
  else
    return lessons.live_v3(action, p);
  end case;
end $function$
;

CREATE OR REPLACE FUNCTION lessons.live_v2(action text, payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
declare
  p jsonb := coalesce(payload, '{}');
  uid uuid := auth.uid();
  s lessons.sessions;
  b lessons.session_blocks;
  l lessons.lessons;
  c labs.classes;
  part lessons.participants;
  out jsonb;
begin
  if uid is null then perform lessons.fail('Sign in first.'); end if;
  case action
  when 'start' then
    l := lessons.readable((p ->> 'lesson')::uuid);
    if not exists (select 1 from lessons.blocks z where z.lesson_id = (p ->> 'lesson')::uuid and not coalesce((z.settings ->> 'hidden')::boolean, false)) then
      perform lessons.fail('Add at least one activity that is not hidden first.');
    end if;
    out := lessons.live_base(action, p);
    if out ? 'code' then
      select * into s from lessons.sessions z where z.id = (out ->> 'id')::uuid;
      select * into l from lessons.lessons z where z.id = s.lesson_id;
      delete from lessons.session_blocks z where z.session_id = s.id and coalesce((z.settings ->> 'hidden')::boolean, false);
      update lessons.session_blocks z set held = true
       where z.session_id = s.id and coalesce((z.settings ->> 'hold')::boolean, false) and exists (select 1 from lessons.items i where i.block_id = z.id);
      select * into b from lessons.session_blocks z where z.session_id = s.id order by z.position limit 1;
      update lessons.session_blocks z set opened_at = coalesce(z.opened_at, now()),
        timer = case when z.held then z.timer || '{"state":"idle"}' when z.opened_at is null and coalesce((z.settings ->> 'autostart')::boolean, false)
          then z.timer || jsonb_build_object('state', 'running', 'ends_at', now() + make_interval(secs => lessons.timer_total(z.timer)::float8)) else z.timer end
       where z.id = b.id;
      update lessons.sessions set design = l.design, here_since = now(), current_block = b.id where id = s.id;
    end if;
    return out;

  -- Set a lesson for a class to work through on their own by a date.
  when 'assign' then
    l := lessons.readable((p ->> 'lesson')::uuid);
    c := lessons.own_class((p ->> 'class_id')::uuid);
    if c.id is null then perform lessons.fail('Choose a class.'); end if;
    if coalesce((p ->> 'due')::timestamptz, now()) < now() + interval '1 hour' then perform lessons.fail('Choose a later date.'); end if;
    out := public.lesson_live('start', jsonb_build_object('lesson', l.id, 'guests', false));
    update lessons.sessions set class_id = c.id, mode = 'set', status = 'ended', ended_at = now(), revisit = 'seen', join_locked = true,
      work_until = least((p ->> 'due')::timestamptz, now() + interval '60 days') where id = (out ->> 'id')::uuid returning * into s;
    -- Worked steps can be read; hidden answers on slides stay hidden.
    update lessons.session_blocks set opened_at = now(), held = false, steps = case when content ? 'canvas' then 0 else 40 end where session_id = s.id;
    insert into lessons.participants (session_id, user_id, display_name)
      select s.id, m.user_id, left(homework.name_of(m.user_id), 60) from labs.class_members m where m.class_id = c.id on conflict do nothing;
    return jsonb_build_object('id', s.id);

  when 'go' then
    s := lessons.session((p ->> 'id')::uuid);
    if (p ->> 'block')::uuid is distinct from s.current_block then perform lessons.count_time(s); end if;
    -- On a slide the teacher explains first, then asks. Without one, boards open at once as before.
    update lessons.session_blocks z set type = 'slide' where z.id = (p ->> 'block')::uuid and z.session_id = s.id and z.type = 'whiteboard' and z.content ? 'canvas' returning * into b;
    out := lessons.live_base(action, p);
    update lessons.session_blocks z set type = 'whiteboard' where z.id = b.id;
    -- A clock never runs down while pupils are still waiting for the task.
    update lessons.session_blocks z set timer = z.timer || '{"state":"idle"}' where z.id = (p ->> 'block')::uuid and z.held and z.timer ->> 'state' = 'running';
    return out;

  when 'end' then
    s := lessons.session((p ->> 'id')::uuid);
    if s.status = 'active' then
      perform lessons.count_time(s);
      update lessons.sessions set revisit = coalesce(p ->> 'revisit', revisit) where id = s.id;
    end if;
    return lessons.live_base(action, p);

  when 'settings' then
    s := lessons.session((p ->> 'id')::uuid);
    if p ? 'revisit' then update lessons.sessions set revisit = p ->> 'revisit' where id = s.id; end if;
    return lessons.live_base(action, p);

  when 'block' then
    if p ->> 'op' in ('launch', 'hold') then
      s := lessons.session((p ->> 'id')::uuid);
      if s.status <> 'active' then perform lessons.fail('This session has ended.'); end if;
      select * into b from lessons.session_blocks z where z.session_id = s.id and z.id = coalesce((p ->> 'block')::uuid, s.current_block);
      if b.id is null then perform lessons.fail('Activity not found.'); end if;
      update lessons.session_blocks z set held = p ->> 'op' = 'hold', opened_at = coalesce(z.opened_at, now()),
        timer = case when p ->> 'op' = 'launch' and z.timer ->> 'state' = 'idle' and coalesce((z.settings ->> 'autostart')::boolean, false)
          then z.timer || jsonb_build_object('state', 'running', 'ends_at', now() + make_interval(secs => lessons.timer_total(z.timer)::float8)) else z.timer end
       where z.id = b.id;
      update lessons.sessions set board_open = false where id = s.id;
      perform lessons.settle(s);
      perform lessons.bump(s);
      return jsonb_build_object('ok', true);
    end if;
    return lessons.live_base(action, p);

  when 'ink' then
    s := lessons.session((p ->> 'id')::uuid);
    select * into b from lessons.session_blocks z where z.session_id = s.id and z.id = (p ->> 'block')::uuid;
    if b.id is null then perform lessons.fail('Slide not found.'); end if;
    if p ? 'strokes' then
      insert into lessons.ink (block_id, strokes) values (b.id, p -> 'strokes') on conflict (block_id) do update set strokes = excluded.strokes, updated_at = now();
      perform whiteboard.nudge(s.teacher_topic, 'ink');
      return jsonb_build_object('ok', true);
    end if;
    return (select coalesce((select z.strokes from lessons.ink z where z.block_id = b.id), '[]'));

  -- The slides themselves do not change during a lesson, so the teacher's page
  -- fetches them once and the live call leaves them out.
  when 'slides' then
    s := lessons.session((p ->> 'id')::uuid);
    return jsonb_build_object('design', s.design, 'canvas', (select coalesce(jsonb_object_agg(z.id, z.content -> 'canvas'), '{}') from lessons.session_blocks z
             where z.session_id = s.id and z.content ? 'canvas'));
  when 'live' then
    out := lessons.live_base(action, p);
    if out ? 'blocks' then
      select * into s from lessons.sessions z where z.id = (p ->> 'id')::uuid;
      out := out || jsonb_build_object(
        'session', out -> 'session' || jsonb_build_object('revisit', s.revisit, 'mode', s.mode, 'here_since', coalesce(s.here_since, s.started_at)),
        'blocks', (select coalesce(jsonb_agg(jsonb_set(x, '{content}', (x -> 'content') - 'canvas') || jsonb_build_object('held', z.held, 'spent', z.spent, 'slide', z.content ? 'canvas') order by n), '[]')
           from jsonb_array_elements(out -> 'blocks') with ordinality o(x, n) join lessons.session_blocks z on z.id = (x ->> 'id')::uuid));
    end if;
    return out;

  when 'projector' then
    out := lessons.live_base(action, p);
    s := lessons.session((p ->> 'id')::uuid);
    select * into b from lessons.session_blocks z where z.id = s.current_block;
    -- A poll has no right answer to give away, so its totals can be shown at once.
    if b.type = 'poll' and jsonb_typeof(out -> 'item') = 'object' then
      out := jsonb_set(out, '{item,choices}', (select coalesce(jsonb_object_agg(q.v, q.c), '{}') from (select z.response ->> 'value' v, count(*) c from lessons.answers z
        where z.item_id = (out -> 'item' ->> 'id')::uuid and z.status = 'submitted' and z.response ->> 'value' is not null group by 1) q));
    end if;
    return out || jsonb_build_object('design', s.design, 'step', (select count(*) from lessons.session_blocks z where z.session_id = s.id and z.position <= b.position),
        'ink', (select z.strokes from lessons.ink z where z.block_id = s.current_block and coalesce(b.settings ->> 'show', 'all') <> 'teacher'))
      || case when b.held then '{"items":0}'::jsonb else '{}' end;

  -- -------------------------------------------------------------- pupils
  when 'state' then
    out := lessons.live_base(action, p);
    if out ? 'title' then
      select * into s from lessons.sessions z where z.id = (p ->> 'id')::uuid;
      out := out || jsonb_build_object('design', s.design, 'mode', s.mode, 'revisit', s.revisit);
      if s.mode = 'set' then
        out := out || jsonb_build_object('block', null, 'workbooks', (select coalesce(jsonb_agg(lessons.block_public(z) || jsonb_build_object(
              'can_edit', true, 'answers', coalesce(z.settings ->> 'answers', 'teacher'), 'support', coalesce(z.settings ->> 'support', 'none'),
              'items', lessons.pupil_items(s, z, uid)) order by z.position), '[]')
            from lessons.session_blocks z where z.session_id = s.id and coalesce(z.settings ->> 'show', 'all') = 'all'));
      end if;
    end if;
    return out;

  when 'sessions' then
    return (select coalesce(jsonb_agg(x || jsonb_build_object('mode', z.mode, 'to_mark', (select count(*) from lessons.answers a join lessons.items i on i.id = a.item_id
        where a.session_id = z.id and a.status = 'submitted' and a.auto_marks is null and a.teacher_marks is null and i.marks > 0)) order by n), '[]')
      from jsonb_array_elements(lessons.live_base(action, p)) with ordinality o(x, n) join lessons.sessions z on z.id = (x ->> 'id')::uuid);

  when 'mine' then
    -- Lessons set before this pupil joined the class.
    insert into lessons.participants (session_id, user_id, display_name)
      select z.id, uid, left(homework.name_of(uid), 60) from lessons.sessions z join labs.class_members m on m.class_id = z.class_id and m.user_id = uid
       where z.mode = 'set' and z.work_until > now() on conflict do nothing;
    return lessons.live_base(action, p) || jsonb_build_object('set', (
      select coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'title', z.title, 'class', (select y.name from labs.classes y where y.id = z.class_id), 'due', z.work_until,
          'tasks', (select count(*) from lessons.items i where i.session_id = z.id),
          'done', (select count(*) from lessons.answers a where a.session_id = z.id and a.user_id = uid and a.status = 'submitted')) order by z.work_until), '[]')
        from lessons.participants m join lessons.sessions z on z.id = m.session_id where m.user_id = uid and not m.removed and z.mode = 'set' and z.work_until > now()));

  when 'review' then
    out := lessons.live_base(action, p);
    select * into s from lessons.sessions z where z.id = (p ->> 'id')::uuid;
    if s.revisit = 'off' then
      -- Their own work stays. The teaching slides do not.
      out := jsonb_set(out, '{blocks}', (select coalesce(jsonb_agg(jsonb_set(x, '{content}', (x -> 'content') - 'canvas') order by n) filter (where jsonb_array_length(x -> 'items') > 0), '[]')
               from jsonb_array_elements(out -> 'blocks') with ordinality o(x, n)));
    elsif s.revisit = 'all' and s.status = 'ended' then
      out := jsonb_set(out, '{blocks}', (select coalesce(jsonb_agg(case when z.content ? 'canvas' then jsonb_set(x, '{content,canvas}', lessons.canvas_at(z.content -> 'canvas', 999)) else x end order by n), '[]')
               from jsonb_array_elements(out -> 'blocks') with ordinality o(x, n) join lessons.session_blocks z on z.id = (x ->> 'id')::uuid));
    end if;
    return out || jsonb_build_object('design', s.design, 'revisit', s.revisit);
  else
    return lessons.live_base(action, p);
  end case;
end $function$
;

CREATE OR REPLACE FUNCTION lessons.clean_delivery(d jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare j jsonb := case when jsonb_typeof(d) = 'object' then d else '{}' end; o jsonb := '{}'; n int;
begin
  n := (j ->> 'time_limit')::int;
  if n between 1 and 300 then o := o || jsonb_build_object('time_limit', n); end if;
  n := (j ->> 'attempts')::int;
  if n between 0 and 10 then o := o || jsonb_build_object('attempts', n); end if;  -- 0: no limit
  n := (j ->> 'late_days')::int;
  if n between 1 and 28 then o := o || jsonb_build_object('late_days', n); end if;
  if (j ->> 'shuffle_questions')::boolean then o := o || '{"shuffle_questions":true}'; end if;
  if (j ->> 'shuffle_answers')::boolean then o := o || '{"shuffle_answers":true}'; end if;
  if j ->> 'resubmit' = 'false' then o := o || '{"resubmit":false}'; end if;
  if j ->> 'feedback' in ('teacher', 'on_submit', 'at_end') then o := o || jsonb_build_object('feedback', j ->> 'feedback'); end if;
  if j ->> 'marking' = 'teacher' then o := o || '{"marking":"teacher"}'; end if;
  if j ->> 'mode' in ('live', 'set') then o := o || jsonb_build_object('mode', j ->> 'mode'); end if;
  return o;
end $function$
;

CREATE OR REPLACE FUNCTION lessons.pupil_items(s lessons.sessions, b lessons.session_blocks, uid uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_agg(x.j order by x.o, x.position), '[]') from (
    select i.position,
      case when b.settings ->> 'order' = 'shuffle' and i.role = 'main' then md5(uid::text || i.id::text) else '' end as o,
      jsonb_build_object('id', i.id, 'kind', i.kind, 'marks', i.marks, 'role', i.role, 'parent', i.parent_id, 'round', i.round, 'extra', i.extra,
        'closed', lessons.closed(s, b, i), 'shown', v.shown, 'explained', v.reasons,
        'body', lessons.safe_body(i, coalesce(b.settings ->> 'support' = 'full', false), v.shown, v.reasons),
        'answers', (select coalesce(jsonb_agg(jsonb_build_object('attempt', a.attempt, 'response', a.response, 'status', a.status,
             'comment', a.comment, 'returned', a.returned, 'submitted_at', a.submitted_at)
             || case when v.shown or a.teacher_marks is not null then jsonb_build_object('marks', coalesce(a.teacher_marks, a.auto_marks)) else '{}' end
             order by a.attempt), '[]') from lessons.answers a where a.item_id = i.id and a.user_id = uid)) as j
      from lessons.items i
      left join lateral (select a.status = 'submitted' and not a.returned as done from lessons.answers a
                          where a.item_id = i.id and a.user_id = uid and a.attempt = i.round) m on true
      cross join lateral (select lessons.shown(b, i, m.done, lessons.closed(s, b, i)) as shown,
             i.explained or b.answers_out or coalesce(b.settings ->> 'answers', 'teacher') in ('on_submit', 'at_end') as reasons) v
     where i.block_id = b.id and not b.held) x;
$function$
;

CREATE OR REPLACE FUNCTION qbank.period_start(period text)
 RETURNS timestamp with time zone
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select case period
    when 'week' then date_trunc('week', now() at time zone 'Europe/London') at time zone 'Europe/London'
    when 'month' then date_trunc('month', now() at time zone 'Europe/London') at time zone 'Europe/London'
    else '-infinity'::timestamptz end;
$function$
;

CREATE OR REPLACE FUNCTION lessons.my_try(s lessons.sessions, uid uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object('n', coalesce(t.n, 1), 'of', coalesce((s.delivery ->> 'attempts')::int, 1), 'started', t.started_at is not null,
      'limit', (s.delivery ->> 'time_limit')::int, 'ends', case when s.delivery ? 'time_limit' and t.started_at is not null then least(t.started_at + make_interval(mins => (s.delivery ->> 'time_limit')::int), s.work_until) end,
      'over', coalesce(s.delivery ? 'time_limit' and now() > t.started_at + make_interval(mins => (s.delivery ->> 'time_limit')::int), false),
      'open', coalesce(s.opens_at <= now(), true), 'opens', s.opens_at, 'due', coalesce(s.due_at, s.work_until), 'closes', s.work_until,
      'shuffle_answers', s.delivery ? 'shuffle_answers', 'resubmit', coalesce((s.delivery ->> 'resubmit')::boolean, true))
    from (select 1) one left join lessons.tries t on t.session_id = s.id and t.user_id = uid;
$function$
;

CREATE OR REPLACE FUNCTION public.lessons(action text, payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
declare
  p jsonb := coalesce(payload, '{}');
  uid uuid := lessons.teacher();
  l lessons.lessons;
  s lessons.sessions;
  e lessons.timetable;
  g lessons.games;
  q itcraft_live.questions;
  c labs.classes;
  cid uuid := (p ->> 'class_id')::uuid;
  out jsonb;
  t jsonb;
  n int;
  pin text;
  gid uuid;
begin
  case action
  when 'save' then
    out := lessons.lessons_v3(action, p);
    if (p ? 'details' or p ? 'delivery') and out ? 'id' then
      update lessons.lessons z set details = case when p ? 'details' then lessons.clean_details(p -> 'details') else z.details end,
             delivery = case when p ? 'delivery' then lessons.clean_delivery(p -> 'delivery') else z.delivery end
       where z.id = (out ->> 'id')::uuid and z.owner_id = uid returning * into l;
      out := out || jsonb_build_object('details', l.details, 'delivery', l.delivery);
    end if;
    return out;

  when 'duplicate' then
    out := lessons.lessons_v3(action, p);
    update lessons.lessons z set details = y.details, delivery = y.delivery from lessons.lessons y
     where z.id = (out ->> 'id')::uuid and y.id = (p ->> 'id')::uuid returning z.* into l;
    return out || jsonb_build_object('details', l.details, 'delivery', l.delivery);

  -- -------------------------------------------------------------- timetable
  when 'schedule' then
    if (p ->> 'to')::date - (p ->> 'from')::date not between 0 and 400 then perform lessons.fail('Choose a shorter range of dates.'); end if;
    if cid is not null then perform lessons.own_class(cid); end if;
    return lessons.scheduled(uid, (p ->> 'from')::date, (p ->> 'to')::date, cid);
  -- One lesson for one or more classes, or a change to one entry.
  when 'schedule_save' then
    if (p ->> 'date')::date is null then perform lessons.fail('Choose a date.'); end if;
    if abs((p ->> 'date')::date - lessons.today()) > 730 then perform lessons.fail('Choose a date within two years.'); end if;
    if p ->> 'lesson_id' is not null then l := lessons.readable((p ->> 'lesson_id')::uuid); end if;
    if p ->> 'id' is not null then
      if cid is not null then perform lessons.own_class(cid); end if;
      update lessons.timetable z set on_date = (p ->> 'date')::date, period = case when p ? 'period' then lessons.text(p ->> 'period', 20) else z.period end,
             class_id = coalesce(cid, z.class_id), lesson_id = case when p ? 'lesson_id' then l.id else z.lesson_id end,
             title = coalesce(l.title, nullif(lessons.text(p ->> 'title', 160), ''), z.title), note = case when p ? 'note' then lessons.text(p ->> 'note', 1000) else z.note end, updated_at = now()
       where z.id = (p ->> 'id')::uuid and z.teacher_id = uid returning * into e;
      if e.id is null then perform lessons.fail('That lesson is not in your timetable.'); end if;
      return jsonb_build_object('ids', jsonb_build_array(e.id));
    end if;
    if coalesce(cardinality(qbank.texts(p -> 'classes')), 0) not between 1 and 20 then perform lessons.fail('Choose a class.'); end if;
    if l.id is null and lessons.text(p ->> 'title', 160) = '' then perform lessons.fail('Choose a lesson.'); end if;
    if (select count(*) from lessons.timetable z where z.teacher_id = uid and z.on_date >= lessons.today()) >= 2000 then perform lessons.fail('Your timetable is full.'); end if;
    out := '[]';
    for c in select (lessons.own_class(x::uuid)).* from unnest(qbank.texts(p -> 'classes')) x loop
      insert into lessons.timetable (teacher_id, class_id, lesson_id, title, on_date, period, note)
      values (uid, c.id, l.id, coalesce(l.title, lessons.text(p ->> 'title', 160)), (p ->> 'date')::date, lessons.text(p ->> 'period', 20), lessons.text(p ->> 'note', 1000)) returning * into e;
      out := out || to_jsonb(e.id);
    end loop;
    return jsonb_build_object('ids', out);
  -- Takes it off the timetable. The lesson and any results stay.
  when 'schedule_remove' then
    delete from lessons.timetable z where z.id = (p ->> 'id')::uuid and z.teacher_id = uid;
    return jsonb_build_object('ok', true);
  when 'schedule_done' then
    update lessons.timetable z set status = case when coalesce((p ->> 'on')::boolean, true) then 'done' else 'planned' end, updated_at = now() where z.id = (p ->> 'id')::uuid and z.teacher_id = uid returning * into e;
    if e.id is null then perform lessons.fail('That lesson is not in your timetable.'); end if;
    return jsonb_build_object('ok', true);

  -- ---------------------------------------------------------- assigned work
  when 'assigned' then
    if cid is not null then perform lessons.own_class(cid); end if;
    return (select coalesce(jsonb_agg(z.j order by z.at desc), '[]') from (
        select * from (
          select x.started_at as at, lessons.session_json(x) || lessons.progress(x) || jsonb_build_object('source', 'lesson', 'mode', x.mode, 'late', lessons.late(x),
              'topics', (select coalesce(jsonb_agg(distinct r.topic_id), '[]') from lessons.items i join qbank.spec_refs r on r.unit_id = i.unit_id and r.code = i.spec_ref where i.session_id = x.id),
              'units', (select coalesce(jsonb_agg(distinct i.unit_id) filter (where i.unit_id is not null), '[]') from lessons.items i where i.session_id = x.id),
              'exists', exists (select 1 from lessons.lessons y where y.id = x.lesson_id and y.archived_at is null)) as j
            from lessons.sessions x where x.teacher_id = uid and (x.mode = 'set' or x.kind in ('assessment', 'do_now')) and (cid is null or x.class_id = cid)
             and (x.archived_at is not null) = coalesce((p ->> 'archived')::boolean, false)
          union all
          select h.created_at, jsonb_build_object('id', h.id, 'source', 'homework', 'title', h.title, 'class_id', h.class_id, 'class', (select k.name from labs.classes k where k.id = h.class_id),
              'assess', 'homework', 'mode', 'set', 'started_at', h.created_at, 'due_at', h.expires_at, 'work_until', h.expires_at, 'status', 'ended', 'late', 0, 'archived', false, 'exists', true,
              'expected', (select count(*) from labs.class_members k where k.class_id = h.class_id), 'started', (select count(*) from homework.attempts a where a.set_id = h.id),
              'finished', (select count(*) from homework.attempts a where a.set_id = h.id and a.submitted_at is not null),
              'to_mark', (select count(*) from homework.responses r join homework.attempts a on a.id = r.attempt_id join homework.items i on i.set_id = h.id and i.position = r.position
                            where a.set_id = h.id and a.submitted_at is not null and i.marks > 0 and r.auto_marks is null and r.teacher_marks is null),
              'rate', (select round(sum(k.got)::numeric / nullif(sum(k.marks), 0), 3) from lessons.work_scores k where k.session_id = h.id),
              'topics', (select coalesce(jsonb_agg(distinct r.topic_id), '[]') from homework.items i join qbank.spec_refs r on r.unit_id = i.body ->> 'unit' and r.code = i.body ->> 'spec' where i.set_id = h.id),
              'units', (select coalesce(jsonb_agg(distinct i.body ->> 'unit') filter (where i.body ? 'unit'), '[]') from homework.items i where i.set_id = h.id))
            from homework.sets h where h.teacher_id = uid and not coalesce((p ->> 'archived')::boolean, false) and (cid is null or h.class_id = cid)) y
         order by y.at desc limit 400) z);
  -- Dates and settings of work already set. The questions stay as they were.
  when 'reset_dates' then
    s := lessons.session((p ->> 'id')::uuid);
    if s.mode <> 'set' then perform lessons.fail('Only work with a due date can be changed.'); end if;
    if (p ->> 'due')::timestamptz is null or (p ->> 'due')::timestamptz not between s.started_at and now() + interval '120 days' then perform lessons.fail('Choose a due date in the next 120 days.'); end if;
    t := lessons.clean_delivery(s.delivery || coalesce(p -> 'delivery', '{}'));
    if (p -> 'delivery') ? 'late_days' and coalesce((p #>> '{delivery,late_days}')::int, 0) = 0 then t := t - 'late_days'; end if;
    update lessons.sessions z set title = coalesce(nullif(lessons.text(p ->> 'title', 120), ''), z.title), due_at = (p ->> 'due')::timestamptz, opens_at = (p ->> 'opens')::timestamptz, delivery = t,
           work_until = (p ->> 'due')::timestamptz + make_interval(days => coalesce((t ->> 'late_days')::int, 0)) where z.id = s.id returning * into s;
    if t ? 'feedback' then update lessons.session_blocks z set settings = z.settings || jsonb_build_object('answers', t ->> 'feedback') where z.session_id = s.id; end if;
    perform lessons.bump(s);
    return lessons.session_json(s);
  when 'archive_work' then
    s := lessons.session((p ->> 'id')::uuid);
    if s.status = 'active' and s.expires_at > now() then perform lessons.fail('End this session before archiving it.'); end if;
    update lessons.sessions z set archived_at = case when coalesce((p ->> 'on')::boolean, true) then now() end where z.id = s.id;
    return jsonb_build_object('ok', true);

  -- Every pupil and every task of one piece of work, for a marksheet.
  when 'results' then
    s := lessons.session((p ->> 'session')::uuid);
    return lessons.session_json(s) || lessons.progress(s) || jsonb_build_object('mode', s.mode, 'late', lessons.late(s), 'about', lessons.about(s),
      'tasks', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'activity', b.title, 'task', left(coalesce(nullif(i.body ->> 'prompt', ''), i.body ->> 'title', ''), 400), 'marks', i.marks, 'unit', i.unit_id, 'spec', i.spec_ref,
                     'topic', (select r.title from qbank.spec_refs r where r.unit_id = i.unit_id and r.code = i.spec_ref)) order by b.position, i.position), '[]')
                  from lessons.items i join lessons.session_blocks b on b.id = i.block_id where i.session_id = s.id and i.role = 'main' and b.type <> 'poll'),
      'people', (select coalesce(jsonb_agg(jsonb_build_object('id', g.user_id, 'name', coalesce(case when not g.guest then homework.name_of(g.user_id) end, g.display_name), 'tries', coalesce((select x.n from lessons.tries x where x.session_id = s.id and x.user_id = g.user_id), 1),
                     'at', a.at, 'late', s.due_at is not null and a.at > s.due_at, 'done', coalesce(a.done, 0), 'marks', coalesce(a.marks, '{}')) order by coalesce(case when not g.guest then homework.name_of(g.user_id) end, g.display_name)), '[]')
                   from lessons.participants g left join lateral (
                     select max(y.submitted_at) as at, count(*) as done, jsonb_object_agg(y.item_id, coalesce(y.teacher_marks, y.auto_marks)) as marks from lessons.answers y join lessons.items i on i.id = y.item_id
                      where y.session_id = s.id and y.user_id = g.user_id and y.status = 'submitted' and y.attempt = 1 and i.role = 'main') a on true
                  where g.session_id = s.id and not g.removed));

  -- ------------------------------------------------------ retrieval sources
  when 'sources' then
    if cid is not null then perform lessons.own_class(cid); end if;
    return jsonb_build_object(
      -- Taught to this class, newest first.
      'taught', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'title', x.title, 'at', x.started_at) || lessons.about(x) order by x.started_at desc), '[]')
          from (select * from lessons.sessions z where z.teacher_id = uid and cid is not null and z.class_id = cid and z.kind = 'lesson' and z.mode = 'live' order by z.started_at desc limit 40) x),
      -- Prepared but perhaps not taught yet.
      'lessons', (select coalesce(jsonb_agg(jsonb_build_object('id', y.id, 'title', y.title, 'at', y.updated_at, 'unit', y.unit_id, 'specs', y.spec_refs, 'topics', coalesce(y.details -> 'topics', '[]'), 'subtopics', coalesce(y.details -> 'subtopics', '[]')) order by y.updated_at desc), '[]')
          from (select * from lessons.lessons z where z.owner_id = uid and z.kind = 'lesson' and z.archived_at is null and (cardinality(z.spec_refs) > 0 or z.details ? 'subtopics') and z.id::text is distinct from p ->> 'lesson' order by z.updated_at desc limit 40) y),
      -- Past assessments with the points that lost most marks.
      'assessments', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'title', x.title, 'at', x.started_at, 'rate', w.rate, 'weak', w.weak) || lessons.about(x) order by x.started_at desc), '[]')
          from (select * from lessons.sessions z where z.teacher_id = uid and cid is not null and z.class_id = cid and z.kind in ('assessment', 'do_now') order by z.started_at desc limit 40) x
          join lateral (select round(sum(k.got)::numeric / sum(k.marks), 3) as rate,
               (select coalesce(jsonb_agg(jsonb_build_object('unit', v.unit_id, 'spec', v.spec_ref, 'title', r.title, 'rate', v.rate) order by v.rate), '[]')
                  from (select m.unit_id, m.spec_ref, round(sum(m.got)::numeric / sum(m.marks), 3) as rate from lessons.work_scores m where m.session_id = x.id and m.attempt = 1 and m.spec_ref is not null group by 1, 2 having sum(m.got)::numeric / sum(m.marks) < 0.7) v
                  join qbank.spec_refs r on r.unit_id = v.unit_id and r.code = v.spec_ref) as weak
               from lessons.work_scores k where k.session_id = x.id and k.attempt = 1) w on w.rate is not null));

  -- ------------------------------------------------------------------ games
  when 'games' then
    return (select coalesce(jsonb_agg(lessons.game_json(z) order by z.updated_at desc), '[]') from lessons.games z where z.owner_id = uid and (z.archived_at is not null) = coalesce((p ->> 'archived')::boolean, false));
  when 'game_save' then
    if lessons.text(p ->> 'title', 80) = '' then perform lessons.fail('Give the game a name.'); end if;
    if jsonb_typeof(p -> 'questions') is distinct from 'array' or jsonb_array_length(p -> 'questions') not between 1 and 60 then perform lessons.fail('Choose between 1 and 60 questions.'); end if;
    for t in select * from jsonb_array_elements(p -> 'questions') loop
      if t ->> 'kind' not in ('bank', 'mine') or (lessons.game_question(uid, t)).id is null then
        perform lessons.fail('A game uses questions with two to four choices. Take the others out.');
      end if;
    end loop;
    t := jsonb_build_object('time_limit', case when (p #>> '{settings,time_limit}')::int in (15, 20, 30, 45, 60) then (p #>> '{settings,time_limit}')::int end,
      'randomise_questions', coalesce((p #>> '{settings,randomise_questions}')::boolean, true), 'randomise_answers', coalesce((p #>> '{settings,randomise_answers}')::boolean, true),
      'show_explanations', coalesce((p #>> '{settings,show_explanations}')::boolean, true), 'leaderboard', coalesce((p #>> '{settings,leaderboard}')::boolean, true),
      'scoring', case when p #>> '{settings,scoring}' = 'speed' then 'speed' else 'accuracy' end);
    if p ->> 'id' is null then
      insert into lessons.games (owner_id, title, questions, settings) values (uid, lessons.text(p ->> 'title', 80), p -> 'questions', t) returning * into g;
    else
      update lessons.games z set title = lessons.text(p ->> 'title', 80), questions = p -> 'questions', settings = t, updated_at = now() where z.id = (p ->> 'id')::uuid and z.owner_id = uid returning * into g;
      if g.id is null then perform lessons.fail('Game not found.'); end if;
    end if;
    return lessons.game_json(g);
  when 'game_archive' then
    update lessons.games z set archived_at = case when coalesce((p ->> 'on')::boolean, true) then now() end where z.id = (p ->> 'id')::uuid and z.owner_id = uid returning * into g;
    if g.id is null then perform lessons.fail('Game not found.'); end if;
    return jsonb_build_object('ok', true);
  -- Makes a live game from a saved one. With a session, the class is given its PIN.
  when 'game_host' then
    select * into g from lessons.games z where z.id = (p ->> 'id')::uuid and z.owner_id = uid;
    if g.id is null then perform lessons.fail('Game not found.'); end if;
    if p ->> 'session' is not null then s := lessons.session((p ->> 'session')::uuid); end if;
    if (select count(*) from itcraft_live.games z where z.host_id = uid and z.state <> 'completed' and z.expires_at > now()) >= 5 then perform lessons.fail('End one of your active games before starting another.'); end if;
    pin := itcraft_live.random_pin();
    insert into itcraft_live.games (host_id, title, pin, settings) values (uid, g.title, pin, g.settings || jsonb_build_object('count', jsonb_array_length(g.questions), 'allow_repeat', false,
        'scoring', case when g.settings ->> 'time_limit' is null then 'accuracy' else g.settings ->> 'scoring' end)) returning id into gid;
    n := 0;
    for t in select x from jsonb_array_elements(g.questions) with ordinality o(x, k) order by case when (g.settings ->> 'randomise_questions')::boolean then random() else k end loop
      q := lessons.game_question(uid, t);
      if q.id is null then continue; end if;  -- no longer in the bank
      insert into itcraft_live.game_questions (game_id, position, question_id, question_version, option_order)
      select gid, n, q.id, q.version, (select array_agg(o order by case when (g.settings ->> 'randomise_answers')::boolean and q.kind = 'multiple_choice' then random() else o end) from generate_series(0, jsonb_array_length(q.options) - 1) o);
      n := n + 1;
    end loop;
    if n = 0 then perform lessons.fail('None of these questions are in the bank any more. Choose new ones.'); end if;
    update itcraft_live.games z set settings = z.settings || jsonb_build_object('count', n) where z.id = gid;
    update lessons.games z set hosted_at = now() where z.id = g.id;
    if s.id is not null then
      update lessons.session_blocks z set content = z.content || jsonb_build_object('game', coalesce(z.content -> 'game', '{}') || jsonb_build_object('pin', pin, 'live', gid)) where z.session_id = s.id and z.id = (p ->> 'block')::uuid and z.type = 'game';
      perform lessons.bump(s);
    end if;
    return jsonb_build_object('id', gid, 'pin', pin);

  -- ------------------------------------------------- dashboard and classes
  when 'seen' then
    if p ->> 'kind' in ('game', 'resource', 'class') and p ->> 'path' ~ '^/teacher/' and lessons.text(p ->> 'title', 160) <> '' then
      insert into lessons.recents (user_id, path, kind, title) values (uid, left(p ->> 'path', 300), p ->> 'kind', lessons.text(p ->> 'title', 160))
      on conflict (user_id, path) do update set title = excluded.title, at = now();
      delete from lessons.recents z where z.user_id = uid and z.path not in (select y.path from lessons.recents y where y.user_id = uid order by y.at desc limit 40);
    end if;
    return jsonb_build_object('ok', true);

  when 'desk' then
    return lessons.lessons_v3(action, p) || jsonb_build_object(
      'schedule', lessons.scheduled(uid, date_trunc('week', lessons.today())::date, date_trunc('week', lessons.today())::date + 13),
      'missing', (select coalesce(jsonb_agg(z order by z.due desc), '[]') from (
          select x.id, x.title, c.name as class, x.assess, x.due as due, (x.p ->> 'expected')::int - (x.p ->> 'finished')::int as missing, (x.p ->> 'expected')::int as expected
            from (select y.*, coalesce(y.due_at, y.work_until) as due, lessons.progress(y) as p from lessons.sessions y where y.teacher_id = uid and y.mode = 'set' and y.archived_at is null
                   and coalesce(y.due_at, y.work_until) between now() - interval '14 days' and now()) x left join labs.classes c on c.id = x.class_id
           where (x.p ->> 'tasks')::int > 0 and (x.p ->> 'expected')::int > (x.p ->> 'finished')::int limit 10) z),
      'reteach', (select coalesce(jsonb_agg(z order by z.rate), '[]') from (
          select k.unit_id as unit, k.spec_ref as spec, r.title, c.id as class_id, c.name as class, round(sum(k.got)::numeric / sum(k.marks), 3) as rate, count(*) as answers
            from lessons.scores k join qbank.spec_refs r on r.unit_id = k.unit_id and r.code = k.spec_ref join labs.classes c on c.id = k.class_id
           where k.teacher_id = uid and k.attempt = 1 and k.at > now() - interval '30 days' group by 1, 2, 3, 4, 5 having count(*) >= 4 and sum(k.got)::numeric / sum(k.marks) < 0.6 order by 6 limit 6) z),
      'sets', (select coalesce(jsonb_agg(x || jsonb_build_object('due', coalesce(x ->> 'due_at', x ->> 'due')) order by coalesce(x ->> 'due_at', x ->> 'due')), '[]') from jsonb_array_elements(lessons.lessons_v3(action, p) -> 'sets') x),
      'recents', (select coalesce(jsonb_agg(z order by z.at desc), '[]') from (
          select * from (
            select '/teacher/lessons/edit/' || y.id as path, case when y.kind = 'assessment' then 'assessment' when y.kind = 'activity' then 'resource' else 'lesson' end as kind, y.title, k.opened_at as at
              from lessons.marks k join lessons.lessons y on y.id = k.lesson_id
             where k.user_id = uid and k.opened_at is not null and y.archived_at is null and (y.owner_id = uid or (y.owner_id is null and y.status = 'published'))
            union all select x.path, x.kind, x.title, x.at from lessons.recents x where x.user_id = uid) u order by u.at desc limit 8) z));

  when 'class_home' then
    c := lessons.own_class((p ->> 'id')::uuid);
    if c.id is null then perform lessons.fail('Class not found.'); end if;
    return jsonb_build_object('id', c.id, 'name', c.name, 'qualification', c.qualification_id,
      'lessons', (select coalesce(jsonb_agg(lessons.session_json(x) || jsonb_build_object('mode', x.mode, 'about', lessons.about(x), 'people', (select count(*) from lessons.participants y where y.session_id = x.id and not y.removed)) order by x.started_at desc), '[]')
          from (select * from lessons.sessions z where z.teacher_id = uid and z.class_id = c.id and z.kind = 'lesson' and z.mode = 'live' order by z.started_at desc limit 60) x),
      'schedule', lessons.scheduled(uid, lessons.today(), lessons.today() + 90, c.id));

  when 'report' then
    if cid is not null then perform lessons.own_class(cid); end if;
    if not (p ? 'from' or p ? 'unit' or p ? 'topic' or p ? 'session') and p ? 'days' then
      return lessons.report_for(uid, cid, now() - make_interval(days => least(greatest((p ->> 'days')::int, 1), 400)), 'infinity', null, null, null);
    end if;
    return lessons.report_for(uid, cid, coalesce((p ->> 'from')::date::timestamp at time zone 'Europe/London', now() - make_interval(days => least(greatest(coalesce((p ->> 'days')::int, 90), 1), 1200))),
      coalesce(((p ->> 'to')::date + 1)::timestamp at time zone 'Europe/London', 'infinity'), nullif(p ->> 'unit', ''), nullif(p ->> 'topic', ''), nullif(p ->> 'session', '')::uuid);
  else
    return lessons.lessons_v3(action, p);
  end case;
end $function$
;

CREATE OR REPLACE FUNCTION lessons.lessons_v3(action text, payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
declare
  p jsonb := coalesce(payload, '{}');
  uid uuid := lessons.teacher();
  m lessons.my_questions;
  l lessons.lessons;
  q qbank.questions;
  out jsonb;
  j jsonb;
  w text;
begin
  case action
  when 'get' then
    out := lessons.lessons_v2(action, p);
    -- Wording for questions from the teacher's own bank.
    return out || jsonb_build_object('mine', (select coalesce(jsonb_object_agg(x.id, lessons.my_question_json(x)), '{}') from lessons.my_questions x where x.owner_id = uid
        and x.id::text in (select t ->> 'question' from lessons.blocks b, jsonb_array_elements(b.tasks) t where b.lesson_id = (p ->> 'id')::uuid and t ->> 'kind' = 'mine')));

  when 'save' then
    w := nullif(p ->> 'assess', '');
    if w is not null and w not in ('do_now', 'knowledge_check', 'classwork', 'homework', 'quiz', 'test', 'mock', 'plenary') then perform lessons.fail('Choose a type of assessment.'); end if;
    out := lessons.lessons_v2(action, p);
    if p ? 'assess' and out ? 'id' then
      update lessons.lessons z set assess = w where z.id = (out ->> 'id')::uuid and z.owner_id = uid returning * into l;
      out := lessons.lesson_json(l);
    end if;
    return out;

  when 'duplicate' then
    out := lessons.lessons_v2(action, p);
    update lessons.lessons z set assess = (select y.assess from lessons.lessons y where y.id = z.copied_from) where z.id = (out ->> 'id')::uuid and z.kind in ('assessment', 'template') returning * into l;
    return case when l.id is null then out else lessons.lesson_json(l) end;

  -- ----------------------------------------------------- my question bank
  when 'my_questions' then
    return (select coalesce(jsonb_agg(lessons.my_question_json(x) order by x.updated_at desc), '[]') from lessons.my_questions x
             where x.owner_id = uid and (x.archived_at is not null) = coalesce((p ->> 'archived')::boolean, false));
  when 'my_question' then
    select * into m from lessons.my_questions x where x.id = (p ->> 'id')::uuid and x.owner_id = uid;
    if m.id is null then perform lessons.fail('That question is not in your bank.'); end if;
    -- v: the version a lesson uses, which may be older than the latest.
    return lessons.my_question_json(m) || jsonb_build_object('q', coalesce((select v.q from lessons.my_question_versions v where v.question_id = m.id and v.version = (p ->> 'v')::int), m.q));
  when 'save_my_question' then
    j := p -> 'q';
    perform lessons.check_question(j);
    if p ->> 'topic' is not null and not exists (select 1 from qbank.topics x where x.id = p ->> 'topic') then perform lessons.fail('Choose a topic from the list.'); end if;
    if p ->> 'id' is null then
      if (select count(*) from lessons.my_questions x where x.owner_id = uid) >= 5000 then perform lessons.fail('Your bank is full. Remove some questions first.'); end if;
      insert into lessons.my_questions (owner_id, q, topic_id, subtopic_id, copied_from) values (uid, j, nullif(p ->> 'topic', ''), nullif(p ->> 'subtopic', ''), left(p ->> 'copied_from', 120)) returning * into m;
    else
      update lessons.my_questions x set version = x.version + 1, q = j, updated_at = clock_timestamp(),
             topic_id = case when p ? 'topic' then nullif(p ->> 'topic', '') else x.topic_id end, subtopic_id = case when p ? 'subtopic' then nullif(p ->> 'subtopic', '') else x.subtopic_id end
       where x.id = (p ->> 'id')::uuid and x.owner_id = uid returning * into m;
      if m.id is null then perform lessons.fail('That question is not in your bank.'); end if;
    end if;
    insert into lessons.my_question_versions (question_id, version, q) values (m.id, m.version, m.q);
    return lessons.my_question_json(m);
  -- An ITCraft Lab question becomes the teacher's own, to change as they like.
  when 'copy_question' then
    select * into q from qbank.questions x where x.id = p ->> 'question' and lessons.usable(x);
    if q.id is null then perform lessons.fail('That question is no longer in the bank.'); end if;
    j := qbank.freeze(qbank.question_json(q)) - array['id', 'provenance', 'reviewed_at', 'updated_at', 'position', 'status', 'version', 'family', 'variant'];
    if q.scenario_id is not null then
      j := (j - 'scenario') || coalesce((select jsonb_build_object('context', qbank.scenario_json(y)) from qbank.scenarios y where y.id = q.scenario_id), '{}');
    end if;
    return public.lessons('save_my_question', jsonb_build_object('q', j, 'topic', q.topic_id, 'subtopic', q.subtopic_id, 'copied_from', q.id));
  when 'archive_my_question' then
    update lessons.my_questions x set archived_at = case when coalesce((p ->> 'on')::boolean, true) then now() end where x.id = (p ->> 'id')::uuid and x.owner_id = uid returning * into m;
    if m.id is null then perform lessons.fail('That question is not in your bank.'); end if;
    return jsonb_build_object('ok', true);

  -- ------------------------------------------------- dashboard and reports
  when 'desk' then
    return lessons.lessons_v2('home', '{}') || jsonb_build_object(
      'upcoming', (select coalesce(jsonb_agg(z order by z.date, z.class), '[]') from (
          select d.id, d.title, d.kind, d.on_date as date, c.name as class, d.class_id, d.lesson_id from lessons.dated d join labs.classes c on c.id = d.class_id
           where d.teacher_id = uid and d.status = 'planned' and d.on_date > (now() at time zone 'Europe/London')::date and d.on_date <= (now() at time zone 'Europe/London')::date + 21
             and d.kind in ('lesson', 'assessment', 'revision') order by d.on_date limit 6) z),
      'sets', (select coalesce(jsonb_agg(z.j order by z.due), '[]') from (
          select s.work_until as due, lessons.session_json(s) || jsonb_build_object('due', s.work_until, 'source', 'lesson') || lessons.progress(s) as j
            from lessons.sessions s where s.teacher_id = uid and s.mode = 'set' and s.work_until > now()
          union all
          select h.expires_at, jsonb_build_object('id', h.id, 'title', h.title, 'class', (select c.name from labs.classes c where c.id = h.class_id), 'due', h.expires_at, 'source', 'homework',
              'expected', (select count(*) from labs.class_members k where k.class_id = h.class_id), 'started', (select count(*) from homework.attempts t where t.set_id = h.id),
              'finished', (select count(*) from homework.attempts t where t.set_id = h.id and t.submitted_at is not null))
            from homework.sets h where h.teacher_id = uid and h.expires_at > now()) z),
      'recent', (select coalesce(jsonb_agg(z order by z.at desc), '[]') from (
          select * from (
            select s.id as session, 'lesson' as source, s.title, homework.name_of(a.user_id) as name, max(a.submitted_at) as at, count(*) as tasks
              from lessons.answers a join lessons.sessions s on s.id = a.session_id join lessons.participants g on g.session_id = s.id and g.user_id = a.user_id and not g.guest
             where s.teacher_id = uid and a.status = 'submitted' and a.submitted_at > now() - interval '14 days' group by s.id, a.user_id
            union all
            select h.id, 'homework', h.title, homework.name_of(t.user_id), t.submitted_at, 1 from homework.attempts t join homework.sets h on h.id = t.set_id
             where h.teacher_id = uid and t.submitted_at > now() - interval '14 days') u order by u.at desc limit 8) z),
      'opened', (select coalesce(jsonb_agg(z order by z.opened desc), '[]') from (
          select y.id, y.title, y.kind, y.assess, y.owner_id is null as library, k.opened_at as opened from lessons.marks k join lessons.lessons y on y.id = k.lesson_id
           where k.user_id = uid and k.opened_at is not null and y.archived_at is null and (y.owner_id = uid or (y.owner_id is null and y.status = 'published')) order by k.opened_at desc limit 6) z));

  when 'report' then
    if p ->> 'class_id' is not null then perform lessons.own_class((p ->> 'class_id')::uuid); end if;
    return lessons.report(uid, (p ->> 'class_id')::uuid, least(greatest(coalesce((p ->> 'days')::int, 90), 1), 400));

  -- One pupil in one of this teacher's classes.
  when 'pupil' then
    perform lessons.own_class((p ->> 'class_id')::uuid);
    if not exists (select 1 from labs.class_members k where k.class_id = (p ->> 'class_id')::uuid and k.user_id = (p ->> 'id')::uuid) then perform lessons.fail('Pupil not found.'); end if;
    return jsonb_build_object('name', homework.name_of((p ->> 'id')::uuid),
      'topics', (select coalesce(jsonb_agg(x order by x.rate), '[]') from (select c.unit_id as unit, c.spec_ref as spec, t.title, round(sum(c.got)::numeric / sum(c.marks), 3) as rate, count(*) as answers, max(c.at) as last
          from lessons.scores c join qbank.spec_refs t on t.unit_id = c.unit_id and t.code = c.spec_ref
         where c.teacher_id = uid and c.class_id = (p ->> 'class_id')::uuid and c.user_id = (p ->> 'id')::uuid and c.attempt = 1 group by 1, 2, 3) x),
      'weeks', (select coalesce(jsonb_agg(x order by x.week), '[]') from (select date_trunc('week', c.at)::date as week, round(sum(c.got)::numeric / sum(c.marks), 3) as rate, count(*) as answers
          from lessons.scores c where c.teacher_id = uid and c.class_id = (p ->> 'class_id')::uuid and c.user_id = (p ->> 'id')::uuid and c.attempt = 1 group by 1) x),
      'work', (select coalesce(jsonb_agg(x order by x.at desc), '[]') from (select s.id, s.title, s.started_at as at, s.work_until as due, s.mode,
            (select count(*) from lessons.items i where i.session_id = s.id and i.role = 'main') as tasks,
            (select count(*) from lessons.answers a where a.session_id = s.id and a.user_id = g.user_id and a.status = 'submitted' and a.attempt = 1) as done
          from lessons.participants g join lessons.sessions s on s.id = g.session_id
         where g.user_id = (p ->> 'id')::uuid and not g.removed and s.teacher_id = uid and s.class_id = (p ->> 'class_id')::uuid order by s.started_at desc limit 30) x));

  -- ------------------------------------------- ready-made lessons, admin only
  when 'library_drafts' then
    if not public.is_content_admin() then return '[]'; end if;
    return (select coalesce(jsonb_agg(lessons.lesson_json(z) order by z.title), '[]') from lessons.lessons z where z.owner_id is null and z.status = 'draft');
  when 'library_status' then
    if not public.is_content_admin() then perform lessons.fail('Administrator access is required.'); end if;
    update lessons.lessons z set status = case when p ->> 'status' = 'published' then 'published' else 'draft' end, updated_at = clock_timestamp()
     where z.id = (p ->> 'id')::uuid and z.owner_id is null returning * into l;
    if l.id is null then perform lessons.fail('Lesson not found.'); end if;
    return lessons.lesson_json(l);
  else
    return lessons.lessons_v2(action, p);
  end case;
end $function$
;

CREATE OR REPLACE FUNCTION public.examprep_results(action text, payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  p jsonb := coalesce(payload, '{}');
  uid uuid := auth.uid();
  c labs.classes;
  want text := coalesce(p ->> 'course', 'j836-r050');
  since timestamptz := qbank.period_start(p ->> 'period');
  n int;
begin
  if not qbank.is_member() then perform qbank.fail('Sign in to see ExamPrep results.'); end if;
  case action

  -- ------------------------------------------------------------- pupils
  when 'save' then
    if jsonb_typeof(coalesce(p -> 'answers', '[]')) <> 'array' or jsonb_typeof(coalesce(p -> 'papers', '[]')) <> 'array'
       or jsonb_array_length(coalesce(p -> 'answers', '[]')) > 500 or jsonb_array_length(coalesce(p -> 'papers', '[]')) > 100 then
      perform qbank.fail('Send up to 500 answers at a time.');
    end if;
    perform pg_advisory_xact_lock(hashtextextended('qbank.answers:' || uid, 0));
    if (select count(*) from qbank.answers a where a.user_id = uid) > 50000 then perform qbank.fail('This account has too many saved answers.'); end if;
    insert into qbank.answers (user_id, question_id, made_at, at, score, max_score, auto, support, mode)
    select uid, q.id, x.at, least(x.at, now()), least(x.score, q.marks), q.marks,
           coalesce(x.auto, false) and q.kind not in ('written', 'practical'),
           coalesce(x.support, 'none'), coalesce(x.mode, 'practice')
      from jsonb_to_recordset(coalesce(p -> 'answers', '[]')) x(q text, at timestamptz, score int, auto boolean, support text, mode text)
      join qbank.questions q on q.id = x.q
     where x.at is not null and x.score >= 0
    on conflict do nothing;
    get diagnostics n = row_count;
    insert into qbank.paper_results (user_id, paper_id, made_at, at, mode, score, max_score, pending)
    select uid, q.id, x.at, least(x.at, now()), x.mode, x.score, x.max, coalesce(x.pending, 0)
      from jsonb_to_recordset(coalesce(p -> 'papers', '[]')) x(paper text, at timestamptz, mode text, score int, max int, pending int)
      join qbank.papers q on q.id = x.paper
     where x.at is not null and x.score between 0 and x.max
    on conflict do nothing;
    return jsonb_build_object('saved', n);

  when 'mine' then
    return qbank.learner_json(uid, want, since);

  when 'boards' then
    return (select coalesce(jsonb_agg(qbank.board_json(x, qbank.class_course(x), coalesce(p ->> 'period', 'week'), uid) order by x.name), '[]')
              from labs.class_members m join labs.classes x on x.id = m.class_id
             where m.user_id = uid and x.leaderboard);

  when 'hide_name' then
    update labs.class_members m set hide_name = coalesce((p ->> 'hide')::boolean, false)
     where m.user_id = uid and m.class_id = (p ->> 'class')::uuid;
    return jsonb_build_object('saved', true);

  -- ----------------------------------------------------------- teachers
  when 'class' then
    c := homework.own_class((p ->> 'class')::uuid);
    want := coalesce(p ->> 'course', qbank.class_course(c));
    return jsonb_build_object('id', c.id, 'name', c.name, 'course', want, 'topics', qbank.course_topics(want),
      'pupils', (select coalesce(jsonb_agg(jsonb_build_object('id', r.user_id, 'name', homework.name_of(r.user_id),'quick',(select jsonb_build_object(
 'finished',count(*) filter(where s.status='finished'),
 'open',count(*) filter(where s.status='open'),
 'score',coalesce(sum(s.score) filter(where s.status='finished'),0),
 'max',coalesce(sum(s.max_score) filter(where s.status='finished'),0),
 'last',max(s.updated_at))
 from qbank.quick_sessions s where s.user_id=r.user_id and s.course_id=want and s.updated_at>=since)) || r.body
                   order by homework.name_of(r.user_id)), '[]')
                   from qbank.learner_rows(array(select m.user_id from labs.class_members m where m.class_id = c.id), want, since) r),
      'board', qbank.board_json(c, want, coalesce(p ->> 'period', 'all'), null));

  when 'pupil' then
    c := homework.own_class((p ->> 'class')::uuid);
    if not exists (select 1 from labs.class_members m where m.class_id = c.id and m.user_id = (p ->> 'pupil')::uuid) then
      perform qbank.fail('That pupil is not in this class.');
    end if;
    want := coalesce(p ->> 'course', qbank.class_course(c));
    return jsonb_build_object('id', p ->> 'pupil', 'name', homework.name_of((p ->> 'pupil')::uuid), 'class', c.name,'quickHistory',(select coalesce(jsonb_agg(to_jsonb(z) order by z.updated desc),'[]'::jsonb) from (
 select left(s.body->>'title',120) title, s.status, s.score, s.max_score as max, s.questions, s.updated_at updated,
 case when s.body->>'seconds' ~ '^[0-9]{1,7}([.][0-9]+)?$' then floor((s.body->>'seconds')::numeric) end seconds,
 (select jsonb_agg(jsonb_build_object('prompt',coalesce(left(q.prompt,200),'Question unavailable'),
 'topic',t.title,'spec',q.spec_ref,'score',case when jsonb_typeof(a.item->'score')='number' then a.item->'score' end,
 'max',case when jsonb_typeof(a.item->'max')='number' then a.item->'max' end,
 'help',jsonb_typeof(a.item->'help')='array' and a.item->'help'<>'[]'::jsonb) order by a.n)
 from jsonb_array_elements(s.body->'questions') with ordinality a(item,n)
 left join qbank.questions q on q.id=a.item->>'id' and q.visibility='practice' and q.status='published' and exists(select 1 from qbank.units u where u.id=q.unit_id and u.course_id=want)
 left join qbank.topics t on t.id=q.topic_id) items
 from qbank.quick_sessions s where s.user_id=(p->>'pupil')::uuid and s.course_id=want and s.updated_at>=since
 order by s.updated_at desc,s.id limit 30) z))
      || qbank.learner_json((p ->> 'pupil')::uuid, want, since);

  when 'show_board' then
    c := homework.own_class((p ->> 'class')::uuid);
    update labs.classes set leaderboard = coalesce((p ->> 'show')::boolean, true) where id = c.id;
    return jsonb_build_object('saved', true);

  else perform qbank.fail('Unknown action.');
  end case;
  return null;
end $function$
;

commit;
