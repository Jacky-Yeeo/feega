begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create table if not exists public.cloud_project_env (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs (id) on delete cascade,
  project_id uuid not null references public.team_projects (id) on delete cascade,
  key text not null check (key ~ '^[A-Z_][A-Z0-9_]*$' and char_length(key) <= 128),
  value_ciphertext text not null check (char_length(value_ciphertext) <= 16384),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (project_id, key)
);

create index if not exists cloud_project_env_org_idx on public.cloud_project_env (org_id);
create index if not exists cloud_project_env_created_by_idx on public.cloud_project_env (created_by);

alter table public.cloud_project_env enable row level security;

revoke all on public.cloud_project_env from anon, authenticated;

commit;
