import { describe, expect, it, vi } from 'vitest';
import { OrgRoleName, ORG_ROLES, can, OrgAction } from '$lib/org-roles';

vi.mock('$lib/server/cloud-vm/config', () => ({ githubApp: () => ({ clientId: 'c', secret: 's', slug: 'feega' }) }));

const orgConnectionOf = vi.fn();
const adopt = vi.fn();
vi.mock('$lib/server/repos/github-connections', () => ({ orgConnectionOf: (...args: unknown[]) => orgConnectionOf(...args) }));
vi.mock('./team-live', () => ({ adoptTeamGrant: (...args: unknown[]) => adopt(...args) }));

import { GithubState } from '$lib/github-account/status';
import { githubStatusFor } from './status';

describe('githubStatusFor', () => {
  it('reads the connection of the org with the caller own client', async () => {
    orgConnectionOf.mockResolvedValue({ githubUserId: 1, login: 'ada', avatar: '', installationIds: [3] });
    const db = {} as never;

    const status = await githubStatusFor(db, 'org-1', OrgRoleName.Admin);

    expect(orgConnectionOf).toHaveBeenCalledWith(db, 'org-1');
    expect(status).toMatchObject({ state: GithubState.Connected, login: 'ada', manageUrl: 'https://github.com/settings/installations/3' });
  });

  it('moves a legacy member grant to the org before it reads', async () => {
    adopt.mockClear();
    orgConnectionOf.mockResolvedValue(null);

    await githubStatusFor({} as never, 'org-1', OrgRoleName.Developer);

    expect(adopt).toHaveBeenCalledWith('org-1');
  });

  it('is disconnected without a row', async () => {
    orgConnectionOf.mockResolvedValue(null);

    expect((await githubStatusFor({} as never, 'org-1', OrgRoleName.Admin)).state).toBe(GithubState.Disconnected);
  });

  for (const role of ORG_ROLES) {
    it(`${role} ${can(role, OrgAction.ManageGithub) ? 'can' : 'cannot'} connect or disconnect`, async () => {
      orgConnectionOf.mockResolvedValue(null);

      expect((await githubStatusFor({} as never, 'org-1', role)).canManage).toBe(can(role, OrgAction.ManageGithub));
    });
  }
});
