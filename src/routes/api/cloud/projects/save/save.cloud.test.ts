import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ db: null as unknown, hub: null as unknown, app: { slug: 'feega' } as unknown }));

vi.mock('$lib/server/cloud-vm/call', () => ({
  cloudRoute: (handler: (call: unknown, url: URL, body: Record<string, unknown>) => Response | Promise<Response>) => async (event: { request: Request }) =>
    handler({ sessionToken: 'jwt-ada', userId: 'ada', hub: mocks.hub, app: mocks.app }, new URL(event.request.url), await event.request.json().catch(() => ({})))
}));

vi.mock('$lib/server/cli-auth', () => ({
  openOrg: async () => ({ call: { supabase: mocks.db, user: { id: 'ada' }, orgId: 'org-1' } })
}));

import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { AccessError, RepoRefusal, RepoRefused } from '$lib/server/cloud-vm/github';
import { POST } from './+server';

const UNIQUE = { team_projects: ['org_id', 'repo', 'created_by', 'name'], project_presence: ['project_id', 'user_id', 'surface'] };

const post = (body: unknown) => POST({ request: new Request('https://oh.feega.app/api/cloud/projects/save', { method: 'POST', body: JSON.stringify(body) }) } as never);

const ASK = { stack: 'next', name: 'Shop Front', files: { 'package.json': '{}', 'app/page.tsx': 'export default 1' } };

function fakeHub(over: object = {}) {
  const pushed: { repo: string; files: string[] }[] = [];
  const hub = {
    createRepo: async (name: string) => ({ repo: `ada/${name}`, branch: 'main' }),
    startHistory: async ({ repo, files }: { repo: string; files: Record<string, string> }) => void pushed.push({ repo, files: Object.keys(files) }),
    ...over
  };

  return { hub, pushed };
}

beforeEach(() => {
  mocks.db = fakeDb({ profiles: [{ id: 'ada', name: 'Ada', email: 'a@x.co' }], orgs_members: [{ org_id: 'org-1', user_id: 'ada', role: 'developer' }] }, { unique: UNIQUE });
});

describe('POST /api/cloud/projects/save', () => {
  it('creates the repo, pushes the files and registers the team project', async () => {
    const { hub, pushed } = fakeHub();
    mocks.hub = hub;

    const response = await post(ASK);
    const out = await response.json();

    expect(response.status).toBe(200);
    expect(out).toMatchObject({ repo: 'ada/shop-front', path: '/app/p/ada--shop-front', branch: 'main' });
    expect(pushed[0].files).toEqual(['package.json', 'app/page.tsx']);
    expect((mocks.db as { tables: Record<string, unknown[]> }).tables.team_projects).toEqual([expect.objectContaining({ id: out.id, org_id: 'org-1', repo: 'ada/shop-front', framework: 'next', name: 'Shop Front' })]);
  });

  it('asks to connect GitHub when there is no connection', async () => {
    mocks.hub = null;

    expect((await post(ASK)).status).toBe(401);
  });

  it('rejects an unknown stack or no files without touching GitHub', async () => {
    const { hub, pushed } = fakeHub();
    mocks.hub = hub;

    expect((await post({ ...ASK, stack: 'rails' })).status).toBe(400);
    expect((await post({ ...ASK, files: {} })).status).toBe(400);
    expect(pushed).toEqual([]);
  });

  it('says so when the GitHub App cannot create repos, registering nothing', async () => {
    mocks.hub = fakeHub({ createRepo: async () => { throw new RepoRefused(RepoRefusal.NoPermission); } }).hub;

    const response = await post(ASK);

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ error: 'no-permission', fallbackUrl: 'https://github.com/new' });
    expect((mocks.db as { tables: Record<string, unknown[]> }).tables.team_projects ?? []).toEqual([]);
  });

  it('says so when the name is taken', async () => {
    mocks.hub = fakeHub({ createRepo: async () => { throw new RepoRefused(RepoRefusal.NameTaken); } }).hub;

    expect((await post(ASK)).status).toBe(409);
  });

  it('points to the install page when the new repo is out of reach', async () => {
    mocks.hub = fakeHub({ startHistory: async () => { throw new AccessError('u'); } }).hub;

    const out = await (await post(ASK)).json();

    expect(out).toMatchObject({ error: 'no-access', installUrl: 'https://github.com/apps/feega/installations/new' });
  });
});

describe('a project too big for one request', () => {
  it('is refused, asking for the patch instead', async () => {
    const { hub, pushed } = fakeHub();
    mocks.hub = hub;

    const response = await post({ ...ASK, files: { 'big.txt': 'x'.repeat(4 * 1024 * 1024 + 1) } });

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: 'too-big' });
    expect(pushed).toEqual([]);
  });
});
