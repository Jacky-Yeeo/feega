import { describe, expect, it } from 'vitest';
import { memoryOAuthStore } from '$lib/server/testing/memory-oauth-store';
import { connectedAppsOf, revokeConnectedApp } from './connected-apps';
import type { TokenGrant } from './oauth-store';

const grant = (over: Partial<TokenGrant>): TokenGrant => ({ accessHash: 'a1', refreshHash: 'r1', clientId: 'claude', userId: 'ada', resource: 'https://oh.feega.app/mcp', accessExpiresAt: 10, refreshExpiresAt: 20, createdAt: 5, ...over });

async function rig() {
  const store = memoryOAuthStore();
  await store.saveClient({ id: 'claude', name: 'Claude', redirectUris: [], createdAt: 1 });
  await store.saveClient({ id: 'other', name: 'Other app', redirectUris: [], createdAt: 1 });

  return store;
}

describe('connected apps', () => {
  it('lists each app the user connected once, with its name and when it first connected', async () => {
    const store = await rig();
    await store.saveGrant(grant({}));
    await store.saveGrant(grant({ accessHash: 'a2', refreshHash: 'r2', createdAt: 9 }));
    await store.saveGrant(grant({ accessHash: 'a3', refreshHash: 'r3', clientId: 'other', createdAt: 7 }));

    expect(await connectedAppsOf(store, 'ada')).toEqual([
      { clientId: 'claude', name: 'Claude', since: 5 },
      { clientId: 'other', name: 'Other app', since: 7 }
    ]);
  });

  it('shows nothing of another user', async () => {
    const store = await rig();
    await store.saveGrant(grant({ userId: 'bo' }));

    expect(await connectedAppsOf(store, 'ada')).toEqual([]);
  });

  it('revokes every token of one app of the user, and nothing else', async () => {
    const store = await rig();
    await store.saveGrant(grant({}));
    await store.saveGrant(grant({ accessHash: 'a2', refreshHash: 'r2' }));
    await store.saveGrant(grant({ accessHash: 'a3', refreshHash: 'r3', userId: 'bo' }));
    await store.saveGrant(grant({ accessHash: 'a4', refreshHash: 'r4', clientId: 'other' }));

    await revokeConnectedApp(store, 'ada', 'claude');

    expect(await store.grantByAccess('a1')).toBeNull();
    expect(await store.grantByAccess('a2')).toBeNull();
    expect(await store.grantByAccess('a3')).not.toBeNull();
    expect(await store.grantByAccess('a4')).not.toBeNull();
  });
});
