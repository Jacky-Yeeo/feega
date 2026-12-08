import { github, keeperOf } from '$lib/server/cloud-vm/github';
import { githubApp } from '$lib/server/cloud-vm/config';
import { keepRenewed } from '$lib/server/github-account/account';
import { teamGrantOf } from '$lib/server/github-account/team-grant';
import { liveTeamDeps } from '$lib/server/github-account/team-live';
import type { SiteHub } from './repo-port';

export async function hubForOrg(orgId: string): Promise<SiteHub | null> {
  const app = githubApp();
  const team = liveTeamDeps();
  const held = app ? await teamGrantOf(team, orgId) : null;
  if (!app || !held) {
    return null;
  }
  const onRenew = (grant: typeof held.grant) => void keepRenewed({ vault: team.orgVault, secret: team.secret, held, grant }).catch((error) => console.error('github grant not kept', error));

  return github(keeperOf({ grant: held.grant, app, onRenew }));
}
