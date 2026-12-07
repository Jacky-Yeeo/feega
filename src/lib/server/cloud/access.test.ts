import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ db: null as unknown }));

vi.mock('$env/dynamic/private', () => ({ env: {} }));
vi.mock('./relay-key', () => ({ relaySecret: () => 'relay-secret', relayKey: () => 'relay-secret' }));
vi.mock('./visitor-db', () => ({ visitorDb: () => mocks.db }));
vi.mock('$lib/server/cli-auth', () => ({
  authenticate: async () => ({ error: new Response('unauthorized', { status: 401 }) }),
  openOrg: async () => ({ error: new Response('unauthorized', { status: 401 }) })
}));

import { HostRoute, openMemberCall } from './access';
import { fakeDb } from './testing/fake-db';
import { Audience, signToken, type TokenClaims } from './token';

const SECRET = 'relay-secret';
const SID = 'abcdefghij';
const ORG = 'org-1';
const HOST = 'host-1';
const NOW_S = Math.floor(Date.now() / 1000);

const session = (over: Record<string, unknown> = {}) => ({
  id: SID,
  org_id: ORG,
  project_id: 'p1',
  host_user_id: HOST,
  project_name: 'shop',
  visitor_role: 'editor',
  visibility: 'org',
  status: 'live',
  started_at: new Date().toISOString(),
  closed_at: null,
  expires_at: new Date(Date.now() + 3_600_000).toISOString(),
  snapshot_path: null,
  ...over
});

const claims = (over: Partial<TokenClaims> = {}): TokenClaims => ({ sid: SID, role: 'host', sub: HOST, org: ORG, exp: NOW_S + 3600, aud: Audience.Host, ...over });

async function call(token: Partial<TokenClaims>, row: Record<string, unknown> = {}, route = HostRoute.Comments, method = 'GET') {
  mocks.db = fakeDb({ share_sessions: [session(row)] });
  const request = new Request('https://oh.feega.app/x', { method, headers: { authorization: `Bearer ${await signToken(claims(token), SECRET)}` } });

  return openMemberCall(request, SID, route);
}

const statusOf = (result: unknown) => (result instanceof Response ? result.status : 0);

describe('the host token of a sandbox on the comments API', () => {
  it('opens its own live session as host', async () => {
    const result = await call({});

    expect(result).toMatchObject({ role: 'host', user: { id: HOST } });
  });

  it.each([
    ['another org', { org: 'org-9' }],
    ['another host user', { sub: 'mallory' }],
    ['the visitor audience', { aud: Audience.Visitor }],
    ['the agent audience', { aud: Audience.Agent }],
    ['a visitor role', { role: 'viewer' as const }]
  ])('refuses a token with %s', async (_name, token) => {
    expect(statusOf(await call(token))).toBe(401);
  });

  it('refuses a token once its session is closed', async () => {
    expect(statusOf(await call({}, { status: 'closed' }))).toBe(401);
  });

  it('refuses a token once its session expired', async () => {
    expect(statusOf(await call({}, { expires_at: new Date(Date.now() - 1000).toISOString() }))).toBe(401);
  });

  it('refuses a route outside its list', async () => {
    expect(statusOf(await call({}, {}, HostRoute.Revisions, 'POST'))).toBe(401);
  });

  it('may read revisions', async () => {
    expect(await call({}, {}, HostRoute.Revisions, 'GET')).toMatchObject({ role: 'host' });
  });
});
