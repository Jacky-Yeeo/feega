begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

insert into public.usage_event_kinds (event) values ('mcp_opened') on conflict (event) do nothing;

create or replace function public.admin_agent_only_installs()
returns table (install_id uuid)
language sql stable
set search_path = public, pg_temp
as $$
  select install_id
  from public.usage_events
  where event in ('mcp_session', 'mcp_tool_call', 'mcp_opened')
  except
  select install_id
  from public.usage_events
  where event in ('project_detected', 'preview_ready', 'element_selected', 'edit')
$$;

revoke all on function public.admin_agent_only_installs() from public, anon, authenticated;
grant execute on function public.admin_agent_only_installs() to service_role;

create or replace view public.admin_editor_events with (security_invoker = true) as
select e.*
from public.usage_events e
where e.event not in ('mcp_session', 'mcp_tool_call', 'mcp_opened')
  and e.install_id not in (select install_id from public.admin_agent_only_installs());

revoke all on public.admin_editor_events from public, anon, authenticated;
grant select on public.admin_editor_events to service_role;

create or replace function public.admin_usage_weekly_active()
returns table (week date, editor text, installs bigint)
language sql stable
as $$
  select date_trunc('week', created_at)::date, editor, count(distinct install_id)
  from public.admin_editor_events
  where ext_version ~ '^\d+\.\d+\.\d+'
    and created_at >= date_trunc('week', now()) - interval '11 weeks'
  group by 1, 2
  order by 1, 2
$$;

create or replace function public.admin_usage_active(grain text)
returns table (period date, installs bigint, signed_in bigint, anonymous bigint)
language sql stable
as $$
  select date_trunc(grain, created_at)::date,
    count(distinct install_id),
    count(distinct install_id) filter (where signed_in is true),
    count(distinct install_id) - count(distinct install_id) filter (where signed_in is true)
  from public.admin_editor_events
  where grain in ('day', 'week')
    and ext_version ~ '^\d+\.\d+\.\d+'
    and created_at >= case when grain = 'day' then now() - interval '30 days' else date_trunc('week', now()) - interval '11 weeks' end
  group by 1
  order by 1 desc
$$;

create or replace function public.admin_usage_retention()
returns table (cohort date, installs bigint, w1 bigint, w2 bigint, w4 bigint, w8 bigint)
language sql stable
as $$
  with active as (
    select install_id, date_trunc('week', created_at)::date as w
    from public.admin_editor_events
    where ext_version ~ '^\d+\.\d+\.\d+'
    group by 1, 2
  ),
  cohorts as (
    select install_id, min(w) as c from active group by 1
  )
  select c.c,
    count(distinct c.install_id),
    count(distinct a.install_id) filter (where a.w = c.c + 7),
    count(distinct a.install_id) filter (where a.w = c.c + 14),
    count(distinct a.install_id) filter (where a.w = c.c + 28),
    count(distinct a.install_id) filter (where a.w = c.c + 56)
  from cohorts c
  join active a using (install_id)
  group by c.c
  order by c.c desc
  limit 12
$$;

create or replace function public.admin_usage_by_editor()
returns table (editor text, installs bigint, active_7d bigint)
language sql stable
as $$
  select editor,
    count(distinct install_id),
    count(distinct install_id) filter (where created_at >= now() - interval '7 days')
  from public.admin_editor_events
  where created_at >= now() - interval '30 days' and ext_version ~ '^\d+\.\d+\.\d+'
  group by 1
  order by 2 desc
$$;

create or replace function public.admin_usage_weekly_engagement()
returns table (week date, active bigint, returning_installs bigint, edits bigint, editors bigint)
language sql stable
as $$
  with limits as (
    select 200 as test_edits_per_day
  ),
  events as (
    select install_id, created_at, event
    from public.admin_editor_events
    where ext_version ~ '^\d+\.\d+\.\d+'
  ),
  test_installs as (
    select distinct install_id
    from events, limits
    where event = 'edit'
    group by install_id, date_trunc('day', created_at), limits.test_edits_per_day
    having count(*) > limits.test_edits_per_day
  ),
  real_events as (
    select * from events where install_id not in (select install_id from test_installs)
  ),
  first_weeks as (
    select install_id, min(date_trunc('week', created_at)) as first_week
    from real_events
    group by install_id
  ),
  weekly as (
    select date_trunc('week', created_at) as week,
      install_id,
      count(distinct date_trunc('day', created_at)) as days,
      count(*) filter (where event = 'edit') as edits
    from real_events
    where created_at >= date_trunc('week', now()) - interval '11 weeks'
    group by 1, 2
  )
  select w.week::date,
    count(*),
    count(*) filter (where f.first_week < w.week or w.days >= 2),
    coalesce(sum(w.edits), 0)::bigint,
    count(*) filter (where w.edits > 0)
  from weekly w
  join first_weeks f using (install_id)
  group by 1
  order by 1 desc
$$;

create or replace function public.admin_usage_funnel_steps()
returns table (step text, installs bigint)
language sql stable
as $$
  with e as (
    select install_id, event, signed_in, created_at
    from public.admin_editor_events
    where ext_version ~ '^\d+\.\d+\.\d+'
      and ci is not true
  ),
  cohort as (
    select install_id, min(created_at) as first_at
    from e
    group by install_id
    having min(created_at) >= now() - interval '30 days'
  ),
  reached as (
    select 1 as ord, 'first_seen' as step, c.install_id from cohort c
    union all
    select 2, 'project_detected', c.install_id from cohort c join e using (install_id) where e.event in ('project_detected', 'preview_ready')
    union all
    select 3, 'first_edit', c.install_id from cohort c join e using (install_id) where e.event in ('first_edit', 'edit')
    union all
    select 4, 'signed_in', c.install_id from cohort c join e using (install_id) where e.event = 'sign_in' or e.signed_in is true
    union all
    select 5, 'returned_7d', c.install_id from cohort c join e using (install_id) where e.created_at >= c.first_at + interval '7 days'
  )
  select step, count(distinct install_id) from reached group by ord, step order by ord
$$;

create or replace function public.admin_active_now(p_now timestamptz)
returns jsonb
language sql stable
set search_path = public, pg_temp
as $$
  with recent as (
    select install_id, created_at
    from public.admin_editor_events
    where ext_version ~ '^\d+\.\d+\.\d+'
      and created_at >= p_now - interval '30 minutes'
      and created_at <= p_now
  ),
  minutes as (
    select floor(extract(epoch from (p_now - created_at)) / 60)::int as ago, count(distinct install_id) as installs
    from recent
    group by 1
  )
  select jsonb_build_object(
    'count', (select count(distinct install_id) from recent where created_at >= p_now - interval '5 minutes'),
    'minutes', coalesce((select jsonb_agg(jsonb_build_object('ago', ago, 'installs', installs) order by ago) from minutes), '[]'::jsonb)
  )
$$;

commit;
