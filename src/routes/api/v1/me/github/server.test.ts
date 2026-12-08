import { describe, expect, it, vi } from 'vitest';
import { GithubState } from '$lib/github-account/status';

const githubStatusFor = vi.fn();
const memberships = vi.hoisted(() => ({ list: [{ org: { id: 'org-1' }, role: 'developer' }] as unknown[] }));

vi.mock('$lib/server/repos/orgs', () => ({ listMemberships: async () => memberships.list }));

vi.mock('$lib/server/db/client', () => ({ createUserDb: () => ({}) }));
vi.mock('$lib/server/nav-cache', () => ({ verifiedToken: async (_db: unknown, token: string) => (token === 'good' ? { id: 'u1' } : null) }));
vi.mock('$lib/server/github-account/status', () => ({ githubStatusFor: (...args: unknown[]) => githubStatusFor(...args) }));

const { GET } = await import('./+server');

const get = (token?: string) => (GET as (e: unknown) => Promise<Response>)({ url: new URL('https://feega.test/api/v1/me/github'), request: new Request('https://feega.test/api/v1/me/github', { headers: token ? { authorization: `Bearer ${token}` } : {} }) });

describe('GET /api/v1/me/github', () => {
  it('answers the GitHub status of the caller team to the desktop app and the editor', async () => {
    githubStatusFor.mockResolvedValue({ state: GithubState.Connected, login: 'ada' });

    const res = await get('good');

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ state: 'connected', login: 'ada' });
    expect(githubStatusFor).toHaveBeenCalledWith(expect.anything(), 'org-1', 'developer');
  });

  it('answers 404 to a caller who belongs to no team', async () => {
    memberships.list = [];

    expect((await get('good')).status).toBe(404);
    memberships.list = [{ org: { id: 'org-1' }, role: 'developer' }];
  });

  it('refuses a caller without a valid token', async () => {
    expect((await get()).status).toBe(401);
    expect((await get('bad')).status).toBe(401);
  });
});
