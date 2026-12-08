begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create table if not exists public.cloud_project_env (
  project_id uuid not null references public.team_projects (id) on delete cascade,
  org_id uuid not null references public.orgs (id) on delete cascade,
  name text not null check (name ~ '^[A-Z_][A-Z0-9_]*$' and char_length(name) <= 128),
  secret_id uuid not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  primary key (project_id, name)
);

create index if not exists cloud_project_env_org_idx on public.cloud_project_env (org_id);
create index if not exists cloud_project_env_updated_by_idx on public.cloud_project_env (updated_by);

alter table public.cloud_project_env enable row level security;

revoke all on public.cloud_project_env from anon, authenticated;
grant select (project_id, org_id, name, updated_at) on public.cloud_project_env to authenticated;

drop policy if exists cloud_project_env_names_select on public.cloud_project_env;
create policy cloud_project_env_names_select on public.cloud_project_env
  for select to authenticated
  using (org_id in (select public.auth_org_ids()));

create or replace function public.cloud_env_set(p_project uuid, p_name text, p_value text, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
  v_secret uuid;
begin
  select org_id into v_org from public.team_projects where id = p_project;
  if v_org is null then
    raise exception 'project not found';
  end if;
  if p_name !~ '^[A-Z_][A-Z0-9_]*$' or char_length(p_name) > 128 then
    raise exception 'bad name';
  end if;
  if char_length(p_value) > 16384 then
    raise exception 'value too long';
  end if;

  select secret_id into v_secret from public.cloud_project_env where project_id = p_project and name = p_name for update;

  if v_secret is null then
    v_secret := vault.create_secret(p_value, 'cloud_env:' || p_project::text || ':' || p_name);
    insert into public.cloud_project_env (project_id, org_id, name, secret_id, updated_by)
    values (p_project, v_org, p_name, v_secret, p_user);
    return;
  end if;

  perform vault.update_secret(v_secret, p_value);
  update public.cloud_project_env set updated_at = now(), updated_by = p_user where project_id = p_project and name = p_name;
end;
$$;

create or replace function public.cloud_env_delete(p_project uuid, p_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret uuid;
begin
  delete from public.cloud_project_env where project_id = p_project and name = p_name returning secret_id into v_secret;
  if v_secret is not null then
    delete from vault.secrets where id = v_secret;
  end if;
end;
$$;

create or replace function public.cloud_env_values(p_project uuid)
returns table (name text, value text)
language sql
security definer
set search_path = ''
stable
as $$
  select e.name, s.decrypted_secret
  from public.cloud_project_env e
  join vault.decrypted_secrets s on s.id = e.secret_id
  where e.project_id = p_project
  order by e.name;
$$;

revoke all on function public.cloud_env_set(uuid, text, text, uuid) from public, anon, authenticated;
revoke all on function public.cloud_env_delete(uuid, text) from public, anon, authenticated;
revoke all on function public.cloud_env_values(uuid) from public, anon, authenticated;

grant execute on function public.cloud_env_set(uuid, text, text, uuid) to service_role;
grant execute on function public.cloud_env_delete(uuid, text) to service_role;
grant execute on function public.cloud_env_values(uuid) to service_role;

commit;
