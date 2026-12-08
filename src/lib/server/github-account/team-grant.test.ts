import { describe, expect, it } from 'vitest';
import { openGrant, sealGrant, type HeldGrant } from '$lib/server/cloud-vm/grant-cookie';
import type { OrgRole } from '$lib/org-roles';
import { teamGrantOf, type LegacyGrant } from './team-grant';

const SECRET = 'secret';
const ORG = 'org-1';
const grant = { token: 'ghu_1', expiresAt: 5000, refreshToken: 'ghr_1', refreshExpiresAt: 9000 };
const heldFor = (userId: string, token: string): HeldGrant => ({ userId, grant: { ...grant, token }, user: { login: userId, avatar: '' } });
const connection = (login: string) => ({ githubUserId: 1, login, avatar: '', installationIds: [7] });

const legacy = (userId: string, updatedAt: string): LegacyGrant => ({ userId, sealedGrant: sealGrant(heldFor(userId, `ghu_${userId}`), SECRET), updatedAt, connection: connection(userId) });

function world({ orgSealed = null as string | null, legacies = [] as LegacyGrant[], roles = {} as Record<string, string> } = {}) {
  const saved: { orgId: string; sealed: string; extra: Record<string, unknown> }[] = [];
  const state = { orgSealed: orgSealed as string | null };
  const deps = {
    secret: SECRET,
    orgVault: {
      sealedGrantOf: async () => state.orgSealed,
      renew: async () => {},
      save: async (orgId: string, _connection: unknown, sealed: string, extra: Record<string, unknown> = {}) => {
        saved.push({ orgId, sealed, extra });
        state.orgSealed = sealed;
      }
    },
    members: async () => legacies.map((entry) => ({ userId: entry.userId, role: (roles[entry.userId] ?? 'admin') as OrgRole })),
    legacyGrants: async (ids: string[]) => legacies.filter((entry) => ids.includes(entry.userId))
  };

  return { deps, saved };
}

describe('the team GitHub grant', () => {
  it('uses the org connection when there is one and touches no legacy grant', async () => {
    const { deps, saved } = world({ orgSealed: sealGrant(heldFor(ORG, 'ghu_org'), SECRET), legacies: [legacy('ada', '2026-12-01')] });

    expect((await teamGrantOf(deps, ORG))?.grant.token).toBe('ghu_org');
    expect(saved).toEqual([]);
  });

  it('is null when nobody connected', async () => {
    expect(await teamGrantOf(world().deps, ORG)).toBeNull();
  });

  it('re-seals the legacy grant of a member to the org and records who connected', async () => {
    const { deps, saved } = world({ legacies: [legacy('ada', '2026-12-01')] });

    const held = await teamGrantOf(deps, ORG);

    expect(held).toMatchObject({ userId: ORG, grant: { token: 'ghu_ada' } });
    expect(saved).toHaveLength(1);
    expect(saved[0].extra).toEqual({ connected_by: 'ada', other_holders: [] });
    expect(openGrant(saved[0].sealed, SECRET, ORG)?.grant.token).toBe('ghu_ada');
    expect(openGrant(saved[0].sealed, SECRET, 'ada')).toBeNull();
  });

  it('never adopts the grant of a member who may not manage the team GitHub', async () => {
    const { deps, saved } = world({ legacies: [legacy('ada', '2026-11-01'), legacy('bea', '2026-12-05'), legacy('vic', '2026-12-06'), legacy('dev', '2026-12-07')], roles: { bea: 'content_editor', vic: 'viewer', dev: 'developer' } });

    const held = await teamGrantOf(deps, ORG);

    expect(held?.grant.token).toBe('ghu_ada');
    expect(saved[0].extra).toEqual({ connected_by: 'ada', other_holders: [] });
  });

  it('takes the most recent of several legacy grants and records the others', async () => {
    const { deps, saved } = world({ legacies: [legacy('ada', '2026-11-01'), legacy('bea', '2026-12-05'), legacy('cy', '2026-12-01')] });

    const held = await teamGrantOf(deps, ORG);

    expect(held?.grant.token).toBe('ghu_bea');
    expect(saved[0].extra).toEqual({ connected_by: 'bea', other_holders: ['cy', 'ada'] });
  });

  it('skips a legacy grant that cannot be opened and takes the next', async () => {
    const broken: LegacyGrant = { ...legacy('bea', '2026-12-05'), sealedGrant: 'garbage' };
    const { deps } = world({ legacies: [legacy('ada', '2026-11-01'), broken] });

    expect((await teamGrantOf(deps, ORG))?.grant.token).toBe('ghu_ada');
  });

  it('adopts once: the next read finds the org connection', async () => {
    const { deps, saved } = world({ legacies: [legacy('ada', '2026-12-01')] });

    await teamGrantOf(deps, ORG);
    await teamGrantOf(deps, ORG);

    expect(saved).toHaveLength(1);
  });
});
