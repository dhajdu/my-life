-- My Life: things the schema expects before it runs. Safe to run more than once.
-- Run first (README, Step 3). Supabase already provides the auth and storage
-- schemas and the anon, authenticated and service_role roles the schema uses.

create extension if not exists pgcrypto;

do $$
begin
  if not exists (select 1 from pg_namespace where nspname = 'auth') then
    raise exception 'No auth schema: run these files on a Supabase project, not a plain Postgres database';
  end if;
end $$;
