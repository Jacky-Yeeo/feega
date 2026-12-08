import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('node:dns/promises', () => ({ lookup: async () => [{ address: '93.184.216.34', family: 4 }] }));
import { json } from '@sveltejs/kit';

const mocks = vi.hoisted(() => ({ signedIn: true, userId: 'bea', hub: null as unknown, db: null as unknown as import('$lib/server/cloud/testing/fake-db').FakeDb }));

vi.mock('$lib/server/cli-auth', () => ({
  openOrg: async () => (mocks.signedIn ? { call: { supabase: mocks.db, user: { id: mocks.userId, email: `${mocks.userId}@cliente.com` }, orgId: 'org-1' } } : { error: json({ error: 'Missing or invalid Authorization header' }, { status: 401 }) })
}));
vi.mock('$lib/server/site-edit/live-hub', () => ({ hubForOrg: async () => mocks.hub }));
vi.mock('$lib/server/github-account/team-live', () => ({ adoptTeamGrant: async () => {} }));
vi.mock('$lib/server/cloud-vm/config', () => ({ cloudSecret: () => 'secret' }));

import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { github } from '$lib/server/cloud-vm/github';
import { fakeGithub } from '$lib/server/site-edit/fake-github';
import { GET as sources } from './sources/+server';
import { GET as pages } from './pages/+server';
import { POST as pageFields } from './page/+server';
import { GET as sites, PUT as register } from './sites/+server';
import { GET as matchSite } from './sites/match/+server';

const REPO = 'acme/site';
const ORIGIN = 'https://cliente.com';
const SITE = { 'src/routes/+page.svelte': '<h1>Build faster</h1>\n<p>Welcome</p>', 'src/routes/about/+page.svelte': '<p>Welcome</p>', 'package.json': '{"name":"x"}' };
const keeper = { current: async () => 'token', renew: async () => 'token' };

const TABLES = () => ({
  orgs_members: [
    { org_id: 'org-1', user_id: 'bea', role: 'content_editor' },
    { org_id: 'org-1', user_id: 'ada', role: 'admin' },
    { org_id: 'org-1', user_id: 'dev', role: 'developer' },
    { org_id: 'org-1', user_id: 'vic', role: 'viewer' },
    { org_id: 'org-2', user_id: 'bea', role: 'content_editor' }
  ],
  org_sites: [
    { org_id: 'org-1', origin: ORIGIN, repo: REPO, branch: 'main' },
    { org_id: 'org-9', origin: 'https://other.com', repo: 'x/y', branch: 'main' }
  ],
  org_github_connections: []
});

function connect(remote: ReturnType<typeof fakeGithub>) {
  mocks.hub = github(keeper, { send: remote.send });
}

const as = (userId: string) => void (mocks.userId = userId);
const get = (handler: (event: never) => Promise<Response>, path: string, query: string) => handler({ request: new Request('https://oh.feega.app'), url: new URL(`https://oh.feega.app/api/v1/site-edit/${path}?${query}`) } as never);
const post = (handler: (event: never) => Promise<Response>, body: Record<string, unknown>) => handler({ request: new Request('https://oh.feega.app', { method: 'POST', body: JSON.stringify({ origin: ORIGIN, ...body }) }) } as never);
const readFrom = (origin = ORIGIN) => get(sources as never, 'sources', `origin=${encodeURIComponent(origin)}`);

const liveSite = (html: string) => vi.stubGlobal('fetch', async (url: string) => (String(url).endsWith('sitemap.xml') ? new Response('', { status: 404 }) : new Response(html, { headers: { 'content-type': 'text/html' } })));

beforeEach(() => {
  mocks.signedIn = true;
  mocks.userId = 'bea';
  mocks.hub = null;
  mocks.db = fakeDb(TABLES(), { unique: { org_sites: ['org_id', 'origin'] } });
  vi.unstubAllGlobals();
});

describe('who may use a site', () => {
  it('answers 401 without credentials', async () => {
    mocks.signedIn = false;

    expect((await readFrom()).status).toBe(401);
  });

  it('answers 403 for a site the team did not register, writing nothing', async () => {
    const remote = fakeGithub(SITE);
    connect(remote);

    const reply = await readFrom('https://other.com');

    expect(reply.status).toBe(403);
    expect((await reply.json()).registered).toBe(false);
    expect(remote.requests).toEqual([]);
  });

  it('answers 403 to a viewer: only clients and the team use Studio', async () => {
    as('vic');
    connect(fakeGithub(SITE));

    expect((await readFrom()).status).toBe(403);
  });

  it('answers 403 to a person outside the org', async () => {
    as('eve');
    connect(fakeGithub(SITE));

    expect((await readFrom()).status).toBe(403);
  });

  it('answers 400 for a malformed origin', async () => {
    expect((await readFrom('not-a-url')).status).toBe(400);
  });

  it('answers 403 when the agency has not connected GitHub', async () => {
    const reply = await readFrom();

    expect(reply.status).toBe(403);
    expect((await reply.json()).error).toContain('agency');
  });
});

describe('GET /api/v1/site-edit/sources', () => {
  it('lets a client read the text-bearing files of the branch of the team repo', async () => {
    const remote = fakeGithub(SITE);
    connect(remote);

    const reply = await readFrom();
    const body = await reply.json();

    expect(reply.status).toBe(200);
    expect(body.head).toBe(remote.head());
    expect(body.files.map((file: { path: string }) => file.path).sort()).toEqual(['src/routes/+page.svelte', 'src/routes/about/+page.svelte']);
  });
});

describe('GET /api/v1/site-edit/pages and /page', () => {
  it('lists the routes found in the repo', async () => {
    connect(fakeGithub(SITE));
    liveSite('');

    const body = await (await get(pages as never, 'pages', `origin=${ORIGIN}`)).json();

    expect(body.pages).toEqual(['/', '/about']);
  });

  it('gives the fields of the texts the live page reported, matched to the repo', async () => {
    connect(fakeGithub(SITE));

    const body = await (await post(pageFields as never, { route: '/', texts: ['Build faster', 'Welcome'] })).json();

    expect(body.preview).toBe('live');
    expect(body.fields.map((field: { text: string; verdict: string }) => [field.text, field.verdict])).toEqual([['Build faster', 'editable'], ['Welcome', 'shared']]);
  });

  it('falls back to the route file when the page reported nothing', async () => {
    connect(fakeGithub(SITE));

    const body = await (await post(pageFields as never, { route: '/', texts: [] })).json();

    expect(body.preview).toBe('unavailable');
  });
});

describe('/api/v1/site-edit/sites', () => {
  const put = (body: unknown) => register({ request: new Request('https://oh.feega.app', { method: 'PUT', body: JSON.stringify(body) }) } as never);
  const list = () => sites({ request: new Request('https://oh.feega.app') } as never);

  it('shows a client the sites of their orgs without repository or branch', async () => {
    const body = await (await list()).json();

    expect(body.sites).toEqual([{ origin: ORIGIN, slug: 'cliente.com', orgId: 'org-1' }]);
    expect(body.teams).toEqual([]);
  });

  it('shows an admin the repository and whether GitHub is connected', async () => {
    as('ada');
    mocks.db.tables.org_github_connections = [{ org_id: 'org-1', login: 'agency', github_user_id: 1, avatar_url: '', installation_ids: [] }];

    const body = await (await list()).json();

    expect(body.sites[0]).toMatchObject({ repo: REPO, branch: 'main' });
    expect(body.teams[0].github.login).toBe('agency');
  });

  it('shows a developer whether the team connected GitHub, without letting them manage it', async () => {
    as('dev');
    mocks.db.tables.org_github_connections = [{ org_id: 'org-1', login: 'agency', github_user_id: 1, avatar_url: '', installation_ids: [] }];

    const body = await (await list()).json();

    expect(body.teams).toEqual([{ orgId: 'org-1', canManage: false, github: { login: 'agency', avatar: '' } }]);
    expect(body.sites[0].repo).toBeUndefined();
  });

  it('tells a developer the team has no GitHub yet', async () => {
    as('dev');

    expect((await (await list()).json()).teams).toEqual([{ orgId: 'org-1', canManage: false, github: null }]);
  });

  it('tells an admin they can manage it', async () => {
    as('ada');

    expect((await (await list()).json()).teams[0].canManage).toBe(true);
  });

  it('lets an admin register a site and refuses a client', async () => {
    as('ada');
    expect((await put({ origin: 'https://nuovo.com', repo: 'acme/nuovo', branch: 'main' })).status).toBe(200);
    expect(mocks.db.tables.org_sites).toContainEqual(expect.objectContaining({ org_id: 'org-1', origin: 'https://nuovo.com', repo: 'acme/nuovo', created_by: 'ada' }));

    as('bea');
    expect((await put({ origin: 'https://x.com', repo: 'acme/x', branch: 'main' })).status).toBe(403);
  });

  it('rejects an address Feega should not fetch and a malformed repo', async () => {
    as('ada');

    expect((await put({ origin: 'http://169.254.169.254', repo: 'acme/x', branch: 'main' })).status).toBe(400);
    expect((await put({ origin: 'https://x.com', repo: '../x', branch: 'main' })).status).toBe(400);
  });
});


describe('/api/v1/site-edit/sites/match', () => {
  const match = (repo: string, branch = 'main') => matchSite({ request: new Request('https://oh.feega.app'), url: new URL(`https://oh.feega.app/x?repo=${encodeURIComponent(repo)}&branch=${encodeURIComponent(branch)}`) } as never);
  const found = async (repo: string, branch?: string) => (await (await match(repo, branch)).json()).site;

  it('finds the registered site of a local repository, whatever the case', async () => {
    as('dev');

    expect(await found('Acme/Site')).toEqual({ origin: ORIGIN, slug: 'cliente.com', orgId: 'org-1' });
  });

  it('finds nothing for a repository nobody registered, or one of another team', async () => {
    as('dev');

    expect(await found('acme/unknown')).toBeNull();
    expect(await found('x/y')).toBeNull();
  });

  it('finds nothing for a role that cannot use Studio', async () => {
    as('vic');

    expect(await found(REPO)).toBeNull();
  });

  it('prefers the site registered on the branch the project is on', async () => {
    as('dev');
    mocks.db.tables.org_sites.push({ org_id: 'org-1', origin: 'https://staging.cliente.com', repo: REPO, branch: 'staging' });

    expect((await found(REPO, 'staging')).origin).toBe('https://staging.cliente.com');
    expect((await found(REPO, 'main')).origin).toBe(ORIGIN);
    expect((await found(REPO, 'feature/x')).origin).toBe(ORIGIN);
  });

  it('answers 401 without credentials', async () => {
    mocks.signedIn = false;

    expect((await match(REPO)).status).toBe(401);
  });
});
