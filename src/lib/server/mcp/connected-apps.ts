import type { OAuthStore } from './oauth-store';

export type ConnectedApp = { clientId: string; name: string; since: number };

const UNKNOWN_APP = 'MCP client';

export async function connectedAppsOf(store: OAuthStore, userId: string): Promise<ConnectedApp[]> {
  const since = new Map<string, number>();
  for (const grant of await store.grantsOf(userId)) {
    const first = since.get(grant.clientId);
    since.set(grant.clientId, Math.min(first ?? Infinity, grant.createdAt ?? 0));
  }

  return Promise.all([...since].map(async ([clientId, at]) => ({ clientId, name: (await store.client(clientId))?.name ?? UNKNOWN_APP, since: at })));
}

export const revokeConnectedApp = (store: OAuthStore, userId: string, clientId: string): Promise<void> => store.revokeApp(userId, clientId);
