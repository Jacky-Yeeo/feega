import { describe, expect, it, vi } from 'vitest';

const SITES = [
  { origin: 'https://main.example.com', repo: 'acme/site', branch: 'main', orgId: 'org-1' },
  { origin: 'https://staging.example.com', repo: 'acme/site', branch: 'staging', orgId: 'org-1' }
];

vi.mock('$lib/server/cli-auth', () => ({ openOrg: async () => ({ call: { supabase: {}, user: { id: 'user-1' } } }) }));
vi.mock('$lib/server/site-edit/access', () => ({ usableSites: async () => ({ sites: SITES, roles: new Map() }) }));

const { GET } = await import('./+server');

const match = async (branch: string) => {
  const url = new URL(`https://oh.feega.app/api/v1/site-edit/sites/match?repo=acme/site&branch=${branch}`);
  const response = await GET({ request: new Request(url), url } as unknown as Parameters<typeof GET>[0]);
  return (await response.json()).site;
};

describe('sites/match', () => {
  it('matches the site registered on the checked-out branch', async () => {
    expect((await match('main'))?.origin).toBe('https://main.example.com');
  });

  it('prefers the site registered on the checked-out branch', async () => {
    expect((await match('staging'))?.origin).toBe('https://staging.example.com');
  });

  it('maps a feature branch to the repository site', async () => {
    expect((await match('feature-x'))?.origin).toBe('https://main.example.com');
  });

  it('gives no team site to an unregistered repository', async () => {
    const url = new URL('https://oh.feega.app/api/v1/site-edit/sites/match?repo=other/site&branch=main');
    const response = await GET({ request: new Request(url), url } as unknown as Parameters<typeof GET>[0]);
    expect((await response.json()).site).toBeNull();
  });
});
