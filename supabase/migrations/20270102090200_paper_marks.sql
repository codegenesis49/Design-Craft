-- Marks for work done on paper. A teacher types them in, and they sit beside
-- work done online in reports and in each student's record, always labelled as
-- paper. Run after 20270102090100_paper_builder.sql. Safe to run twice.
--
-- A paper is an ordinary finished session with delivery.on_paper. It can never
-- be opened or answered online, and it holds no answers, only a short reminder
-- of each question and what it is worth.

create or replace function lessons.keep_on_paper() returns trigger language plpgsql set search_path = '' as $$
begin
  -- Nothing may turn paper work into work that can be answered online.
  if old.delivery ? 'on_paper' then
    new.delivery := new.delivery || jsonb_build_object('on_paper', true, 'shared', coalesce((new.delivery ->> 'shared')::boolean, (old.delivery ->> 'shared')::boolean, false));
    new.status := 'ended'; new.work_until := null; new.due_at := null; new.opens_at := null; new.mode := 'set';
  end if;
  return new;
end $$;
drop trigger if exists keep_on_paper on lessons.sessions;
create trigger keep_on_paper before update on lessons.sessions for each row execute function lessons.keep_on_paper();
revoke all on function lessons.keep_on_paper() from public, anon, authenticated;

-- A student sees paper work once the teacher shares the marks.
create or replace function classroom.lesson_allowed(sid uuid, uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select classroom.allowed(s.class_id, uid, s.mode = 'set') and (s.students is null or uid = any (s.students) or s.teacher_id = uid)
                          and (not s.delivery ? 'on_paper' or s.teacher_id = uid or coalesce((s.delivery ->> 'shared')::boolean, false))
                     from lessons.sessions s where s.id = sid), true);
$$;

create or replace function public.paper_marks(action text, payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p jsonb := coalesce(payload, '{}'); uid uuid := lessons.teacher();
  s lessons.sessions; l lessons.lessons; c labs.classes; pp qbank.papers; src record; b lessons.session_blocks; i lessons.items; q qbank.questions;
  t jsonb; tok text; whole boolean; taken timestamptz; pos int := 0; n int; unit text; total int := 0; keep jsonb; old jsonb;
begin
  if action <> 'start' then
    s := lessons.session((p ->> 'id')::uuid);
    if not s.delivery ? 'on_paper' then perform lessons.fail('Those marks were not found.'); end if;
  end if;
  if action in ('start', 'change') and p ? 'date' then
    if p ->> 'date' !~ '^\d{4}-\d\d-\d\d$' or (p ->> 'date')::date > lessons.today() or (p ->> 'date')::date < lessons.today() - 730 then perform lessons.fail('Choose the day the paper was taken, no later than today.'); end if;
    taken := ((p ->> 'date')::date + time '12:00') at time zone 'Europe/London';
  end if;

  case action
  -- One paper for one class: a saved assessment, or a full ExamPrep paper.
  when 'start' then
    c := lessons.own_class((p ->> 'class')::uuid);
    if c.id is null then perform lessons.fail('Choose one of your classes.'); end if;
    if not exists (select 1 from labs.class_members m where m.class_id = c.id) then perform lessons.fail('This class has no students yet.'); end if;
    whole := coalesce(p ->> 'how', 'questions') = 'total'; taken := coalesce(taken, now());
    if p ->> 'paper' is not null then
      select * into pp from qbank.papers x where x.id = p ->> 'paper' and qbank.may_print(x);
      if pp.id is null then perform lessons.fail('That paper is not available.'); end if;
    else
      l := lessons.own((p ->> 'lesson')::uuid);
    end if;
    for n in 1..60 loop
      tok := lpad((floor(random() * 900000) + 100000)::int::text, 6, '0');
      exit when not exists (select 1 from lessons.sessions z where z.code = tok and z.status = 'active');
    end loop;
    insert into lessons.sessions (teacher_id, class_id, lesson_id, lesson_version, kind, title, code, minutes, class_topic, teacher_topic, mode, status, started_at, ended_at, expires_at, assess, delivery, revisit)
    values (uid, c.id, l.id, l.version, 'assessment', left(coalesce(nullif(lessons.text(p ->> 'title', 120), ''), l.title, pp.series || ' ' || pp.number), 120), tok, coalesce(l.minutes, pp.minutes, 50),
            'ls-' || whiteboard.secret(), 'lst-' || whiteboard.secret(), 'set', 'ended', taken, taken, taken, coalesce(l.assess, case when pp.id is not null then 'mock' when l.kind = 'starter' then 'do_now' else 'custom' end),
            jsonb_strip_nulls(jsonb_build_object('on_paper', true, 'shared', false, 'paper', pp.id)), 'off')
    returning * into s;
    for src in
      select x.position::int as place, x.title, x.tasks, x.settings -> 'prints' as prints from lessons.blocks x where x.lesson_id = l.id and jsonb_array_length(x.tasks) > 0
      union all
      select y.position::int, coalesce(nullif(y.title, ''), 'Section ' || y.exam_section, 'Questions'),
             (select jsonb_agg(jsonb_build_object('kind', 'bank', 'question', z.question_id) order by z.position) from qbank.paper_questions z where z.paper_id = pp.id and z.section = y.position), null
        from qbank.paper_sections y where y.paper_id = pp.id
      order by 1
    loop
      b := null;
      for t, n in select x.value, x.ordinality from jsonb_array_elements(src.tasks) with ordinality x loop
        i := null; pos := pos + 1;
        if t ->> 'kind' = 'bank' then
          select * into q from qbank.questions x where x.id = t ->> 'question' and qbank.may_print(x);
          if q.id is null then continue; end if;
          -- The marks are those of the version on the printed paper.
          keep := src.prints -> (n - 1);
          if keep ->> 'q' = q.id and keep ->> 'v' ~ '^\d{1,6}$' and (keep ->> 'v')::int <> q.version then
            old := (select y.snapshot from qbank.revisions y where y.entity = 'question' and y.entity_id = q.id and y.version = (keep ->> 'v')::int and y.snapshot ->> 'status' = 'published' order by y.id desc limit 1);
            if old is not null then select * into q from jsonb_populate_record(null::qbank.questions, old); end if;
          end if;
          i.source_id := q.id; i.family_id := q.family_id; i.unit_id := q.unit_id; i.spec_ref := q.spec_ref; i.marks := q.marks;
          i.body := jsonb_build_object('kind', q.kind, 'prompt', left(q.prompt, 400));
        else
          i := lessons.freeze_task(t);
          if i.id is null then continue; end if;
          i.body := jsonb_build_object('kind', coalesce(i.body ->> 'kind', i.kind), 'prompt', left(coalesce(nullif(i.body ->> 'prompt', ''), i.body ->> 'title', 'Task'), 400));
        end if;
        if coalesce(i.marks, 0) < 1 then continue; end if;
        total := total + i.marks; unit := coalesce(unit, i.unit_id);
        if whole then continue; end if;
        if b.id is null then
          insert into lessons.session_blocks (session_id, position, type, title, minutes, settings, opened_at, done_at)
          values (s.id, src.place, 'exam_question', coalesce(nullif(src.title, ''), 'Questions'), 1, '{"answers":"teacher"}', taken, taken) returning * into b;
        end if;
        insert into lessons.items (session_id, block_id, position, kind, body, extra, marks, source_id, family_id, unit_id, spec_ref)
        values (s.id, b.id, n, 'question', i.body, jsonb_build_object('label', coalesce(nullif(left(regexp_replace(coalesce(p -> 'labels' ->> (pos - 1), ''), '[^0-9A-Za-z() ]', '', 'g'), 14), ''), pos::text)),
                i.marks, i.source_id, i.family_id, i.unit_id, i.spec_ref);
      end loop;
    end loop;
    if total = 0 then perform lessons.fail('This assessment has no marks to enter.'); end if;
    if whole then
      if total > 100 then perform lessons.fail('This paper is out of more than 100 marks. Enter the marks for each question instead.'); end if;
      insert into lessons.session_blocks (session_id, position, type, title, minutes, settings, opened_at, done_at) values (s.id, 1, 'exam_question', 'Whole paper', 1, '{"answers":"teacher"}', taken, taken) returning * into b;
      insert into lessons.items (session_id, block_id, position, kind, body, extra, marks, unit_id) values (s.id, b.id, 1, 'question', '{"kind":"total","prompt":"Whole paper"}', '{"label":"Total"}', total, unit);
    end if;
    insert into lessons.participants (session_id, user_id, display_name)
      select s.id, m.user_id, left(coalesce(homework.name_of(m.user_id), 'Student'), 60) from labs.class_members m where m.class_id = c.id on conflict do nothing;
    return jsonb_build_object('id', s.id);

  -- The grid: every question against every student.
  when 'sheet' then
    return lessons.session_json(s) || jsonb_build_object('shared', coalesce((s.delivery ->> 'shared')::boolean, false),
      'tasks', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'label', x.extra ->> 'label', 'marks', x.marks, 'task', x.body ->> 'prompt', 'section', y.title) order by y.position, x.position), '[]')
                  from lessons.items x join lessons.session_blocks y on y.id = x.block_id where x.session_id = s.id),
      'people', (select coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'name', homework.name_of(z.id)) order by homework.name_of(z.id)), '[]')
                   from (select g.user_id as id from lessons.participants g where g.session_id = s.id and not g.removed
                         union select m.user_id from labs.class_members m where m.class_id = s.class_id) z),
      'marks', (select coalesce(jsonb_object_agg(z.user_id, z.m), '{}') from (select a.user_id, jsonb_object_agg(a.item_id, a.teacher_marks) as m from lessons.answers a where a.session_id = s.id and a.teacher_marks is not null group by 1) z));

  when 'save' then
    if jsonb_typeof(p -> 'marks') is distinct from 'array' or jsonb_array_length(p -> 'marks') not between 1 and 5000 then perform lessons.fail('There are no marks to save.'); end if;
    if exists (select 1 from jsonb_array_elements(p -> 'marks') x where not exists (select 1 from lessons.items y where y.session_id = s.id and y.id::text = x ->> 'item')) then perform lessons.fail('One of those questions is not on this paper.'); end if;
    if exists (select 1 from jsonb_array_elements(p -> 'marks') x where not exists (select 1 from lessons.participants g where g.session_id = s.id and g.user_id::text = x ->> 'user')
                 and not exists (select 1 from labs.class_members m where m.class_id = s.class_id and m.user_id::text = x ->> 'user')) then perform lessons.fail('One of those students is not in this class.'); end if;
    if exists (select 1 from jsonb_array_elements(p -> 'marks') x join lessons.items y on y.id::text = x ->> 'item'
                where coalesce(jsonb_typeof(x -> 'marks'), 'null') <> 'null' and (x ->> 'marks' !~ '^\d{1,3}$' or (x ->> 'marks')::int > y.marks)) then perform lessons.fail('A mark must be a whole number, and no more than the question is worth.'); end if;
    insert into lessons.participants (session_id, user_id, display_name)
      select distinct s.id, m.user_id, left(coalesce(homework.name_of(m.user_id), 'Student'), 60) from jsonb_array_elements(p -> 'marks') x join labs.class_members m on m.class_id = s.class_id and m.user_id::text = x ->> 'user' on conflict do nothing;
    delete from lessons.answers a using jsonb_array_elements(p -> 'marks') x where a.session_id = s.id and a.item_id::text = x ->> 'item' and a.user_id::text = x ->> 'user' and coalesce(jsonb_typeof(x -> 'marks'), 'null') = 'null';
    insert into lessons.answers as a (item_id, user_id, attempt, session_id, status, teacher_marks, created_at, touched_at, submitted_at, marked_at)
      select distinct on (x ->> 'item', x ->> 'user') (x ->> 'item')::uuid, (x ->> 'user')::uuid, 1, s.id, 'submitted', (x ->> 'marks')::int, s.started_at, s.started_at, s.started_at, now()
        from jsonb_array_elements(p -> 'marks') with ordinality o(x, k) where coalesce(jsonb_typeof(x -> 'marks'), 'null') <> 'null' order by x ->> 'item', x ->> 'user', k desc
      on conflict (item_id, user_id, attempt) do update set teacher_marks = excluded.teacher_marks, marked_at = now();
    return jsonb_build_object('ok', true);

  when 'change' then
    update lessons.sessions z set title = coalesce(nullif(lessons.text(p ->> 'title', 120), ''), z.title), started_at = coalesce(taken, z.started_at), ended_at = coalesce(taken, z.ended_at), expires_at = coalesce(taken, z.expires_at),
           delivery = case when p ? 'shared' then z.delivery || jsonb_build_object('shared', coalesce((p ->> 'shared')::boolean, false)) else z.delivery end where z.id = s.id;
    if taken is not null then update lessons.answers a set submitted_at = taken, touched_at = taken where a.session_id = s.id; end if;
    return jsonb_build_object('ok', true);
  -- Marks entered by mistake. The assessment itself is kept.
  when 'remove' then
    delete from lessons.sessions z where z.id = s.id;
    return jsonb_build_object('ok', true);
  else perform lessons.fail('That is not available.');
  end case;
  return null;
end $$;
revoke all on function public.paper_marks(text, jsonb) from public, anon;
grant execute on function public.paper_marks(text, jsonb) to authenticated;

-- The word "paper" beside the marks, wherever they are listed.
do $$
declare x record; src text;
begin
  for x in select * from (values
    ('lessons.live_base(text,jsonb)', '''class'', (select y.name from labs.classes y where y.id = z.class_id), ''status'', z.status,
', '''class'', (select y.name from labs.classes y where y.id = z.class_id), ''on_paper'', z.delivery ? ''on_paper'', ''status'', z.status,
'),
    ('lessons.live_base(text,jsonb)', 'return jsonb_build_object(''id'', s.id, ''title'', s.title, ''at'', s.started_at, ''class'', lessons.session_json(s) ->> ''class'',', 'return jsonb_build_object(''id'', s.id, ''title'', s.title, ''on_paper'', s.delivery ? ''on_paper'', ''at'', s.started_at, ''class'', lessons.session_json(s) ->> ''class'','),
    ('lessons.lessons_v3(text,jsonb)', 'select s.id, s.title, s.started_at as at, s.work_until as due, s.mode,', 'select s.id, s.title, s.started_at as at, s.work_until as due, s.mode, s.delivery ? ''on_paper'' as on_paper,'),
    ('public.lessons(text,jsonb)', 'jsonb_build_object(''id'', i.id, ''activity'', b.title, ''task'',', 'jsonb_build_object(''id'', i.id, ''activity'', b.title, ''label'', case when s.delivery ? ''on_paper'' then i.extra ->> ''label'' end, ''task'','),
    ('classroom.set_results(uuid,uuid,text,timestamptz)', 'as paper, z.delivery ->> ''conditions'' as conditions,', 'as paper, case when z.delivery ? ''on_paper'' then ''paper'' else z.delivery ->> ''conditions'' end as conditions,')
  ) v(fn, old, new) loop
    src := replace(pg_get_functiondef(x.fn::regprocedure), E'\r', '');
    if position(x.new in src) > 0 then continue; end if;
    if position(x.old in src) = 0 then raise exception '% is not the expected version', x.fn; end if;
    execute replace(src, x.old, x.new);
  end loop;
end $$;
