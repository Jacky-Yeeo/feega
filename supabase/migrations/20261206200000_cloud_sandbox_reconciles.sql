begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create table if not exists public.cloud_sandbox_reconciles (
  id uuid primary key default gen_random_uuid(),
  action text not null check (char_length(action) <= 40),
  provider_name text not null check (char_length(provider_name) <= 80),
  sandbox_id uuid references public.cloud_sandboxes (id) on delete set null,
  org_id uuid,
  project_id uuid,
  reason text not null check (char_length(reason) <= 200),
  created_at timestamptz not null default now()
);

create index if not exists cloud_sandbox_reconciles_created_idx on public.cloud_sandbox_reconciles (created_at desc);
create index if not exists cloud_sandbox_reconciles_sandbox_idx on public.cloud_sandbox_reconciles (sandbox_id);

alter table public.cloud_sandbox_reconciles enable row level security;

revoke all on public.cloud_sandbox_reconciles from anon, authenticated;

commit;
