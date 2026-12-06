import type { SupabaseClient } from '@supabase/supabase-js';
import { MAX_VARS, type Var } from '$lib/cloud-env/vars';
import { openValue, sealValue } from './seal';

export const MASK = '••••••••';

const TABLE = 'cloud_project_env';
const CONFLICT = 'project_id,key';

export type Listed = { key: string; masked: string; updatedAt: string };

type Row = { key: string; value_ciphertext: string; updated_at: string };

export type Written = { count: number } | { full: true };

export async function listEnv(db: SupabaseClient, projectId: string): Promise<Listed[]> {
  const { data, error } = await db.from(TABLE).select('key, updated_at').eq('project_id', projectId).order('key', { ascending: true });
  if (error) {
    throw new Error('env: list failed');
  }

  return ((data ?? []) as Pick<Row, 'key' | 'updated_at'>[]).map((row) => ({ key: row.key, masked: MASK, updatedAt: row.updated_at }));
}

export async function revealEnv(db: SupabaseClient, sealKey: string, projectId: string, name: string): Promise<string | null> {
  const { data, error } = await db.from(TABLE).select('key, value_ciphertext').eq('project_id', projectId).eq('key', name).maybeSingle();
  if (error) {
    throw new Error('env: read failed');
  }

  const row = data as Pick<Row, 'key' | 'value_ciphertext'> | null;

  return row ? openValue(sealKey, { projectId, name }, row.value_ciphertext) : null;
}

export async function putEnv(db: SupabaseClient, sealKey: string, scope: { orgId: string; projectId: string; userId: string }, vars: Var[], nowIso: string): Promise<Written> {
  const have = await listEnv(db, scope.projectId);
  const names = new Set([...have.map((one) => one.key), ...vars.map((one) => one.key)]);
  if (names.size > MAX_VARS) {
    return { full: true };
  }

  const rows = vars.map(({ key, value }) => ({
    org_id: scope.orgId,
    project_id: scope.projectId,
    key,
    value_ciphertext: sealValue(sealKey, { projectId: scope.projectId, name: key }, value),
    created_by: scope.userId,
    updated_at: nowIso
  }));
  const { error } = await db.from(TABLE).upsert(rows, { onConflict: CONFLICT });
  if (error) {
    throw new Error('env: write failed');
  }

  return { count: rows.length };
}

export async function removeEnv(db: SupabaseClient, projectId: string, name: string): Promise<void> {
  const { error } = await db.from(TABLE).delete().eq('project_id', projectId).eq('key', name);
  if (error) {
    throw new Error('env: delete failed');
  }
}

export async function envOf(db: SupabaseClient, sealKey: string, projectId: string): Promise<Record<string, string>> {
  const { data, error } = await db.from(TABLE).select('key, value_ciphertext').eq('project_id', projectId);
  if (error) {
    throw new Error('env: read failed');
  }

  const rows = (data ?? []) as Pick<Row, 'key' | 'value_ciphertext'>[];

  return Object.fromEntries(rows.map((row) => [row.key, openValue(sealKey, { projectId, name: row.key }, row.value_ciphertext)]));
}
