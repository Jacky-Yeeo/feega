import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isRedirect } from '@sveltejs/kit';

const onboardingPathFor = vi.fn();
const sendsToStudio = vi.fn();
vi.mock('$lib/server/org-access', () => ({ sendsToStudio: (...args: unknown[]) => sendsToStudio(...args) }));
vi.mock('$lib/server/onboarding/onboarding', async (orig) => ({
  ...(await orig<object>()),
  onboardingPathFor: (...args: unknown[]) => onboardingPathFor(...args)
}));

const { load } = await import('./+layout.server');

function profileWith(status: string | null) {
  return { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { onboarding_status: status } }) }) }) }) };
}

function run(path: string, user: object | null, status: string | null = 'completed') {
  const url = new URL(`https://oh.feega.app${path}`);
  return (load as any)({
    url,
    cookies: { get: () => undefined },
    locals: { safeGetSession: async () => ({ session: user ? {} : null, user }), db: async () => profileWith(status) }
  });
}

async function target(path: string, user: object | null, status: string | null = 'completed') {
  try {
    await run(path, user, status);
  } catch (error) {
    if (isRedirect(error)) {
      return error.location;
    }
    throw error;
  }
  return null;
}

beforeEach(() => {
  onboardingPathFor.mockReset();
  sendsToStudio.mockReset().mockResolvedValue(false);
});

describe('app layout onboarding gate', () => {
  it('sends a user who still needs onboarding there, keeping the path', async () => {
    onboardingPathFor.mockResolvedValueOnce('/onboarding?next=%2Fapp%2Fsettings%2Fprofile');

    await expect(target('/app/settings/profile', { id: 'u1' })).resolves.toBe('/onboarding?next=%2Fapp%2Fsettings%2Fprofile');
    expect(onboardingPathFor).toHaveBeenCalledWith(expect.anything(), expect.anything(), null, '/app/settings/profile');
  });

  it('lets a finished account through', async () => {
    onboardingPathFor.mockResolvedValueOnce(null);

    await expect(target('/app', { id: 'u1' })).resolves.toBeNull();
  });

  it('leaves a signed-out visitor to the existing behaviour', async () => {
    await expect(target('/app', null)).resolves.toBeNull();
    expect(onboardingPathFor).not.toHaveBeenCalled();
  });

  it('sends a user who has not seen the tour to it', async () => {
    onboardingPathFor.mockResolvedValueOnce(null);

    await expect(target('/app', { id: 'u1' }, null)).resolves.toBe('/welcome');
  });

  it.each(['completed', 'dismissed'])('lets a user who %s the tour through', async (status) => {
    onboardingPathFor.mockResolvedValueOnce(null);

    await expect(target('/app/settings/profile', { id: 'u1' }, status)).resolves.toBeNull();
  });

  it('asks for the name before the tour', async () => {
    onboardingPathFor.mockResolvedValueOnce('/onboarding?next=%2Fapp');

    await expect(target('/app', { id: 'u1' }, null)).resolves.toBe('/onboarding?next=%2Fapp');
  });
});

describe('app layout Studio gate', () => {
  it('sends a content editor to Studio from the dashboard, a project and the links page', async () => {
    onboardingPathFor.mockResolvedValue(null);
    sendsToStudio.mockResolvedValue(true);

    for (const path of ['/app', '/app/p/acme--shop', '/app/links', '/app/studios']) {
      await expect(target(path, { id: 'u1' })).resolves.toBe('/studio');
    }
  });
});
