import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isRedirect } from '@sveltejs/kit';

const mocks = vi.hoisted(() => ({
  answers: vi.fn(async () => ({ role: 'designer', audience: 'clients', roleOther: null }) as unknown),
  run: vi.fn(async () => ({ ok: true, data: {} }) as unknown),
  role: vi.fn(async () => 'owner' as string | null)
}));

vi.mock('$lib/server/onboarding/profile', () => ({ readAnswers: mocks.answers }));
vi.mock('$lib/server/repos/orgs', async (orig) => ({ ...(await orig<object>()), memberRole: mocks.role }));
vi.mock('$lib/server/tenancy/entry', async (orig) => ({ ...(await orig<object>()), enterApp: vi.fn(async () => ({ orgId: 'org1' })) }));
vi.mock('$lib/server/team/page-actions', () => ({ teamContext: vi.fn(async () => ({ db: {}, userId: 'u1', orgId: 'org1' })) }));
vi.mock('$lib/server/team/team', () => ({
  runTeamOp: mocks.run,
  TeamOp: { Invite: 'invite' },
  TeamRefusal: {}
}));

const { load, actions } = await import('./+page.server');

const user = { id: 'u1', email: 'ada@example.com' };

function event(path: string, form: Record<string, string> = {}) {
  const url = new URL(`https://oh.feega.app${path}`);
  const body = new FormData();
  Object.entries(form).forEach(([key, value]) => body.set(key, value));

  return {
    url,
    request: new Request(url, { method: 'POST', body }),
    cookies: { get: () => undefined },
    locals: { safeGetSession: async () => ({ session: {}, user }), db: async () => ({}) }
  } as never;
}

async function redirected(run: () => unknown) {
  try {
    await run();
  } catch (error) {
    if (isRedirect(error)) {
      return { status: error.status, location: error.location };
    }
    throw error;
  }
  return null;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.run.mockResolvedValue({ ok: true, data: {} });
  mocks.role.mockResolvedValue('owner');
});

describe('team step load', () => {
  it('offers content editor to Clients, developer first, and the Handoff start', async () => {
    const data = await (load as any)(event('/onboarding/team?next=/app'));

    expect(data.roles).toEqual(['developer', 'content_editor']);
    expect(data.start.kind).toBe('handoff');
    expect(data.next).toBe('/app');
  });

  it('offers developer only to everyone else, and the editor start', async () => {
    mocks.answers.mockResolvedValueOnce({ role: 'developer', audience: 'me', roleOther: null });

    const data = await (load as any)(event('/onboarding/team'));

    expect(data.roles).toEqual(['developer']);
    expect(data.start.kind).toBe('editor');
  });

  it('works without answers', async () => {
    mocks.answers.mockResolvedValueOnce(null);

    expect((await (load as any)(event('/onboarding/team'))).roles).toEqual(['developer']);
  });

  it('skips the step for someone who cannot invite', async () => {
    mocks.role.mockResolvedValue('viewer');

    expect(await redirected(() => (load as any)(event('/onboarding/team?next=/app')))).toEqual({ status: 303, location: '/app' });
  });
});

describe('team step invite', () => {
  it('invites every address with the chosen role and goes on when all land', async () => {
    const result = await redirected(() => (actions.invite as any)(event('/onboarding/team?next=/app', { emails: 'a@x.co\nb@x.co, c@x.co', role: 'developer' })));

    expect(mocks.run).toHaveBeenCalledTimes(3);
    expect(mocks.run).toHaveBeenCalledWith(expect.anything(), { op: 'invite', email: 'b@x.co', role: 'developer' });
    expect(result).toEqual({ status: 303, location: '/app' });
  });

  it('invites at most five, ignoring repeats and blanks', async () => {
    await redirected(() => (actions.invite as any)(event('/onboarding/team', { emails: 'a@x.co,a@x.co,,b@x.co,c@x.co,d@x.co,e@x.co,f@x.co,g@x.co', role: 'developer' })));

    expect(mocks.run).toHaveBeenCalledTimes(5);
  });

  it('falls back to developer for a role the answers do not offer', async () => {
    await redirected(() => (actions.invite as any)(event('/onboarding/team', { emails: 'a@x.co', role: 'admin' })));

    expect(mocks.run).toHaveBeenCalledWith(expect.anything(), { op: 'invite', email: 'a@x.co', role: 'developer' });
  });

  it('stays on the step and says which addresses were refused', async () => {
    mocks.run.mockResolvedValueOnce({ ok: true, data: {} }).mockResolvedValueOnce({ ok: false, refusal: 'seat_limit', detail: { message: 'Free teams have 1 editor.' } });

    const result = await (actions.invite as any)(event('/onboarding/team', { emails: 'a@x.co,b@x.co', role: 'developer' }));

    expect(result.results).toEqual([
      { email: 'a@x.co', ok: true },
      { email: 'b@x.co', ok: false, error: 'seat_limit', message: 'Free teams have 1 editor.' }
    ]);
  });

  it('asks for an address when none was given', async () => {
    const result = await (actions.invite as any)(event('/onboarding/team', { emails: '  ', role: 'developer' }));

    expect(result).toMatchObject({ status: 400, data: { error: 'no_emails' } });
    expect(mocks.run).not.toHaveBeenCalled();
  });
});

describe('team step skip', () => {
  it('goes to next without inviting', async () => {
    expect(await redirected(() => (actions.skip as any)(event('/onboarding/team?next=/app')))).toEqual({ status: 303, location: '/app' });
    expect(mocks.run).not.toHaveBeenCalled();
  });
});
