import { beforeEach, describe, expect, it, vi } from 'vitest';

const vault = { sealedGrantOf: vi.fn(), save: vi.fn(), renew: vi.fn(), remove: vi.fn(), installationIdsOf: vi.fn() };
const grantOf = vi.fn();

const orgVault = { sealedGrantOf: vi.fn(), save: vi.fn(), renew: vi.fn(), remove: vi.fn(), installationIdsOf: vi.fn() };
const teamOrg = vi.fn();
const memberships = vi.hoisted(() => ({ role: 'developer' as string }));

vi.mock('$lib/server/repos/github-connections', () => ({ githubVault: () => vault, orgGithubVault: () => orgVault }));
vi.mock('$lib/server/github-account/team-live', () => ({ liveTeamDeps: () => ({ secret: 'secret', orgVault, members: async () => [], legacyGrants: async () => [] }) }));
vi.mock('$lib/server/repos/orgs', () => ({ listMemberships: async () => [{ org: { id: 'org-1' }, role: memberships.role }] }));
vi.mock('$lib/server/site-edit/team-access', () => ({ teamOrgOf: (...args: unknown[]) => teamOrg(...args) }));
vi.mock('./config', () => ({
  cloudSecret: () => 'secret',
  githubApp: () => ({ clientId: 'cid', secret: 'csecret', slug: 'feega' }),
  realtimeOf: () => ({ url: '', key: '' }),
  roomJwtSecret: () => undefined
}));
vi.mock('./github', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./github')>()),
  grantOf: (...args: unknown[]) => grantOf(...args)
}));

import { can, ORG_ROLES, OrgAction } from '$lib/org-roles';
import { callback, cloudRoute, signIn, signOut } from './call';
import { sealGrant } from './grant-cookie';

type Jar = Record<string, string>;

function eventOf(url: string, jar: Jar, userId: string | null = 'user-1') {
  return {
    url: new URL(url),
    locals: { safeGetSession: async () => ({ user: userId ? { id: userId } : null, session: null }) },
    cookies: { get: (name: string) => jar[name], set: (name: string, value: string) => void (jar[name] = value), delete: (name: string) => void delete jar[name] }
  } as never;
}

const redirectOf = async (run: Promise<Response>) => {
  try {
    await run;
  } catch (thrown) {
    return thrown as { status: number; location: string };
  }
  throw new Error('no redirect');
};

const GITHUB_USER = { id: 42, login: 'ada', avatar_url: 'a.png' };
const GRANT = { token: 'ghu_1', expiresAt: Infinity, refreshToken: null, refreshExpiresAt: Infinity };

function githubAnswers() {
  vi.stubGlobal('fetch', async (url: string) => Response.json(String(url).includes('/user/installations') ? { installations: [{ id: 7 }] } : GITHUB_USER));
}

beforeEach(() => {
  vi.unstubAllGlobals();
  Object.values(vault).forEach((fn) => fn.mockReset());
  Object.values(orgVault).forEach((fn) => fn.mockReset());
  teamOrg.mockReset().mockResolvedValue('org-1');
  grantOf.mockReset().mockResolvedValue(GRANT);
  githubAnswers();
});

const SETTINGS = 'https://oh.feega.app/api/cloud/github?next=%2Fapp%2Fsettings%2Fgithub';

async function connectAs(userId: string, jar: Jar = {}) {
  await redirectOf(signIn(eventOf(SETTINGS, jar, userId)));
  const { state } = JSON.parse(jar.feega_cloud_oauth);

  return redirectOf(callback(eventOf(`https://oh.feega.app/api/cloud/github/callback?code=c&state=${state}`, jar, userId)));
}

describe('connecting GitHub for the team', () => {
  it('stores the grant on the org with who connected, never on the user, and sets no personal cookie', async () => {
    const jar: Jar = {};

    const moved = await connectAs('admin-1', jar);

    expect(moved.location).toBe('/app/settings/github');
    expect(orgVault.save).toHaveBeenCalledWith('org-1', { githubUserId: 42, login: 'ada', avatar: 'a.png', installationIds: [7] }, expect.any(String), { connected_by: 'admin-1' });
    expect(vault.save).not.toHaveBeenCalled();
    expect(jar.feega_cloud_github).toBeUndefined();
  });

  it('asks the table for the manage-github action', async () => {
    await connectAs('admin-1');

    expect(teamOrg).toHaveBeenCalledWith(expect.anything(), 'admin-1', 'manage_github');
  });

  it('refuses a member the table does not allow to connect', async () => {
    teamOrg.mockResolvedValue(null);

    const answer = await signIn(eventOf(SETTINGS, {}, 'dev-1'));

    expect(answer.status).toBe(403);
  });

  it('refuses a callback whose state was issued to another Feega user', async () => {
    const jar: Jar = {};
    await redirectOf(signIn(eventOf(SETTINGS, jar, 'user-1')));
    const { state } = JSON.parse(jar.feega_cloud_oauth);

    const answer = await callback(eventOf(`https://oh.feega.app/api/cloud/github/callback?code=c&state=${state}`, jar, 'user-2'));

    expect(answer.status).toBe(400);
    expect(orgVault.save).not.toHaveBeenCalled();
  });

  it('refuses a callback with a wrong state', async () => {
    const jar: Jar = { feega_cloud_oauth: JSON.stringify({ state: 'good', next: '/', userId: 'user-1', orgId: 'org-1' }) };

    expect((await callback(eventOf('https://oh.feega.app/api/cloud/github/callback?code=c&state=bad', jar))).status).toBe(400);
    expect(orgVault.save).not.toHaveBeenCalled();
  });

  it('a signed-out visitor stores nothing', async () => {
    expect((await callback(eventOf('https://oh.feega.app/api/cloud/github/callback?code=c&state=x', {}, null))).status).toBe(401);
  });

  it('refuses the callback when the admin lost the role meanwhile', async () => {
    const jar: Jar = {};
    await redirectOf(signIn(eventOf(SETTINGS, jar, 'admin-1')));
    const { state } = JSON.parse(jar.feega_cloud_oauth);
    teamOrg.mockResolvedValue(null);

    const answer = await callback(eventOf(`https://oh.feega.app/api/cloud/github/callback?code=c&state=${state}`, jar, 'admin-1'));

    expect(answer.status).toBe(403);
    expect(orgVault.save).not.toHaveBeenCalled();
  });

  it('the install redirect refreshes the installations of the team connection', async () => {
    const held = { userId: 'org-1', grant: GRANT, user: { login: 'ada', avatar: '' } };
    orgVault.sealedGrantOf.mockResolvedValue(sealGrant(held, 'secret'));

    const moved = await redirectOf(callback(eventOf('https://oh.feega.app/api/cloud/github/callback?setup_action=install', {})));

    expect(moved.location).toBe('/app/p/new');
    expect(orgVault.save).toHaveBeenCalledWith('org-1', expect.objectContaining({ installationIds: [7] }), expect.any(String), undefined);
    expect(vault.save).not.toHaveBeenCalled();
  });
});

describe('disconnecting', () => {
  it('removes the org grant for an admin and touches no user grant', async () => {
    const answer = await signOut(eventOf('https://oh.feega.app/api/cloud/github/logout', {}, 'admin-1'));

    expect(answer.status).toBe(204);
    expect(orgVault.remove).toHaveBeenCalledWith('org-1');
    expect(vault.remove).not.toHaveBeenCalled();
  });

  it('refuses anyone the table does not allow to manage GitHub', async () => {
    teamOrg.mockResolvedValue(null);

    const answer = await signOut(eventOf('https://oh.feega.app/api/cloud/github/logout', {}, 'dev-1'));

    expect(answer.status).toBe(403);
    expect(orgVault.remove).not.toHaveBeenCalled();
  });
});

describe('the Cloud routes per role, as the table says', () => {
  const runAs = (role: string, action: OrgAction) => {
    memberships.role = role;
    const event = { ...(eventOf('https://oh.feega.app/api/cloud/x', {}, 'user-1') as object), request: new Request('https://oh.feega.app/api/cloud/x'), locals: { safeGetSession: async () => ({ user: { id: 'user-1' }, session: null }), db: async () => ({}) } };

    return cloudRoute(() => Response.json({ ok: true }), action)(event as never);
  };

  for (const action of [OrgAction.Edit, OrgAction.View]) {
    for (const role of ORG_ROLES) {
      it(`${action}: ${role} ${can(role, action) ? 'is let in' : 'gets a 403'}`, async () => {
        const response = await runAs(role, action);

        expect(response.status).toBe(can(role, action) ? 200 : 403);
      });
    }
  }

  it('shows a content editor where Studio is', async () => {
    expect(await (await runAs('content_editor', OrgAction.Edit)).json()).toMatchObject({ studio: '/studio' });
  });
});
