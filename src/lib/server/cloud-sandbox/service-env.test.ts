import { describe, expect, it } from 'vitest';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { sandboxStore } from './ledger-db';
import { Outcome, nameOf, openSandbox, statusOf, type Deps, type OpenInput } from './service';
import { SandboxState } from './states';
import { fakeProvider } from './testing/fake-provider';
import { ROOMY_ALLOWANCE, TRUSTED_ACCOUNT } from './testing/trusted';

const NOW = Date.UTC(2026, 11, 5, 12, 0, 0);
const ORG = '11111111-1111-4111-8111-111111111111';
const PROJECT = '33333333-3333-4333-8333-333333333333';
const UNIQUE = { cloud_sandboxes: ['project_id'], cloud_sandbox_sessions: ['provider_session_id'] };
const READY_ENV = { SANDBOX_ORG_IDS: ORG, VERCEL_SANDBOX_TOKEN: 't', VERCEL_SANDBOX_TEAM_ID: 'team', VERCEL_SANDBOX_PROJECT_ID: 'prj' };
const SECRET = 'postgres://app:s3cr3t-pass@db.internal/shop';
const VARS = { DATABASE_URL: SECRET, NEXT_PUBLIC_API: 'https://api.example.com' };

const input = (over: Partial<OpenInput> = {}): OpenInput => ({ userId: 'ada', orgId: ORG, project: { id: PROJECT, name: 'shop', repo: 'acme/shop' }, sha: 'abc123', githubToken: 'ghs_1', account: TRUSTED_ACCOUNT, allowance: ROOMY_ALLOWANCE, ...over });

function setup(vars: Record<string, string> = VARS) {
  const provider = fakeProvider(NOW);
  const store = sandboxStore(fakeDb({}, { unique: UNIQUE }));
  const shareCalls: unknown[] = [];
  const asked: string[] = [];
  const deps: Deps = {
    provider,
    store,
    env: READY_ENV,
    nowMs: () => NOW,
    host: { spec: 'feega@0.5.9' },
    region: 'fra1',
    projectEnv: async (projectId) => (asked.push(projectId), vars),
    shares: {
      fresh: async () => null,
      session: async () => null,
      start: async (request) => (shareCalls.push(request), { sid: 'sid1', url: 'https://oh.feega.app/s/sid1', expiresAtMs: NOW + 12 * 3_600_000, ended: false }),
      touch: async () => undefined,
      hostToken: async (request) => (shareCalls.push(request), 'host-token')
    }
  };

  return { deps, provider, store, shareCalls, asked };
}

type Run = { env: Record<string, string>; args: string[] };

const runs = (provider: ReturnType<typeof setup>['provider']) => provider.calls.filter((call) => call.op === 'run').map((call) => call.args as Run);

describe('project env vars reach the sandbox', () => {
  it('hands them to the first boot, in the environment of the bootstrap that starts the dev server', async () => {
    const { deps, provider } = setup();

    await openSandbox(deps, input());

    expect(runs(provider)[0].env).toMatchObject(VARS);
  });

  it('asks only for the vars of the project being opened', async () => {
    const { deps, asked } = setup();

    await openSandbox(deps, input());

    expect(asked).toEqual([PROJECT]);
  });

  it('hands them to the host again when a stopped sandbox wakes', async () => {
    const { deps, provider, store } = setup();
    await openSandbox(deps, input());
    const row = (await store.byProject(PROJECT))!;
    await store.move(row.id, [SandboxState.Installing], SandboxState.Stopped, { stoppedAtMs: NOW });
    provider.kill(nameOf(ORG, PROJECT));
    provider.calls.length = 0;

    const woke = await openSandbox(deps, input());

    expect(woke.outcome).toBe(Outcome.Waking);
    expect(runs(provider).at(-1)!.env).toMatchObject(VARS);
  });

  it('never lets a project var replace a share variable', async () => {
    const { deps, provider } = setup({ FEEGA_SHARE_HOST_TOKEN: 'stolen', FEEGA_SHARE_SID: 'other', DATABASE_URL: SECRET });

    await openSandbox(deps, input());

    expect(runs(provider)[0].env.FEEGA_SHARE_HOST_TOKEN).toBe('host-token');
    expect(runs(provider)[0].env.FEEGA_SHARE_SID).toBe('sid1');
  });

  it('keeps the values out of every script, file and share message', async () => {
    const { deps, provider, shareCalls } = setup();

    await openSandbox(deps, input());

    const scripts = runs(provider).map((run) => run.args);
    const writes = provider.calls.filter((call) => call.op === 'write');
    expect(JSON.stringify(scripts)).not.toContain('s3cr3t');
    expect(JSON.stringify(writes)).not.toContain('s3cr3t');
    expect(JSON.stringify(shareCalls)).not.toContain('s3cr3t');
  });

  it('boots a project with no vars exactly as before', async () => {
    const { deps, provider } = setup({});

    await openSandbox(deps, input());

    expect(Object.keys(runs(provider)[0].env).sort()).toEqual(['FEEGA_CLOUD_PROJECT', 'FEEGA_SHARE_EXPIRES_AT', 'FEEGA_SHARE_HOST_TOKEN', 'FEEGA_SHARE_SID', 'FEEGA_SHARE_URL']);
  });
});

describe('project env vars never leak into what the page is told', () => {
  it('hides a value inside the reason a boot failed', async () => {
    const { deps, provider, store } = setup();
    await openSandbox(deps, input());
    provider.setStage(nameOf(ORG, PROJECT), `failed:start:feega: cannot connect to ${SECRET}`);

    const status = await statusOf(deps, { projectId: PROJECT });
    const stored = await store.byProject(PROJECT);

    expect(JSON.stringify(status)).not.toContain('s3cr3t');
    expect(status.failedReason).toBe('feega: cannot connect to [hidden]');
    expect(JSON.stringify(stored)).not.toContain('s3cr3t');
  });

  it('hides a value inside the reason the app is down', async () => {
    const { deps, provider } = setup();
    await openSandbox(deps, input());
    provider.setStage(nameOf(ORG, PROJECT), 'ready');
    provider.setApp(nameOf(ORG, PROJECT), `down:feega: bad url ${SECRET}`);

    const status = await statusOf(deps, { projectId: PROJECT });

    expect(JSON.stringify(status)).not.toContain('s3cr3t');
    expect(status.app).toEqual({ state: 'down', reason: 'feega: bad url [hidden]' });
  });

  it('does not read the vars while the app is fine', async () => {
    const { deps, provider, asked } = setup();
    await openSandbox(deps, input());
    provider.setStage(nameOf(ORG, PROJECT), 'ready');
    provider.setApp(nameOf(ORG, PROJECT), 'up');
    asked.length = 0;

    await statusOf(deps, { projectId: PROJECT });

    expect(asked).toEqual([]);
  });

  it('leaves a short or empty value alone, since hiding it would mangle every line', async () => {
    const { deps, provider } = setup({ FLAG: '1', EMPTY: '' });
    await openSandbox(deps, input());
    provider.setStage(nameOf(ORG, PROJECT), 'ready');
    provider.setApp(nameOf(ORG, PROJECT), 'down:feega: port 3000 busy, tried 1 time');

    expect((await statusOf(deps, { projectId: PROJECT })).app).toEqual({ state: 'down', reason: 'feega: port 3000 busy, tried 1 time' });
  });
});
