import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  env: {} as Record<string, string | undefined>,
  roles: {} as Record<string, string>,
  members: [] as { userId: string; role: string; email: string; name: string | null }[],
  created: [] as { role: string; email: string }[],
  roleWrites: [] as { userId: string; role: string }[],
  handovers: [] as { fromRole: string }[],
  synced: vi.fn(async () => 'synced')
}));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));
vi.mock('$lib/server/product-events/track', () => ({ ProductEvent: { TeamInviteSent: 'team_invite_sent' }, track: async () => {} }));
vi.mock('$lib/server/stripe', () => ({ cloudSeatCount: async () => 0 }));
vi.mock('$lib/server/repos/orgs', async (original) => ({
  ...(await original<object>()),
  memberRole: async (_db: unknown, { userId }: { userId: string }) => mocks.roles[userId] ?? null,
  listMembers: async () => mocks.members,
  orgName: async () => 'Acme',
  setMemberRole: async (_db: unknown, input: { userId: string; role: string }) => void mocks.roleWrites.push(input),
  removeMember: async () => {},
  handOverOrg: async (_db: unknown, input: { fromRole: string }) => void mocks.handovers.push(input)
}));
vi.mock('$lib/server/repos/invites', async (original) => ({
  ...(await original<object>()),
  listInvites: async () => [],
  createInvite: async (_db: unknown, input: { role: string; email: string }) => {
    mocks.created.push(input);
    return { invite: { id: 'inv-1' }, token: 'tok' };
  },
  deleteLinkInvite: async () => {},
  renewInvite: async () => null,
  revokeInvite: async () => {}
}));
vi.mock('$lib/server/team/seat-billing', async (original) => ({ ...(await original<object>()), syncedOrLogged: mocks.synced }));

import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { runTeamOp, TeamOp, TeamRefusal, type TeamCtx } from './team';

const ORG = 'org-1';

function ctx(userId = 'owner-1', orgRows: Record<string, unknown>[] = [{ id: ORG }]): TeamCtx {
  const db = fakeDb({ orgs: orgRows, orgs_members: [] }) as never;
  return { db, writer: db, userId, orgId: ORG, origin: 'https://oh.feega.app', mail: async () => true };
}

const bypass = () => (mocks.env.CLOUD_ORG_IDS = ORG);

beforeEach(() => {
  for (const key of Object.keys(mocks.env)) {
    delete mocks.env[key];
  }
  mocks.roles = { 'owner-1': 'owner', 'admin-1': 'admin', 'viewer-1': 'viewer' };
  mocks.members = [{ userId: 'owner-1', role: 'owner', email: 'owner@x.co', name: null }];
  mocks.created.length = 0;
  mocks.roleWrites.length = 0;
  mocks.handovers.length = 0;
  mocks.synced.mockClear();
});

describe('editor seats on a team without a subscription', () => {
  it('refuses to invite a second editor and says how many editors it would take', async () => {
    const result = await runTeamOp(ctx(), { op: TeamOp.Invite, email: 'ada@x.co', role: 'developer' });

    expect(result).toMatchObject({ ok: false, refusal: TeamRefusal.SeatLimit, detail: { limit: 1, editors_needed: 2 } });
    expect(mocks.created).toEqual([]);
  });

  it('invites a viewer for free', async () => {
    const result = await runTeamOp(ctx(), { op: TeamOp.Invite, email: 'ada@x.co', role: 'viewer' });

    expect(result.ok).toBe(true);
    expect(mocks.created).toEqual([{ orgId: ORG, email: 'ada@x.co', role: 'viewer', invitedBy: 'owner-1' }]);
  });

  it('refuses to turn a viewer into an editor', async () => {
    mocks.members = [...mocks.members, { userId: 'viewer-1', role: 'viewer', email: 'v@x.co', name: null }];

    const result = await runTeamOp(ctx(), { op: TeamOp.SetRole, userId: 'viewer-1', role: 'developer' });

    expect(result).toMatchObject({ ok: false, refusal: TeamRefusal.SeatLimit });
    expect(mocks.roleWrites).toEqual([]);
  });

  it('only ever hands an invite link out as a viewer', async () => {
    const result = await runTeamOp(ctx(), { op: TeamOp.InviteLink });

    expect(result).toMatchObject({ ok: true, data: { role: 'viewer' } });
    expect(mocks.created[0]).toMatchObject({ role: 'viewer' });
  });
});

describe('editor seats on an org on the Cloud bypass list', () => {
  it('invites an editor without a subscription', async () => {
    bypass();

    const result = await runTeamOp(ctx(), { op: TeamOp.Invite, email: 'ada@x.co', role: 'developer' });

    expect(result.ok).toBe(true);
    expect(mocks.created[0]).toMatchObject({ role: 'developer' });
  });

  it('promotes a viewer to editor', async () => {
    bypass();
    mocks.members = [...mocks.members, { userId: 'viewer-1', role: 'viewer', email: 'v@x.co', name: null }];

    const result = await runTeamOp(ctx(), { op: TeamOp.SetRole, userId: 'viewer-1', role: 'developer' });

    expect(result.ok).toBe(true);
    expect(mocks.roleWrites).toEqual([{ orgId: ORG, userId: 'viewer-1', role: 'developer' }]);
  });

  it('hands the org over and keeps the former owner as an admin', async () => {
    bypass();
    mocks.roles['viewer-1'] = 'viewer';

    const result = await runTeamOp(ctx(), { op: TeamOp.TransferOwnership, userId: 'viewer-1' });

    expect(result.ok).toBe(true);
    expect(mocks.handovers).toEqual([{ orgId: ORG, from: 'owner-1', to: 'viewer-1', fromRole: 'admin' }]);
  });
});

describe('editor seats on a subscribed team', () => {
  const subscribed = [{ id: ORG, stripe_subscription_id: 'sub_1' }];

  beforeEach(() => {
    vi.doMock('$lib/server/stripe', () => ({ seatSubscription: async () => ({ itemId: 'si_1', quantity: 1, perEditor: true, status: 'active' }), cloudSeatCount: async () => 1 }));
  });

  it('lets the owner add an editor', async () => {
    const result = await runTeamOp(ctx('owner-1', subscribed), { op: TeamOp.Invite, email: 'ada@x.co', role: 'developer' });

    expect(result.ok).toBe(true);
  });

  it('lets the admin add a billed seat: admins hold billing', async () => {
    const result = await runTeamOp(ctx('admin-1', subscribed), { op: TeamOp.Invite, email: 'ada@x.co', role: 'developer' });

    expect(result.ok).toBe(true);
  });
});
