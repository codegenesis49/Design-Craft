-- A fourth choice for "Answers and marks": after the whole assessment is
-- submitted. Until then nothing tells a student whether an answer was right.
-- Additive: assessments already set keep the choice they were set with. No
-- table changes and no answer is touched.
begin;

-- True once a student has nothing left to answer in one piece of work: every
-- question is handed in, the time limit has run out (and the few seconds in
-- which a last change may still arrive), or the work has closed.
create or replace function lessons.all_in(sid uuid, uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from lessons.sessions s left join lessons.tries t on t.session_id = s.id and t.user_id = uid
     where s.id = sid and uid is not null and (
       s.work_until <= now()
       or now() > t.started_at + make_interval(mins => (s.delivery ->> 'time_limit')::int) + interval '15 seconds'
       or (exists (select 1 from lessons.items i where i.session_id = sid and i.role = 'main')
           and not exists (select 1 from lessons.items i where i.session_id = sid and i.role = 'main'
             and not exists (select 1 from lessons.answers a where a.item_id = i.id and a.user_id = uid and a.attempt = i.round and (a.status = 'submitted' or a.returned))))));
$$;

-- Stable in place of immutable, because the new choice looks at the student's
-- other answers. Work sent back to be improved stays hidden until it is handed
-- in again, and so does a question left blank while there is still time.
create or replace function lessons.shown(b lessons.session_blocks, i lessons.items, done boolean, is_closed boolean) returns boolean
language sql stable set search_path = '' as $$
  select i.revealed or b.answers_out
      or (b.settings ->> 'answers' = 'on_submit' and coalesce(done, false))
      or (b.settings ->> 'answers' = 'at_end' and is_closed and b.opened_at is not null and i.open is distinct from true)
      or (b.settings ->> 'answers' = 'on_finish' and lessons.all_in(i.session_id, auth.uid())
          and not exists (select 1 from lessons.answers a where a.item_id = i.id and a.user_id = auth.uid() and a.attempt = i.round and a.returned));
$$;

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
  if j ->> 'feedback' in ('teacher', 'on_submit', 'at_end', 'on_finish') then o := o || jsonb_build_object('feedback', j ->> 'feedback'); end if;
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
             i.explained or b.answers_out or coalesce(b.settings ->> 'answers', 'teacher') in ('on_submit', 'at_end', 'on_finish') as reasons) v
     where i.block_id = b.id and not b.held) x;
$$;

revoke all on function lessons.all_in(uuid, uuid), lessons.shown(lessons.session_blocks, lessons.items, boolean, boolean) from public, anon, authenticated;
commit;
