begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create or replace function public.auth_studio_org_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select org_id from public.orgs_members where user_id = auth.uid() and role in ('owner', 'admin', 'developer', 'content_editor')
$$;

revoke execute on function public.auth_studio_org_ids() from public, anon;
grant execute on function public.auth_studio_org_ids() to authenticated;

create table if not exists public.site_drafts (
  org_id uuid not null references public.orgs (id) on delete cascade,
  origin text not null check (origin ~ '^https?://[^/]+$' and char_length(origin) <= 255),
  route text not null check (char_length(route) between 1 and 500),
  field_key text not null check (char_length(field_key) between 1 and 64),
  kind text not null default 'text' check (kind in ('text', 'link', 'image', 'color', 'other')),
  status text not null default 'draft' check (status in ('draft', 'pending', 'published')),
  original text not null check (char_length(original) <= 2000),
  text text not null check (char_length(text) <= 2000),
  updated_by uuid references auth.users (id) on delete set null,
  updated_by_name text not null default '' check (char_length(updated_by_name) <= 200),
  updated_at timestamptz not null default now(),
  primary key (org_id, origin, route, field_key)
);

create index if not exists site_drafts_updated_by_idx on public.site_drafts (updated_by);

alter table public.site_drafts enable row level security;

revoke all on public.site_drafts from anon, authenticated;
grant select, insert, update, delete on public.site_drafts to authenticated;

drop policy if exists site_drafts_read on public.site_drafts;
create policy site_drafts_read on public.site_drafts
  for select to authenticated
  using (org_id in (select public.auth_studio_org_ids()));

drop policy if exists site_drafts_write on public.site_drafts;
create policy site_drafts_write on public.site_drafts
  for all to authenticated
  using (org_id in (select public.auth_studio_org_ids()))
  with check (org_id in (select public.auth_studio_org_ids()));

create table if not exists public.site_schedules (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs (id) on delete cascade,
  origin text not null check (origin ~ '^https?://[^/]+$' and char_length(origin) <= 255),
  snapshot jsonb not null,
  run_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'running', 'published', 'failed', 'cancelled')),
  error text check (char_length(error) <= 500),
  created_by uuid references auth.users (id) on delete set null,
  created_by_name text not null default '' check (char_length(created_by_name) <= 200),
  created_by_email text not null default '' check (char_length(created_by_email) <= 320),
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);

create index if not exists site_schedules_org_idx on public.site_schedules (org_id, origin, run_at desc);
create index if not exists site_schedules_due_idx on public.site_schedules (run_at) where status = 'scheduled';
create index if not exists site_schedules_created_by_idx on public.site_schedules (created_by);

alter table public.site_schedules enable row level security;

revoke all on public.site_schedules from anon, authenticated;
grant select, insert, update on public.site_schedules to authenticated;

drop policy if exists site_schedules_read on public.site_schedules;
create policy site_schedules_read on public.site_schedules
  for select to authenticated
  using (org_id in (select public.auth_studio_org_ids()));

drop policy if exists site_schedules_write on public.site_schedules;
create policy site_schedules_write on public.site_schedules
  for all to authenticated
  using (org_id in (select public.auth_studio_org_ids()))
  with check (org_id in (select public.auth_studio_org_ids()));

commit;
