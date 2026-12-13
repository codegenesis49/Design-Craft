# Supabase

## Migrations

`migrations/20261213000000_projects.sql` creates the shared project storage
used by all labs (Phase 3):

- `projects`: one row per learner project, owned by an auth user.
- `project_artifacts`: the saved output of one lab (DesignCraft diagram,
  FormCraft form, SQLCraft database, mappings, test results) as JSONB.

Row Level Security limits every read and write to the row's owner. Guests
(`anon`) have no access; they keep using browser storage.

To apply it, paste the file into the Supabase SQL editor, or run
`supabase db push` with the Supabase CLI. It only creates new objects.

## Local checks

`tests/run-local.sh` starts a throwaway local PostgreSQL, adds a minimal stand-in
for Supabase's `auth` schema, applies the migrations and runs the RLS checks in
`tests/rls.test.sql`. It needs PostgreSQL installed locally and never connects
to Supabase.
