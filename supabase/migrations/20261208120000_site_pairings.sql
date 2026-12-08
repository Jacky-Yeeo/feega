begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table public.orgs_members drop constraint if exists orgs_members_role_check;
alter table public.orgs_members add constraint orgs_members_role_check check (role in ('owner', 'admin', 'member', 'viewer', 'client'));

alter table public.orgs_invites drop constraint if exists orgs_invites_role_check;
alter table public.orgs_invites add constraint orgs_invites_role_check check (role in ('owner', 'admin', 'member', 'viewer', 'client'));

create or replace function public.auth_client_org_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select org_id from public.orgs_members where user_id = auth.uid() and role = 'client'
$$;

revoke execute on function public.auth_client_org_ids() from public, anon;
grant execute on function public.auth_client_org_ids() to authenticated;

do $$
declare
  t text;
begin
  for t in
    select c.table_name
    from information_schema.columns c
    join information_schema.tables x on x.table_schema = c.table_schema and x.table_name = c.table_name and x.table_type = 'BASE TABLE'
    where c.table_schema = 'public'
      and c.column_name = 'org_id'
      and c.table_name not in ('orgs_members', 'orgs_invites', 'org_sites', 'org_github_connections')
  loop
    execute format('drop policy if exists no_client_access on public.%I', t);
    execute format('create policy no_client_access on public.%I as restrictive for all to authenticated using (org_id not in (select public.auth_client_org_ids())) with check (org_id not in (select public.auth_client_org_ids()))', t);
  end loop;
end $$;

drop policy if exists client_sees_self on public.orgs_members;
create policy client_sees_self on public.orgs_members
  as restrictive for select to authenticated
  using (user_id = (select auth.uid()) or org_id not in (select public.auth_client_org_ids()));

create table if not exists public.org_sites (
  org_id uuid not null references public.orgs (id) on delete cascade,
  origin text not null check (origin ~ '^https?://[^/]+$' and char_length(origin) <= 255),
  repo text not null check (repo ~ '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$' and char_length(repo) <= 140),
  branch text not null check (char_length(branch) between 1 and 200),
  publish_policy text not null default 'direct' check (publish_policy in ('direct')),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (org_id, origin)
);

alter table public.org_sites enable row level security;

revoke all on public.org_sites from anon;

grant select, insert, update, delete on public.org_sites to authenticated;

drop policy if exists org_sites_read on public.org_sites;
create policy org_sites_read on public.org_sites
  for select to authenticated
  using (org_id in (select org_id from public.orgs_members where user_id = (select auth.uid())));

drop policy if exists org_sites_write on public.org_sites;
create policy org_sites_write on public.org_sites
  for all to authenticated
  using (org_id in (select public.auth_admin_org_ids()))
  with check (org_id in (select public.auth_admin_org_ids()));

create table if not exists public.org_github_connections (
  org_id uuid primary key references public.orgs (id) on delete cascade,
  connected_by uuid references auth.users (id) on delete set null,
  github_user_id bigint not null,
  login text not null check (char_length(login) between 1 and 80),
  avatar_url text,
  installation_ids bigint[] not null default '{}' check (cardinality(installation_ids) <= 100),
  sealed_grant text not null,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.org_github_connections enable row level security;

revoke all on public.org_github_connections from anon, authenticated;

grant select (org_id, connected_by, github_user_id, login, avatar_url, installation_ids, connected_at)
  on public.org_github_connections to authenticated;

drop policy if exists org_github_connections_admin_select on public.org_github_connections;
create policy org_github_connections_admin_select on public.org_github_connections
  for select to authenticated
  using (org_id in (select public.auth_admin_org_ids()));

commit;
