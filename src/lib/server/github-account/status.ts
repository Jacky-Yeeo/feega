import { githubStatusOf, type GithubStatus } from '$lib/github-account/status';
import { can, OrgAction, type OrgRole } from '$lib/org-roles';
import { githubApp } from '$lib/server/cloud-vm/config';
import type { Db } from '$lib/server/db/client';
import { orgConnectionOf } from '$lib/server/repos/github-connections';
import { adoptTeamGrant } from './team-live';

export async function githubStatusFor(db: Db, orgId: string, role: OrgRole): Promise<GithubStatus & { canManage: boolean }> {
  await adoptTeamGrant(orgId);

  return { ...githubStatusOf(githubApp(), await orgConnectionOf(db, orgId)), canManage: can(role, OrgAction.ManageGithub) };
}
