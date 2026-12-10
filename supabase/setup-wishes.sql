-- Set SUPABASE_SECRET_KEY in the app and verify reads before running this
-- against an existing deployment. This script preserves all existing wishes.
begin;

create table if not exists public.wishes (
  id uuid primary key default gen_random_uuid(),
  text text not null,
  country_code text,
  status text not null default 'pending' check (status in ('pending', 'approved')),
  created_at timestamptz not null default now(),
  first_name text,
  city text,
  geo_lat numeric,
  geo_lon numeric
);

alter table public.wishes enable row level security;

-- Keep the Next.js app as the only public entry point.
revoke all privileges on table public.wishes from public, anon, authenticated;
drop policy if exists "read approved wishes" on public.wishes;
drop policy if exists "insert wishes" on public.wishes;
grant select, insert on table public.wishes to service_role;

commit;
