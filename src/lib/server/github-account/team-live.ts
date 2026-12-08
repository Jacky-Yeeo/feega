import type { OrgRole } from '$lib/org-roles';
import { cloudSecret, githubApp } from '$lib/server/cloud-vm/config';
import { github, installUrlOf, keeperOf } from '$lib/server/cloud-vm/github';
import type { Github } from '$lib/server/cloud-sandbox/github-facts';
import { createServiceRoleDb } from '$lib/server/db/client';
import { SERVICE_ROLE_USES } from '$lib/server/db/service-role-uses';
import { githubVault, orgGithubVault } from '$lib/server/repos/github-connections';
import { keepRenewed } from './account';
import { teamGrantOf, type TeamGrantDeps } from './team-grant';

const MEMBERS_USE = 'src/lib/server/github-account/team-live.ts — membersOf';

async function membersOf(orgId: string): Promise<{ userId: string; role: OrgRole }[]> {
  const use = SERVICE_ROLE_USES.find((entry) => entry.path.startsWith(MEMBERS_USE));
  if (!use) {
    throw new Error('team github member read not declared');
  }

  const db = createServiceRoleDb(use) as unknown as { from: (name: string) => any };
  const { data, error } = await db.from('orgs_members').select('user_id, role').eq('org_id', orgId);
  if (error) {
    throw new Error(`team github members: ${error.message}`);
  }

  return (data ?? []).map((row: { user_id: string; role: OrgRole }) => ({ userId: row.user_id, role: row.role }));
}

async function legacyGrants(userIds: string[]) {
  const rows = await githubVault().legacyOf(userIds);

  return rows.map(({ key, ...rest }) => ({ userId: key, ...rest }));
}

export const liveTeamDeps = (): TeamGrantDeps => ({ secret: cloudSecret(), orgVault: orgGithubVault(), members: membersOf, legacyGrants });

export async function teamGithubOf(orgId: string): Promise<Github | null> {
  const app = githubApp();
  const held = app ? await teamGrantOf(liveTeamDeps(), orgId) : null;
  if (!app || !held) {
    return null;
  }

  const vault = orgGithubVault();
  const onRenew = (grant: typeof held.grant) => void keepRenewed({ vault, secret: cloudSecret(), held, grant }).catch(() => undefined);

  return github(keeperOf({ grant: held.grant, app: { clientId: app.clientId, secret: app.secret }, onRenew }), { installUrl: installUrlOf(app.slug) });
}

export async function teamInstallationIds(orgId: string): Promise<number[]> {
  await teamGrantOf(liveTeamDeps(), orgId);

  return orgGithubVault().installationIdsOf(orgId);
}

export const adoptTeamGrant = async (orgId: string): Promise<void> => void (await teamGrantOf(liveTeamDeps(), orgId));
