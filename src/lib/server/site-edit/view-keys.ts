import type { SupabaseClient } from '@supabase/supabase-js';
import { envNamesOf, type Loaded } from './views';
import type { Site } from './sites';
import type { Vault } from './vault';

export type KeyState = { name: string; published: boolean };

type Scope = Site & { orgId: string };

const PROJECTS = 'team_projects';

export const namesUsedBy = (loaded: Loaded[]): string[] => [...new Set(loaded.flatMap((one) => ('spec' in one ? envNamesOf(one.spec) : [])))].sort();

export async function existingProject(db: SupabaseClient, scope: Scope): Promise<string | null> {
  const found = await db.from(PROJECTS).select('id').eq('org_id', scope.orgId).eq('repo', scope.repo.toLowerCase()).maybeSingle();
  if (found.error) {
    throw new Error(`site project: ${found.error.message}`);
  }

  return (found.data as { id: string } | null)?.id ?? null;
}

export async function projectOf(db: SupabaseClient, scope: Scope, userId: string): Promise<string> {
  const repo = scope.repo.toLowerCase();
  const found = await existingProject(db, scope);
  if (found) {
    return found;
  }
  const made = await db.from(PROJECTS).insert({ org_id: scope.orgId, name: repo, repo, branch: scope.branch, created_by: userId }).select('id').single();
  if (made.error) {
    throw new Error(`site project: ${made.error.message}`);
  }

  return (made.data as { id: string }).id;
}

export async function keyStates(vault: Vault, projectId: string, names: string[]): Promise<KeyState[]> {
  const have = new Set(await vault.names(projectId));

  return names.map((name) => ({ name, published: have.has(name) }));
}

export async function publishKeys(vault: Vault, projectId: string, userId: string, allowed: string[], vars: { key: string; value: string }[]): Promise<{ stored: number } | { refused: string }> {
  const stray = vars.find((one) => !allowed.includes(one.key));
  if (stray) {
    return { refused: stray.key };
  }
  await vault.put(projectId, userId, vars.filter((one) => one.value !== ''));

  return { stored: vars.length };
}
