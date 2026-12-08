import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('node:dns/promises', () => ({ lookup: async () => [{ address: '93.184.216.34', family: 4 }] }));

const mocks = vi.hoisted(() => ({ userId: 'ada', db: null as unknown as import('$lib/server/cloud/testing/fake-db').FakeDb }));

vi.mock('$lib/server/cli-auth', () => ({
  openOrg: async () => ({ call: { supabase: mocks.db, user: { id: mocks.userId, email: `${mocks.userId}@agency.com` }, orgId: 'org-1' } })
}));
vi.mock('$lib/server/site-edit/live-hub', () => ({ hubForOrg: async () => null }));
vi.mock('$lib/server/github-account/team-live', () => ({ adoptTeamGrant: async () => {} }));

import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { GET as status } from '../status/+server';
import { DELETE, PUT } from './+server';

const call = (handler: unknown, init: { method?: string; body?: unknown; query?: string } = {}) =>
  (handler as (event: never) => Promise<Response>)({ request: new Request('https://oh.feega.app', { method: init.method ?? 'GET', body: init.body ? JSON.stringify(init.body) : undefined }), url: new URL(`https://oh.feega.app/x${init.query ?? ''}`) } as never);

const SITE = { origin: 'https://client.com', repo: 'acme/site', branch: 'main' };
const STORED: Record<string, string> = { 'www.client.com': 'https://www.client.com', 'http://client.com/pricing': 'http://client.com', 'CLIENT.com/': 'https://client.com', 'https://client.com': 'https://client.com' };
const rows = (table: string) => mocks.db.tables[table];

beforeEach(() => {
  mocks.userId = 'ada';
  mocks.db = fakeDb(
    {
      orgs_members: [
        { org_id: 'org-1', user_id: 'ada', role: 'admin' },
        { org_id: 'org-1', user_id: 'dev', role: 'developer' },
        { org_id: 'org-1', user_id: 'eve', role: 'content_editor' }
      ],
      org_sites: [{ org_id: 'org-1', ...SITE }],
      site_drafts: [{ org_id: 'org-1', origin: SITE.origin, route: '/', field_key: 'a' }, { org_id: 'org-1', origin: 'https://other.com', route: '/', field_key: 'b' }],
      site_schedules: [{ org_id: 'org-1', origin: SITE.origin, status: 'scheduled' }, { org_id: 'org-1', origin: SITE.origin, status: 'published' }]
    },
    { unique: { org_sites: ['org_id', 'origin'] } }
  );
  vi.unstubAllGlobals();
});

describe('registering a site', () => {
  it.each(Object.keys(STORED))('stores %s as an https origin', async (typed) => {
    mocks.db.tables.org_sites = [];

    const reply = await call(PUT, { method: 'PUT', body: { ...SITE, origin: typed } });

    expect(reply.status).toBe(200);
    expect(rows('org_sites')[0].origin).toBe(STORED[typed]);
  });

  it('refuses garbage', async () => {
    expect((await call(PUT, { method: 'PUT', body: { ...SITE, origin: 'not a site' } })).status).toBe(400);
  });

  it('changes the address of a registered site and keeps its drafts and pending schedules', async () => {
    const reply = await call(PUT, { method: 'PUT', body: { ...SITE, origin: 'new-client.com', previous: SITE.origin, root: 'landing' } });

    expect(reply.status).toBe(200);
    expect(rows('org_sites')).toMatchObject([{ origin: 'https://new-client.com', root: 'landing' }]);
    expect(rows('site_drafts').map((row) => row.origin)).toEqual(['https://new-client.com', 'https://other.com']);
    expect(rows('site_schedules').map((row) => row.origin)).toEqual(['https://new-client.com', 'https://new-client.com']);
  });

  it('refuses an address change for a site that is not registered', async () => {
    expect((await call(PUT, { method: 'PUT', body: { ...SITE, origin: 'new-client.com', previous: 'https://ghost.com' } })).status).toBe(404);
  });

  it('keeps the other sites when one changes its address onto a taken one', async () => {
    rows('org_sites').push({ org_id: 'org-1', origin: 'https://taken.com', repo: 'acme/other', branch: 'main' });

    const reply = await call(PUT, { method: 'PUT', body: { ...SITE, origin: 'taken.com', previous: SITE.origin } });

    expect(reply.status).toBe(409);
    expect(rows('org_sites')).toHaveLength(2);
  });

  it('lets only an owner or admin change a site', async () => {
    mocks.userId = 'dev';

    expect((await call(PUT, { method: 'PUT', body: { ...SITE, origin: 'new-client.com', previous: SITE.origin } })).status).toBe(403);
  });
});

describe('removing a site', () => {
  it('deletes the site, its drafts and cancels what was scheduled, leaving the other sites alone', async () => {
    const reply = await call(DELETE, { method: 'DELETE', body: { origin: SITE.origin } });

    expect(reply.status).toBe(200);
    expect(rows('org_sites')).toEqual([]);
    expect(rows('site_drafts').map((row) => row.origin)).toEqual(['https://other.com']);
    expect(rows('site_schedules').map((row) => row.status)).toEqual(['cancelled', 'published']);
  });

  it('finds the site by its www twin', async () => {
    expect((await call(DELETE, { method: 'DELETE', body: { origin: 'www.client.com' } })).status).toBe(200);
    expect(rows('org_sites')).toEqual([]);
  });

  it.each(['dev', 'eve'])('refuses %s', async (user) => {
    mocks.userId = user;

    expect((await call(DELETE, { method: 'DELETE', body: { origin: SITE.origin } })).status).toBe(403);
    expect(rows('org_sites')).toHaveLength(1);
  });

  it('answers 404 for a site that is not registered', async () => {
    expect((await call(DELETE, { method: 'DELETE', body: { origin: 'https://ghost.com' } })).status).toBe(404);
  });
});

describe('matching the snippet origin', () => {
  it('opens a site registered on the apex when the page is served at www', async () => {
    vi.stubGlobal('fetch', async () => new Response('<script src="https://oh.feega.app/feega-site.js"></script>', { headers: { 'content-type': 'text/html' } }));

    const reply = await call(status, { query: `?origin=${encodeURIComponent('https://www.client.com')}` });

    expect(await reply.json()).toMatchObject({ state: 'ready' });
  });

  it('opens a site registered on www when the page is served at the apex', async () => {
    mocks.db.tables.org_sites = [{ org_id: 'org-1', ...SITE, origin: 'https://www.client.com' }];
    vi.stubGlobal('fetch', async () => new Response('<script src="https://oh.feega.app/feega-site.js"></script>', { headers: { 'content-type': 'text/html' } }));

    expect(await (await call(status, { query: `?origin=${encodeURIComponent('https://client.com')}` })).json()).toMatchObject({ state: 'ready' });
  });
});
