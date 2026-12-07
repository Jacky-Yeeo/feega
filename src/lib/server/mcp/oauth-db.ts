import { createServiceRoleDb } from '$lib/server/db/client';
import { SERVICE_ROLE_USES } from '$lib/server/db/service-role-uses';
import type { AuthCode, OAuthClient, OAuthStore, TokenGrant } from './oauth-store';

const OAUTH_USE = SERVICE_ROLE_USES.find((use) => use.path.startsWith('src/lib/server/mcp/oauth-db.ts'));
const MS_PER_S = 1000;

type Failure = { message: string } | null;
type Answer<T> = PromiseLike<{ data: T; error: Failure }>;

type Query = {
  insert: (row: Record<string, unknown>) => PromiseLike<{ error: Failure }>;
  select: (columns: string) => { eq: (column: string, value: string) => Answer<Record<string, any>[] | null> & { maybeSingle: () => Answer<Record<string, any> | null> } };
  delete: () => { eq: (column: string, value: string) => { select: (columns: string) => Answer<Record<string, any>[] | null>; eq: (column: string, value: string) => PromiseLike<{ error: Failure }> } };
};

type Table = 'mcp_oauth_clients' | 'mcp_oauth_codes' | 'mcp_oauth_grants';

function table(name: Table): Query {
  if (!OAUTH_USE) {
    throw new Error('mcp oauth service-role use not declared');
  }

  return (createServiceRoleDb(OAUTH_USE) as unknown as { from: (name: Table) => Query }).from(name);
}

const iso = (seconds: number) => new Date(seconds * MS_PER_S).toISOString();

const seconds = (isoDate: string) => Math.floor(new Date(isoDate).getTime() / MS_PER_S);

function checked<T extends { error: Failure }>(result: T): T {
  if (result.error) {
    throw new Error(`mcp oauth: ${result.error.message}`);
  }

  return result;
}

const codeOf = (row: Record<string, any>): AuthCode => ({
  hash: row.hash,
  clientId: row.client_id,
  userId: row.user_id,
  redirectUri: row.redirect_uri,
  challenge: row.challenge,
  resource: row.resource,
  expiresAt: seconds(row.expires_at)
});

const grantOf = (row: Record<string, any>): TokenGrant => ({
  accessHash: row.access_hash,
  refreshHash: row.refresh_hash,
  clientId: row.client_id,
  userId: row.user_id,
  resource: row.resource,
  accessExpiresAt: seconds(row.access_expires_at),
  refreshExpiresAt: seconds(row.refresh_expires_at),
  createdAt: seconds(row.created_at)
});

async function takeOne(name: Table, column: string, value: string): Promise<Record<string, any> | null> {
  const { data } = checked(await table(name).delete().eq(column, value).select('*'));

  return data?.[0] ?? null;
}

export const dbOAuthStore: OAuthStore = {
  saveClient: async ({ id, name, redirectUris, createdAt }: OAuthClient) => {
    checked(await table('mcp_oauth_clients').insert({ id, name, redirect_uris: redirectUris, created_at: iso(createdAt) }));
  },

  client: async (id) => {
    const { data } = checked(await table('mcp_oauth_clients').select('id, name, redirect_uris, created_at').eq('id', id).maybeSingle());

    return data ? { id: data.id, name: data.name, redirectUris: data.redirect_uris, createdAt: seconds(data.created_at) } : null;
  },

  saveCode: async (code) => {
    checked(await table('mcp_oauth_codes').insert({ hash: code.hash, client_id: code.clientId, user_id: code.userId, redirect_uri: code.redirectUri, challenge: code.challenge, resource: code.resource, expires_at: iso(code.expiresAt) }));
  },

  takeCode: async (hash) => {
    const row = await takeOne('mcp_oauth_codes', 'hash', hash);

    return row ? codeOf(row) : null;
  },

  saveGrant: async (grant) => {
    checked(
      await table('mcp_oauth_grants').insert({
        access_hash: grant.accessHash,
        refresh_hash: grant.refreshHash,
        client_id: grant.clientId,
        user_id: grant.userId,
        resource: grant.resource,
        access_expires_at: iso(grant.accessExpiresAt),
        refresh_expires_at: iso(grant.refreshExpiresAt)
      })
    );
  },

  grantByAccess: async (hash) => {
    const { data } = checked(await table('mcp_oauth_grants').select('*').eq('access_hash', hash).maybeSingle());

    return data ? grantOf(data) : null;
  },

  takeByRefresh: async (hash) => {
    const row = await takeOne('mcp_oauth_grants', 'refresh_hash', hash);

    return row ? grantOf(row) : null;
  },

  grantsOf: async (userId) => {
    const { data } = checked(await table('mcp_oauth_grants').select('*').eq('user_id', userId));

    return (data ?? []).map(grantOf);
  },

  revokeApp: async (userId, clientId) => {
    checked(await table('mcp_oauth_grants').delete().eq('user_id', userId).eq('client_id', clientId));
  },

  revoke: async (hash) => {
    await takeOne('mcp_oauth_grants', 'access_hash', hash);
    await takeOne('mcp_oauth_grants', 'refresh_hash', hash);
  }
};
