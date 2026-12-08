begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table public.orgs_members drop constraint if exists orgs_members_role_check;
alter table public.orgs_invites drop constraint if exists orgs_invites_role_check;

update public.orgs_members set role = 'developer' where role = 'member';
update public.orgs_members set role = 'content_editor' where role = 'client';
update public.orgs_invites set role = 'developer' where role = 'member';
update public.orgs_invites set role = 'content_editor' where role = 'client';

alter table public.orgs_members add constraint orgs_members_role_check check (role in ('owner', 'admin', 'developer', 'content_editor', 'viewer'));
alter table public.orgs_invites add constraint orgs_invites_role_check check (role in ('owner', 'admin', 'developer', 'content_editor', 'viewer'));

create or replace function public.auth_editor_org_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select org_id from public.orgs_members where user_id = auth.uid() and role in ('owner', 'admin', 'developer')
$$;

create or replace function public.auth_client_org_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select org_id from public.orgs_members where user_id = auth.uid() and role = 'content_editor'
$$;

alter table public.org_github_connections add column if not exists other_holders uuid[] not null default '{}';

drop policy if exists org_github_connections_member_select on public.org_github_connections;
create policy org_github_connections_member_select on public.org_github_connections
  for select to authenticated
  using (org_id in (select public.auth_editor_org_ids()));

commit;
