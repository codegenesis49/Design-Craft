do $$ begin if md5(pg_get_functiondef('public.examprep_results(text,jsonb)'::regprocedure)) <> 'b52f29969da3fd1bbfc4f702a4afa9df' then raise exception 'Results function changed'; end if; end $$;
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