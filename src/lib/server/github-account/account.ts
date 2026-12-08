import { openGrant, sealGrant, type Grant, type HeldGrant } from '$lib/server/cloud-vm/grant-cookie';
import type { GithubConnection, GithubVault } from '$lib/server/repos/github-connections';

export type Vault = Pick<GithubVault, 'sealedGrantOf' | 'save' | 'renew' | 'remove'>;

type Account = { account: () => Promise<GithubConnection> };

type Lookup = { cookie: string | undefined; secret: string; userId: string; vault: Pick<Vault, 'sealedGrantOf'> };

export async function heldGrantOf({ cookie, secret, userId, vault }: Lookup): Promise<HeldGrant | null> {
  const stored = openGrant((await vault.sealedGrantOf(userId)) ?? undefined, secret, userId);

  return stored ?? openGrant(cookie, secret, userId);
}

type Connect = { userId: string; grant: () => Grant; secret: string; hub: Account; vault: Pick<Vault, 'save'>; extra?: Record<string, unknown> };

export async function connectAccount({ userId, grant, secret, hub, vault, extra }: Connect): Promise<GithubConnection> {
  const connection = await hub.account();
  const held: HeldGrant = { userId, grant: grant(), user: { login: connection.login, avatar: connection.avatar } };
  await vault.save(userId, connection, sealGrant(held, secret), extra);

  return connection;
}

type Renewal = { vault: Pick<Vault, 'renew'>; secret: string; held: HeldGrant; grant: Grant };

export async function keepRenewed({ vault, secret, held, grant }: Renewal): Promise<void> {
  await vault.renew(held.userId, sealGrant({ ...held, grant }, secret));
}

export const disconnectAccount = (userId: string, vault: Pick<Vault, 'remove'>) => vault.remove(userId);
