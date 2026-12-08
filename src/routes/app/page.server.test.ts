import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  memberships: [] as { org: { id: string }; role: string }[],
  asked: [] as string[],
  dbs: [] as unknown[]
}));

vi.mock('$lib/server/repos/orgs', () => ({ listMemberships: async () => mocks.memberships }));
vi.mock('$lib/server/projects/list', () => ({
  projectsOf: async (orgId: string, db: unknown) => {
    mocks.asked.push(orgId);
    mocks.dbs.push(db);
    return [{ id: `p-of-${orgId}`, name: 'n', framework: null, repo: null, branch: null, lastEditedAt: null, lastEditedBy: null, presence: [], links: { live: 0, viewers: 0 }, liveLinkId: null, sandbox: null }];
  }
}));

const { load } = await import('./+page.server');

const DB = { tag: 'callers-rls-db' };

const run = (user: { id: string } | null, cookie?: string) =>
  (load as any)({
    cookies: { get: () => cookie },
    locals: { safeGetSession: async () => ({ user }), db: async () => DB }
  });

beforeEach(() => {
  mocks.memberships = [{ org: { id: 'org-1' }, role: 'owner' }, { org: { id: 'org-2' }, role: 'developer' }];
  mocks.asked = [];
  mocks.dbs = [];
});

describe('/app load', () => {
  it('lists the projects of the team picked by the dz-org cookie', async () => {
    const { projects } = await run({ id: 'u1' }, 'org-2');

    expect(projects.map((card: { id: string }) => card.id)).toEqual(['p-of-org-2']);
    expect(mocks.dbs).toEqual([DB]);
  });

  it('falls back to the first team when no team is picked', async () => {
    await run({ id: 'u1' });

    expect(mocks.asked).toEqual(['org-1']);
  });

  it('lists nothing for a user who belongs to no team', async () => {
    mocks.memberships = [];

    await expect(run({ id: 'u1' })).resolves.toEqual({ projects: [] });
    expect(mocks.asked).toEqual([]);
  });

  it('lists nothing for a signed-out visitor', async () => {
    await expect(run(null)).resolves.toEqual({ projects: [] });
    expect(mocks.asked).toEqual([]);
  });
});
