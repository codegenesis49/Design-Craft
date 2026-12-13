#!/usr/bin/env bash
# Runs the migration and RLS checks on a throwaway local PostgreSQL cluster.
# Never point this at the Supabase project.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
bin="${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | tail -1)}"
dir="$(mktemp -d)"
trap '"$bin/pg_ctl" -D "$dir/data" stop -m immediate >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT
"$bin/initdb" -D "$dir/data" -U postgres >/dev/null
"$bin/pg_ctl" -D "$dir/data" -o "-k $dir -c listen_addresses=''" -l "$dir/log" start >/dev/null
run() { psql -h "$dir" -U postgres -d postgres -v ON_ERROR_STOP=1 -q "$@"; }
run -f "$here/local-auth-stub.sql"
for m in "$here"/../migrations/*.sql; do run -f "$m"; done
run -f "$here/rls.test.sql"
