import type { SupabaseClient } from '@supabase/supabase-js';
import { MAX_VARS, type Var } from '$lib/cloud-env/vars';
import { EnvProblem, EnvProblemKind } from './problem';
import { openValue, sealValue, type Keyring } from './seal';

const TABLE = 'cloud_project_env';
const CONFLICT = 'project_id,key';

export type Listed = { key: string; updatedAt: string };

type Row = { key: string; value_ciphertext: string; updated_at: string };

export type Written = { count: number } | { full: true };

export async function listEnv(db: SupabaseClient, projectId: string): Promise<Listed[]> {
  const { data, error } = await db.from(TABLE).select('key, updated_at').eq('project_id', projectId).order('key', { ascending: true });
  if (error) {
    throw new Error('env: list failed');
  }

  return ((data ?? []) as Pick<Row, 'key' | 'updated_at'>[]).map((row) => ({ key: row.key, updatedAt: row.updated_at }));
}

export async function putEnv(db: SupabaseClient, ring: Keyring, scope: { orgId: string; projectId: string; userId: string }, vars: Var[], nowIso: string): Promise<Written> {
  const have = await listEnv(db, scope.projectId);
  const names = new Set([...have.map((one) => one.key), ...vars.map((one) => one.key)]);
  if (names.size > MAX_VARS) {
    return { full: true };
  }

  const rows = vars.map(({ key, value }) => ({
    org_id: scope.orgId,
    project_id: scope.projectId,
    key,
    value_ciphertext: sealValue(ring, { projectId: scope.projectId, name: key }, value),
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

export async function envOf(db: SupabaseClient, ring: Keyring | null, projectId: string): Promise<Record<string, string>> {
  const { data, error } = await db.from(TABLE).select('key, value_ciphertext').eq('project_id', projectId);
  if (error) {
    throw new Error('env: read failed');
  }

  const rows = (data ?? []) as Pick<Row, 'key' | 'value_ciphertext'>[];
  if (rows.length && !ring) {
    throw new EnvProblem(EnvProblemKind.KeyMissing);
  }

  const opened = rows.map((row) => [row.key, openOne(ring as Keyring, projectId, row)] as const);

  return Object.fromEntries(opened);
}

function openOne(ring: Keyring, projectId: string, row: Pick<Row, 'key' | 'value_ciphertext'>): string {
  try {
    return openValue(ring, { projectId, name: row.key }, row.value_ciphertext);
  } catch {
    throw new EnvProblem(EnvProblemKind.Unreadable, row.key);
  }
}
