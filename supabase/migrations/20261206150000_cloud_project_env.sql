begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create table if not exists public.cloud_project_env (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs (id) on delete cascade,
  project_id uuid not null references public.team_projects (id) on delete cascade,
  key text not null check (key ~ '^[A-Z_][A-Z0-9_]*$' and char_length(key) <= 128),
  value_ciphertext text not null check (char_length(value_ciphertext) <= 16384),
  created_by uuid not null references auth.users (id) on delete cascade,
  updated_at timestamptz not null default now(),
  unique (project_id, key)
);

create index if not exists cloud_project_env_org_idx on public.cloud_project_env (org_id);
create index if not exists cloud_project_env_created_by_idx on public.cloud_project_env (created_by);

alter table public.cloud_project_env enable row level security;

revoke all on public.cloud_project_env from anon, authenticated;

grant select, insert, update, delete on public.cloud_project_env to authenticated;

drop policy if exists cloud_project_env_read on public.cloud_project_env;
create policy cloud_project_env_read on public.cloud_project_env for select
  using (org_id in (select public.auth_editor_org_ids()));

drop policy if exists cloud_project_env_insert on public.cloud_project_env;
create policy cloud_project_env_insert on public.cloud_project_env for insert
  with check (
    org_id in (select public.auth_editor_org_ids())
    and created_by = auth.uid()
    and exists (select 1 from public.team_projects p where p.id = project_id and p.org_id = cloud_project_env.org_id)
  );

drop policy if exists cloud_project_env_update on public.cloud_project_env;
create policy cloud_project_env_update on public.cloud_project_env for update
  using (org_id in (select public.auth_editor_org_ids()))
  with check (
    org_id in (select public.auth_editor_org_ids())
    and created_by = auth.uid()
    and exists (select 1 from public.team_projects p where p.id = project_id and p.org_id = cloud_project_env.org_id)
  );

drop policy if exists cloud_project_env_delete on public.cloud_project_env;
create policy cloud_project_env_delete on public.cloud_project_env for delete
  using (org_id in (select public.auth_editor_org_ids()));

commit;
