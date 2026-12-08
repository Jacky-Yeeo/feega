import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isRedirect } from '@sveltejs/kit';

const repo = vi.hoisted(() => ({
  listMemberships: vi.fn(),
  memberRole: vi.fn(),
  listMembers: vi.fn(),
  removeMember: vi.fn(),
  setMemberRole: vi.fn(),
  handOverOrg: vi.fn(),
  orgName: vi.fn(),
  setOrgName: vi.fn(),
  listInvites: vi.fn(),
  createInvite: vi.fn(),
  deleteLinkInvite: vi.fn(),
  renewInvite: vi.fn(),
  revokeInvite: vi.fn(),
  seatStatus: vi.fn(),
  planOf: vi.fn(),
  editorSeatGate: vi.fn(),
  syncedOrLogged: vi.fn(),
  mail: vi.fn(async () => true)
}));

vi.mock('$lib/server/repos/orgs', () => ({
  listMemberships: repo.listMemberships,
  memberRole: repo.memberRole,
  listMembers: repo.listMembers,
  removeMember: repo.removeMember,
  setMemberRole: repo.setMemberRole,
  handOverOrg: repo.handOverOrg,
  orgName: repo.orgName,
  setOrgName: repo.setOrgName
}));
vi.mock('$lib/server/repos/invites', () => ({
  LINK_EXPIRES_IN_DAYS: 365,
  LINK_INVITE_EMAIL: '*',
  listInvites: repo.listInvites,
  createInvite: repo.createInvite,
  deleteLinkInvite: repo.deleteLinkInvite,
  renewInvite: repo.renewInvite,
  revokeInvite: repo.revokeInvite
}));
vi.mock('$lib/server/team/seat-billing', () => ({
  SeatGate: { Free: 'free', Charged: 'charged', Included: 'included', PastDue: 'past_due' },
  SeatBilling: { Free: 'free', PerEditor: 'per_editor', Legacy: 'legacy', Unknown: 'unknown' },
  seatStatus: repo.seatStatus,
  editorSeatGate: repo.editorSeatGate,
  syncedOrLogged: repo.syncedOrLogged
}));
vi.mock('$lib/server/cloud/plan', () => ({
  PlanState: { SoloFree: 'solo_free', TeamUnpaid: 'team_unpaid', TeamPaid: 'team_paid', Bypass: 'bypass' },
  planOf: repo.planOf,
  isBypassOrg: () => false
}));
vi.mock('$lib/server/team/writer', () => ({ teamWriter: () => ({ tag: 'writer' }) }));
vi.mock('$lib/server/team/invite-mail', () => ({ inviteMailer: () => repo.mail }));
vi.mock('$lib/server/repos/profiles', () => ({ ensureProfile: async () => ({ name: 'Marta Rossi', email: 'marta@dazero.co' }) }));
vi.mock('$lib/server/product-events/track', () => ({ ProductEvent: { TeamInviteSent: 'sent' }, track: vi.fn() }));
vi.mock('$lib/server/tenancy/landing', () => ({ INVITE_PARAM: 'invite_token' }));
vi.mock('$lib/server/app-url', () => ({ appOrigin: () => 'https://oh.feega.app' }));

const { load, actions } = await import('./+page.server');

const USER = { id: 'u1', email: 'marta@dazero.co' };
const ORG = { id: 'o1', name: 'Acme Design', slug: 'acme' };
const MEMBERS = [
  { userId: 'u1', role: 'owner', email: 'marta@dazero.co', name: 'Marta Rossi' },
  { userId: 'u2', role: 'viewer', email: 'luca@dazero.co', name: null }
];
const FREE_SEATS = { editors: 1, paid: false, billing: 'free', pastDue: false, unpaid: false, grandfathered: false, endsAt: null, renewsAt: null, interval: null, pricePerEditor: 15, seatsPaid: null, seatsPaidUntil: null };

function event(form: Record<string, string> = {}, { signedIn = true, org = 'o1' }: { signedIn?: boolean; org?: string | null } = {}) {
  const body = new FormData();
  for (const [key, value] of Object.entries(form)) {
    body.set(key, value);
  }
  return {
    request: new Request('https://oh.feega.app/app/team', { method: 'POST', body }),
    url: new URL('https://oh.feega.app/app/team'),
    cookies: { get: (name: string) => (name === 'dz-org' ? (org ?? undefined) : undefined) },
    locals: { safeGetSession: async () => ({ session: signedIn ? {} : null, user: signedIn ? USER : null }), db: async () => ({ tag: 'user-db' }) }
  } as never;
}

const act = (name: keyof typeof actions, form: Record<string, string> = {}) => (actions[name] as (e: never) => Promise<Record<string, unknown>>)(event(form));

function asRole(role: string) {
  repo.memberRole.mockImplementation(async (_db: unknown, { userId }: { userId: string }) => (userId === 'u1' ? role : (MEMBERS.find((m) => m.userId === userId)?.role ?? null)));
}

beforeEach(() => {
  vi.resetAllMocks();
  repo.mail.mockResolvedValue(true);
  repo.listMemberships.mockResolvedValue([{ org: ORG, role: 'owner' }]);
  repo.listMembers.mockResolvedValue(MEMBERS);
  repo.listInvites.mockResolvedValue([]);
  repo.seatStatus.mockResolvedValue(FREE_SEATS);
  repo.planOf.mockResolvedValue({ state: 'solo_free', editors: 1, seats: 0 });
  repo.editorSeatGate.mockResolvedValue('included');
  repo.orgName.mockResolvedValue('Acme Design');
  repo.createInvite.mockResolvedValue({ invite: { id: 'i1' }, token: 'tok' });
  repo.renewInvite.mockResolvedValue({ email: 'ana@dazero.co', role: 'viewer', token: 'tok2' });
  asRole('owner');
});

describe('team page load', () => {
  it('sends a signed-out visitor to sign in', async () => {
    const error = await (load as (e: never) => Promise<unknown>)(event({}, { signedIn: false })).catch((e: unknown) => e);

    expect(isRedirect(error)).toBe(true);
  });

  it('returns the team, the permissions of an owner and the solo plan', async () => {
    const data = (await (load as (e: never) => Promise<any>)(event())) as any;

    expect(data.org).toEqual({ id: 'o1', name: 'Acme Design' });
    expect(data.members.map((m: { email: string }) => m.email)).toEqual(['marta@dazero.co', 'luca@dazero.co']);
    expect(data.can).toEqual({ invite: true, manageMembers: true, rename: true, transfer: true, leave: false, billing: true });
    expect(data.plan).toMatchObject({ plan: 'solo', editors: 1 });
    expect(data.assignable).toEqual(['admin', 'developer', 'content_editor', 'viewer']);
  });

  it('reads a viewer as read only and hides the invites', async () => {
    repo.listMemberships.mockResolvedValue([{ org: ORG, role: 'viewer' }]);
    asRole('viewer');

    const data = (await (load as (e: never) => Promise<any>)(event())) as any;

    expect(data.can).toEqual({ invite: false, manageMembers: false, rename: false, transfer: false, leave: true, billing: false });
    expect(data.invites).toEqual([]);
    expect(repo.listInvites).not.toHaveBeenCalled();
  });

  it('lists the other teams of the user so the page can switch', async () => {
    repo.listMemberships.mockResolvedValue([{ org: ORG, role: 'owner' }, { org: { id: 'o2', name: 'Side', slug: 'side' }, role: 'viewer' }]);

    const data = (await (load as (e: never) => Promise<any>)(event())) as any;

    expect(data.workspaces).toEqual([{ id: 'o1', name: 'Acme Design' }, { id: 'o2', name: 'Side' }]);
  });

  it('follows the chosen team cookie', async () => {
    repo.listMemberships.mockResolvedValue([{ org: ORG, role: 'owner' }, { org: { id: 'o2', name: 'Side', slug: 'side' }, role: 'viewer' }]);
    repo.memberRole.mockResolvedValue('viewer');

    const data = (await (load as (e: never) => Promise<any>)(event({}, { org: 'o2' }))) as any;

    expect(data.org.id).toBe('o2');
    expect(data.role).toBe('viewer');
  });

  it.each([
    ['one editor and no subscription', { state: 'solo_free', editors: 1, seats: 0 }, 'solo'],
    ['two editors on a subscription', { state: 'team_paid', editors: 2, seats: 2 }, 'team'],
    ['two editors and no subscription', { state: 'team_unpaid', editors: 2, seats: 0 }, 'needs_payment'],
    ['an org on the Cloud bypass list', { state: 'bypass', editors: 3, seats: 0 }, 'team']
  ])('shows the plan for %s', async (_name, plan, expected) => {
    repo.planOf.mockResolvedValue(plan);

    const data = (await (load as (e: never) => Promise<any>)(event())) as any;

    expect(data.plan.plan).toBe(expected);
  });

  it('keeps the page up when the seat state cannot be read', async () => {
    repo.seatStatus.mockRejectedValue(new Error('stripe down'));

    const data = (await (load as (e: never) => Promise<any>)(event())) as any;

    expect(data.plan.plan).toBe('solo');
  });
});

describe('team page actions', () => {
  it('invites by email with a role and reports the mail went out', async () => {
    const result = await act('invite', { email: 'Ana@Dazero.co', role: 'viewer' });

    expect(result).toMatchObject({ done: 'invite', email_sent: true });
    expect(repo.createInvite).toHaveBeenCalledWith({ tag: 'writer' }, expect.objectContaining({ orgId: 'o1', email: 'ana@dazero.co', role: 'viewer' }));
    expect(repo.mail).toHaveBeenCalledWith(expect.objectContaining({ to: 'ana@dazero.co', role: 'viewer', orgName: 'Acme Design' }));
  });

  it('hands back the link when the mail did not go out', async () => {
    repo.mail.mockResolvedValue(false);

    const result = await act('invite', { email: 'ana@dazero.co', role: 'viewer' });

    expect(result).toMatchObject({ done: 'invite', email_sent: false, accept_url: 'https://oh.feega.app/login?invite_token=tok' });
  });

  it('refuses an invalid email with a 400', async () => {
    const result = await act('invite', { email: 'nope', role: 'viewer' });

    expect(result).toMatchObject({ status: 400, data: { error: 'invalid_email', op: 'invite' } });
    expect(repo.createInvite).not.toHaveBeenCalled();
  });

  it('refuses a viewer who tries to invite with a 403', async () => {
    asRole('viewer');

    const result = await act('invite', { email: 'ana@dazero.co', role: 'viewer' });

    expect(result).toMatchObject({ status: 403, data: { error: 'forbidden' } });
    expect(repo.createInvite).not.toHaveBeenCalled();
  });

  it('refuses someone who is already a member with a 409', async () => {
    const result = await act('invite', { email: 'luca@dazero.co', role: 'viewer' });

    expect(result).toMatchObject({ status: 409, data: { error: 'already_member' } });
  });

  it('answers seats_required with the editors the team would need when the free editor seat is taken', async () => {
    repo.editorSeatGate.mockResolvedValue('free');
    repo.seatStatus.mockResolvedValue({ ...FREE_SEATS, editors: 1 });

    const result = await act('invite', { email: 'ana@dazero.co', role: 'developer' });

    expect(result).toMatchObject({ status: 402, data: { error: 'seats_required', needed: 2, op: 'invite' } });
    expect(repo.createInvite).not.toHaveBeenCalled();
  });

  it('asks the owner to pay when a past due team adds an editor', async () => {
    repo.editorSeatGate.mockResolvedValue('past_due');

    const result = await act('invite', { email: 'ana@dazero.co', role: 'developer' });

    expect(result).toMatchObject({ status: 402, data: { error: 'past_due' } });
  });

  it('resends and revokes an invite', async () => {
    expect(await act('resend', { inviteId: 'i1' })).toMatchObject({ done: 'resend_invite', email_sent: true });
    expect(await act('revoke', { inviteId: 'i1' })).toMatchObject({ done: 'revoke_invite' });
    expect(repo.revokeInvite).toHaveBeenCalledWith({ tag: 'user-db' }, { orgId: 'o1', inviteId: 'i1' });
  });

  it('answers 404 when the invite to resend is gone', async () => {
    repo.renewInvite.mockResolvedValue(null);

    expect(await act('resend', { inviteId: 'gone' })).toMatchObject({ status: 404, data: { error: 'not_found' } });
  });

  it('creates the invite link and returns it once', async () => {
    const result = await act('enableLink');

    expect(result).toMatchObject({ done: 'invite_link', url: 'https://oh.feega.app/login?invite_token=tok', role: 'viewer' });
  });

  it('disables the invite link', async () => {
    expect(await act('disableLink')).toMatchObject({ done: 'disable_invite_link' });
    expect(repo.deleteLinkInvite).toHaveBeenCalledWith({ tag: 'user-db' }, 'o1');
  });

  it('changes a role, refuses an unknown one and protects the owner', async () => {
    expect(await act('setRole', { userId: 'u2', role: 'admin' })).toMatchObject({ done: 'set_role' });
    expect(repo.setMemberRole).toHaveBeenCalledWith({ tag: 'writer' }, { orgId: 'o1', userId: 'u2', role: 'admin' });

    expect(await act('setRole', { userId: 'u2', role: 'owner' })).toMatchObject({ status: 400, data: { error: 'invalid_role' } });
    expect(await act('setRole', { userId: 'u1', role: 'viewer' })).toMatchObject({ status: 403, data: { error: 'owner_protected' } });
  });

  it('refuses a role change from a member with a 403', async () => {
    asRole('developer');

    expect(await act('setRole', { userId: 'u2', role: 'admin' })).toMatchObject({ status: 403 });
    expect(repo.setMemberRole).not.toHaveBeenCalled();
  });

  it('removes a member but never yourself or the owner', async () => {
    expect(await act('remove', { userId: 'u2' })).toMatchObject({ done: 'remove_member' });
    expect(repo.removeMember).toHaveBeenCalledWith({ tag: 'user-db' }, { orgId: 'o1', userId: 'u2' });

    expect(await act('remove', { userId: 'u1' })).toMatchObject({ status: 400, data: { error: 'self' } });
  });

  it('lets a non owner leave and sends them to the dashboard', async () => {
    asRole('developer');

    const error = await act('leave').catch((e: unknown) => e);

    expect(isRedirect(error)).toBe(true);
    expect((error as { location: string }).location).toBe('/app');
    expect(repo.removeMember).toHaveBeenCalledWith({ tag: 'user-db' }, { orgId: 'o1', userId: 'u1' });
  });

  it('does not let the owner leave', async () => {
    expect(await act('leave')).toMatchObject({ status: 403, data: { error: 'forbidden' } });
    expect(repo.removeMember).not.toHaveBeenCalled();
  });

  it('transfers ownership only from the owner', async () => {
    expect(await act('transfer', { userId: 'u2' })).toMatchObject({ done: 'transfer_ownership' });
    expect(repo.handOverOrg).toHaveBeenCalled();

    repo.handOverOrg.mockClear();
    asRole('admin');

    expect(await act('transfer', { userId: 'u2' })).toMatchObject({ status: 403 });
    expect(repo.handOverOrg).not.toHaveBeenCalled();
  });

  it('renames the team and refuses a blank name', async () => {
    expect(await act('rename', { name: ' Acme Studio ' })).toMatchObject({ done: 'rename', name: 'Acme Studio' });
    expect(repo.setOrgName).toHaveBeenCalledWith({ tag: 'writer' }, { orgId: 'o1', name: 'Acme Studio' });

    expect(await act('rename', { name: '  ' })).toMatchObject({ status: 400, data: { error: 'invalid_name' } });
  });

  it.each(['admin', 'developer', 'viewer'])('refuses a rename from %s', async (role) => {
    asRole(role);

    expect(await act('rename', { name: 'Mine' })).toMatchObject({ status: 403 });
    expect(repo.setOrgName).not.toHaveBeenCalled();
  });

  it('renames the org of the membership, never one named in the form', async () => {
    await act('rename', { name: 'Acme Studio', orgId: 'other-org', org_id: 'other-org' });

    expect(repo.setOrgName).toHaveBeenCalledWith({ tag: 'writer' }, { orgId: 'o1', name: 'Acme Studio' });
  });

  it('refuses every action to a user who is not in the chosen team', async () => {
    repo.memberRole.mockResolvedValue(null);

    expect(await act('rename', { name: 'Mine' })).toMatchObject({ status: 404, data: { error: 'not_member' } });
  });
});
