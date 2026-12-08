import { beforeEach, describe, expect, it, vi } from 'vitest';
import { json } from '@sveltejs/kit';

const mocks = vi.hoisted(() => ({
  env: {} as Record<string, string | undefined>,
  call: null as unknown,
  seatCount: vi.fn(async (_customerId: string, _priceIds: string[]) => 0)
}));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));
vi.mock('$lib/server/stripe', () => ({ cloudSeatCount: mocks.seatCount }));
vi.mock('$lib/server/cli-auth', () => ({
  openOrg: async () => (mocks.call ? { call: mocks.call } : { error: json({ error: 'unauthorized' }, { status: 401 }) })
}));

import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { GET } from './+server';

const ORG = 'org-1';

const as = (userId: string, roles: Record<string, string>) => {
  const rows = Object.entries(roles).map(([user_id, role]) => ({ org_id: ORG, user_id, role }));
  mocks.call = { supabase: fakeDb({ orgs: [{ id: ORG, stripe_customer_id: 'cus_1' }], orgs_members: rows }), user: { id: userId }, orgId: ORG };
};

const get = () => GET({ request: new Request('https://oh.feega.app/api/v1/cloud/plan') } as never);

beforeEach(() => {
  mocks.call = null;
  mocks.seatCount.mockResolvedValue(0);
  for (const key of Object.keys(mocks.env)) {
    delete mocks.env[key];
  }
});

describe('GET /api/v1/cloud/plan', () => {
  it('answers 401 without credentials', async () => {
    expect((await get()).status).toBe(401);
  });

  it('tells a lone owner they need Feega Cloud to share, by link or with collaborators only', async () => {
    as('owner-1', { 'owner-1': 'owner' });

    expect(await (await get()).json()).toEqual({ state: 'solo_free', editors: 1, seats: 0, shareLink: false, shareOrg: false });
  });

  it('tells an editor of an unpaid team they cannot share', async () => {
    as('ada', { 'owner-1': 'owner', ada: 'developer' });

    expect(await (await get()).json()).toMatchObject({ state: 'team_unpaid', shareLink: false, shareOrg: false });
  });

  it('tells an editor of a paid team they can share both ways', async () => {
    mocks.env.STRIPE_PRICE_CLOUD_MONTHLY = 'price_m';
    mocks.seatCount.mockResolvedValue(2);
    as('ada', { 'owner-1': 'owner', ada: 'developer' });

    expect(await (await get()).json()).toEqual({ state: 'team_paid', editors: 2, seats: 2, shareLink: true, shareOrg: true });
  });
});
