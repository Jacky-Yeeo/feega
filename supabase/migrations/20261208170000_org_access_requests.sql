begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create table if not exists public.org_access_requests (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs (id) on delete cascade,
  requested_by uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('github')),
  repo text not null check (repo ~ '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$' and char_length(repo) <= 140),
  origin text not null check (origin ~ '^https?://[^/]+$' and char_length(origin) <= 255),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index if not exists org_access_requests_org_open on public.org_access_requests (org_id) where resolved_at is null;

alter table public.org_access_requests enable row level security;

revoke all on public.org_access_requests from anon;

grant select, insert, update on public.org_access_requests to authenticated;

drop policy if exists org_access_requests_admin_read on public.org_access_requests;
create policy org_access_requests_admin_read on public.org_access_requests
  for select to authenticated
  using (org_id in (select public.auth_admin_org_ids()) or requested_by = (select auth.uid()));

drop policy if exists org_access_requests_editor_insert on public.org_access_requests;
create policy org_access_requests_editor_insert on public.org_access_requests
  for insert to authenticated
  with check (requested_by = (select auth.uid()) and org_id in (select public.auth_editor_org_ids()));

drop policy if exists org_access_requests_admin_resolve on public.org_access_requests;
create policy org_access_requests_admin_resolve on public.org_access_requests
  for update to authenticated
  using (org_id in (select public.auth_admin_org_ids()))
  with check (org_id in (select public.auth_admin_org_ids()));

commit;
