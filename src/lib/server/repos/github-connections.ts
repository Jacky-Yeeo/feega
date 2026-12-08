import type { Database } from '$lib/database.types';
import type { Db } from '$lib/server/db/client';
import { createServiceRoleDb } from '$lib/server/db/client';
import { SERVICE_ROLE_USES } from '$lib/server/db/service-role-uses';

export type GithubConnection = { githubUserId: number; login: string; avatar: string; installationIds: number[] };

type Row = Database['public']['Tables']['github_connections']['Row'];

type Holder = { table: string; key: string; use: string };

const TABLE = 'github_connections';
const USER_HOLDER: Holder = { table: TABLE, key: 'user_id', use: 'githubVault' };
const ORG_HOLDER: Holder = { table: 'org_github_connections', key: 'org_id', use: 'orgGithubVault' };
const useOf = (holder: Holder) => SERVICE_ROLE_USES.find((use) => use.path.startsWith(`src/lib/server/repos/github-connections.ts — ${holder.use}`));
const PUBLIC_COLUMNS = 'github_user_id, login, avatar_url, installation_ids';

function checked<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) {
    throw new Error(`github connections: ${result.error.message}`);
  }

  return result.data;
}

const connectionFrom = (row: Pick<Row, 'github_user_id' | 'login' | 'avatar_url' | 'installation_ids'>): GithubConnection => ({
  githubUserId: Number(row.github_user_id),
  login: row.login,
  avatar: row.avatar_url ?? '',
  installationIds: (row.installation_ids ?? []).map(Number)
});

export async function connectionOf(db: Db, userId: string): Promise<GithubConnection | null> {
  const row = checked(await db.from(TABLE).select(PUBLIC_COLUMNS).eq('user_id', userId).maybeSingle());

  return row ? connectionFrom(row) : null;
}

export async function orgConnectionOf(db: { from: (name: string) => any }, orgId: string): Promise<GithubConnection | null> {
  const row = checked<Pick<Row, 'github_user_id' | 'login' | 'avatar_url' | 'installation_ids'> | null>(await db.from(ORG_HOLDER.table).select(PUBLIC_COLUMNS).eq(ORG_HOLDER.key, orgId).maybeSingle());

  return row ? connectionFrom(row) : null;
}

const serviceClientOf = (holder: Holder) => (): Db => {
  const declared = useOf(holder);
  if (!declared) {
    throw new Error('github connections service-role use not declared');
  }

  return createServiceRoleDb(declared);
};

function vaultOver(holder: Holder, client: () => Db) {
  const table = () => (client() as unknown as { from: (name: string) => any }).from(holder.table);

  async function sealedGrantOf(userId: string): Promise<string | null> {
    const row = checked<Pick<Row, 'sealed_grant'> | null>(await table().select('sealed_grant').eq(holder.key, userId).maybeSingle());

    return row?.sealed_grant ?? null;
  }

  async function installationIdsOf(userId: string): Promise<number[]> {
    const row = checked<Pick<Row, 'installation_ids'> | null>(await table().select('installation_ids').eq(holder.key, userId).maybeSingle());

    return (row?.installation_ids ?? []).map(Number);
  }

  async function legacyOf(keys: string[]): Promise<{ key: string; sealedGrant: string; updatedAt: string; connection: GithubConnection }[]> {
    if (keys.length === 0) {
      return [];
    }

    const rows = checked<Record<string, any>[] | null>(await table().select(`${holder.key}, sealed_grant, updated_at, ${PUBLIC_COLUMNS}`).in(holder.key, keys));

    return (rows ?? []).map((row: any) => ({ key: row[holder.key], sealedGrant: row.sealed_grant, updatedAt: row.updated_at, connection: connectionFrom(row) }));
  }

  async function save(userId: string, connection: GithubConnection, sealedGrant: string, extra: Record<string, unknown> = {}): Promise<void> {
    const row = {
      [holder.key]: userId,
      github_user_id: connection.githubUserId,
      login: connection.login,
      avatar_url: connection.avatar,
      installation_ids: connection.installationIds,
      sealed_grant: sealedGrant,
      updated_at: new Date().toISOString(),
      ...extra
    };
    checked(await table().upsert(row, { onConflict: holder.key }));
  }

  async function renew(userId: string, sealedGrant: string): Promise<void> {
    checked(await table().update({ sealed_grant: sealedGrant, updated_at: new Date().toISOString() }).eq(holder.key, userId));
  }

  async function remove(userId: string): Promise<void> {
    checked(await table().delete().eq(holder.key, userId));
  }

  return { sealedGrantOf, installationIdsOf, legacyOf, save, renew, remove };
}

export const githubVault = (client: () => Db = serviceClientOf(USER_HOLDER)) => vaultOver(USER_HOLDER, client);

export const orgGithubVault = (client: () => Db = serviceClientOf(ORG_HOLDER)) => vaultOver(ORG_HOLDER, client);

export type GithubVault = ReturnType<typeof githubVault>;
