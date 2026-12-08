import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  env: {} as Record<string, string | undefined>,
  subscription: { itemId: 'si_1', quantity: 1, perEditor: true, status: 'active' } as Record<string, unknown>,
  setQuantity: vi.fn(async () => {}),
  told: vi.fn(async () => {})
}));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));
vi.mock('$lib/server/stripe', () => ({ cloudSeatCount: async () => 0, seatSubscription: async () => mocks.subscription, setSeatQuantity: mocks.setQuantity }));
vi.mock('$lib/server/db/client', () => ({ createServiceRoleDb: () => ({ rpc: async (name: string) => ({ data: name === 'claim_seat_sync' ? true : null, error: null }) }) }));
vi.mock('$lib/server/core-usage', () => ({ orgIdentify: async () => {}, capture: async () => {} }));
vi.mock('$lib/server/team/seat-mail', () => ({ tellOwnerOfSeat: mocks.told }));
vi.mock('$lib/server/tenancy/free-org-limit', () => ({ assertFreeOrgLimit: async () => {} }));

import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { hashInviteToken, LINK_INVITE_EMAIL } from '$lib/server/repos/invites';
import { acceptInviteWith } from './bootstrap';

const ORG = 'org-1';
const TOKEN = 'plain-token';
const FUTURE = new Date(Date.now() + 86_400_000).toISOString();

function seeded(invite: { role: string; email?: string }, org: Record<string, unknown> = { id: ORG }) {
  return fakeDb({
    orgs: [org],
    orgs_members: [{ org_id: ORG, user_id: 'owner-1', role: 'owner' }],
    orgs_invites: [{ id: 'inv-1', org_id: ORG, email: invite.email ?? 'ada@x.co', role: invite.role, token: hashInviteToken(TOKEN), expires_at: FUTURE, accepted_at: null }]
  });
}

const accept = (db: ReturnType<typeof seeded>) => acceptInviteWith(db as never, { token: TOKEN, userId: 'ada', email: 'ada@x.co' });

const joinedRole = (db: ReturnType<typeof seeded>) => db.tables.orgs_members.find((row) => row.user_id === 'ada')?.role;

beforeEach(() => {
  for (const key of Object.keys(mocks.env)) {
    delete mocks.env[key];
  }
  mocks.setQuantity.mockClear();
  mocks.told.mockClear();
  mocks.subscription = { itemId: 'si_1', quantity: 1, perEditor: true, status: 'active' };
});

describe('accepting an editor invite', () => {
  it('joins as a viewer when the team has no subscription', async () => {
    const db = seeded({ role: 'developer' });

    expect(await accept(db)).toEqual({ outcome: 'accepted', already: false, orgId: ORG, role: 'viewer' });
    expect(joinedRole(db)).toBe('viewer');
  });

  it('joins as a viewer when the subscription is past due', async () => {
    mocks.subscription = { ...mocks.subscription, status: 'past_due' };
    const db = seeded({ role: 'developer' }, { id: ORG, stripe_subscription_id: 'sub_1' });

    expect(await accept(db)).toMatchObject({ role: 'viewer' });
  });

  it('joins as an editor and bills the seat when the team is subscribed', async () => {
    const db = seeded({ role: 'developer' }, { id: ORG, stripe_subscription_id: 'sub_1' });

    expect(await accept(db)).toMatchObject({ role: 'developer' });
    expect(mocks.setQuantity).toHaveBeenCalledWith('sub_1', 'si_1', 2, 'always_invoice');
    expect(mocks.told).toHaveBeenCalledWith(expect.anything(), { orgId: ORG, editorEmail: 'ada@x.co' });
  });

  it('joins as an editor in an org on the Cloud bypass list without billing', async () => {
    mocks.env.CLOUD_ORG_IDS = ORG;
    const db = seeded({ role: 'developer' });

    expect(await accept(db)).toMatchObject({ role: 'developer' });
    expect(mocks.setQuantity).not.toHaveBeenCalled();
  });
});

describe('accepting a viewer invite or the team link', () => {
  it('always joins a viewer invite as a viewer, for free', async () => {
    const db = seeded({ role: 'viewer' });

    expect(await accept(db)).toMatchObject({ role: 'viewer' });
  });

  it('joins through the team link as a viewer', async () => {
    const db = seeded({ role: 'viewer', email: LINK_INVITE_EMAIL });

    expect(await accept(db)).toMatchObject({ role: 'viewer' });
  });
});
