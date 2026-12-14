-- Optional, administrator-run only AFTER classroom approval. Do not auto-migrate.
begin;
create schema if not exists lab_private;
revoke all on schema lab_private from public, anon, authenticated;
create table lab_private.classes(
 id uuid primary key default gen_random_uuid(),owner uuid not null references auth.users on delete cascade,
 name text not null check(length(trim(name)) between 1 and 80),subject text not null check(length(trim(subject)) between 1 and 80),
 year text,description text,code text unique not null default upper(left(replace(gen_random_uuid()::text,'-',''),10)),archived boolean default false);
create table lab_private.learners(
 id uuid primary key default gen_random_uuid(),class_id uuid not null references lab_private.classes on delete cascade,
 nickname text not null check(length(trim(nickname)) between 1 and 32),joined timestamptz default now(),
 secret bytea unique not null, ticket bytea unique, expires timestamptz, unique(class_id,nickname));
create table lab_private.assignments(
 id uuid primary key default gen_random_uuid(),class_id uuid not null references lab_private.classes on delete cascade,
 title text not null check(length(trim(title)) between 1 and 120),instructions text,kind text not null check(kind in ('Classwork','Homework')),
 activity text not null check(activity in ('sql','j277','form','novafest','canteen')),
 tasks jsonb not null check(jsonb_typeof(tasks)='array' and jsonb_array_length(tasks) between 1 and 30),due date,published timestamptz);
create table lab_private.progress(
 person uuid references lab_private.learners on delete cascade,assignment uuid references lab_private.assignments on delete cascade,
 task text,review smallint check(review between 0 and 2),attempts integer default 1,updated timestamptz default now(),evidence jsonb not null,primary key(person,assignment,task));
alter table lab_private.classes enable row level security;
alter table lab_private.learners enable row level security;
alter table lab_private.assignments enable row level security;
alter table lab_private.progress enable row level security;
revoke all on all tables in schema lab_private from public,anon,authenticated;

create or replace function public.itcraft_classroom(action text,payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
#variable_conflict use_variable
declare
 uid uuid:=auth.uid(); cid uuid:=(payload->>'class_id')::uuid;
 item uuid:=(payload->>'id')::uuid; person uuid; nick text;
 token text:=gen_random_uuid()::text; recovery text:=gen_random_uuid()::text;
 result jsonb; ev jsonb:=payload->'evidence';
begin
 if length(payload::text)>32000 then raise exception 'Request too large.'; end if;
 if action in ('join','resume') then
   if action='join' then
     select c.id into cid from lab_private.classes c where c.code=upper(trim(payload->>'code')) and not c.archived;
     if cid is null then raise exception 'Invalid or inactive class code.'; end if;
     begin
       insert into lab_private.learners(class_id,nickname,secret) values(cid,trim(payload->>'nickname'),sha256(convert_to(recovery,'UTF8'))) returning id,nickname into person,nick;
     exception when unique_violation then raise exception 'Choose a different nickname or resume your session.'; end;
   else
     select l.id,l.class_id,l.nickname into person,cid,nick from lab_private.learners l join lab_private.classes c on c.id=l.class_id
     where l.secret=sha256(convert_to(trim(payload->>'recovery'),'UTF8')) and not c.archived;
     if person is null then raise exception 'Invalid recovery code or inactive class.';end if;
     recovery:=null;
   end if;
   update lab_private.learners set ticket=sha256(convert_to(token,'UTF8')),expires=now()+interval '8 hours' where id=person;
   return jsonb_build_object('ticket',token,'person',person,'nickname',nick,'recovery',recovery,'className',(select name from lab_private.classes where id=cid));
 end if;
 if action in ('work','record','end') then
  select l.id,l.class_id into person,cid from lab_private.learners l join lab_private.classes c on c.id=l.class_id
    where not c.archived and l.ticket=sha256(convert_to(payload->>'ticket','UTF8')) and l.expires>now();
  if person is null then raise exception 'Session expired. Resume using your private recovery code.';end if;
  if action='end' then update lab_private.learners set ticket=null where id=person;return null;end if;
  if action='record' then
    if not exists(select 1 from lab_private.assignments where id=item and class_id=cid and published<=now() and activity=payload->>'activity' and tasks ? (payload->>'task')) then raise exception 'This task is not assigned.';end if;
    if jsonb_typeof(ev->'complete') is distinct from 'boolean' or length(ev::text)>20000 then raise exception 'Invalid submission.';end if;
    -- Accept only bounded, formative evidence. Teacher review is a separate column.
    if payload->>'activity' in ('sql','j277') then
      if jsonb_typeof(ev->'points') is distinct from 'number' or (ev->>'points')::integer not between 0 and
         (case when payload->>'activity'='sql' then 1 else (array[2,2,2,3,3,4,4,2])[(payload->>'task')::integer] end)
         then raise exception 'Invalid points.';end if;
      ev:=jsonb_build_object('answer',left(ev->>'answer',17000),'points',(ev->>'points')::integer,'feedback',left(ev->>'feedback',500),'hints',coalesce((ev->>'hints')::integer,0),'complete',ev->'complete');
    else
      ev:=jsonb_build_object('feedback',left(ev->>'feedback',500),'complete',ev->'complete');
    end if;
    insert into lab_private.progress as p(person,assignment,task,evidence) values(person,item,payload->>'task',ev)
      on conflict on constraint progress_pkey do update set attempts=p.attempts+1,updated=now(),review=case when p.evidence->>'complete'='true' then p.review else null end,evidence=case when p.evidence->>'complete'='true' then p.evidence else excluded.evidence end;
    return null;
  end if;
  return jsonb_build_object('assignments',(select coalesce(jsonb_agg(a),'[]') from lab_private.assignments a where a.class_id=cid and a.published<=now()),
   'progress',(select coalesce(jsonb_agg(p),'[]') from lab_private.progress p where p.person=person));
 end if;
 -- Recheck the administrator-managed role on every privileged call, even for an old JWT.
 if not exists(select 1 from auth.users where id=uid and email_confirmed_at is not null and raw_app_meta_data->>'itcraft_role'='teacher') then raise exception 'Teacher approval required.';end if;
 if action='snapshot' then
 return jsonb_build_object(
 'classes',(select coalesce(jsonb_agg(c),'[]') from lab_private.classes c where c.owner=uid),
 'learners',(select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'class_id',l.class_id,'nickname',l.nickname,'joined',l.joined)),'[]') from lab_private.learners l join lab_private.classes c on c.id=l.class_id where c.owner=uid),
 'assignments',(select coalesce(jsonb_agg(a),'[]') from lab_private.assignments a join lab_private.classes c on c.id=a.class_id where c.owner=uid),
 'progress',(select coalesce(jsonb_agg(p),'[]') from lab_private.progress p join lab_private.assignments a on a.id=p.assignment join lab_private.classes c on c.id=a.class_id where c.owner=uid));
 end if;
 if action='create' then
 insert into lab_private.classes(owner,name,subject,year,description) values(uid,payload->>'name',payload->>'subject',payload->>'year',payload->>'description') returning id into cid;
 return to_jsonb(cid);
 end if;
 if not exists(select 1 from lab_private.classes c where c.id=cid and c.owner=uid and not c.archived) then raise exception 'Class unavailable.'; end if;
 case action
 when 'review' then
  update lab_private.progress as p set review=(payload->>'marks')::smallint
   where p.assignment=item and p.person=(payload->>'person')::uuid and p.task='8'
    and exists(select 1 from lab_private.assignments a where a.id=p.assignment and a.class_id=cid and a.activity='j277');
  if not found then raise exception 'Submission unavailable.'; end if;
 when 'rotate' then update lab_private.classes set code=upper(left(replace(gen_random_uuid()::text,'-',''),10)) where id=cid;
 when 'archive' then update lab_private.classes set archived=true where id=cid;
 when 'edit' then update lab_private.classes set name=payload->>'name',subject=payload->>'subject',year=payload->>'year',description=payload->>'description' where id=cid;
 when 'remove' then delete from lab_private.learners where id=item and class_id=cid;
 when 'reset' then update lab_private.learners set secret=sha256(convert_to(recovery,'UTF8')),ticket=null where id=item and class_id=cid;
  if found then return to_jsonb(recovery);end if;
 when 'assign' then
  insert into lab_private.assignments as a(id,class_id,title,instructions,kind,activity,tasks,due,published)
  values(coalesce(item,gen_random_uuid()),cid,payload->>'title',payload->>'instructions',payload->>'kind',payload->>'activity',payload->'tasks',nullif(payload->>'due','')::date,case when payload->>'publish'='true' then now() end)
  on conflict(id) do update set title=excluded.title,instructions=excluded.instructions,kind=excluded.kind,activity=excluded.activity,tasks=excluded.tasks,due=excluded.due,published=excluded.published
  where a.class_id=cid and a.published is null;
  if not found then raise exception 'Draft unavailable.';end if;
 else raise exception 'Unknown operation.';
 end case;
 return null;
end $$;
revoke all on function public.itcraft_classroom(text,jsonb) from public;
-- Separate administrator approval required. See docs/classroom.md for activation.
revoke all on function public.itcraft_classroom(text,jsonb) from anon,authenticated;
commit;
