import { github, keeperOf } from '$lib/server/cloud-vm/github';
import { githubApp } from '$lib/server/cloud-vm/config';
import { keepRenewed } from '$lib/server/github-account/account';
import { teamGrantOf, type TeamGrantDeps } from '$lib/server/github-account/team-grant';
import { liveTeamDeps } from '$lib/server/github-account/team-live';
import { ACCESS_TTL_MS, Access, cachedAccess, type RepoAccess } from './repo-proof';

type Options = {
  team: TeamGrantDeps;
  app: { clientId: string; secret: string } | null;
  send?: typeof fetch;
  now?: () => number;
};

const REPO_NAME = /^[\w.-]+\/[\w.-]+$/;

export function githubRepoAccess({ team, app, send = fetch, now = Date.now }: Options): RepoAccess {
  return async (orgId, repo) => {
    if (!app || !REPO_NAME.test(repo)) {
      return Access.None;
    }

    const held = await teamGrantOf(team, orgId);
    if (!held) {
      return Access.None;
    }

    const onRenew = (grant: typeof held.grant) => void keepRenewed({ vault: team.orgVault, secret: team.secret, held, grant }).catch((error) => console.error('github grant not kept', error));
    const hub = github(keeperOf({ grant: held.grant, app, send, now, onRenew }), { send });
    const permissions = await hub.permissionsOf(repo);
    if (!permissions) {
      return Access.None;
    }

    return permissions.push ? Access.Push : Access.Read;
  };
}

let live: RepoAccess | null = null;

export function liveRepoAccess(): RepoAccess {
  live ??= cachedAccess(githubRepoAccess({ team: liveTeamDeps(), app: githubApp() }), { ttlMs: ACCESS_TTL_MS, now: Date.now });

  return live;
}
