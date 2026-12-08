import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('node:dns/promises', () => ({ lookup: async () => [{ address: '93.184.216.34', family: 4 }] }));
import { json } from '@sveltejs/kit';

const mocks = vi.hoisted(() => ({ userId: 'ada', db: null as unknown as import('$lib/server/cloud/testing/fake-db').FakeDb, stored: [] as { key: string; value: string }[], mails: [] as { to: string }[] }));

vi.mock('$lib/server/cli-auth', () => ({
  openOrg: async () => ({ call: { supabase: mocks.db, user: { id: mocks.userId, email: `${mocks.userId}@agency.com` }, orgId: 'org-1' } })
}));
vi.mock('$lib/server/site-edit/live-hub', () => ({ hubForOrg: async () => null }));
vi.mock('$lib/server/github-account/team-live', () => ({ adoptTeamGrant: async () => {} }));
vi.mock('$lib/server/site-edit/vault', () => ({ realVault: () => ({ projectOf: async () => null, names: async () => [], values: async () => ({}), put: async (_p: string, _u: string, vars: { key: string; value: string }[]) => void mocks.stored.push(...vars) }) }));
vi.mock('$lib/server/email', () => ({ sendEmail: async (mail: { to: string }) => void mocks.mails.push(mail) }));
vi.mock('$lib/server/repos/orgs', () => ({ listMembers: async () => [{ userId: 'ada', role: 'admin', email: 'ada@agency.com' }, { userId: 'dev', role: 'developer', email: 'dev@agency.com' }] }));
vi.mock('$lib/server/app-url', () => ({ appOrigin: (url: URL) => url.origin }));

import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { GET as inviteStatus } from './invite-status/+server';
import { GET as requests, POST as ask } from './admin-requests/+server';
import { PUT as inviteKeys } from './invite-keys/+server';
import { GET as status } from './status/+server';
import { PUT as register } from './sites/+server';

const ORIGIN = 'https://client.com';

const call = (handler: unknown, init: { method?: string; body?: unknown; query?: string } = {}) =>
  (handler as (event: never) => Promise<Response>)({ request: new Request('https://oh.feega.app', { method: init.method ?? 'GET', body: init.body ? JSON.stringify(init.body) : undefined }), url: new URL(`https://oh.feega.app/x${init.query ?? ''}`) } as never);

beforeEach(() => {
  mocks.userId = 'ada';
  mocks.stored = [];
  mocks.mails = [];
  mocks.db = fakeDb(
    { orgs_members: [{ org_id: 'org-1', user_id: 'ada', role: 'admin' }, { org_id: 'org-1', user_id: 'dev', role: 'developer' }], org_sites: [], org_github_connections: [], org_access_requests: [], team_projects: [] },
    { unique: { org_sites: ['org_id', 'origin'] } }
  );
  vi.unstubAllGlobals();
});

describe('the invite flow, server side', () => {
  it('an admin registers the site, uploads keys and sees the site ready once the snippet is live', async () => {
    expect((await call(inviteStatus)).status).toBe(200);
    expect(await (await call(inviteStatus)).json()).toMatchObject({ role: 'admin', github: false });

    expect((await call(register, { method: 'PUT', body: { origin: ORIGIN, repo: 'acme/site', branch: 'main' } })).status).toBe(200);
    expect((await call(inviteKeys, { method: 'PUT', body: { origin: ORIGIN, vars: [{ key: 'API_TOKEN', value: 's3cret' }] } })).status).toBe(200);
    expect(mocks.stored).toEqual([{ key: 'API_TOKEN', value: 's3cret' }]);

    vi.stubGlobal('fetch', async () => new Response('<script src="https://oh.feega.app/feega-site.js"></script>', { headers: { 'content-type': 'text/html' } }));
    expect(await (await call(status, { query: `?origin=${encodeURIComponent(ORIGIN)}` })).json()).toMatchObject({ state: 'ready' });

    vi.stubGlobal('fetch', async () => new Response('<p>no snippet</p>', { headers: { 'content-type': 'text/html' } }));
    expect(await (await call(status, { query: `?origin=${encodeURIComponent(ORIGIN)}` })).json()).toMatchObject({ state: 'waiting', snippet: false });
  });

  it('status refuses a site the team did not register, without fetching', async () => {
    const fetched = vi.fn();
    vi.stubGlobal('fetch', fetched);

    expect((await call(status, { query: `?origin=${encodeURIComponent('https://evil.com')}` })).status).toBe(403);
    expect(fetched).not.toHaveBeenCalled();
  });

  it('a developer asks the admins, who see the request and get an email', async () => {
    mocks.userId = 'dev';
    expect((await call(ask, { method: 'POST', body: { repo: 'acme/site', origin: ORIGIN } })).status).toBe(200);
    expect(mocks.mails).toEqual([{ to: 'ada@agency.com', subject: expect.any(String), text: expect.any(String), html: expect.any(String) }].map((mail) => expect.objectContaining({ to: mail.to })));
    expect((await (await call(requests)).json()).requests).toEqual([]);

    mocks.userId = 'ada';
    expect((await (await call(requests)).json()).requests).toHaveLength(1);
  });

  it('a developer cannot register a site or send keys for an unregistered one', async () => {
    mocks.userId = 'dev';

    expect((await call(register, { method: 'PUT', body: { origin: ORIGIN, repo: 'acme/site', branch: 'main' } })).status).toBe(403);
    expect((await call(inviteKeys, { method: 'PUT', body: { origin: ORIGIN, vars: [{ key: 'A', value: 'b' }] } })).status).toBe(403);
  });
});
