import type { AuthCode, OAuthClient, OAuthStore, TokenGrant } from '$lib/server/mcp/oauth-store';

export function memoryOAuthStore(): OAuthStore & { grants: TokenGrant[] } {
  const clients = new Map<string, OAuthClient>();
  const codes = new Map<string, AuthCode>();
  const grants: TokenGrant[] = [];

  return {
    grants,
    saveClient: async (client) => void clients.set(client.id, client),
    client: async (id) => clients.get(id) ?? null,
    saveCode: async (code) => void codes.set(code.hash, code),
    takeCode: async (hash) => {
      const code = codes.get(hash) ?? null;
      codes.delete(hash);

      return code;
    },
    saveGrant: async (grant) => void grants.push(grant),
    grantByAccess: async (hash) => grants.find((grant) => grant.accessHash === hash) ?? null,
    takeByRefresh: async (hash) => {
      const index = grants.findIndex((grant) => grant.refreshHash === hash);

      return index < 0 ? null : grants.splice(index, 1)[0];
    },
    revoke: async (hash) => {
      const index = grants.findIndex((grant) => grant.accessHash === hash || grant.refreshHash === hash);
      if (index >= 0) {
        grants.splice(index, 1);
      }
    },
    grantsOf: async (userId) => grants.filter((grant) => grant.userId === userId),
    revokeApp: async (userId, clientId) => {
      for (let index = grants.length - 1; index >= 0; index--) {
        if (grants[index].userId === userId && grants[index].clientId === clientId) {
          grants.splice(index, 1);
        }
      }
    }
  };
}
