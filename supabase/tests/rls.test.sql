-- RLS and integrity checks for the projects migration.
-- Run with supabase/tests/run-local.sh (throwaway local PostgreSQL only).
\set ON_ERROR_STOP on
\set A '00000000-0000-0000-0000-00000000000a'
\set B '00000000-0000-0000-0000-00000000000b'

-- User A creates a project and an artifact.
set role authenticated;
set request.jwt.claim.sub = :'A';
insert into public.projects (id, title, template)
  values ('10000000-0000-0000-0000-000000000001', 'Mobile Registration System', 'mobile-registration');
insert into public.project_artifacts (id, project_id, lab, kind, name, data)
  values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
          'formcraft', 'form', 'Registration form', '{"fields": []}');
update public.project_artifacts set data = '{"fields": [1]}' where id = '20000000-0000-0000-0000-000000000001';

do $$ begin
  assert (select revision from public.project_artifacts) = 2, 'revision should bump on update';
  assert (select count(*) from public.projects) = 1, 'A should see own project';
end $$;

-- User B sees nothing and cannot change A's rows.
set request.jwt.claim.sub = :'B';
do $$ declare n int; begin
  assert (select count(*) from public.projects) = 0, 'B must not read A projects';
  assert (select count(*) from public.project_artifacts) = 0, 'B must not read A artifacts';
  update public.projects set title = 'hacked'; get diagnostics n = row_count;
  assert n = 0, 'B must not update A projects';
  delete from public.project_artifacts; get diagnostics n = row_count;
  assert n = 0, 'B must not delete A artifacts';
end $$;

-- B cannot attach an artifact to A's project, nor insert rows owned by A.
do $$ begin
  begin
    insert into public.project_artifacts (project_id, lab, kind, name, data)
      values ('10000000-0000-0000-0000-000000000001', 'sqlcraft', 'database', 'x', '{}');
    raise exception 'B attached an artifact to A project';
  exception when foreign_key_violation or insufficient_privilege then null;
  end;
  begin
    insert into public.projects (owner_id, title)
      values ('00000000-0000-0000-0000-00000000000a', 'spoof');
    raise exception 'B inserted a project owned by A';
  exception when insufficient_privilege then null;
  end;
end $$;

-- A cannot move a row to another owner (trigger keeps the owner).
set request.jwt.claim.sub = :'A';
update public.projects set owner_id = '00000000-0000-0000-0000-00000000000b';
do $$ begin
  assert (select owner_id from public.projects) = '00000000-0000-0000-0000-00000000000a', 'owner must not change';
end $$;

-- Guests (anon) get nothing.
reset role;
set role anon;
do $$ begin
  begin
    perform 1 from public.projects;
    raise exception 'anon could read projects';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Deleting a project removes its artifacts.
reset role;
set role authenticated;
set request.jwt.claim.sub = :'A';
delete from public.projects;
do $$ begin
  assert (select count(*) from public.project_artifacts) = 0, 'artifacts should cascade';
end $$;

reset role;
\echo 'All RLS checks passed.'
