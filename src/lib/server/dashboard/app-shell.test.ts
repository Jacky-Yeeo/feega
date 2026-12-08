import { describe, expect, it, vi } from 'vitest';
import { ProjectMode } from '$lib/project-mode';

const listMemberships = vi.fn(async () => [
  { org: { id: 'org-a', name: 'A', slug: 'a' }, role: 'owner' },
  { org: { id: 'org-b', name: 'B', slug: 'b' }, role: 'developer' }
]);
vi.mock('$lib/server/repos/orgs', () => ({ listMemberships }));
vi.mock('$lib/server/repos/profiles', () => ({ ensureProfile: vi.fn(async () => ({ name: 'Provider Ada', displayName: 'Ada Lovelace', email: 'ada@x.it', avatarUrl: 'https://g.co/p.png', picture: 'https://s.co/up.webp' })) }));
const orgCreditBalance = vi.fn(async (_db: unknown, _org: string) => 42);
vi.mock('$lib/server/credits', () => ({ orgCreditBalance }));
vi.mock('$lib/server/repos/projects', () => ({
  listProjects: vi.fn(async () => [
    { id: 'p1', name: 'Launch', mode: ProjectMode.Standard },
    { id: 'p2', name: 'Private', mode: ProjectMode.Uncensored }
  ])
}));

const { appShell, shellOf } = await import('./app-shell');

const locals = { safeGetSession: async () => ({ session: {}, user: { id: 'u1' } }), db: async () => ({}) };
const cookies = (org?: string) => ({ get: (name: string) => (name === 'dz-org' ? org : undefined) });

describe('the /app shell: who, which workspace, how many credits', () => {
  it('opens the workspace chosen in the cookie and lists its standard projects', async () => {
    const shell = await appShell({ locals, cookies: cookies('org-b') } as never);
    expect(shell.org).toEqual({ id: 'org-b', name: 'B', slug: 'b', role: 'developer' });
    expect(shell.workspaces.map((w) => w.id)).toEqual(['org-a', 'org-b']);
    expect(shell.creditBalance).toBe(42);
    expect(shell.projects).toEqual([{ id: 'p1', name: 'Launch' }]);
  });

  it('names the account by its chosen name and shows the uploaded picture', async () => {
    const shell = await appShell({ locals, cookies: cookies('org-b') } as never);

    expect(shell.profile).toEqual({ name: 'Ada Lovelace', email: 'ada@x.it', avatarUrl: 'https://s.co/up.webp' });
  });

  it('a user with no workspace yet goes through the bootstrap at the root', async () => {
    listMemberships.mockResolvedValueOnce([]);
    const refused = await appShell({ locals, cookies: cookies() } as never).catch((e) => e);
    expect(refused).toMatchObject({ status: 303, location: '/' });
  });

  it('reads a known workspace alongside the memberships, not after them', async () => {
    let release: (m: unknown) => void = () => {};
    listMemberships.mockReturnValueOnce(new Promise((r) => (release = r)) as never);
    orgCreditBalance.mockClear();

    const pending = shellOf({} as never, { id: 'u1' } as never, 'org-b');
    await new Promise((r) => setTimeout(r, 0));

    expect(orgCreditBalance).toHaveBeenCalledWith(expect.anything(), 'org-b');
    release([{ org: { id: 'org-b', name: 'B', slug: 'b' }, role: 'developer' }]);
    expect((await pending)?.creditBalance).toBe(42);
  });

  it('a guessed workspace the user left is discarded for the one they belong to', async () => {
    listMemberships.mockResolvedValueOnce([{ org: { id: 'org-a', name: 'A', slug: 'a' }, role: 'owner' }]);
    orgCreditBalance.mockImplementation(async (_db, org) => {
      if (org === 'org-gone') {
        throw new Error('rls');
      }
      return 7;
    });

    const shell = await shellOf({} as never, { id: 'u1' } as never, 'org-gone');

    expect(shell?.org.id).toBe('org-a');
    expect(shell?.creditBalance).toBe(7);
    orgCreditBalance.mockImplementation(async () => 42);
  });
});
