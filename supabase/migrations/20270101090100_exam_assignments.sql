-- ExamPrep papers and Quick Marks questions as assigned work, and results that
-- keep assigned work apart from a student's own practice.
--
-- Uses the assessment engine and the question bank as they are. No question is
-- copied into this file and nothing already set is changed. Run after
-- 20270101090000_class_registration.sql. Safe to run twice.

-- ------------------------------------------------ how work is to be taken
-- conditions  exam: no hints, word banks or help, and no changing an answer.
--             guided: word banks and sentence starters are given.
-- hints       true: also the hints of the question bank. false: none at all.
--             Not set: only what the teacher wrote, as before.
-- paper       the ExamPrep paper the questions came from.
create or replace function lessons.clean_delivery(d jsonb) returns jsonb
language plpgsql stable set search_path = '' as $$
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
  if j ->> 'hints' in ('true', 'false') then o := o || jsonb_build_object('hints', (j ->> 'hints')::boolean); end if;
  if j ->> 'conditions' in ('exam', 'guided') then o := o || jsonb_build_object('conditions', j ->> 'conditions'); end if;
  if j ->> 'conditions' = 'exam' then
    o := o || '{"hints":false,"resubmit":false}';
    if j ->> 'feedback' = 'on_submit' then o := o || '{"feedback":"teacher"}'; end if;
  end if;
  if exists (select 1 from qbank.papers x where x.id = j ->> 'paper') then o := o || jsonb_build_object('paper', j ->> 'paper'); end if;
  return o;
end $$;

-- What a student sees of each task. The hints are decided here, on the server.
create or replace function lessons.pupil_items(s lessons.sessions, b lessons.session_blocks, uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x.j order by x.o, x.position), '[]') from (
    select i.position,
      case when b.settings ->> 'order' = 'shuffle' and i.role = 'main' then md5(uid::text || i.id::text) else '' end as o,
      jsonb_build_object('id', i.id, 'kind', i.kind, 'marks', i.marks, 'role', i.role, 'parent', i.parent_id, 'round', i.round,
        'extra', case when s.delivery ->> 'hints' = 'false' then i.extra - 'help' - 'example' else i.extra end
          || case when s.delivery ->> 'hints' = 'true' and jsonb_typeof(i.body -> 'hints') = 'array' and jsonb_array_length(i.body -> 'hints') > 0
                  then jsonb_build_object('hints', i.body -> 'hints') else '{}' end,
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
$$;

-- ----------------------------------------------------- papers to assign
-- Published practice papers only. Drafts and protected papers are not listed,
-- and questions that cannot be answered here are counted, not hidden.
create or replace function public.exam_papers() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform lessons.teacher();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'course', p.course_id, 'series', p.series, 'number', p.number, 'title', p.title, 'minutes', p.minutes, 'total', p.total_marks,
      'marks', q.marks, 'questions', q.list, 'left_out', q.out) order by p.course_id, p.position, p.id), '[]')
    from qbank.papers p
    cross join lateral (select coalesce(jsonb_agg(x.id order by z.section, z.position) filter (where lessons.usable(x)), '[]') as list,
                               coalesce(sum(x.marks) filter (where lessons.usable(x)), 0) as marks,
                               count(*) filter (where lessons.usable(x) is not true) as out
                          from qbank.paper_questions z join qbank.questions x on x.id = z.question_id where z.paper_id = p.id) q
   where p.status = 'published' and p.visibility = 'practice' and jsonb_array_length(q.list) > 0);
end $$;
revoke all on function public.exam_papers() from public, anon;
grant execute on function public.exam_papers() to authenticated;

-- ---------------------------------------------------------------- results
create or replace function qbank.period_start(period text) returns timestamptz
language sql stable set search_path = '' as $$
  select case period
    when 'today' then date_trunc('day', now() at time zone 'Europe/London') at time zone 'Europe/London'
    when 'week' then date_trunc('week', now() at time zone 'Europe/London') at time zone 'Europe/London'
    when 'month' then date_trunc('month', now() at time zone 'Europe/London') at time zone 'Europe/London'
    else '-infinity'::timestamptz end;
$$;

-- A student's own practice in one period, in numbers. An answer is correct when
-- it won every mark. Hints and help are counted on Quick Marks questions.
create or replace function qbank.practice_json(who uuid, course text, since timestamptz) returns jsonb
language sql stable security definer set search_path = '' as $$
  select (select jsonb_build_object('answers', count(*), 'correct', count(*) filter (where a.score >= a.max_score), 'supported', count(*) filter (where a.support not in ('none', '')))
            from qbank.answers a join qbank.questions q on q.id = a.question_id join qbank.units u on u.id = q.unit_id
           where a.user_id = who and u.course_id = course and a.at >= since)
      || (select jsonb_build_object('finished', count(*) filter (where s.status = 'finished'), 'open', count(*) filter (where s.status = 'open'),
               'seconds', coalesce(sum(case when s.body ->> 'seconds' ~ '^[0-9]{1,7}([.][0-9]+)?$' then floor((s.body ->> 'seconds')::numeric) end), 0),
               'helped', coalesce(sum((select count(*) from jsonb_array_elements(s.body -> 'questions') x where jsonb_typeof(x -> 'help') = 'array' and x -> 'help' <> '[]')), 0))
            from qbank.quick_sessions s where s.user_id = who and s.course_id = course and s.updated_at >= since);
$$;

-- Work this class's teacher set, with every question. Marks are the teacher's
-- where there are any, otherwise the site's.
create or replace function classroom.set_results(cid uuid, who uuid, course text, since timestamptz) returns jsonb
language sql stable security definer set search_path = '' as $$
  with rows as (
    select z.id, 'assessment' as source, z.title, z.assess as kind, z.delivery ->> 'paper' is not null as paper, z.delivery ->> 'conditions' as conditions, coalesce(z.due_at, z.work_until) as due, z.started_at as set_at,
        coalesce(t.n, 1) as attempt, t.n is not null or w.at is not null as begun, w.at, w.items, w.tasks, w.sent, w.score, w.marks, w.waiting, w.hints, w.sent > 0 and w.sent = w.tasks as done
      from lessons.sessions z join lessons.participants m on m.session_id = z.id and m.user_id = who
      left join lessons.tries t on t.session_id = z.id and t.user_id = who
      cross join lateral (
        select max(a.touched_at) as at, count(*) as tasks, count(*) filter (where a.status = 'submitted') as sent,
            coalesce(sum(g.got), 0) as score, coalesce(sum(i.marks) filter (where g.got is not null), 0) as marks,
            count(*) filter (where a.status = 'submitted' and g.got is null and i.marks > 0) as waiting, count(*) filter (where g.hints > 0) as hints,
            jsonb_agg(jsonb_build_object('prompt', left(coalesce(nullif(i.body ->> 'prompt', ''), i.body ->> 'title', ''), 200), 'topic', r.title, 'spec', i.spec_ref, 'max', i.marks, 'score', g.got,
              'status', coalesce(a.status, 'new'), 'hints', g.hints) order by b.position, i.position) as items,
            bool_or(u.course_id = course) as ours
          from lessons.items i join lessons.session_blocks b on b.id = i.block_id
          left join lessons.answers a on a.item_id = i.id and a.user_id = who and a.attempt = i.round
          left join qbank.units u on u.id = i.unit_id left join qbank.spec_refs r on r.unit_id = i.unit_id and r.code = i.spec_ref
          cross join lateral (select case when a.status = 'submitted' then coalesce(a.teacher_marks, a.auto_marks) end as got,
              case when jsonb_typeof(a.response -> 'hints') = 'number' then (a.response ->> 'hints')::int else 0 end as hints) g
         where i.session_id = z.id and i.role = 'main') w
     where z.class_id = cid and z.mode = 'set' and w.ours
    union all
    select s.id, 'homework', s.title, s.kind, false, null, s.expires_at, s.created_at, 1, a.id is not null, coalesce(a.submitted_at, w.at), w.items, w.tasks, w.sent, w.score, w.marks, w.waiting, 0, a.submitted_at is not null
      from homework.sets s join classroom.memberships m on m.class_id = s.class_id and m.user_id = who and m.status in ('approved', 'suspended')
      left join homework.attempts a on a.set_id = s.id and a.user_id = who
      cross join lateral (
        select max(r.saved_at) as at, count(*) as tasks, count(r.attempt_id) as sent, coalesce(sum(g.got), 0) as score, coalesce(sum(i.marks) filter (where g.got is not null), 0) as marks,
            count(*) filter (where a.submitted_at is not null and r.attempt_id is not null and g.got is null and i.marks > 0) as waiting,
            jsonb_agg(jsonb_build_object('prompt', left(coalesce(nullif(i.body ->> 'prompt', ''), i.body ->> 'title', ''), 200), 'topic', y.title, 'spec', i.body ->> 'spec', 'max', i.marks, 'score', g.got,
              'status', case when r.attempt_id is null then 'new' when a.submitted_at is null then 'draft' else 'submitted' end, 'hints', 0) order by i.position) as items,
            bool_or(u.course_id = course) as ours
          from homework.items i left join homework.responses r on r.attempt_id = a.id and r.position = i.position
          left join qbank.units u on u.id = i.body ->> 'unit' left join qbank.spec_refs y on y.unit_id = i.body ->> 'unit' and y.code = i.body ->> 'spec'
          cross join lateral (select case when a.submitted_at is not null then coalesce(r.teacher_marks, r.auto_marks) end as got) g
         where i.set_id = s.id) w
     where s.class_id = cid and w.ours)
  select coalesce(jsonb_agg(to_jsonb(x) - 'set_at' order by coalesce(x.at, x.set_at) desc), '[]')
    from (select * from rows r where coalesce(r.at, r.set_at) >= since order by coalesce(r.at, r.set_at) desc limit 60) x;
$$;
-- Other courses with work in this period, so that a class with the "wrong"
-- course selected never looks as if it has done nothing.
create or replace function classroom.other_courses(cid uuid, who uuid[], course text, since timestamptz) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(distinct x.c), '[]') from (
    select s.course_id as c from qbank.quick_sessions s where s.user_id = any (who) and s.updated_at >= since
    union select u.course_id from qbank.answers a join qbank.questions q on q.id = a.question_id join qbank.units u on u.id = q.unit_id where a.user_id = any (who) and a.at >= since
    union select u.course_id from lessons.sessions z join lessons.participants m on m.session_id = z.id and m.user_id = any (who)
            join lessons.items i on i.session_id = z.id join qbank.units u on u.id = i.unit_id where z.class_id = cid and z.mode = 'set' and z.started_at >= since) x
   where x.c is not null and x.c <> course;
$$;
revoke all on function classroom.other_courses(uuid, uuid[], text, timestamptz) from public, anon, authenticated;
revoke all on function classroom.set_results(uuid, uuid, text, timestamptz), qbank.practice_json(uuid, text, timestamptz) from public, anon, authenticated;

-- ------------------------------------------- functions changed in place
do $do$
declare
  change record;
  def text;
begin
  for change in select * from (values
    ('lessons.my_try(lessons.sessions,uuid)',
     $a$'shuffle_answers', s.delivery ? 'shuffle_answers',$a$,
     $b$'conditions', s.delivery ->> 'conditions', 'shuffle_answers', s.delivery ? 'shuffle_answers',$b$),
    ('public.lessons(text,jsonb)',
     $a$update lessons.sessions z set title = coalesce(nullif(lessons.text(p ->> 'title', 120), ''), z.title), due_at$a$,
     $b$if t ->> 'conditions' is distinct from s.delivery ->> 'conditions' then
      update lessons.session_blocks z set settings = z.settings || jsonb_build_object('support', case t ->> 'conditions' when 'guided' then 'full' else 'none' end) where z.session_id = s.id;
    end if;
    update lessons.sessions z set title = coalesce(nullif(lessons.text(p ->> 'title', 120), ''), z.title), due_at$b$),
    -- A student who left the class still has the work they did in it.
    ('lessons.lessons_v3(text,jsonb)',
     $a$if not exists (select 1 from labs.class_members k where k.class_id = (p ->> 'class_id')::uuid and k.user_id = (p ->> 'id')::uuid) then$a$,
     $b$if not exists (select 1 from classroom.memberships k where k.class_id = (p ->> 'class_id')::uuid and k.user_id = (p ->> 'id')::uuid and k.status in ('approved', 'suspended', 'removed', 'blocked')) then$b$),
    ('public.examprep_results(text,jsonb)',
     $a$from qbank.quick_sessions s where s.user_id=r.user_id and s.course_id=want and s.updated_at>=since)) || r.body$a$,
     $b$from qbank.quick_sessions s where s.user_id=r.user_id and s.course_id=want and s.updated_at>=since),
 'practice', qbank.practice_json(r.user_id, want, since),
 'set', (select jsonb_build_object('set', count(*), 'done', count(*) filter (where (x ->> 'done')::boolean), 'score', coalesce(sum((x ->> 'score')::int), 0), 'marks', coalesce(sum((x ->> 'marks')::int), 0))
           from jsonb_array_elements(classroom.set_results(c.id, r.user_id, want, since)) x)) || r.body$b$),
    ('public.examprep_results(text,jsonb)',
     $a$where m.class_id = c.id and m.user_id = (p ->> 'pupil')::uuid) then
      perform qbank.fail('That pupil is not in this class.');$a$,
     $b$where m.class_id = c.id and m.user_id = (p ->> 'pupil')::uuid)
       and not exists (select 1 from classroom.memberships m where m.class_id = c.id and m.user_id = (p ->> 'pupil')::uuid and m.status = 'suspended') then
      perform qbank.fail('That pupil is not in this class.');$b$),
    ('public.examprep_results(text,jsonb)',
     $a$      || qbank.learner_json((p ->> 'pupil')::uuid, want, since);$a$,
     $b$      || qbank.learner_json((p ->> 'pupil')::uuid, want, since)
      || jsonb_build_object('practice', qbank.practice_json((p ->> 'pupil')::uuid, want, since), 'set', classroom.set_results(c.id, (p ->> 'pupil')::uuid, want, since),
           'other', classroom.other_courses(c.id, array[(p ->> 'pupil')::uuid], want, since),
           'papers', (select coalesce(jsonb_agg(to_jsonb(x) order by x.at desc), '[]') from (
              select q.title, q.series, q.number, r.mode, r.score, r.max_score as max, r.pending, r.at from qbank.paper_results r join qbank.papers q on q.id = r.paper_id
               where r.user_id = (p ->> 'pupil')::uuid and q.course_id = want and r.at >= since order by r.at desc limit 30) x));$b$)
    ,('public.examprep_results(text,jsonb)',
     $a$'topics', qbank.course_topics(want),$a$,
     $b$'topics', qbank.course_topics(want), 'other', classroom.other_courses(c.id, array(select m.user_id from labs.class_members m where m.class_id = c.id), want, since),$b$)
    ,('public.examprep_results(text,jsonb)',
     $a$'help',jsonb_typeof(a.item->'help')='array'$a$,
     $b$'kinds', case when jsonb_typeof(a.item->'help')='array' then a.item->'help' else '[]' end, 'help',jsonb_typeof(a.item->'help')='array'$b$)
  ) as t(fn, old, new) loop
    def := pg_get_functiondef(change.fn::regprocedure);
    if position(change.new in def) > 0 then continue; end if;
    if (length(def) - length(replace(def, change.old, ''))) / length(change.old) <> 1 then
      raise exception 'Exam assignments: % is not the version this change was written for. Nothing was changed.', change.fn;
    end if;
    execute replace(def, change.old, change.new);
  end loop;
end $do$;
