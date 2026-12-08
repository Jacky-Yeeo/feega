import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isRedirect } from '@sveltejs/kit';

const mocks = vi.hoisted(() => ({
  pending: vi.fn(async () => true),
  save: vi.fn(async () => 'saved'),
  skip: vi.fn(async () => {})
}));

vi.mock('$lib/server/onboarding/profile', () => ({
  SaveAnswers: { Saved: 'saved', Invalid: 'invalid', Unavailable: 'unavailable' },
  profilePending: mocks.pending,
  saveAnswers: mocks.save,
  skipProfile: mocks.skip
}));
vi.mock('$lib/server/tenancy/entry', async (orig) => ({ ...(await orig<object>()), enterApp: vi.fn(async () => ({ orgId: 'org1' })) }));

const { load, actions } = await import('./+page.server');

const user = { id: 'u1', email: 'ada@example.com' };

function event(path: string, form: Record<string, string> = {}, signedIn = true) {
  const url = new URL(`https://oh.feega.app${path}`);
  const body = new FormData();
  Object.entries(form).forEach(([key, value]) => body.set(key, value));

  return {
    url,
    request: new Request(url, { method: 'POST', body }),
    cookies: { get: () => undefined },
    locals: { safeGetSession: async () => ({ session: {}, user: signedIn ? user : null }), db: async () => ({}) }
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
  mocks.pending.mockResolvedValue(true);
  mocks.save.mockResolvedValue('saved');
});

describe('profile step load', () => {
  it('asks a new account', async () => {
    expect(await (load as any)(event('/onboarding/profile?next=/app'))).toMatchObject({ next: '/app' });
  });

  it('skips an account that already answered or skipped', async () => {
    mocks.pending.mockResolvedValue(false);

    expect(await redirected(() => (load as any)(event('/onboarding/profile?next=/app')))).toEqual({ status: 303, location: '/app' });
  });

  it('sends a signed-out visitor to login', async () => {
    expect(await redirected(() => (load as any)(event('/onboarding/profile', {}, false)))).toEqual({ status: 303, location: '/login' });
  });
});

describe('profile step answer', () => {
  it('saves both answers and moves on to the team step, keeping next', async () => {
    const result = await redirected(() => (actions.answer as any)(event('/onboarding/profile?next=/cli/callback%3Fx%3D1', { role: 'designer', audience: 'clients' })));

    expect(mocks.save).toHaveBeenCalledWith({}, { userId: 'u1', orgId: 'org1' }, { role: 'designer', audience: 'clients', other: '' });
    expect(result).toEqual({ status: 303, location: '/onboarding/team?next=%2Fcli%2Fcallback%3Fx%3D1' });
  });

  it('passes the Other free text', async () => {
    await redirected(() => (actions.answer as any)(event('/onboarding/profile', { role: 'other', audience: 'me', other: 'Copywriter' })));

    expect(mocks.save).toHaveBeenCalledWith({}, expect.anything(), { role: 'other', audience: 'me', other: 'Copywriter' });
  });

  it('asks again when an answer is missing', async () => {
    mocks.save.mockResolvedValue('invalid');

    const result = await (actions.answer as any)(event('/onboarding/profile', { role: 'designer' }));

    expect(result).toMatchObject({ status: 400, data: { error: 'invalid' } });
  });

  it('moves on even while the columns do not exist yet', async () => {
    mocks.save.mockResolvedValue('unavailable');

    expect((await redirected(() => (actions.answer as any)(event('/onboarding/profile', { role: 'designer', audience: 'me' }))))?.location).toContain('/onboarding/team');
  });

  it('never redirects off site', async () => {
    const result = await redirected(() => (actions.answer as any)(event('/onboarding/profile?next=//evil.example', { role: 'designer', audience: 'me' })));

    expect(decodeURIComponent(result?.location ?? '')).toBe('/onboarding/team?next=/app');
  });
});

describe('profile step skip', () => {
  it('records the skip and goes straight to next, past the team step', async () => {
    const result = await redirected(() => (actions.skip as any)(event('/onboarding/profile?next=/app')));

    expect(mocks.skip).toHaveBeenCalledWith({}, { userId: 'u1', orgId: 'org1' });
    expect(result).toEqual({ status: 303, location: '/app' });
  });
});
