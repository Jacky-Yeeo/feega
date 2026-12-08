import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  subscription: { itemId: 'si_1', quantity: 1, perEditor: true, status: 'active', endsAt: null, periodEnd: null, interval: null } as Record<string, unknown> | null,
  setQuantity: vi.fn(async (_subscription: string, _item: string, _quantity: number, _proration: string) => {}),
  rpc: vi.fn(async (name: string, _args: Record<string, unknown>) => ({ data: name === 'claim_seat_sync' ? true : null, error: null }))
}));

vi.mock('$env/dynamic/private', () => ({ env: {} }));
vi.mock('$lib/server/stripe', () => ({ seatSubscription: async () => mocks.subscription, setSeatQuantity: mocks.setQuantity }));
vi.mock('$lib/server/db/client', () => ({ createServiceRoleDb: () => ({ rpc: mocks.rpc }) }));

import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { editorCount, editorSeatGate, SeatGate, seatSteps, SeatSync, syncSeats } from './seat-billing';

const ORG = 'org-1';

const orgDb = (roles: string[], org: Record<string, unknown> = { id: ORG, stripe_subscription_id: 'sub_1' }) =>
  fakeDb({ orgs: [org], orgs_members: roles.map((role, i) => ({ org_id: ORG, user_id: `u${i}`, role })) }) as never;

beforeEach(() => {
  mocks.subscription = { itemId: 'si_1', quantity: 1, perEditor: true, status: 'active', endsAt: null, periodEnd: null, interval: null };
  mocks.setQuantity.mockClear();
});

describe('seatSteps', () => {
  it('does nothing when the quantity already matches the editors', () => {
    expect(seatSteps({ quantity: 3, paid: 3, editors: 3 })).toEqual([]);
  });

  it('raises the quantity with a prorated invoice when editors are added', () => {
    expect(seatSteps({ quantity: 1, paid: 1, editors: 3 })).toEqual([{ quantity: 3, proration: 'always_invoice' }]);
  });

  it('lowers the quantity without a refund when editors leave', () => {
    expect(seatSteps({ quantity: 3, paid: 3, editors: 1 })).toEqual([{ quantity: 1, proration: 'none' }]);
  });

  it('restores seats already paid this period before charging for new ones', () => {
    expect(seatSteps({ quantity: 1, paid: 3, editors: 4 })).toEqual([
      { quantity: 3, proration: 'none' },
      { quantity: 4, proration: 'always_invoice' }
    ]);
  });
});

describe('syncSeats', () => {
  it('leaves an org with no subscription alone', async () => {
    expect(await syncSeats(orgDb(['owner', 'developer'], { id: ORG, stripe_subscription_id: null }), ORG)).toBe(SeatSync.Unbilled);
    expect(mocks.setQuantity).not.toHaveBeenCalled();
  });

  it('bills the second and third editor on the subscription item', async () => {
    const outcome = await syncSeats(orgDb(['owner', 'developer', 'admin']), ORG);

    expect(outcome).toBe(SeatSync.Charged);
    expect(mocks.setQuantity).toHaveBeenCalledWith('sub_1', 'si_1', 3, 'always_invoice');
  });

  it('counts viewers as free', async () => {
    expect(await syncSeats(orgDb(['owner', 'viewer', 'viewer']), ORG)).toBe(SeatSync.Unchanged);
    expect(mocks.setQuantity).not.toHaveBeenCalled();
  });

  it('lowers the quantity when editors are removed', async () => {
    mocks.subscription = { ...mocks.subscription, quantity: 3 };

    const outcome = await syncSeats(orgDb(['owner']), ORG);

    expect(outcome).toBe(SeatSync.Synced);
    expect(mocks.setQuantity).toHaveBeenCalledWith('sub_1', 'si_1', 1, 'none');
  });

  it('does not touch a legacy subscription that is not per editor', async () => {
    mocks.subscription = { ...mocks.subscription, perEditor: false };

    expect(await syncSeats(orgDb(['owner', 'developer']), ORG)).toBe(SeatSync.Legacy);
    expect(mocks.setQuantity).not.toHaveBeenCalled();
  });

  it('reports a Stripe failure instead of throwing, the reconcile cron retries', async () => {
    mocks.setQuantity.mockRejectedValueOnce(new Error('stripe down'));
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(await syncSeats(orgDb(['owner', 'developer']), ORG)).toBe(SeatSync.Failed);
  });
});

describe('editorSeatGate', () => {
  it('is free without a subscription', async () => {
    expect(await editorSeatGate(orgDb(['owner'], { id: ORG }), ORG)).toBe(SeatGate.Free);
  });

  it('is charged for an active per-editor subscription', async () => {
    expect(await editorSeatGate(orgDb(['owner']), ORG)).toBe(SeatGate.Charged);
  });

  it.each(['past_due', 'unpaid'])('is past due when the subscription is %s', async (status) => {
    mocks.subscription = { ...mocks.subscription, status };

    expect(await editorSeatGate(orgDb(['owner']), ORG)).toBe(SeatGate.PastDue);
  });
});

describe('editorCount', () => {
  it('counts owners, admins and developers and leaves content editors and viewers out', async () => {
    const db = orgDb(['owner', 'admin', 'developer', 'content_editor', 'viewer', 'content_editor']);

    expect(await editorCount(db, ORG)).toBe(3);
  });
});
