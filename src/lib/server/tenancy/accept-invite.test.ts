import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$lib/server/tenancy/free-org-limit', () => ({ assertFreeOrgLimit: vi.fn(async () => {}) }));
vi.mock('$lib/server/team/seat-billing', () => ({
  SeatGate: { Free: 'free', Charged: 'charged', Included: 'included', PastDue: 'past_due' },
  SeatSync: { Charged: 'charged' },
  editorSeatGate: vi.fn(async () => 'included'),
  syncedOrLogged: vi.fn(async () => 'unchanged')
}));
vi.mock('$lib/server/team/seat-mail', () => ({ tellOwnerOfSeat: vi.fn() }));
vi.mock('$lib/server/core-usage', () => ({ orgIdentify: vi.fn() }));
vi.mock('$lib/server/db/client', () => ({ createServiceRoleDb: vi.fn() }));

const { acceptInviteWith } = await import('./bootstrap');
const { hashInviteToken } = await import('$lib/server/repos/invites');

const NOW = new Date('2026-12-03T12:00:00Z');
const TOKEN = 'secret-token';

type Row = Record<string, unknown>;

function fakeDb({ invite, member }: { invite: Row | null; member?: Row | null }) {
  const writes: { op: string; table: string; row: Row }[] = [];
  const lookups: Row[] = [];
  const db = {
    from(table: string) {
      const chain: Record<string, unknown> = {};
      const self = () => chain;
      Object.assign(chain, {
        select: self,
        neq: self,
        is: self,
        eq: (column: string, value: unknown) => (lookups.push({ table, column, value }), chain),
        maybeSingle: async () => ({ data: table === 'orgs_invites' ? invite : (member ?? null), error: null }),
        single: async () => ({ data: { id: 'new' }, error: null }),
        insert: (row: Row) => (writes.push({ op: 'insert', table, row }), chain),
        update: (row: Row) => (writes.push({ op: 'update', table, row }), chain),
        then: (resolve: (v: unknown) => void) => resolve({ data: null, error: null })
      });
      return chain;
    }
  };
  return { db: db as never, writes, lookups };
}

const baseInvite = (over: Row = {}): Row => ({
  id: 'i1',
  org_id: 'o1',
  email: 'ana@dazero.co',
  role: 'viewer',
  expires_at: '2026-12-10T00:00:00Z',
  accepted_at: null,
  ...over
});

const accept = (db: never, email = 'ana@dazero.co') => acceptInviteWith(db, { token: TOKEN, userId: 'u9', email, now: NOW });

beforeEach(() => vi.clearAllMocks());

describe('accepting an invite', () => {
  it('looks the invite up by the token hash, never by the token', async () => {
    const { db, lookups } = fakeDb({ invite: baseInvite() });

    await accept(db);

    expect(lookups).toContainEqual({ table: 'orgs_invites', column: 'token', value: hashInviteToken(TOKEN) });
  });

  it('adds the member, marks the invite and says the user joined now', async () => {
    const { db, writes } = fakeDb({ invite: baseInvite() });

    const result = await accept(db);

    expect(result).toEqual({ outcome: 'accepted', orgId: 'o1', role: 'viewer', already: false });
    expect(writes).toContainEqual({ op: 'insert', table: 'orgs_members', row: { org_id: 'o1', user_id: 'u9', role: 'viewer' } });
    expect(writes.find((w) => w.table === 'orgs_invites')).toMatchObject({ op: 'update', row: { accepted_at: NOW.toISOString() } });
  });

  it('ties the account that accepted to the referral of that invite', async () => {
    const { db, writes } = fakeDb({ invite: baseInvite() });

    await accept(db);

    expect(writes).toContainEqual({ op: 'update', table: 'referrals', row: { invitee_id: 'u9', accepted_at: NOW.toISOString() } });
  });

  it('says invalid for a token that no row has, which is also what a revoked invite looks like', async () => {
    const { db, writes } = fakeDb({ invite: null });

    expect(await accept(db)).toEqual({ outcome: 'invalid' });
    expect(writes).toEqual([]);
  });

  it('says expired for an invite past its date, and adds no one', async () => {
    const { db, writes } = fakeDb({ invite: baseInvite({ expires_at: '2026-12-01T00:00:00Z' }) });

    expect(await accept(db)).toEqual({ outcome: 'expired' });
    expect(writes).toEqual([]);
  });

  it('says used when someone else already accepted it', async () => {
    const { db, writes } = fakeDb({ invite: baseInvite({ accepted_at: '2026-12-02T00:00:00Z' }) });

    expect(await accept(db)).toEqual({ outcome: 'used' });
    expect(writes).toEqual([]);
  });

  it('says wrong_email when the invite was sent to another address', async () => {
    const { db, writes } = fakeDb({ invite: baseInvite() });

    expect(await accept(db, 'other@dazero.co')).toEqual({ outcome: 'wrong_email' });
    expect(writes).toEqual([]);
  });

  it('lands an existing member in the team and says they were already in', async () => {
    const { db, writes } = fakeDb({ invite: baseInvite({ accepted_at: '2026-12-02T00:00:00Z' }), member: { role: 'developer' } });

    expect(await accept(db)).toEqual({ outcome: 'accepted', orgId: 'o1', role: 'developer', already: true });
    expect(writes).toEqual([]);
  });

  it('lets an existing member through even when the old invite has expired', async () => {
    const { db } = fakeDb({ invite: baseInvite({ expires_at: '2026-12-01T00:00:00Z' }), member: { role: 'viewer' } });

    expect(await accept(db)).toMatchObject({ outcome: 'accepted', already: true });
  });

  it('lets anyone with the link join as a viewer and keeps the link usable', async () => {
    const { db, writes } = fakeDb({ invite: baseInvite({ email: '*', expires_at: '2027-12-03T00:00:00Z' }) });

    const result = await accept(db, 'anyone@else.com');

    expect(result).toEqual({ outcome: 'accepted', orgId: 'o1', role: 'viewer', already: false });
    expect(writes.some((w) => w.table === 'orgs_invites')).toBe(false);
  });

  it('says expired for an expired invite link', async () => {
    const { db } = fakeDb({ invite: baseInvite({ email: '*', expires_at: '2026-12-01T00:00:00Z' }) });

    expect(await accept(db, 'anyone@else.com')).toEqual({ outcome: 'expired' });
  });
});
