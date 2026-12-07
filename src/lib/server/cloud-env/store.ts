import type { SupabaseClient } from '@supabase/supabase-js';
import { MAX_VARS, type Var } from '$lib/cloud-env/vars';
import { EnvProblem, EnvProblemKind } from './problem';

const TABLE = 'cloud_project_env';

enum Fn {
  Set = 'cloud_env_set',
  Delete = 'cloud_env_delete',
  Values = 'cloud_env_values'
}

export type Listed = { key: string; updatedAt: string };

export type Written = { count: number } | { full: true };

export async function listEnv(db: SupabaseClient, projectId: string): Promise<Listed[]> {
  const { data, error } = await db.from(TABLE).select('name, updated_at').eq('project_id', projectId).order('name', { ascending: true });
  if (error) {
    throw new Error('env: list failed');
  }

  return ((data ?? []) as { name: string; updated_at: string }[]).map((row) => ({ key: row.name, updatedAt: row.updated_at }));
}

export async function putEnv(db: SupabaseClient, scope: { projectId: string; userId: string }, vars: Var[]): Promise<Written> {
  const have = await listEnv(db, scope.projectId);
  const names = new Set([...have.map((one) => one.key), ...vars.map((one) => one.key)]);
  if (names.size > MAX_VARS) {
    return { full: true };
  }

  for (const { key, value } of vars) {
    const { error } = await db.rpc(Fn.Set, { p_project: scope.projectId, p_name: key, p_value: value, p_user: scope.userId });
    if (error) {
      throw new Error('env: write failed');
    }
  }

  return { count: vars.length };
}

export async function removeEnv(db: SupabaseClient, projectId: string, name: string): Promise<void> {
  const { error } = await db.rpc(Fn.Delete, { p_project: projectId, p_name: name });
  if (error) {
    throw new Error('env: delete failed');
  }
}

export async function envOf(db: SupabaseClient, projectId: string): Promise<Record<string, string>> {
  const { data, error } = await db.rpc(Fn.Values, { p_project: projectId });
  if (error) {
    throw new EnvProblem(EnvProblemKind.Unreadable);
  }

  return Object.fromEntries(((data ?? []) as { name: string; value: string }[]).map((row) => [row.name, row.value]));
}
