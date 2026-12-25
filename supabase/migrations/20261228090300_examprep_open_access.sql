-- ExamPrep without an account, for now. One switch decides whether visitors
-- may open every published practice question and paper, or only the free sample.
-- It is on after this migration. Turn it off in Content management, or with
--   update qbank.settings set open_access = false;
-- Then visitors have three questions a topic again, and pupils 150 a day.
--
-- Drafts, protected papers and other people's results stay closed either way.

create table if not exists qbank.settings (
  one boolean primary key default true check (one),
  open_access boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);
insert into qbank.settings default values on conflict do nothing;
alter table qbank.settings enable row level security;
revoke all on qbank.settings from public, anon, authenticated;

create or replace function qbank.open_access() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select s.open_access from qbank.settings s), false);
$$;
revoke all on function qbank.open_access() from public, anon, authenticated;

-- What a visitor may open: everything while access is open. Otherwise always
-- the same three in each topic, so coming back does not reveal more.
create or replace function qbank.sample() returns setof text
language sql stable set search_path = '' as $$
  select id from (
    select q.id, row_number() over (partition by q.topic_id
             order by q.scenario_id is not null, q.difficulty, q.position, q.id) n
      from qbank.questions q where q.status = 'published' and q.visibility = 'practice') x
   where n <= 3 or qbank.open_access();
$$;

do $$
declare
  c record; def text;
begin
  for c in select * from (values
    -- The catalogue says whether access is open, which also refreshes copies
    -- that browsers already hold.
    ('qbank.hierarchy_json()', $a$select jsonb_build_object(
    'courses'$a$, $b$select jsonb_build_object(
    'open', qbank.open_access(),
    'courses'$b$),
    -- No daily limit while access is open.
    ('public.examprep_questions(text[],boolean)', $a$if member and not staff then$a$, $b$if member and not staff and not qbank.open_access() then$b$),
    ('public.examprep_quick(text,jsonb)', $a$if not exists (select 1 from auth.users u where u.id = uid and (u.raw_app_meta_data ->> 'itcraft_role'$a$,
     $b$if not qbank.open_access() and not exists (select 1 from auth.users u where u.id = uid and (u.raw_app_meta_data ->> 'itcraft_role'$b$)
  ) x(fn, old, new) loop
    def := pg_get_functiondef(c.fn::regprocedure);
    if strpos(def, c.new) > 0 then continue; end if;
    if (length(def) - length(replace(def, c.old, ''))) / length(c.old) <> 1 then
      raise exception 'Expected one place to change in %', c.fn;
    end if;
    execute replace(def, c.old, c.new);
  end loop;
end $$;

-- Reads the switch, or sets it. Administrators only.
create or replace function public.examprep_access(open boolean default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_content_admin() then perform qbank.fail('Administrator access is required.'); end if;
  if open is not null then
    update qbank.settings s set open_access = open, updated_at = now(), updated_by = auth.uid();
  end if;
  return jsonb_build_object('open', qbank.open_access());
end $$;
revoke all on function public.examprep_access(boolean) from public, anon;
grant execute on function public.examprep_access(boolean) to authenticated;
