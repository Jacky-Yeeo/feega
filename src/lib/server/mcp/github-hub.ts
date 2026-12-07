import { cloudSecret, githubApp } from '$lib/server/cloud-vm/config';
import { github, installUrlOf, keeperOf } from '$lib/server/cloud-vm/github';
import type { Github } from '$lib/server/cloud-sandbox/github-facts';
import { heldGrantOf, keepRenewed } from '$lib/server/github-account/account';
import { githubVault } from '$lib/server/repos/github-connections';

export async function githubOf(userId: string): Promise<Github | null> {
  const app = githubApp();
  if (!app) {
    return null;
  }

  const secret = cloudSecret();
  const vault = githubVault();
  const held = await heldGrantOf({ cookie: undefined, secret, userId, vault });
  if (!held) {
    return null;
  }

  const keeper = keeperOf({ grant: held.grant, app: { clientId: app.clientId, secret: app.secret }, onRenew: (grant) => void keepRenewed({ vault, secret, held, grant }).catch(() => undefined) });

  return github(keeper, { installUrl: installUrlOf(app.slug) });
}
