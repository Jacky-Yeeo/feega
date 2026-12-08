import { describe, expect, it } from 'vitest';
import { sealGrant, type HeldGrant } from '$lib/server/cloud-vm/grant-cookie';
import { Access } from './repo-proof';
import { githubRepoAccess } from './repo-access-github';

const SECRET = 'cloud-secret';
const NOW = 1_000_000;
const HELD: HeldGrant = { userId: 'org-1', grant: { token: 'ghu_ada', expiresAt: NOW + 3_600_000, refreshToken: 'ghr', refreshExpiresAt: NOW + 7_200_000 }, user: { login: 'ada', avatar: '' } };
const APP = { clientId: 'id', secret: 's' };

const team = (sealed: string | null) => ({ secret: SECRET, orgVault: { sealedGrantOf: async () => sealed, renew: async () => {}, save: async () => {} }, members: async () => [], legacyGrants: async () => [] });

const access = (repo: Response, sealed: string | null = sealGrant(HELD, SECRET)) => {
  const urls: string[] = [];
  const tokens: string[] = [];
  const send = (async (url: string, init: RequestInit) => {
    urls.push(String(url));
    tokens.push(String((init.headers as Record<string, string>).authorization));

    return repo;
  }) as unknown as typeof fetch;
  const check = githubRepoAccess({ team: team(sealed),  app: APP, send, now: () => NOW });

  return { check, urls, tokens };
};

describe('githubRepoAccess', () => {
  it('reads the permissions GitHub gives the host own token', async () => {
    const { check, urls, tokens } = access(Response.json({ permissions: { pull: true, push: true } }));

    expect(await check('org-1', 'acme/shop')).toBe(Access.Push);
    expect(urls).toEqual(['https://api.github.com/repos/acme/shop']);
    expect(tokens).toEqual(['Bearer ghu_ada']);
  });

  it('is read when the host cannot push', async () => {
    expect(await access(Response.json({ permissions: { pull: true, push: false } })).check('org-1', 'acme/shop')).toBe(Access.Read);
  });

  it('is none when GitHub does not show the repo to the host', async () => {
    expect(await access(new Response('{}', { status: 404 })).check('org-1', 'acme/shop')).toBe(Access.None);
  });

  it('is none when the host has no GitHub connection, without calling GitHub', async () => {
    const { check, urls } = access(Response.json({ permissions: { push: true } }), null);

    expect(await check('org-1', 'acme/shop')).toBe(Access.None);
    expect(urls).toEqual([]);
  });

  it('is none when the app is not configured', async () => {
    const check = githubRepoAccess({ team: team(sealGrant(HELD, SECRET)),  app: null, send: fetch, now: () => NOW });

    expect(await check('org-1', 'acme/shop')).toBe(Access.None);
  });

  it('is none for a repo name that is not owner/name', async () => {
    const { check, urls } = access(Response.json({ permissions: { push: true } }));

    expect(await check('org-1', '../orgs/acme')).toBe(Access.None);
    expect(urls).toEqual([]);
  });
});
