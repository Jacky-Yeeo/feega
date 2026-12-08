export type Account = { token: string; expiresAt: number; email: string };

export type AccountStore = { read: () => Promise<Account | null>; write: (account: Account) => Promise<unknown>; clear: () => Promise<unknown> };

type Deps = {
  target: string;
  extensionId: string;
  store: AccountStore;
  now: () => number;
  launch: (url: string) => Promise<string | undefined>;
  send: typeof fetch;
};

const EXCHANGE_PATH = '/api/v1/cli/exchange';
const CALLBACK_PATH = '/cli/callback';
const STATE_PREFIX = 'ext';
const VERIFIER_BYTES = 32;
const NO_PORT = '0';

const base64Url = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function challengeOf(verifier: string): Promise<string> {
  return base64Url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
}

function emailOf(token: string): string {
  try {
    return JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).email ?? '';
  } catch {
    return '';
  }
}

export const memoryStore = (): AccountStore => {
  let held: Account | null = null;

  return { read: async () => held, write: async (account) => void (held = account), clear: async () => void (held = null) };
};

export async function signIn({ target, extensionId, store, now, launch, send }: Deps): Promise<Account | null> {
  const verifier = base64Url(crypto.getRandomValues(new Uint8Array(VERIFIER_BYTES)));
  const state = `${STATE_PREFIX}.${extensionId}.${await challengeOf(verifier)}`;
  const login = `${target}${CALLBACK_PATH}?${new URLSearchParams({ cli_port: NO_PORT, cli_state: state })}`;
  const back = await launch(login);
  if (!back) {
    return null;
  }
  const params = new URL(back).searchParams;
  const code = params.get('code');
  if (!code || params.get('state') !== state) {
    return null;
  }
  const response = await send(`${target}${EXCHANGE_PATH}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code, verifier }) });
  const session = await response.json().catch(() => null);
  if (!response.ok || !session?.access_token) {
    return null;
  }
  const account = { token: session.access_token as string, expiresAt: Number(session.expires_at) || now(), email: emailOf(session.access_token) };
  await store.write(account);

  return account;
}

export async function tokenOf(store: AccountStore, nowSeconds: number): Promise<string | null> {
  const account = await store.read();

  return account && account.expiresAt > nowSeconds ? account.token : null;
}

export const signOut = (store: AccountStore) => store.clear();
