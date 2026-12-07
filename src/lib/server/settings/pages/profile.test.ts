import { describe, expect, it, vi } from 'vitest';

const { store } = vi.hoisted(() => ({ store: { current: null as never } }));
vi.mock('$lib/server/mcp/oauth-db', () => ({ get dbOAuthStore() { return store.current; } }));
vi.mock('$lib/server/repos/profiles', () => ({ ensureProfile: async () => ({ firstName: 'Ada', lastName: 'L', name: 'Ada L', email: 'a@x.co', picture: null, uploadedAvatarUrl: null }) }));
vi.mock('$lib/server/account/account-server', () => ({ deleteAccountAction: vi.fn() }));

import { memoryOAuthStore } from '$lib/server/testing/memory-oauth-store';
import { actions, load } from './profile';

const memory = memoryOAuthStore();
store.current = memory as never;

const GRANT = { accessHash: 'a1', refreshHash: 'r1', clientId: 'claude', userId: 'ada', resource: 'r', accessExpiresAt: 1, refreshExpiresAt: 2, createdAt: 3 };
const event = (userId: string | null, clientId?: string) => ({ locals: { safeGetSession: async () => ({ user: userId && { id: userId } }), supabase: {} }, request: { formData: async () => new Map([['clientId', clientId]]) } }) as never;
const revoke = actions.revokeApp as (e: never) => Promise<unknown>;

describe('connected apps on the profile page', () => {
  it('lists the apps the signed-in user connected', async () => {
    await memory.saveClient({ id: 'claude', name: 'Claude', redirectUris: [], createdAt: 1 });
    await memory.saveGrant(GRANT);

    expect((await load(event('ada'))).connectedApps).toEqual([{ clientId: 'claude', name: 'Claude', since: 3 }]);
  });

  it('lists nothing to a signed-out visitor', async () => {
    expect((await load(event(null))).connectedApps).toEqual([]);
  });

  it('revokes an app of the signed-in user only', async () => {
    await memory.saveGrant({ ...GRANT, accessHash: 'b1', refreshHash: 'rb', userId: 'bo' });

    expect(await revoke(event('ada', 'claude'))).toEqual({ appRevoked: true });
    expect(await memory.grantByAccess('a1')).toBeNull();
    expect(await memory.grantByAccess('b1')).not.toBeNull();
  });

  it('refuses a signed-out revoke', async () => {
    expect(((await revoke(event(null, 'claude'))) as { status: number }).status).toBe(401);
  });
});
