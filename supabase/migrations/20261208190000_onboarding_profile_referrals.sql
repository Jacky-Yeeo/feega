begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table public.profiles
  add column if not exists work_role text check (work_role is null or work_role in ('developer', 'designer', 'founder', 'other')),
  add column if not exists audience text check (audience is null or audience in ('me', 'clients', 'startup', 'company')),
  add column if not exists role_other text check (role_other is null or char_length(role_other) <= 80),
  add column if not exists onboarding_profile_at timestamptz;

grant update (work_role, audience, role_other, onboarding_profile_at) on public.profiles to authenticated;

create table if not exists public.referrals (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs (id) on delete cascade,
  inviter_id uuid not null references auth.users (id) on delete cascade,
  invitee_email text not null check (invitee_email = lower(invitee_email) and char_length(invitee_email) <= 320),
  invite_id uuid references public.orgs_invites (id) on delete set null,
  invitee_id uuid references auth.users (id) on delete set null,
  accepted_at timestamptz,
  qualified_at timestamptz,
  rewarded_at timestamptz,
  created_at timestamptz not null default now(),
  constraint referrals_not_self check (invitee_id is null or invitee_id <> inviter_id)
);

create unique index if not exists referrals_invitee_email_key on public.referrals (invitee_email);
create unique index if not exists referrals_invite_key on public.referrals (invite_id) where invite_id is not null;
create index if not exists referrals_inviter_idx on public.referrals (inviter_id);
create index if not exists referrals_invitee_open_idx on public.referrals (invitee_id) where qualified_at is null;
create index if not exists referrals_org_idx on public.referrals (org_id);

alter table public.referrals enable row level security;

revoke all on public.referrals from anon, authenticated;

grant select on public.referrals to authenticated;

drop policy if exists referrals_inviter_read on public.referrals;
create policy referrals_inviter_read on public.referrals
  for select to authenticated
  using (inviter_id = (select auth.uid()) and org_id in (select public.auth_org_ids()));

alter table public.product_events drop constraint if exists product_events_event_check;

alter table public.product_events add constraint product_events_event_check check (event in (
  'landing_prompt_sent', 'login_started', 'signup_completed', 'handoff_resumed', 'canvas_created',
  'agent_started', 'agent_first_output', 'agent_failed', 'credits_exhausted', 'import_failed',
  'canvas_perf',
  'agent_connected', 'team_invite_sent', 'team_invite_accepted', 'plan_upgraded', 'plan_downgraded',
  'plan_cancelled', 'revenue_recognized', 'revenue_refunded',
  'profile_answered', 'profile_skipped', 'referral_qualified'
));

commit;
