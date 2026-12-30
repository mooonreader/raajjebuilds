#!/bin/bash
# Local only: rebuilds the test database from the migrations.
psql -q postgresql://postgres:postgres@127.0.0.1:54322/postgres -v ON_ERROR_STOP=1 <<SQL
set client_min_messages=error;
select cron.unschedule(jobname) from cron.job;
drop schema public cascade; create schema public; grant usage on schema public to anon, authenticated, service_role; grant all on schema public to postgres;
alter default privileges in schema public grant all on tables to service_role; alter default privileges in schema public grant all on sequences to service_role; alter default privileges in schema public grant all on functions to service_role;
drop schema if exists private cascade;
SQL
for f in supabase/migrations/*.sql; do psql -q postgresql://postgres:postgres@127.0.0.1:54322/postgres -v ON_ERROR_STOP=1 -1 -f $f >/dev/null || exit 1; done
psql -q postgresql://postgres:postgres@127.0.0.1:54322/postgres -c "notify pgrst, 'reload schema'"
