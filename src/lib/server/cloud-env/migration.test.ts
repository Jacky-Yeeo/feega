import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const SQL = readFileSync('supabase/migrations/20261206150000_cloud_project_env.sql', 'utf8');
const FUNCTIONS = ['cloud_env_set(uuid, text, text, uuid)', 'cloud_env_delete(uuid, text)', 'cloud_env_values(uuid)'];

describe('cloud_project_env migration', () => {
  it('turns row level security on', () => {
    expect(SQL).toMatch(/alter table public\.cloud_project_env enable row level security/);
  });

  it('has no column that can hold a value', () => {
    const table = SQL.slice(SQL.indexOf('create table'), SQL.indexOf(');'));

    expect(table).not.toMatch(/ciphertext|value/i);
    expect(SQL).toMatch(/secret_id uuid not null/);
  });

  it('lets an org member list names through RLS on auth_org_ids', () => {
    expect(SQL).toMatch(/using \(org_id in \(select public\.auth_org_ids\(\)\)\)/);
    expect(SQL).toMatch(/grant select \(project_id, org_id, name, updated_at\) on public\.cloud_project_env to authenticated/);
    expect(SQL).not.toMatch(/grant (all|insert|update|delete)[^;]*cloud_project_env/i);
  });

  it('keeps the secret record when the teammate who wrote it leaves', () => {
    expect(SQL).toMatch(/updated_by uuid references auth\.users \(id\) on delete set null/);
  });

  it.each(FUNCTIONS)('runs %s as definer with an empty search_path', (signature) => {
    const body = SQL.slice(SQL.indexOf(`function public.${signature.split('(')[0]}`));

    expect(body.slice(0, body.indexOf('$$;'))).toMatch(/security definer\s+set search_path = ''|set search_path = ''\s+stable/);
  });

  it.each(FUNCTIONS)('grants %s to service_role only', (signature) => {
    expect(SQL).toContain(`revoke all on function public.${signature} from public, anon, authenticated`);
    expect(SQL).toContain(`grant execute on function public.${signature} to service_role`);
    expect(SQL).not.toMatch(new RegExp(`grant execute on function public\\.${signature.split('(')[0]}[^;]*to (anon|authenticated|public)`));
  });

  it('never exposes decrypted secrets to a client role', () => {
    expect(SQL).not.toMatch(/grant [^;]*decrypted_secrets/i);
  });

  it('sets lock and statement timeouts at the top', () => {
    expect(SQL.indexOf('lock_timeout')).toBeGreaterThan(-1);
    expect(SQL.indexOf('lock_timeout')).toBeLessThan(SQL.indexOf('create table'));
  });
});
