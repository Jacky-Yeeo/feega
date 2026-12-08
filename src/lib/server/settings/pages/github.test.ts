import { describe, expect, it, vi } from 'vitest';

const githubStatusFor = vi.fn();
vi.mock('$lib/server/cloud-vm/config', () => ({ githubApp: () => ({ clientId: 'c', secret: 's', slug: 'feega' }) }));
vi.mock('$lib/server/github-account/status', () => ({ githubStatusFor: (...args: unknown[]) => githubStatusFor(...args) }));

import { GithubState } from '$lib/github-account/status';
import { load } from './github';

const event = (user: { id: string } | null) => ({ locals: { safeGetSession: async () => ({ user }), db: async () => 'db' }, parent: async () => ({ org: { id: 'org-1', role: 'developer' } }) }) as never;

describe('the GitHub settings page', () => {
  it('shows the status of the team of the signed-in member', async () => {
    githubStatusFor.mockResolvedValue({ state: GithubState.Connected, login: 'ada' });

    expect(await load(event({ id: 'user-1' }))).toMatchObject({ login: 'ada' });
    expect(githubStatusFor).toHaveBeenCalledWith('db', 'org-1', 'developer');
  });

  it('shows a signed-out visitor as disconnected without reading anything', async () => {
    githubStatusFor.mockClear();

    expect((await load(event(null))).state).toBe(GithubState.Disconnected);
    expect(githubStatusFor).not.toHaveBeenCalled();
  });
});
