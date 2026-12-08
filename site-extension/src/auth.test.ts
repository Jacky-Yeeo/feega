import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { memoryStore, signIn, signOut, tokenOf, type Account } from './auth';

const EXTENSION_ID = 'abcdefghijklmnopabcdefghijklmnop';
const TARGET = 'https://oh.feega.app';
const NOW = 1_000;
const claims = Buffer.from(JSON.stringify({ sub: 'u1', email: 'ada@acme.test' })).toString('base64url');
const SESSION = { access_token: `h.${claims}.s`, refresh_token: 'r', expires_at: NOW + 3600 };
const comeBack = (state: string) => `https://${EXTENSION_ID}.chromiumapp.org/callback?code=c1&state=${encodeURIComponent(state)}`;

function harness(redirect: (state: string) => string | undefined, exchange: unknown = SESSION) {
  const seen = { loginUrl: '', exchanged: null as { code: string; verifier: string } | null };
  const store = memoryStore();
  const deps = {
    target: TARGET,
    extensionId: EXTENSION_ID,
    store,
    now: () => NOW,
    launch: async (url: string) => {
      seen.loginUrl = url;

      return redirect(new URL(url).searchParams.get('cli_state')!);
    },
    send: (async (_url: string, init: RequestInit) => {
      seen.exchanged = JSON.parse(String(init.body));

      return new Response(JSON.stringify(exchange), { status: 200 });
    }) as typeof fetch
  };

  return { deps, seen, store };
}

describe('signIn', () => {
  it('opens the login with a state that carries the extension id and the challenge of a verifier it keeps', async () => {
    const { deps, seen } = harness(comeBack);

    await signIn(deps);

    const state = new URL(seen.loginUrl).searchParams.get('cli_state')!;
    const [prefix, id, challenge] = state.split('.');
    expect([prefix, id]).toEqual(['ext', EXTENSION_ID]);
    expect(challenge).toBe(createHash('sha256').update(seen.exchanged!.verifier).digest('base64url'));
    expect(seen.exchanged!.code).toBe('c1');
    expect(new URL(seen.loginUrl).pathname).toBe('/cli/callback');
  });

  it('stores the account with the email of the token', async () => {
    const { deps, store } = harness(comeBack);

    const account = (await signIn(deps)) as Account;

    expect(account.email).toBe('ada@acme.test');
    expect(await store.read()).toEqual(account);
  });

  it('stores nothing when the state that comes back is not the one sent', async () => {
    const { deps, store } = harness(() => `https://${EXTENSION_ID}.chromiumapp.org/callback?code=c1&state=forged`);

    expect(await signIn(deps)).toBeNull();
    expect(await store.read()).toBeNull();
  });

  it('stores nothing when the user closes the login window', async () => {
    const { deps, store } = harness(() => undefined);

    expect(await signIn(deps)).toBeNull();
    expect(await store.read()).toBeNull();
  });

  it('stores nothing when the exchange is refused', async () => {
    const { deps, store } = harness(comeBack, { error: 'expired' });

    expect(await signIn(deps)).toBeNull();
    expect(await store.read()).toBeNull();
  });
});

describe('tokenOf and signOut', () => {
  it('gives the token until it expires, then nothing', async () => {
    const store = memoryStore();
    await store.write({ token: 't', expiresAt: NOW + 10, email: 'a@b.c' });

    expect(await tokenOf(store, NOW)).toBe('t');
    expect(await tokenOf(store, NOW + 10)).toBeNull();
  });

  it('forgets the account on sign out', async () => {
    const store = memoryStore();
    await store.write({ token: 't', expiresAt: NOW + 10, email: 'a@b.c' });

    await signOut(store);

    expect(await store.read()).toBeNull();
  });
});
