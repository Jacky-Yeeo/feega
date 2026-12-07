begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create table if not exists public.agent_actions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs (id) on delete cascade,
  project_id uuid not null references public.team_projects (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  client text not null check (char_length(client) between 1 and 80),
  tool text not null check (char_length(tool) between 1 and 60),
  args jsonb not null default '{}'::jsonb,
  result text not null check (result in ('ok', 'refused', 'failed')),
  detail text not null default '' check (char_length(detail) <= 500),
  duration_ms integer not null default 0 check (duration_ms >= 0),
  created_at timestamptz not null default now()
);

create index if not exists agent_actions_project_idx on public.agent_actions (project_id, created_at desc);
create index if not exists agent_actions_org_idx on public.agent_actions (org_id, created_at desc);
create index if not exists agent_actions_user_idx on public.agent_actions (user_id);
create index if not exists agent_actions_created_idx on public.agent_actions (created_at);

alter table public.agent_actions enable row level security;

revoke all on public.agent_actions from anon, authenticated;
grant select on public.agent_actions to authenticated;

drop policy if exists agent_actions_read on public.agent_actions;
create policy agent_actions_read on public.agent_actions for select
  using (org_id in (select public.auth_org_ids()));

commit;
