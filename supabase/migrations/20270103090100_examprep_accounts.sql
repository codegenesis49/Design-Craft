-- ExamPrep needs an account again, and students open 150 different questions a day.
--
-- Without an account (a visitor, or a guest with only a nickname) the database
-- hands over one thing: a small fixed set of questions for Cache Dash, the same
-- for everybody. It never counts towards a student's 150, so the game always
-- plays. Curriculum lessons stay open to read; the questions inside them need
-- an account like the rest.
--
-- Assessments, homework, live lessons, live quizzes and protected papers hand
-- out their own copies through other functions, so no limit applies to them.
-- The limit belongs to an account, never to an address: a whole class behind
-- one school connection is 30 separate allowances. Teachers have no limit.
--
-- To undo:  update qbank.settings set open_access = true;

alter table qbank.settings alter column open_access set default false;

-- Cache Dash without an account: four short questions a topic. Sorting and
-- linking questions come first, because one of them fills several gates.
create or replace function qbank.sample() returns setof text
language sql stable set search_path = '' as $$
  select q.id from qbank.questions q
   where qbank.open_access() and q.status = 'published' and q.visibility = 'practice'
  union
  select id from (
    select q.id, row_number() over (partition by q.topic_id
             order by q.kind = 'choice', q.difficulty, q.position, q.id) n
      from qbank.questions q join qbank.units u on u.id = q.unit_id
     where q.status = 'published' and q.visibility = 'practice'
       and u.course_id in ('j836-r050', 'j277')
       and q.kind in ('choice', 'match', 'categorise') and q.style is distinct from 'practical'
       and q.scenario_id is null and coalesce(q.assets, '[]') = '[]'
       and q.content -> 'figure' is null and q.extras -> 'figure' is null) x
   where n <= 4;
$$;

do $$
declare c record; def text;
begin
  for c in select * from (values
    ('public.examprep_questions(text[],boolean)', 'and o.question_id = x);', 'and o.question_id = x)
       and x not in (select qbank.sample());'),
    ('public.examprep_quick(text,jsonb)', 'and o.question_id = w));', 'and o.question_id = w)
                        and w not in (select qbank.sample()));')
  ) x(fn, old, new) loop
    def := pg_get_functiondef(c.fn::regprocedure);
    if strpos(def, c.new) > 0 then continue; end if;
    if (length(def) - length(replace(def, c.old, ''))) / length(c.old) <> 1 then
      raise exception 'Expected one place to change in %', c.fn;
    end if;
    execute replace(def, c.old, c.new);
  end loop;
end $$;

-- Flashcards: an account, or the switch.
create or replace function public.examprep_open() returns boolean
language sql stable security definer set search_path = '' as $$
  select qbank.is_member() or qbank.open_access();
$$;
revoke all on function public.examprep_open() from public;
grant execute on function public.examprep_open() to anon, authenticated;
alter policy published_revision_cards on public.examprep_flashcards
  using (published and (select public.examprep_open()));

update qbank.settings set open_access = false, updated_at = now();
