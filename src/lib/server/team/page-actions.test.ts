import { beforeEach, describe, expect, it, vi } from 'vitest';

const team = vi.hoisted(() => ({ runTeamOp: vi.fn() }));

vi.mock('$lib/server/team/team', async (importOriginal) => ({ ...(await importOriginal<typeof import('$lib/server/team/team')>()), runTeamOp: team.runTeamOp }));
vi.mock('$lib/server/team/page', () => ({
  signedInUser: async () => ({ db: {}, user: { id: 'u1', email: 'a@dazero.co' } }),
  currentTeam: async () => ({ membership: { org: { id: 'o1' }, role: 'owner' }, memberships: [] })
}));
vi.mock('$lib/server/repos/profiles', () => ({ ensureProfile: async () => ({ name: 'A' }) }));
vi.mock('$lib/server/repos/orgs', () => ({ listMembers: async () => [] }));
vi.mock('$lib/server/team/writer', () => ({ teamWriter: () => ({}) }));
vi.mock('$lib/server/team/invite-mail', () => ({ inviteMailer: () => async () => true }));
vi.mock('$lib/server/app-url', () => ({ appOrigin: () => 'https://oh.feega.app' }));
vi.mock('$lib/server/tenancy/landing', () => ({ INVITE_PARAM: 'invite_token' }));

const { REQUESTS, runTeamAction } = await import('./page-actions');

function event(form: Record<string, string>) {
  const body = new FormData();
  Object.entries(form).forEach(([key, value]) => body.set(key, value));
  return { request: new Request('https://oh.feega.app/app/team', { method: 'POST', body }), url: new URL('https://oh.feega.app/app/team'), cookies: { get: () => undefined }, locals: {} } as never;
}

beforeEach(() => {
  team.runTeamOp.mockReset();
});

describe('seats_required from the plan rule', () => {
  it('passes the needed editors on with a 402', async () => {
    team.runTeamOp.mockResolvedValue({ ok: false, refusal: 'seats_required', detail: { limit: 1, needed: 3, message: 'Adding a second editor starts the Team plan' } });

    const result = await runTeamAction(REQUESTS.invite)(event({ email: 'a@b.co', role: 'developer' }));

    expect(result).toMatchObject({ status: 402, data: { error: 'seats_required', op: 'invite', needed: 3, message: 'Adding a second editor starts the Team plan' } });
  });
});

describe('seat_limit from the free seat rule', () => {
  it('reads the editors needed from the detail and answers seats_required', async () => {
    team.runTeamOp.mockResolvedValue({ ok: false, refusal: 'seat_limit', detail: { limit: 1, editors_needed: 2, message: 'Free teams have 1 editor' } });

    const result = await runTeamAction(REQUESTS.invite)(event({ email: 'a@b.co', role: 'developer' }));

    expect(result).toMatchObject({ status: 402, data: { error: 'seats_required', op: 'invite', needed: 2 } });
  });
});

describe('form to request', () => {
  it('reads the invite fields', () => {
    const form = new FormData();
    form.set('email', 'a@b.co');
    form.set('role', 'viewer');

    expect(REQUESTS.invite(form)).toEqual({ op: 'invite', email: 'a@b.co', role: 'viewer' });
  });

  it('turns a missing field into an empty string, never undefined', () => {
    expect(REQUESTS.setRole(new FormData())).toEqual({ op: 'set_role', userId: '', role: '' });
  });
});
