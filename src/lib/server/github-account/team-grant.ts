import { openGrant, sealGrant, type HeldGrant } from '$lib/server/cloud-vm/grant-cookie';
import type { GithubConnection } from '$lib/server/repos/github-connections';
import { can, OrgAction, type OrgRole } from '$lib/org-roles';
import { heldGrantOf, type Vault } from './account';

export type LegacyGrant = { userId: string; sealedGrant: string; updatedAt: string; connection: GithubConnection };

export type TeamGrantDeps = {
  secret: string;
  orgVault: Pick<Vault, 'sealedGrantOf' | 'save' | 'renew'>;
  members: (orgId: string) => Promise<{ userId: string; role: OrgRole }[]>;
  legacyGrants: (userIds: string[]) => Promise<LegacyGrant[]>;
};

const mostRecentFirst = (a: LegacyGrant, b: LegacyGrant) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt);

async function adopted(deps: TeamGrantDeps, orgId: string): Promise<HeldGrant | null> {
  const admins = (await deps.members(orgId)).filter(({ role }) => can(role, OrgAction.ManageGithub)).map(({ userId }) => userId);
  const holders = (await deps.legacyGrants(admins)).sort(mostRecentFirst);
  for (const holder of holders) {
    const opened = openGrant(holder.sealedGrant, deps.secret, holder.userId);
    if (!opened) {
      continue;
    }

    const held: HeldGrant = { ...opened, userId: orgId };
    const others = holders.filter((other) => other !== holder).map((other) => other.userId);
    await deps.orgVault.save(orgId, holder.connection, sealGrant(held, deps.secret), { connected_by: holder.userId, other_holders: others });

    return held;
  }

  return null;
}

export async function teamGrantOf(deps: TeamGrantDeps, orgId: string): Promise<HeldGrant | null> {
  const held = await heldGrantOf({ cookie: undefined, secret: deps.secret, userId: orgId, vault: deps.orgVault });

  return held ?? adopted(deps, orgId);
}
