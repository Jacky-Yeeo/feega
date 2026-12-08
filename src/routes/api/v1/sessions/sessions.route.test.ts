import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { json } from '@sveltejs/kit';

const mocks = vi.hoisted(() => ({
  env: {} as Record<string, string | undefined>,
  call: null as unknown,
  db: null as unknown,
  pushed: [] as string[],
  seatCount: vi.fn(async (_customerId: string, _priceIds: string[]) => 0),
  access: vi.fn(async (_userId: string, _repo: string) => 'push')
}));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));
vi.mock('$lib/server/projects/repo-access-github', () => ({ liveRepoAccess: () => mocks.access }));
vi.mock('$lib/server/stripe', () => ({ cloudSeatCount: mocks.seatCount }));
const unauthorized = () => json({ error: 'Missing or invalid Authorization header' }, { status: 401 });

vi.mock('$lib/server/cli-auth', () => ({
  openOrg: async () => (mocks.call ? { call: mocks.call } : { error: unauthorized() }),
  authenticate: async () => (mocks.call ? { supabase: (mocks.call as { supabase: unknown }).supabase, user: (mocks.call as { user: unknown }).user } : { error: unauthorized() })
}));
vi.mock('$lib/server/cloud/visitor-db', () => ({ visitorDb: () => mocks.db ?? (mocks.call as { supabase: unknown }).supabase }));
vi.mock('$lib/server/cloud/notify-db', () => ({
  dbNotifyStore: {
    memberIds: async () => ['host-1', 'ada'],
    subscriptionsOf: async (ids: string[]) => {
      mocks.pushed.push(...ids);
      return [];
    },
    dropSubscriptions: async () => {}
  }
}));

import { signToken, TokenCheck, verifyToken } from '$lib/server/cloud/token';
import { fakeDb, type FakeDb } from '$lib/server/cloud/testing/fake-db';
import { GET, POST } from './+server';
import { POST as CLOSE } from './[id]/close/+server';
import { POST as TICKET } from './[id]/ticket/+server';
import { GET as LIST_COMMENTS, POST as ADD_COMMENT } from './[id]/comments/+server';
import { PATCH as RESOLVE } from './[id]/comments/[cid]/+server';
import { POST as SNAPSHOT } from './[id]/snapshots/+server';
import { DELETE as REMOVE, POST as SET_ROLE } from './[id]/members/[userId]/+server';

const ORG = 'org-1';
const SID = 'abcdefghij';
const SECRET = 'relay-secret';
const FUTURE = new Date(Date.now() + 3_600_000).toISOString();

function seedDb(extra: Record<string, Record<string, unknown>[]> = {}): FakeDb {
  return fakeDb(
    {
      orgs_members: [
        { org_id: ORG, user_id: 'host-1', role: 'owner' },
        { org_id: ORG, user_id: 'ada', role: 'developer' },
        { org_id: ORG, user_id: 'vera', role: 'viewer' }
      ],
      profiles: [
        { id: 'host-1', name: 'Grace', email: 'g@x.co' },
        { id: 'ada', name: 'Ada', email: 'a@x.co' }
      ],
      share_sessions: [
        {
          id: SID,
          org_id: ORG,
          project_id: 'p1',
          host_user_id: 'host-1',
          project_name: 'Landing',
          visitor_role: 'editor',
          status: 'live',
          started_at: new Date().toISOString(),
          closed_at: null,
          expires_at: FUTURE,
          snapshot_path: null
        }
      ],
      ...extra
    },
    { unique: { cloud_projects: ['org_id', 'name'], share_members: ['session_id', 'user_id'] } }
  );
}

function as(userId: string, db: FakeDb, orgId = ORG) {
  mocks.call = { supabase: db, user: { id: userId }, orgId };
}

function req(method: string, body?: unknown, path = 'https://oh.feega.app/api/v1/sessions') {
  return new Request(path, { method, body: body === undefined ? undefined : JSON.stringify(body), headers: { 'content-type': 'application/json' } });
}

const COMMENT = { body: 'Tighten', selector: 'h1', sourceFile: 'src/Hero.tsx', sourceLine: 3, sourceCol: 1 };

beforeEach(() => {
  mocks.call = null;
  mocks.pushed.length = 0;
  mocks.seatCount.mockReset();
  mocks.seatCount.mockResolvedValue(0);
  mocks.access.mockReset();
  mocks.access.mockResolvedValue('push');
  for (const key of Object.keys(mocks.env)) {
    delete mocks.env[key];
  }
  mocks.env.RELAY_SIGNING_SECRET = SECRET;
  mocks.env.CLOUD_ORG_IDS = ORG;
});

describe('POST /api/v1/sessions', () => {
  const post = (body: unknown) => POST({ request: req('POST', body), url: new URL('https://oh.feega.app/api/v1/sessions') } as never);

  it('answers 401 without credentials', async () => {
    expect((await post({ projectName: 'P', visitorRole: 'viewer' })).status).toBe(401);
  });

  describe('by plan state and visibility', () => {
    const SOLO = { orgs_members: [{ org_id: ORG, user_id: 'host-1', role: 'owner' }], orgs: [{ id: ORG, stripe_customer_id: 'cus_1' }] };
    const unbilled = () => delete mocks.env.CLOUD_ORG_IDS;
    const subscribed = (seats: number) => {
      unbilled();
      mocks.env.STRIPE_PRICE_CLOUD_MONTHLY = 'price_m';
      mocks.seatCount.mockResolvedValue(seats);
    };
    const teamDb = () => seedDb({ orgs: [{ id: ORG, stripe_customer_id: 'cus_1' }] });

    it('answers 402 seats_required to a lone owner sharing a live link', async () => {
      const db = seedDb(SOLO);
      as('host-1', db);
      unbilled();

      const response = await post({ projectName: 'P', visitorRole: 'viewer', visibility: 'link' });

      expect(response.status).toBe(402);
      expect(await response.json()).toEqual({ error: 'seats_required', editors: 1, seats: 0 });
      expect(db.tables.share_sessions).toHaveLength(1);
    });

    it('lets a subscribed lone owner share by link and records the visibility', async () => {
      const db = seedDb(SOLO);
      as('host-1', db);
      subscribed(1);

      const response = await post({ projectName: 'P', visitorRole: 'viewer', visibility: 'link' });
      const body = await response.json();

      expect(response.status).toBe(201);
      expect(db.tables.share_sessions.find((row) => row.id === body.id)?.visibility).toBe('link');
    });

    it('lets a member of a paid team share by link', async () => {
      as('ada', teamDb());
      subscribed(2);

      expect((await post({ projectName: 'P', visitorRole: 'viewer', visibility: 'link' })).status).toBe(201);
    });

    it('defaults to link when no visibility is sent', async () => {
      const db = seedDb(SOLO);
      as('host-1', db);
      subscribed(1);

      const body = await (await post({ projectName: 'P', visitorRole: 'viewer' })).json();

      expect(db.tables.share_sessions.find((row) => row.id === body.id)?.visibility).toBe('link');
    });

    it('refuses an unknown visibility', async () => {
      as('host-1', seedDb(SOLO));
      unbilled();

      const response = await post({ projectName: 'P', visitorRole: 'viewer', visibility: 'public' });

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: 'invalid_visibility' });
    });

    it('answers 402 team_required to a lone owner sharing with collaborators only', async () => {
      as('host-1', seedDb(SOLO));
      unbilled();

      const response = await post({ projectName: 'P', visitorRole: 'viewer', visibility: 'org' });

      expect(response.status).toBe(402);
      expect(await response.json()).toEqual({ error: 'team_required', editors: 1, seats: 0 });
    });

    it('answers 402 seats_required to the owner of an unpaid team sharing a live link', async () => {
      as('host-1', seedDb());
      unbilled();

      const response = await post({ projectName: 'P', visitorRole: 'viewer', visibility: 'link' });

      expect(response.status).toBe(402);
      expect(await response.json()).toEqual({ error: 'seats_required', editors: 2, seats: 0 });
    });

    it('answers 402 seats_required to an editor of an unpaid team', async () => {
      as('ada', seedDb());
      unbilled();

      const response = await post({ projectName: 'P', visitorRole: 'viewer', visibility: 'link' });

      expect(response.status).toBe(402);
      expect(await response.json()).toEqual({ error: 'seats_required', editors: 2, seats: 0 });
    });

    it('answers 402 team_required to the owner of an unpaid team sharing with collaborators only', async () => {
      as('host-1', seedDb());
      unbilled();

      expect(await (await post({ projectName: 'P', visitorRole: 'viewer', visibility: 'org' })).json()).toMatchObject({ error: 'team_required' });
    });

    it('lets a paid team share with collaborators only, any editor', async () => {
      const db = teamDb();
      as('ada', db);
      subscribed(2);

      const response = await post({ projectName: 'P', visitorRole: 'viewer', visibility: 'org' });
      const body = await response.json();

      expect(response.status).toBe(201);
      expect(db.tables.share_sessions.find((row) => row.id === body.id)?.visibility).toBe('org');
      expect(mocks.seatCount).toHaveBeenCalledWith('cus_1', ['price_m']);
    });

    it('falls back to unpaid when the subscription ends', async () => {
      as('ada', teamDb());
      subscribed(0);

      expect((await post({ projectName: 'P', visitorRole: 'viewer', visibility: 'link' })).status).toBe(402);
    });

    it('lets a bypass org share with collaborators only', async () => {
      as('ada', seedDb());

      expect((await post({ projectName: 'P', visitorRole: 'viewer', visibility: 'org' })).status).toBe(201);
    });
  });

  it('answers 403 to an org viewer, who has no editor seat', async () => {
    as('vera', seedDb());

    expect((await post({ projectName: 'P', visitorRole: 'viewer' })).status).toBe(403);
  });

  it('names the key of the relay in the host token when one is configured', async () => {
    mocks.env.RELAY_SIGNING_KID = 'k2';
    as('host-1', seedDb());

    const body = await (await post({ projectName: 'Landing', visitorRole: 'viewer' })).json();

    expect(JSON.parse(atob(body.hostToken.split('.')[0]))).toMatchObject({ kid: 'k2' });
  });

  it('rejects a bad project name or role', async () => {
    as('host-1', seedDb());

    expect((await post({ projectName: '  ', visitorRole: 'viewer' })).status).toBe(400);
    expect((await post({ projectName: 'P', visitorRole: 'admin' })).status).toBe(400);
  });

  it('creates the session and returns a host token the relay can verify', async () => {
    const db = seedDb();
    as('host-1', db);

    const response = await post({ projectName: 'Landing', visitorRole: 'viewer' });
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body.url).toBe(`http://${body.id}.localhost:8787`);
    expect(db.tables.share_sessions.some((row) => row.id === body.id)).toBe(true);

    const verdict = await verifyToken(body.hostToken, SECRET);
    expect(verdict).toMatchObject({ check: TokenCheck.Valid, claims: { sid: body.id, role: 'host', sub: 'host-1', org: ORG, aud: 'host' } });
    if (verdict.check === TokenCheck.Valid) {
      expect(verdict.claims.exp).toBe(Math.floor(new Date(body.expiresAt).getTime() / 1000));
    }
  });

  describe('with a team project', () => {
    const TEAM_PROJECT = '11111111-1111-4111-8111-111111111111';
    const teamProject = (org: string, over: Record<string, unknown> = {}) => ({ team_projects: [{ id: TEAM_PROJECT, org_id: org, name: 'shop', repo: null, created_by: 'host-1', ...over }] });
    const sessionCount = (db: FakeDb) => db.tables.share_sessions.length;

    it('links the session to a project of the caller org', async () => {
      const db = seedDb(teamProject(ORG));
      as('host-1', db);

      const body = await (await post({ projectName: 'Landing', visitorRole: 'viewer', teamProjectId: TEAM_PROJECT })).json();

      expect(db.tables.share_sessions.find((row) => row.id === body.id)?.team_project_id).toBe(TEAM_PROJECT);
    });

    it('leaves the link out for a project of another org', async () => {
      const db = seedDb(teamProject('org-2'));
      as('host-1', db);

      const response = await post({ projectName: 'Landing', visitorRole: 'viewer', teamProjectId: TEAM_PROJECT });
      const body = await response.json();

      expect(response.status).toBe(201);
      expect(db.tables.share_sessions.find((row) => row.id === body.id)?.team_project_id ?? null).toBeNull();
    });

    it('links a project with a repo when the host reports the same repo, whatever the case', async () => {
      const db = seedDb(teamProject(ORG, { repo: 'acme/shop' }));
      as('host-1', db);

      const body = await (await post({ projectName: 'Landing', visitorRole: 'viewer', teamProjectId: TEAM_PROJECT, repo: 'Acme/Shop' })).json();

      expect(db.tables.share_sessions.find((row) => row.id === body.id)?.team_project_id).toBe(TEAM_PROJECT);
    });

    it.each(['read', 'none'])('leaves the session unbound when the server sees host access %s on the project repo', async (access) => {
      const db = seedDb(teamProject(ORG, { repo: 'acme/shop' }));
      as('host-1', db);
      mocks.access.mockResolvedValue(access);

      const response = await post({ projectName: 'Landing', visitorRole: 'viewer', teamProjectId: TEAM_PROJECT, repo: 'acme/shop' });
      const body = await response.json();

      expect(response.status).toBe(201);
      expect(db.tables.share_sessions.find((row) => row.id === body.id)?.team_project_id ?? null).toBeNull();
      expect(mocks.access).toHaveBeenCalledWith(ORG, 'acme/shop');
    });

    it('asks GitHub nothing for a project without a repo', async () => {
      as('host-1', seedDb(teamProject(ORG)));

      await post({ projectName: 'Landing', visitorRole: 'viewer', teamProjectId: TEAM_PROJECT });

      expect(mocks.access).not.toHaveBeenCalled();
    });

    it('refuses a session whose repo is not the project repo', async () => {
      const db = seedDb(teamProject(ORG, { repo: 'acme/shop' }));
      as('host-1', db);
      const before = sessionCount(db);

      const response = await post({ projectName: 'Landing', visitorRole: 'viewer', teamProjectId: TEAM_PROJECT, repo: 'evil/fork' });

      expect(response.status).toBe(409);
      expect(await response.json()).toMatchObject({ error: 'project_repo_mismatch' });
      expect(sessionCount(db)).toBe(before);
    });

    it('shares from an older host that reports no repo, but leaves the session unbound', async () => {
      const db = seedDb(teamProject(ORG, { repo: 'acme/shop' }));
      as('host-1', db);

      const response = await post({ projectName: 'Landing', visitorRole: 'viewer', teamProjectId: TEAM_PROJECT });
      const body = await response.json();

      expect(response.status).toBe(201);
      expect(db.tables.share_sessions.find((row) => row.id === body.id)?.team_project_id ?? null).toBeNull();
    });

    it('leaves unbound a project without a repo that another member created', async () => {
      const db = seedDb(teamProject(ORG, { created_by: 'ada' }));
      as('host-1', db);

      const response = await post({ projectName: 'Landing', visitorRole: 'viewer', teamProjectId: TEAM_PROJECT });
      const body = await response.json();

      expect(response.status).toBe(201);
      expect(db.tables.share_sessions.find((row) => row.id === body.id)?.team_project_id ?? null).toBeNull();
    });

    it('answers 400 for a malformed project id', async () => {
      as('host-1', seedDb());

      expect((await post({ projectName: 'Landing', visitorRole: 'viewer', teamProjectId: 'nope' })).status).toBe(400);
    });
  });

  it('tells the other org members, never the host', async () => {
    as('host-1', seedDb());
    mocks.env.VAPID_PUBLIC_KEY = 'public';
    mocks.env.VAPID_PRIVATE_KEY = 'private';

    await post({ projectName: 'Landing', visitorRole: 'viewer' });

    expect(mocks.pushed).toEqual(['ada']);
  });

  it('uses the dev origin template when configured', async () => {
    as('host-1', seedDb());
    mocks.env.SESSION_ORIGIN_TEMPLATE = 'http://{sid}.localhost:8787';

    const body = await (await post({ projectName: 'Landing', visitorRole: 'viewer' })).json();

    expect(body.url).toBe(`http://${body.id}.localhost:8787`);
  });
});

describe('GET /api/v1/sessions', () => {
  it('lists the live sessions of the org with host name and url', async () => {
    as('ada', seedDb());

    const response = await GET({ request: req('GET'), url: new URL('https://oh.feega.app/api/v1/sessions?status=live') } as never);

    expect(await response.json()).toEqual({
      sessions: [{ id: SID, url: `http://${SID}.localhost:8787`, projectName: 'Landing', hostName: 'Grace', startedAt: expect.any(String), expiresAt: FUTURE, status: 'live' }]
    });
  });
});

describe('POST /api/v1/sessions/:id/close', () => {
  const close = (id = SID) => CLOSE({ request: req('POST'), params: { id } } as never);

  it('gives the host a snapshot upload url', async () => {
    const db = seedDb();
    as('host-1', db);

    const response = await close();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ snapshotUploadUrl: expect.stringContaining('/share-snapshots/org-1/abcdefghij.zip') });
    expect(db.tables.share_sessions[0].status).toBe('closed');
  });

  it('refuses a member who is not the host', async () => {
    as('ada', seedDb());

    expect((await close()).status).toBe(403);
  });

  describe('on the relay', () => {
    const sent = vi.fn(async (_url: string, _init?: RequestInit) => new Response(null, { status: 200 }));

    beforeEach(() => {
      sent.mockClear();
      vi.stubGlobal('fetch', sent);
    });

    afterEach(() => vi.unstubAllGlobals());

    it('tells the relay to end the session with a host token, so visitors are cut off at once', async () => {
      as('host-1', seedDb());

      await close();

      const [url, init] = sent.mock.calls[0];
      expect(url).toBe('https://relay.feega.link/close');
      expect(init?.method).toBe('POST');
      const token = (init?.headers as Record<string, string>).authorization.replace('Bearer ', '');
      const verdict = await verifyToken(token, SECRET);
      expect(verdict).toMatchObject({ check: TokenCheck.Valid, claims: { sid: SID, role: 'host', sub: 'host-1', aud: 'host' } });
    });

    it('uses the relay address of the deployment when there is one', async () => {
      mocks.env.RELAY_HTTP_URL = 'https://relay.example';
      as('host-1', seedDb());

      await close();

      expect(sent.mock.calls[0][0]).toBe('https://relay.example/close');
    });

    it('still closes the session when the relay does not answer', async () => {
      sent.mockRejectedValueOnce(new Error('offline'));
      const db = seedDb();
      as('host-1', db);

      expect((await close()).status).toBe(200);
      expect(db.tables.share_sessions[0].status).toBe('closed');
    });

    it('does not call the relay for someone who is not the host', async () => {
      as('ada', seedDb());

      await close();

      expect(sent).not.toHaveBeenCalled();
    });
  });

  it('does not reveal a session of another org', async () => {
    as('host-1', seedDb(), 'org-2');

    expect((await close()).status).toBe(404);
  });

  it('rejects a malformed id before touching the database', async () => {
    as('host-1', seedDb());

    expect((await close('../x')).status).toBe(404);
  });
});

describe('session comments', () => {
  const list = (query = '') => LIST_COMMENTS({ request: req('GET'), params: { id: SID }, url: new URL(`https://oh.feega.app/x${query}`) } as never);
  const add = (body: unknown) => ADD_COMMENT({ request: req('POST', body), params: { id: SID } } as never);

  it('a visitor posts a comment as themselves and the host lists it', async () => {
    const db = seedDb();
    as('ada', db);

    const created = await add(COMMENT);
    as('host-1', db);
    const listed = await (await list('?open=1')).json();

    expect(created.status).toBe(201);
    expect(listed.comments).toHaveLength(1);
    expect(listed.comments[0]).toMatchObject({ authorId: 'ada', authorName: 'Ada', sourceFile: 'src/Hero.tsx', resolvedAt: null });
  });

  it('lets a signed-in visitor from another org read and post, authorised by the session', async () => {
    const db = seedDb({ profiles: [{ id: 'host-1', name: 'Grace', email: 'g@x.co' }, { id: 'zed', name: 'Zed', email: 'z@y.co' }] });
    as('zed', db, 'org-9');

    const created = await add(COMMENT);
    const listed = await (await list()).json();

    expect(created.status).toBe(201);
    expect(listed.comments).toEqual([expect.objectContaining({ authorId: 'zed', authorName: 'Zed', sessionId: SID })]);
  });

  describe('with the host token of a sandbox, which holds no Feega login', () => {
    const FAR_FUTURE_S = Math.floor(Date.now() / 1000) + 3600;
    const hostToken = (sid = SID, role: 'host' | 'viewer' = 'host') => signToken({ sid, role, sub: 'host-1', org: ORG, exp: FAR_FUTURE_S }, SECRET);
    const withToken = async (method: string, token: string, body?: unknown) => new Request('https://oh.feega.app/x', { method, body: body === undefined ? undefined : JSON.stringify(body), headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' } });

    beforeEach(() => {
      mocks.call = null;
      mocks.db = seedDb();
    });

    afterEach(() => {
      mocks.db = null;
    });

    it('lists the comments of its own session', async () => {
      const request = await withToken('GET', await hostToken());

      const response = await LIST_COMMENTS({ request, params: { id: SID }, url: new URL('https://oh.feega.app/x') } as never);

      expect(response.status).toBe(200);
    });

    it('posts the comment of a visitor named by the host', async () => {
      const request = await withToken('POST', await hostToken(), { ...COMMENT, as: 'ada' });

      const response = await ADD_COMMENT({ request, params: { id: SID } } as never);

      expect(response.status).toBe(201);
      expect(await response.json()).toMatchObject({ authorId: 'ada', authorName: 'Ada' });
    });

    it('refuses the token of another session', async () => {
      const request = await withToken('GET', await hostToken('zzzzzzzzzz'));

      const response = await LIST_COMMENTS({ request, params: { id: SID }, url: new URL('https://oh.feega.app/x') } as never);

      expect(response.status).toBe(401);
    });

    it('refuses a visitor token', async () => {
      const request = await withToken('GET', await hostToken(SID, 'viewer'));

      const response = await LIST_COMMENTS({ request, params: { id: SID }, url: new URL('https://oh.feega.app/x') } as never);

      expect(response.status).toBe(401);
    });
  });

  it('answers 404 for a session id that does not exist, whatever the org', async () => {
    as('zed', seedDb(), 'org-9');

    const response = await ADD_COMMENT({ request: req('POST', COMMENT), params: { id: 'zzzzzzzzzz' } } as never);

    expect(response.status).toBe(404);
  });

  it('keeps an org-only session closed to a visitor outside the org', async () => {
    const db = seedDb();
    db.tables.share_sessions[0].visibility = 'org';
    as('zed', db, 'org-9');

    expect((await add(COMMENT)).status).toBe(403);
    expect((await list()).status).toBe(403);
  });

  it('lets the host post on behalf of a visitor and names them from their profile', async () => {
    const db = seedDb({ profiles: [{ id: 'host-1', name: 'Grace', email: 'g@x.co' }, { id: 'zed', name: 'Zed', email: 'z@y.co' }] });
    as('host-1', db);

    const created = await add({ ...COMMENT, as: 'zed', authorName: 'Mallory' });

    expect(created.status).toBe(201);
    expect(await created.json()).toMatchObject({ authorId: 'zed', authorName: 'Zed' });
  });

  it('refuses anyone but the host who names another author', async () => {
    as('ada', seedDb());

    expect((await add({ ...COMMENT, as: 'vera' })).status).toBe(403);
  });

  it.each([
    ['a guest of the link', 'guest:1234'],
    ['a member the host removed', 'ada'],
    ['someone without a profile', 'nobody']
  ])('refuses the host naming %s as author', async (_name, author) => {
    as('host-1', seedDb({ share_members: [{ session_id: SID, org_id: ORG, user_id: 'ada', role: 'editor', removed_at: new Date().toISOString() }] }));

    expect((await add({ ...COMMENT, as: author })).status).toBe(403);
  });

  it('rejects an absolute source path', async () => {
    as('ada', seedDb());

    const response = await add({ ...COMMENT, sourceFile: '/Users/ada/app/Hero.tsx' });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'bad_source_file' });
  });

  it('refuses a member the host removed', async () => {
    as('ada', seedDb({ share_members: [{ session_id: SID, org_id: ORG, user_id: 'ada', role: 'editor', removed_at: new Date().toISOString() }] }));

    expect((await add(COMMENT)).status).toBe(403);
  });

  it('resolves a comment and stops listing it as open', async () => {
    const db = seedDb();
    as('ada', db);
    const { id } = await (await add(COMMENT)).json();

    as('host-1', db);
    const patched = await RESOLVE({ request: req('PATCH', { resolved: true, note: 'done' }), params: { id: SID, cid: id } } as never);
    const open = await (await list('?open=1')).json();

    expect(patched.status).toBe(200);
    expect(await patched.json()).toMatchObject({ id, resolvedBy: 'host-1' });
    expect(open.comments).toEqual([]);
  });

  it('answers 404 for an unknown comment and 400 without resolved:true', async () => {
    as('host-1', seedDb());

    expect((await RESOLVE({ request: req('PATCH', { resolved: true }), params: { id: SID, cid: 'nope' } } as never)).status).toBe(404);
    expect((await RESOLVE({ request: req('PATCH', {}), params: { id: SID, cid: 'nope' } } as never)).status).toBe(400);
  });
});

describe('POST /api/v1/sessions/:id/members/:userId', () => {
  const setRole = (body: unknown, userId = 'vera') => SET_ROLE({ request: req('POST', body), params: { id: SID, userId } } as never);

  it('lets the host promote a teammate', async () => {
    const db = seedDb();
    as('host-1', db);

    const response = await setRole({ role: 'editor' });

    expect(response.status).toBe(200);
    expect(db.tables.share_members).toEqual([expect.objectContaining({ user_id: 'vera', role: 'editor', org_id: ORG })]);
  });

  it('refuses anyone but the host', async () => {
    as('ada', seedDb());

    expect((await setRole({ role: 'editor' })).status).toBe(403);
  });

  describe('with a subscription of one editor seat', () => {
    const editing = { session_id: SID, org_id: ORG, user_id: 'ada', role: 'editor', removed_at: null };

    beforeEach(() => {
      delete mocks.env.CLOUD_ORG_IDS;
      mocks.env.STRIPE_PRICE_CLOUD_MONTHLY = 'price_m';
      mocks.seatCount.mockResolvedValue(1);
    });

    const seeded = (...members: Record<string, unknown>[]) => seedDb({ orgs: [{ id: ORG, stripe_customer_id: 'cus_1' }], share_members: members });

    it('refuses a promotion beyond the seats with 402 seats_exhausted', async () => {
      const db = seeded(editing);
      as('host-1', db);

      const response = await setRole({ role: 'editor' });

      expect(response.status).toBe(402);
      expect(await response.json()).toEqual({ error: 'seats_exhausted' });
      expect(db.tables.share_members).toEqual([editing]);
    });

    it('promotes while a seat is free', async () => {
      as('host-1', seeded());

      expect((await setRole({ role: 'editor' })).status).toBe(200);
    });

    it('does not charge a seat to someone who already edits', async () => {
      as('host-1', seeded(editing));

      expect((await setRole({ role: 'editor' }, 'ada')).status).toBe(200);
    });

    it('always allows a demotion', async () => {
      as('host-1', seeded(editing, { ...editing, user_id: 'vera' }));

      expect((await setRole({ role: 'viewer' }, 'vera')).status).toBe(200);
    });

    it('ignores editors of closed sessions', async () => {
      const closed = { ...editing, session_id: 'zzzzzzzzzz' };
      as('host-1', seedDb({ orgs: [{ id: ORG, stripe_customer_id: 'cus_1' }], share_members: [closed], share_sessions: [{ id: 'zzzzzzzzzz', org_id: ORG, host_user_id: 'host-1', status: 'closed', expires_at: FUTURE }, { id: SID, org_id: ORG, host_user_id: 'host-1', visitor_role: 'editor', status: 'live', expires_at: FUTURE }] }));

      expect((await setRole({ role: 'editor' })).status).toBe(200);
    });
  });

  it('refuses someone outside the org and an invalid role', async () => {
    as('host-1', seedDb());

    expect((await setRole({ role: 'editor' }, 'stranger')).status).toBe(404);
    expect((await setRole({ role: 'owner' })).status).toBe(400);
  });
});

describe('POST /api/v1/sessions/:id/ticket', () => {
  const ticket = (id = SID) => TICKET({ request: req('POST'), params: { id } } as never);

  it('gives the host a host token of a minute that names when the session ends', async () => {
    as('host-1', seedDb());

    const response = await ticket();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.expiresIn).toBe(60);
    const verdict = await verifyToken(body.ticket, SECRET);
    expect(verdict).toMatchObject({ check: TokenCheck.Valid, claims: { sid: SID, role: 'host', sub: 'host-1', org: ORG, aud: 'host', sx: Math.floor(new Date(FUTURE).getTime() / 1000) } });
    if (verdict.check === TokenCheck.Valid) {
      expect(verdict.claims.exp - Math.floor(Date.now() / 1000)).toBeLessThanOrEqual(60);
    }
  });

  it('refuses anyone but the host', async () => {
    as('ada', seedDb());

    expect((await ticket()).status).toBe(403);
  });

  it('refuses for a session that has ended', async () => {
    const closed = { id: SID, org_id: ORG, host_user_id: 'host-1', status: 'closed', closed_at: new Date().toISOString(), expires_at: FUTURE, visitor_role: 'editor', project_name: 'Landing', project_id: 'p1', started_at: new Date().toISOString(), snapshot_path: null };
    as('host-1', seedDb({ share_sessions: [closed] }));

    expect((await ticket()).status).toBe(409);
  });

  it('answers 500 when the relay is not configured', async () => {
    delete mocks.env.RELAY_SIGNING_SECRET;
    as('host-1', seedDb());

    expect((await ticket()).status).toBe(500);
  });
});

describe('DELETE /api/v1/sessions/:id/members/:userId', () => {
  const remove = (userId = 'ada', id = SID) => REMOVE({ request: req('DELETE'), params: { id, userId } } as never);

  it('lets the host remove a joined member for good', async () => {
    const db = seedDb({ share_members: [{ session_id: SID, org_id: ORG, user_id: 'ada', role: 'editor', removed_at: null }] });
    as('host-1', db);

    expect((await remove()).status).toBe(200);

    expect(db.tables.share_members).toEqual([expect.objectContaining({ user_id: 'ada', removed_at: expect.any(String) })]);
    as('ada', db);
    expect((await ADD_COMMENT({ request: req('POST', COMMENT), params: { id: SID } } as never)).status).toBe(403);
  });

  it('removes an org member who never opened the link, so the link stays shut to them', async () => {
    const db = seedDb();
    as('host-1', db);

    expect((await remove('vera')).status).toBe(200);

    expect(db.tables.share_members).toEqual([expect.objectContaining({ user_id: 'vera', role: 'viewer', removed_at: expect.any(String) })]);
  });

  it('refuses anyone but the host, and the host removing themselves', async () => {
    const db = seedDb();
    as('ada', db);
    expect((await remove('vera')).status).toBe(403);

    as('host-1', db);
    expect((await remove('host-1')).status).toBe(400);
    expect(db.tables.share_members ?? []).toEqual([]);
  });

  it('answers 404 for a session of another org', async () => {
    as('host-1', seedDb(), 'org-2');

    expect((await remove()).status).toBe(404);
  });
});

describe('POST /api/v1/sessions/:id/snapshots', () => {
  const snap = (body: unknown) => SNAPSHOT({ request: req('POST', body), params: { id: SID }, url: new URL('https://oh.feega.app/x') } as never);

  it('gives an editor a named version url and an upload url', async () => {
    const db = seedDb();
    as('ada', db);

    const response = await snap({ name: 'Before the redesign' });
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body.url).toMatch(new RegExp(`^https://oh\\.feega\\.app/s/${SID}/snapshot/v/before-the-redesign-[a-z2-7]{6}/index\\.html$`));
    expect(body.uploadUrl).toContain('/share-snapshots/org-1/abcdefghij/versions/before-the-redesign-');
    expect(db.tables.share_sessions[0].status).toBe('live');
  });

  it('refuses a viewer and an empty name', async () => {
    as('ada', seedDb({ share_members: [{ session_id: SID, org_id: ORG, user_id: 'ada', role: 'viewer', removed_at: null }] }));
    expect((await snap({ name: 'x' })).status).toBe(403);

    as('host-1', seedDb());
    expect((await snap({ name: ' ' })).status).toBe(400);
  });
});
