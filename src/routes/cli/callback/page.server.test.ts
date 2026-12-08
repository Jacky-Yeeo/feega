import { describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { isRedirect } from '@sveltejs/kit';
import { HandoffCheck, openHandoff } from '$lib/server/cli-handoff';

const env: Record<string, string | undefined> = {};
vi.mock('$env/dynamic/private', () => ({ env }));

const onboardingPathFor = vi.fn();
vi.mock('$lib/server/onboarding/onboarding', async (orig) => ({
  ...(await orig<object>()),
  onboardingPathFor: (...args: unknown[]) => onboardingPathFor(...args)
}));

const { load } = await import('./+page.server');

const SESSION = { access_token: 'a', refresh_token: 'r', expires_at: 1 };

const VERIFIER = 'cli-verifier';
const CHALLENGE = createHash('sha256').update(VERIFIER).digest('base64url');
const SECRET = 'relay-secret';
const EXTENSION_ID = 'abcdefghijklmnopabcdefghijklmnop';

function run(state = 's1', port = '4000') {
  const url = new URL(`https://oh.feega.app/cli/callback?cli_port=${encodeURIComponent(port)}&cli_state=${state}`);
  return (load as any)({
    url,
    cookies: { get: () => undefined },
    locals: { safeGetSession: async () => ({ session: SESSION, user: { id: 'u1', email: 'a@b.co' } }), db: async () => ({}) }
  });
}

describe('cli callback load', () => {
  it('detours through onboarding and comes back to the same callback', async () => {
    onboardingPathFor.mockResolvedValueOnce('/onboarding?next=x');

    const error = await run().catch((e: unknown) => e);

    expect(isRedirect(error)).toBe(true);
    expect(onboardingPathFor).toHaveBeenCalledWith(expect.anything(), expect.anything(), null, '/cli/callback?cli_port=4000&cli_state=s1');
  });

  it('hands the tokens to the editor once onboarding is done', async () => {
    onboardingPathFor.mockResolvedValueOnce(null);

    await expect(run()).resolves.toMatchObject({ cliPort: '4000', cliState: 's1' });
  });

  it('without a challenge in the state there is no handoff link', async () => {
    onboardingPathFor.mockResolvedValueOnce(null);
    env.RELAY_SIGNING_SECRET = SECRET;

    await expect(run('app.s1')).resolves.toMatchObject({ handoffUrl: null });
  });

  it('without the server secret there is no handoff link', async () => {
    onboardingPathFor.mockResolvedValueOnce(null);
    delete env.RELAY_SIGNING_SECRET;

    await expect(run(`app.s1.${CHALLENGE}`)).resolves.toMatchObject({ handoffUrl: null });
  });

  it('with a challenge, the handoff link is a loopback navigation carrying a code that only the CLI can open', async () => {
    onboardingPathFor.mockResolvedValueOnce(null);
    env.RELAY_SIGNING_SECRET = SECRET;

    const { handoffUrl } = await run(`app.s1.${CHALLENGE}`);
    const link = new URL(handoffUrl);
    const now = Math.floor(Date.now() / 1000);

    expect(`${link.origin}${link.pathname}`).toBe('http://127.0.0.1:4000/callback');
    expect(link.searchParams.get('state')).toBe(`app.s1.${CHALLENGE}`);
    expect(await openHandoff({ code: link.searchParams.get('code')!, verifier: VERIFIER, secret: SECRET, now })).toMatchObject({ check: HandoffCheck.Valid, session: SESSION });
  });

  it('never points the handoff anywhere but a loopback port', async () => {
    onboardingPathFor.mockResolvedValueOnce(null);
    env.RELAY_SIGNING_SECRET = SECRET;

    await expect(run(`app.s1.${CHALLENGE}`, '80@evil.example')).resolves.toMatchObject({ handoffUrl: null });
  });

  it('hands an extension sign-in to its chromiumapp.org redirect, carrying a code only the extension can open', async () => {
    onboardingPathFor.mockResolvedValueOnce(null);
    env.RELAY_SIGNING_SECRET = SECRET;
    const state = `ext.${EXTENSION_ID}.${CHALLENGE}`;

    const { handoffUrl } = await run(state, '0');
    const link = new URL(handoffUrl);
    const now = Math.floor(Date.now() / 1000);

    expect(`${link.origin}${link.pathname}`).toBe(`https://${EXTENSION_ID}.chromiumapp.org/callback`);
    expect(link.searchParams.get('state')).toBe(state);
    expect(await openHandoff({ code: link.searchParams.get('code')!, verifier: VERIFIER, secret: SECRET, now })).toMatchObject({ check: HandoffCheck.Valid, session: SESSION });
  });

  it('never redirects an extension sign-in to a host that is not a chromiumapp.org extension id', async () => {
    onboardingPathFor.mockResolvedValueOnce(null);
    env.RELAY_SIGNING_SECRET = SECRET;

    await expect(run(`ext.evil.example.${CHALLENGE}`, '0')).resolves.toMatchObject({ handoffUrl: null });
  });
});
