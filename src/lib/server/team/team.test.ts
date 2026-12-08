import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OrgRoleName } from '$lib/org-roles';

const repo = vi.hoisted(() => ({
  memberRole: vi.fn(),
  listMembers: vi.fn(),
  setOrgName: vi.fn(),
  orgName: vi.fn(),
  listInvites: vi.fn()
}));

const referrals = vi.hoisted(() => ({ recordInvite: vi.fn(async () => {}) }));

vi.mock('$lib/server/repos/orgs', () => ({
  memberRole: repo.memberRole,
  listMembers: repo.listMembers,
  setOrgName: repo.setOrgName,
  orgName: repo.orgName,
  removeMember: vi.fn(),
  setMemberRole: vi.fn(),
  handOverOrg: vi.fn()
}));
vi.mock('$lib/server/repos/invites', () => ({
  LINK_EXPIRES_IN_DAYS: 365,
  LINK_INVITE_EMAIL: '*',
  listInvites: repo.listInvites,
  createInvite: vi.fn(),
  deleteLinkInvite: vi.fn(),
  renewInvite: vi.fn(),
  revokeInvite: vi.fn()
}));
vi.mock('$lib/server/team/seat-billing', () => ({
  SeatGate: { Free: 'free', Charged: 'charged', Included: 'included', PastDue: 'past_due' },
  editorSeatGate: vi.fn(),
  seatStatus: vi.fn(async () => null),
  syncedOrLogged: vi.fn()
}));
vi.mock('$lib/server/referrals/referrals', () => ({ recordInvite: referrals.recordInvite }));
vi.mock('$lib/server/tenancy/landing', () => ({ INVITE_PARAM: 'invite_token' }));
vi.mock('$lib/server/product-events/track', () => ({ ProductEvent: { TeamInviteSent: 'x' }, track: vi.fn() }));

const { listTeam, runTeamOp, TeamOp, TeamRefusal } = await import('./team');
const { createInvite } = await import('$lib/server/repos/invites');
const { editorSeatGate } = await import('$lib/server/team/seat-billing');

const ctx = { db: {}, writer: { tag: 'writer' }, userId: 'u1', orgId: 'o1', origin: 'https://oh.feega.app', mail: vi.fn() } as never;

beforeEach(() => {
  vi.clearAllMocks();
});

describe('rename team', () => {
  it('lets the owner rename and trims the name', async () => {
    repo.memberRole.mockResolvedValue(OrgRoleName.Owner);

    const result = await runTeamOp(ctx, { op: TeamOp.Rename, name: '  Acme Design  ' });

    expect(result).toEqual({ ok: true, data: { name: 'Acme Design' } });
    expect(repo.setOrgName).toHaveBeenCalledWith({ tag: 'writer' }, { orgId: 'o1', name: 'Acme Design' });
  });

  it.each([OrgRoleName.Admin, OrgRoleName.Developer, OrgRoleName.Viewer])('refuses %s', async (role) => {
    repo.memberRole.mockResolvedValue(role);

    const result = await runTeamOp(ctx, { op: TeamOp.Rename, name: 'Acme' });

    expect(result).toMatchObject({ ok: false, refusal: TeamRefusal.Forbidden });
    expect(repo.setOrgName).not.toHaveBeenCalled();
  });

  it('refuses a blank name', async () => {
    repo.memberRole.mockResolvedValue(OrgRoleName.Owner);

    const result = await runTeamOp(ctx, { op: TeamOp.Rename, name: '   ' });

    expect(result).toMatchObject({ ok: false, refusal: TeamRefusal.InvalidName });
    expect(repo.setOrgName).not.toHaveBeenCalled();
  });

  it('refuses a name longer than 80 characters', async () => {
    repo.memberRole.mockResolvedValue(OrgRoleName.Owner);

    const result = await runTeamOp(ctx, { op: TeamOp.Rename, name: 'a'.repeat(81) });

    expect(result).toMatchObject({ ok: false, refusal: TeamRefusal.InvalidName });
  });

  it('refuses a non member', async () => {
    repo.memberRole.mockResolvedValue(null);

    const result = await runTeamOp(ctx, { op: TeamOp.Rename, name: 'Acme' });

    expect(result).toMatchObject({ ok: false, refusal: TeamRefusal.NotMember });
  });
});

describe('team listing', () => {
  const invite = (id: string, email: string, status: string) => ({ id, email, role: 'viewer', status, expiresAt: '2026-12-10T00:00:00Z', createdAt: '2026-12-03T00:00:00Z' });

  it('lists pending and expired email invites, so an expired one can be resent', async () => {
    repo.memberRole.mockResolvedValue(OrgRoleName.Owner);
    repo.listMembers.mockResolvedValue([]);
    repo.listInvites.mockResolvedValue([invite('a', 'a@x.co', 'pending'), invite('b', 'b@x.co', 'expired'), invite('c', 'c@x.co', 'accepted'), invite('d', '*', 'pending')]);

    const team = await listTeam(ctx);

    expect(team?.invites.map((i) => i.id)).toEqual(['a', 'b']);
    expect(team?.linkActive).toBe(true);
  });

  it('hides invites from a viewer', async () => {
    repo.memberRole.mockResolvedValue(OrgRoleName.Viewer);
    repo.listMembers.mockResolvedValue([]);

    const team = await listTeam(ctx);

    expect(team?.invites).toEqual([]);
    expect(repo.listInvites).not.toHaveBeenCalled();
  });
});

describe('invite records the referral', () => {
  it('ties the invite to who sent it, with the writer client', async () => {
    repo.memberRole.mockResolvedValue(OrgRoleName.Owner);
    repo.listMembers.mockResolvedValue([]);
    repo.orgName.mockResolvedValue('Acme');
    vi.mocked(editorSeatGate).mockResolvedValue('included' as never);
    vi.mocked(createInvite).mockResolvedValue({ invite: { id: 'i1' }, token: 't' } as never);

    const result = await runTeamOp({ ...(ctx as object), mail: async () => true } as never, { op: TeamOp.Invite, email: 'Ada@Example.com', role: 'developer' });

    expect(result.ok).toBe(true);
    expect(referrals.recordInvite).toHaveBeenCalledWith({ tag: 'writer' }, { inviterId: 'u1', orgId: 'o1', email: 'ada@example.com', inviteId: 'i1' });
  });

  it('records nothing when the invite is refused', async () => {
    repo.memberRole.mockResolvedValue(OrgRoleName.Owner);

    await runTeamOp(ctx, { op: TeamOp.Invite, email: 'not-an-email', role: 'developer' });

    expect(referrals.recordInvite).not.toHaveBeenCalled();
  });
});
