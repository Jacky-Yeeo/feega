import { describe, expect, it, vi } from 'vitest';
import { isRedirect } from '@sveltejs/kit';

vi.mock('$lib/server/tenancy/entry', async (orig) => ({
	...(await orig<object>()),
	homePathFor: vi.fn(async () => '/p/proj1/c/canvas1')
}));
vi.mock('$lib/server/onboarding/onboarding', async (orig) => ({
	...(await orig<object>()),
	onboardingPathFor: vi.fn(async () => null)
}));
vi.mock('$lib/server/repos/profiles', async (orig) => ({
	...(await orig<object>()),
	ensureProfile: vi.fn(async () => ({ id: 'u1', email: 'u1@esempio.it', name: null, avatarUrl: null, termsAcceptedAt: '2026-09-30T00:00:00.000Z', termsVersion: '2026-09-30' })),
	recordTermsAcceptance: vi.fn(async () => {})
}));

const { load, actions } = await import('./+page.server');

const ORIGIN = 'https://feega.app';
const SIGNED_IN = { session: { access_token: 'jwt' }, user: { id: 'u1' } };

function run(path: string) {
  const url = new URL(`${ORIGIN}${path}`);
  const event = {
    url,
    request: new Request(url),
    cookies: {
      get: () => undefined,
      delete: () => undefined
    },
    locals: { safeGetSession: async () => SIGNED_IN, db: async () => ({ mocked: true }) }
  };

  return Promise.resolve((load as any)(event)).then(
    () => null,
    (error) => {
      if (isRedirect(error)) return { status: error.status, location: error.location };
      throw error;
    }
  );
}

describe('login page load', () => {
  // L'onboarding non esiste più: entrare è un bootstrap silenzioso, e la propria tela è
  // l'unica porta — mai /app, che oggi è solo un redirect permanente.
  it('manda chi è già dentro alla propria tela, qualunque parametro porti', async () => {
    await expect(run('/login?website=acme.example')).resolves.toEqual({
      status: 303,
      location: '/p/proj1/c/canvas1'
    });
  });

  it('non fa eccezione per next=onboarding, che non porta più da nessuna parte', async () => {
    await expect(run('/login?next=onboarding')).resolves.toEqual({
      status: 303,
      location: '/p/proj1/c/canvas1'
    });
  });

  it('returns a signed-in user to a same-origin next', async () => {
    await expect(run(`/login?next=${encodeURIComponent('/app/cloud/open?repo=a/b')}`)).resolves.toEqual({
      status: 303,
      location: '/app/cloud/open?repo=a/b'
    });
  });

  it('never redirects off-site through next', async () => {
    await expect(run('/login?next=https://evil.com')).resolves.toEqual({
      status: 303,
      location: '/p/proj1/c/canvas1'
    });
  });
});

describe('login action', () => {
  it('returns to next even before the new session is readable', async () => {
    const body = new FormData();
    body.set('email', 'u1@esempio.it');
    body.set('password', 'secret');
    body.set('next', '/app/cloud/open?repo=a/b');
    const event = {
      request: new Request(`${ORIGIN}/login?/login`, { method: 'POST', body }),
      cookies: { get: () => undefined, delete: () => undefined },
      locals: {
        supabase: { auth: { signInWithPassword: async () => ({ error: null }) } },
        safeGetSession: async () => ({ session: null, user: null }),
        db: async () => null
      }
    };

    const error = await Promise.resolve((actions.login as any)(event)).catch((e: unknown) => e);

    expect(isRedirect(error) && error.location).toBe('/app/cloud/open?repo=a/b');
  });

  it('keeps the invite when the new session is not readable yet, so the invite is accepted on the next page', async () => {
    const body = new FormData();
    body.set('email', 'client@esempio.it');
    body.set('password', 'secret');
    body.set('invite_token', 'tok-1');
    const event = {
      request: new Request(`${ORIGIN}/login?/login`, { method: 'POST', body }),
      cookies: { get: () => undefined, delete: () => undefined },
      locals: {
        supabase: { auth: { signInWithPassword: async () => ({ error: null }) } },
        safeGetSession: async () => ({ session: null, user: null }),
        db: async () => null
      }
    };

    const error = await Promise.resolve((actions.login as any)(event)).catch((e: unknown) => e);

    expect(isRedirect(error) && error.location).toBe('/login?invite_token=tok-1');
  });
});
