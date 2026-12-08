import { beforeEach, describe, expect, it, vi } from 'vitest';

const CREATED_LONG_AGO = '2026-01-01T00:00:00Z';

const mocks = vi.hoisted(() => ({ db: null as unknown, deps: null as unknown, user: null as unknown, plan: 'team_paid' }));

vi.mock('$lib/server/cli-auth', () => ({
  openOrg: async () => ({ call: { supabase: mocks.db, user: mocks.user, orgId: 'org-1' } })
}));

vi.mock('$lib/server/cloud/plan', async (importActual) => ({
  ...(await importActual<typeof import('$lib/server/cloud/plan')>()),
  planOf: async () => ({ state: mocks.plan, editors: 1, seats: 0 })
}));

vi.mock('./deps', () => ({ sandboxDeps: () => mocks.deps }));

import { can, ORG_ROLES, OrgAction } from '$lib/org-roles';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { sandboxStore } from './ledger-db';
import { fakeProvider } from './testing/fake-provider';
import { activityHandler, appHandler, openHandler, statusHandler, stayHandler, stopHandler } from './handlers';
import { nameOf, type Deps } from './service';

const NOW = Date.UTC(2026, 11, 5, 12, 0, 0);
const ORG = '11111111-1111-4111-8111-111111111111';
const PROJECT = '33333333-3333-4333-8333-333333333333';
const OTHER = '44444444-4444-4444-8444-444444444444';
const THIRD = '55555555-5555-4555-8555-555555555555';
const UNIQUE = { cloud_sandboxes: ['project_id'], cloud_sandbox_sessions: ['provider_session_id'] };
const READY_ENV = { SANDBOX_ORG_IDS: ORG, VERCEL_SANDBOX_TOKEN: 't', VERCEL_SANDBOX_TEAM_ID: 'team', VERCEL_SANDBOX_PROJECT_ID: 'prj' };

const call = { userId: 'ada', hub: { token: async () => 'ghs_1', headOf: async () => 'abc123def456' } } as never;
const noHub = { userId: 'ada', hub: null } as never;

function world(role = 'developer', env: Record<string, string | undefined> = READY_ENV) {
  const provider = fakeProvider(NOW);
  const supabase = fakeDb(
    { team_projects: [
      { id: PROJECT, org_id: ORG, name: 'shop', repo: 'acme/shop' },
      { id: OTHER, org_id: ORG, name: 'blog', repo: 'acme/blog' },
      { id: THIRD, org_id: ORG, name: 'docs', repo: 'acme/docs' }
    ], orgs_members: [{ org_id: ORG, user_id: 'ada', role }] },
    { unique: UNIQUE }
  );
  const store = sandboxStore(supabase);
  const deps: Deps = {
    provider,
    store,
    env,
    nowMs: () => NOW,
    host: { spec: 'feega@0.5.9' },
    projectEnv: async () => ({}),
    region: 'fra1',
    shares: { fresh: async () => null, visitors: async () => 0, session: async () => null, start: async () => ({ sid: 'sid1', url: 'https://oh.feega.app/s/sid1', expiresAtMs: NOW + 3_600_000, ended: false }), touch: async () => undefined, close: async () => undefined, hostToken: async () => 'host' }
  };
  mocks.db = supabase;
  mocks.deps = deps;

  return { provider, store, deps };
}

beforeEach(() => {
  mocks.deps = null;
  mocks.user = { id: 'ada', email_confirmed_at: CREATED_LONG_AGO, created_at: CREATED_LONG_AGO };
  mocks.plan = 'team_paid';
});

describe('opening past the per-user limit', () => {
  it('names the project it paused to open this one', async () => {
    world();
    await openHandler(call, { project: PROJECT });
    await openHandler(call, { project: OTHER });

    expect(await (await openHandler(call, { project: THIRD })).json()).toEqual({ outcome: 'started', sid: 'sid1', state: 'installing', paused: { id: PROJECT, name: 'shop' } });
  });

  it('names the project that blocks it when someone is inside', async () => {
    const { deps } = world();
    await openHandler(call, { project: PROJECT });
    await openHandler(call, { project: OTHER });
    deps.shares.visitors = async () => 1;

    expect(await (await openHandler(call, { project: THIRD })).json()).toEqual({ outcome: 'refused', why: 'limit_concurrent', retryAtMs: null, rival: { id: PROJECT, name: 'shop' } });
  });
});

describe('the open handler', () => {
  it('opens a sandbox for a member, with the repo and the head commit from GitHub', async () => {
    const { provider } = world();

    const response = await openHandler(call, { project: PROJECT });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ outcome: 'started', sid: 'sid1', state: 'installing' });
    expect(provider.calls.find((one) => one.op === 'run')).toBeDefined();
    expect(JSON.stringify(provider.calls.find((one) => one.op === 'create')!.args)).toContain('Bearer ghs_1');
  });

  it('takes the org from the project row, never from the request', async () => {
    const { provider } = world();

    await openHandler(call, { project: PROJECT, orgId: 'someone-elses-org' });

    expect(provider.calls.find((one) => one.op === 'create')!.args).toMatchObject({ tags: { org: ORG } });
  });

  it('answers 404 for a project the caller cannot see, and 400 for a malformed id', async () => {
    world();
    (mocks.db as { tables: Record<string, unknown[]> }).tables.team_projects = [];

    expect((await openHandler(call, { project: PROJECT })).status).toBe(404);
    expect((await openHandler(call, { project: 'nope' })).status).toBe(400);
  });

  it('refuses a viewer, who cannot edit', async () => {
    const { provider } = world('viewer');

    expect((await openHandler(call, { project: PROJECT })).status).toBe(403);
    expect(provider.calls).toEqual([]);
  });

  it('answers 503 when the sandbox is not configured on the server', async () => {
    world();
    mocks.deps = null;

    expect((await openHandler(call, { project: PROJECT })).status).toBe(503);
  });

  it('shows a refusal as data, so the client can say why', async () => {
    world('developer', { ...READY_ENV, SANDBOX_ORG_IDS: '' });

    expect(await (await openHandler(call, { project: PROJECT })).json()).toEqual({ outcome: 'refused', why: 'not_allowed' });
  });

  it('refuses an account whose email is not confirmed, with no provider call', async () => {
    const { provider } = world();
    mocks.user = { id: 'ada', email_confirmed_at: null, created_at: CREATED_LONG_AGO };

    expect(await (await openHandler(call, { project: PROJECT })).json()).toEqual({ outcome: 'refused', why: 'email_unconfirmed', retryAtMs: null });
    expect(provider.calls).toEqual([]);
  });

  it.each(['solo_free', 'team_unpaid'])('refuses an org on the %s plan with needs_plan and no provider call', async (plan) => {
    const { provider } = world();
    mocks.plan = plan;

    expect(await (await openHandler(call, { project: PROJECT })).json()).toEqual({ outcome: 'refused', why: 'needs_plan', retryAtMs: null });
    expect(provider.calls).toEqual([]);
  });

  it('needs GitHub connected to read the repo', async () => {
    world();

    expect((await openHandler(noHub, { project: PROJECT })).status).toBe(401);
  });
});

describe('the status, activity, stay and stop handlers', () => {
  async function open() {
    const w = world();
    await openHandler(call, { project: PROJECT });
    w.provider.setStage(nameOf(ORG, PROJECT), 'ready');

    return w;
  }

  it('reports the state of the project sandbox', async () => {
    await open();

    expect(await (await statusHandler(call, { project: PROJECT })).json()).toMatchObject({ state: 'running', sid: 'sid1' });
  });

  it('tells the page why the boot failed', async () => {
    const w = world();
    await openHandler(call, { project: PROJECT });
    w.provider.setStage(nameOf(ORG, PROJECT), 'failed:share:feega: share failed: The app does not answer.');
    await statusHandler(call, { project: PROJECT });

    expect(await (await statusHandler(call, { project: PROJECT })).json()).toMatchObject({ state: 'failed', failedStage: 'share', failedReason: 'feega: share failed: The app does not answer.' });
  });

  it('extends the lease for a member who is active', async () => {
    const { provider } = await open();
    await statusHandler(call, { project: PROJECT });
    (mocks.deps as Deps).nowMs = () => NOW + 2 * 60_000;

    const response = await activityHandler(call, { project: PROJECT });

    expect(await response.json()).toEqual({ extended: true });
    expect(provider.calls.filter((one) => one.op === 'extend')).toHaveLength(1);
  });

  it('never lets a viewer extend the lease', async () => {
    const { provider } = await open();
    await statusHandler(call, { project: PROJECT });
    (mocks.db as { tables: Record<string, Record<string, unknown>[]> }).tables.orgs_members[0].role = 'viewer';
    provider.calls.length = 0;

    expect((await activityHandler(call, { project: PROJECT })).status).toBe(403);
    expect(provider.calls).toEqual([]);
  });

  it('refuses a stay unless the sandbox is running', async () => {
    await open();

    expect((await stayHandler(call, { project: PROJECT })).status).toBe(409);

    await statusHandler(call, { project: PROJECT });

    expect((await stayHandler(call, { project: PROJECT })).status).toBe(200);
  });

  it('answers 502, not ok, when the provider will not stop the sandbox', async () => {
    const { provider } = await open();
    await statusHandler(call, { project: PROJECT });
    provider.stop = async () => undefined;

    const response = await stopHandler(call, { project: PROJECT });

    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ ok: false, error: 'stop_unverified' });
  });

  it('stops a running sandbox on request', async () => {
    const { provider } = await open();
    await statusHandler(call, { project: PROJECT });

    const response = await stopHandler(call, { project: PROJECT });

    expect(response.status).toBe(200);
    expect(provider.boxes.get(nameOf(ORG, PROJECT))!.state).toBe('stopped');
  });
});

describe('the app handler', () => {
  async function running() {
    const w = world();
    await openHandler(call, { project: PROJECT });
    w.provider.setStage(nameOf(ORG, PROJECT), 'ready');
    await statusHandler(call, { project: PROJECT });
    w.deps.shares.session = async (sid) => ({ sid, url: `https://oh.feega.app/s/${sid}`, expiresAtMs: NOW + 3_600_000, ended: false });
    w.provider.calls.length = 0;

    return w;
  }

  it('restarts the host of the running sandbox on the chosen app', async () => {
    const { provider } = await running();

    const response = await appHandler(call, { project: PROJECT, app: 'apps/web' });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ outcome: 'restarted' });
    expect(JSON.stringify(provider.calls.filter((one) => one.op === 'run'))).toContain('export FEEGA_APP=apps/web');
  });

  it('restarts on the repository root when the choice is the root, which a monorepo with an app at its root lists', async () => {
    const { provider } = await running();

    expect((await appHandler(call, { project: PROJECT, app: '.' })).status).toBe(200);
    expect(JSON.stringify(provider.calls.filter((one) => one.op === 'run'))).toContain('unset FEEGA_APP');
  });

  it('refuses a folder that is not plain, with no provider call', async () => {
    const { provider } = await running();

    for (const app of ['../etc', 'a b', '', 7]) {
      expect((await appHandler(call, { project: PROJECT, app })).status).toBe(400);
    }
    expect(provider.calls).toEqual([]);
  });

  it('answers 409 when the sandbox is not running', async () => {
    world();

    expect((await appHandler(call, { project: PROJECT, app: 'apps/web' })).status).toBe(409);
  });

  it('refuses a viewer', async () => {
    world('viewer');

    expect((await appHandler(call, { project: PROJECT, app: 'apps/web' })).status).toBe(403);
  });
});

describe('opening a sandbox per role, as the table says', () => {
  for (const role of ORG_ROLES) {
    it(`${role} ${can(role, OrgAction.Edit) ? 'opens' : 'is refused'}`, async () => {
      world(role);

      const response = await openHandler(call, { project: PROJECT });

      expect(response.status === 403).toBe(!can(role, OrgAction.Edit));
    });
  }
});
