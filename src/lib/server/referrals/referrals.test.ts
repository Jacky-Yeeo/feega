import { describe, expect, it, vi } from 'vitest';
import { ProductEvent } from '$lib/server/product-events/track';
import { markAccepted, qualifyOnOpen, recordInvite } from './referrals';

type Call = [string, ...unknown[]];

function fakeDb(result: { data?: unknown; error?: { code: string; message: string } | null }) {
  const calls: Call[] = [];
  const chain: Record<string, unknown> = {};
  const step = (name: string) => (...args: unknown[]) => (calls.push([name, ...args]), chain);
  for (const name of ['insert', 'update', 'eq', 'neq', 'is', 'not', 'select']) {
    chain[name] = step(name);
  }
  chain.then = (resolve: (value: unknown) => unknown) => resolve({ data: result.data ?? null, error: result.error ?? null });

  return { db: { from: (table: string) => (calls.push(['from', table]), chain) } as never, calls };
}

const INVITE = { inviterId: 'u1', orgId: 'o1', email: ' Ada@Example.com ', inviteId: 'i1' };

describe('recordInvite', () => {
  it('stores who invited which email, lowercased, tied to the invite', async () => {
    const { db, calls } = fakeDb({});

    await recordInvite(db, INVITE);

    expect(calls).toContainEqual(['from', 'referrals']);
    expect(calls).toContainEqual(['insert', { inviter_id: 'u1', org_id: 'o1', invitee_email: 'ada@example.com', invite_id: 'i1' }]);
  });

  it('keeps the first inviter when the email was invited before', async () => {
    await expect(recordInvite(fakeDb({ error: { code: '23505', message: 'duplicate' } }).db, INVITE)).resolves.toBeUndefined();
  });

  it('lets the invite go on while the table does not exist', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    await expect(recordInvite(fakeDb({ error: { code: '42P01', message: 'no table' } }).db, INVITE)).resolves.toBeUndefined();
    warn.mockRestore();
  });
});

describe('recordInvite failing', () => {
  it('never breaks the invite when the client throws', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    await expect(recordInvite({} as never, INVITE)).resolves.toBeUndefined();
    warn.mockRestore();
  });
});

describe('markAccepted', () => {
  it('ties the account that accepted to the referral of that invite, once', async () => {
    const { db, calls } = fakeDb({});

    await markAccepted(db, { inviteId: 'i1', userId: 'u2', now: new Date('2026-12-08T10:00:00Z') });

    expect(calls).toContainEqual(['update', { invitee_id: 'u2', accepted_at: '2026-12-08T10:00:00.000Z' }]);
    expect(calls).toContainEqual(['eq', 'invite_id', 'i1']);
    expect(calls).toContainEqual(['is', 'accepted_at', null]);
  });

  it('never ties the inviter to their own referral', async () => {
    const { db, calls } = fakeDb({});

    await markAccepted(db, { inviteId: 'i1', userId: 'u1' });

    expect(calls).toContainEqual(['neq', 'inviter_id', 'u1']);
  });
});

describe('qualifyOnOpen', () => {
  it('qualifies only an accepted, unqualified referral of the account that opened the editor', async () => {
    const { db, calls } = fakeDb({ data: [] });

    await qualifyOnOpen(db, 'u2', vi.fn(async () => {}));

    expect(calls).toContainEqual(['eq', 'invitee_id', 'u2']);
    expect(calls).toContainEqual(['not', 'accepted_at', 'is', null]);
    expect(calls).toContainEqual(['is', 'qualified_at', null]);
  });

  it('tells the inviter side with one event per qualified referral', async () => {
    const events = vi.fn(async () => {});
    const { db } = fakeDb({ data: [{ inviter_id: 'u1', org_id: 'o1' }] });

    const count = await qualifyOnOpen(db, 'u2', events);

    expect(count).toBe(1);
    expect(events).toHaveBeenCalledWith(ProductEvent.ReferralQualified, { userId: 'u2', orgId: 'o1' }, { inviter_id: 'u1' });
  });

  it('counts nothing when there is no referral, or the table is missing', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const events = vi.fn(async () => {});

    expect(await qualifyOnOpen(fakeDb({ data: [] }).db, 'u2', events)).toBe(0);
    expect(await qualifyOnOpen(fakeDb({ error: { code: '42P01', message: 'no table' } }).db, 'u2', events)).toBe(0);
    expect(events).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});
