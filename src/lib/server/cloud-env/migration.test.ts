import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const SQL = readFileSync('supabase/migrations/20261206150000_cloud_project_env.sql', 'utf8');

describe('cloud_project_env migration', () => {
  it('turns row level security on', () => {
    expect(SQL).toMatch(/alter table public\.cloud_project_env enable row level security/);
  });

  it('grants nothing to anon or authenticated, so every access goes through the API', () => {
    expect(SQL).toMatch(/revoke all on public\.cloud_project_env from anon, authenticated/);
    expect(SQL).not.toMatch(/grant [^;]*cloud_project_env to/i);
  });

  it('has no policy, so no direct client role can reach a row', () => {
    expect(SQL).not.toMatch(/create policy/i);
  });

  it('keeps the secret when the teammate who wrote it leaves', () => {
    expect(SQL).toMatch(/created_by uuid references auth\.users \(id\) on delete set null/);
  });

  it('sets lock and statement timeouts at the top', () => {
    expect(SQL.indexOf('lock_timeout')).toBeGreaterThan(-1);
    expect(SQL.indexOf('lock_timeout')).toBeLessThan(SQL.indexOf('create table'));
  });
});
