-- Phase 3: shared cloud persistence for ITCraft Lab projects.
-- One project holds many artifacts from different labs. Each row belongs to
-- exactly one auth user, and RLS limits every operation to that user.
-- Student SQL never runs here: SQLCraft databases are stored as opaque
-- base64 SQLite bytes inside the artifact JSON and executed in the browser.

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  template text check (template is null or char_length(template) <= 64),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id)
);

create table public.project_artifacts (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null,
  owner_id uuid not null default auth.uid(),
  lab text not null check (lab in ('designcraft', 'formcraft', 'sqlcraft')),
  kind text not null check (char_length(kind) between 1 and 64),
  name text not null check (char_length(name) between 1 and 160),
  schema_version integer not null default 1 check (schema_version > 0),
  data jsonb not null,
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- An artifact can only belong to a project with the same owner.
  foreign key (project_id, owner_id) references public.projects (id, owner_id) on delete cascade,
  check (pg_column_size(data) < 2000000)
);

create index projects_owner_updated_idx on public.projects (owner_id, updated_at desc);
create index project_artifacts_project_idx on public.project_artifacts (project_id);
create index project_artifacts_owner_idx on public.project_artifacts (owner_id);

-- Keep timestamps server-side and bump the artifact revision on every update,
-- so the client can reject stale writes from another tab or device.
create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  new.created_at := old.created_at;
  new.owner_id := old.owner_id;
  if tg_table_name = 'project_artifacts' then
    new.revision := old.revision + 1;
  end if;
  return new;
end;
$$;

create trigger projects_touch before update on public.projects
  for each row execute function public.touch_updated_at();
create trigger project_artifacts_touch before update on public.project_artifacts
  for each row execute function public.touch_updated_at();

-- Editing an artifact counts as editing its project (for "recently updated").
create function public.touch_parent_project() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.projects set updated_at = now()
    where id = coalesce(new.project_id, old.project_id);
  return null;
end;
$$;

create trigger project_artifacts_touch_parent
  after insert or update or delete on public.project_artifacts
  for each row execute function public.touch_parent_project();

alter table public.projects enable row level security;
alter table public.project_artifacts enable row level security;

revoke all on public.projects, public.project_artifacts from anon;
grant select, insert, update, delete on public.projects, public.project_artifacts to authenticated;

create policy "Owners read their projects" on public.projects
  for select to authenticated using (owner_id = (select auth.uid()));
create policy "Owners create their projects" on public.projects
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "Owners update their projects" on public.projects
  for update to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy "Owners delete their projects" on public.projects
  for delete to authenticated using (owner_id = (select auth.uid()));

create policy "Owners read their artifacts" on public.project_artifacts
  for select to authenticated using (owner_id = (select auth.uid()));
create policy "Owners create their artifacts" on public.project_artifacts
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "Owners update their artifacts" on public.project_artifacts
  for update to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy "Owners delete their artifacts" on public.project_artifacts
  for delete to authenticated using (owner_id = (select auth.uid()));
