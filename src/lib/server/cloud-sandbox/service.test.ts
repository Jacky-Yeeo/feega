import { describe, expect, it } from 'vitest';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { IDLE_WINDOW_MS, SANDBOX_TIMEOUT_MS, STUCK_MS } from './limits';
import { sandboxStore } from './ledger-db';
import { RunState } from './provider';
import { Outcome, Refusal, activity, nameOf, openSandbox, statusOf, type Deps, type OpenInput } from './service';
import { SandboxState } from './states';
import { fakeProvider } from './testing/fake-provider';
import { ROOMY_ALLOWANCE, TRUSTED_ACCOUNT } from './testing/trusted';

const NOW = Date.UTC(2026, 11, 5, 12, 0, 0);
const ORG = '11111111-1111-4111-8111-111111111111';
const PROJECT = '33333333-3333-4333-8333-333333333333';
const UNIQUE = { cloud_sandboxes: ['project_id'], cloud_sandbox_sessions: ['provider_session_id'] };
const MINUTE = 60_000;

const READY_ENV = { SANDBOX_ORG_IDS: ORG, VERCEL_SANDBOX_TOKEN: 't', VERCEL_SANDBOX_TEAM_ID: 'team', VERCEL_SANDBOX_PROJECT_ID: 'prj' };

const input = (over: Partial<OpenInput> = {}): OpenInput => ({ userId: 'ada', orgId: ORG, project: { id: PROJECT, name: 'shop', repo: 'acme/shop' }, sha: 'abc123', githubToken: 'ghs_1', account: TRUSTED_ACCOUNT, allowance: ROOMY_ALLOWANCE, ...over });

function setup(env: Record<string, string | undefined> = READY_ENV) {
  const provider = fakeProvider(NOW);
  const db = fakeDb({}, { unique: UNIQUE });
  const store = sandboxStore(db);
  const clock = { nowMs: NOW };
  const touched: string[] = [];
  const started: unknown[] = [];
  const ended = new Set<string>();
  const expiry = { ms: NOW + 12 * 3_600_000 };
  let fresh: string | null = null;
  const deps: Deps = {
    provider,
    store,
    env,
    nowMs: () => clock.nowMs,
    host: { spec: 'feega@0.5.9' },
    projectEnv: async () => ({}),
    region: 'fra1',
    shares: {
      fresh: async () => fresh,
      visitors: async () => 0,
      session: async (sid) => (sid === 'sid1' ? { sid, url: 'https://oh.feega.app/s/sid1', expiresAtMs: expiry.ms, ended: ended.has(sid) } : null),
      start: async (request) => (started.push(request), { sid: `sid${started.length}`, url: `https://oh.feega.app/s/sid${started.length}`, expiresAtMs: NOW + 12 * 3_600_000, ended: false }),
      touch: async (sid) => void touched.push(sid),
      hostToken: async ({ sid, expMs }) => `host-${sid}-${expMs}`
    }
  };

  return { deps, provider, store, db, clock, touched, started, ended, expiry, setFresh: (sid: string | null) => (fresh = sid) };
}

const mutating = (calls: { op: string }[]) => calls.filter((call) => ['create', 'wake', 'run', 'write', 'extend', 'retarget', 'stop', 'remove'].includes(call.op));

describe('opening a sandbox', () => {
  it('is refused, with no provider call, for an org that is not on the allow-list', async () => {
    const { deps, provider } = setup({ ...READY_ENV, SANDBOX_ORG_IDS: '' });

    expect(await openSandbox(deps, input())).toEqual({ outcome: Outcome.Refused, why: Refusal.NotAllowed });
    expect(provider.calls).toEqual([]);
  });

  it('is refused while the kill switch is on', async () => {
    const { deps, provider } = setup({ ...READY_ENV, SANDBOX_KILL: '1' });

    expect(await openSandbox(deps, input())).toEqual({ outcome: Outcome.Refused, why: Refusal.Killed });
    expect(provider.calls).toEqual([]);
  });

  it('joins a session that already exists anywhere, and costs nothing', async () => {
    const { deps, provider, setFresh } = setup();
    setFresh('livesid');

    expect(await openSandbox(deps, input())).toEqual({ outcome: Outcome.Joined, sid: 'livesid', state: null });
    expect(provider.calls).toEqual([]);
  });

  it('creates from the base snapshot the deployment names, so the host and the tools are already installed', async () => {
    const { deps, provider } = setup();

    await openSandbox({ ...deps, baseSnapshotId: 'snap_base' }, input());

    expect(provider.calls.find((call) => call.op === 'create')!.args).toEqual(expect.objectContaining({ baseSnapshotId: 'snap_base' }));
  });

  it('creates 2 vCPU, open egress with the GitHub token brokered, tagged with org and project', async () => {
    const { deps, provider } = setup();

    const opened = await openSandbox(deps, input());

    const create = provider.calls.find((call) => call.op === 'create')!;
    const spec = create.args as { name: string; tags: Record<string, string>; timeoutMs: number; networkPolicy: { allow: Record<string, unknown[]> } };
    expect(opened).toEqual({ outcome: Outcome.Started, sid: 'sid1', state: SandboxState.Installing });
    expect(spec.name).toBe(nameOf(ORG, PROJECT));
    expect(spec.tags).toEqual({ app: 'feega-sandbox', org: ORG, project: PROJECT });
    expect(spec.timeoutMs).toBe(SANDBOX_TIMEOUT_MS);
    expect(Object.keys(spec.networkPolicy.allow).sort()).toEqual(['*', 'api.github.com', 'codeload.github.com']);
    expect(JSON.stringify(spec.networkPolicy)).toContain('Bearer ghs_1');
  });

  it('starts the host detached with the host token of the share session, never the user token', async () => {
    const { deps, provider } = setup();

    await openSandbox(deps, input());

    const run = provider.calls.find((call) => call.op === 'run')!.args as { env: Record<string, string>; detached: boolean; args: string[] };
    expect(run.detached).toBe(true);
    expect(provider.calls.find((call) => call.op === 'run')!.args).toMatchObject({ cmd: 'bash', args: ['-c', expect.any(String)] });
    expect(run.env.FEEGA_SHARE_SID).toBe('sid1');
    expect(run.env.FEEGA_SHARE_HOST_TOKEN).toMatch(/^host-sid1-/);
    expect(JSON.stringify(run)).not.toContain('ghs_1');
  });

  it('bounds the host token to four hours at most', async () => {
    const { deps, provider } = setup();

    await openSandbox(deps, input());

    const run = provider.calls.find((call) => call.op === 'run')!.args as { env: Record<string, string> };
    const exp = Number(run.env.FEEGA_SHARE_HOST_TOKEN.split('-').at(-1));
    expect(exp).toBeLessThanOrEqual(NOW + 4 * 3_600_000);
  });

  it('starts again after a failed create, replacing the sandbox the failure left behind', async () => {
    const { deps, provider, store } = setup();
    await openSandbox(deps, input());
    const row = (await store.byProject(PROJECT))!;
    await store.move(row.id, [row.state], SandboxState.Failed, { failedStage: 'create' });

    const opened = await openSandbox(deps, input());

    expect(opened.outcome).toBe(Outcome.Started);
    expect(provider.boxes.get(nameOf(ORG, PROJECT))?.state).toBe(RunState.Running);
  });

  it('is idempotent: two opens at once create the sandbox once', async () => {
    const { deps, provider } = setup();

    const [a, b] = await Promise.all([openSandbox(deps, input()), openSandbox(deps, input({ userId: 'bo' }))]);

    expect(provider.calls.filter((call) => call.op === 'create')).toHaveLength(1);
    expect([a.outcome, b.outcome].sort()).toEqual([Outcome.Busy, Outcome.Started]);
  });

  it('shows what exists instead of making another when the sandbox is already running', async () => {
    const { deps, provider } = setup();
    await openSandbox(deps, input());
    provider.setStage(nameOf(ORG, PROJECT), 'ready');
    await statusOf(deps, { projectId: PROJECT });
    provider.calls.length = 0;

    const again = await openSandbox(deps, input());

    expect(again).toMatchObject({ outcome: Outcome.Running, sid: 'sid1' });
    expect(mutating(provider.calls)).toEqual([]);
  });

  it('is refused over the daily cap, with no provider call', async () => {
    const { deps, provider, store } = setup({ ...READY_ENV, SANDBOX_DAILY_CAP_USD: '0.01' });
    const row = (await store.insert({ orgId: ORG, projectId: 'other', providerName: 'fs-x', region: 'fra1', repo: 'a/b', shareSessionId: null, hostVersion: '1', createdBy: 'ada', baseSha: null }, NOW))!;
    await store.book({ providerSessionId: 's', sandboxId: row.id, orgId: ORG, projectId: 'other', startedAtMs: NOW - MINUTE, stoppedAtMs: NOW, stopReason: 'requested', durationMs: MINUTE, activeCpuMs: 0, ingressBytes: 0, egressBytes: 0, costMicros: 20_000, costIsWorstCase: false, reconciledAtMs: NOW });

    expect(await openSandbox(deps, input())).toEqual({ outcome: Outcome.Refused, why: Refusal.CapDaily });
    expect(provider.calls).toEqual([]);
  });

  it('degrades to a refusal before the migration is applied', async () => {
    const { deps } = setup();
    deps.store = { ...deps.store, byProject: async () => { throw new (await import('./ledger-db')).NotReady(); } };

    expect(await openSandbox(deps, input())).toEqual({ outcome: Outcome.Refused, why: Refusal.NotReady });
  });
});

describe('waking a stopped sandbox', () => {
  async function asleep() {
    const world = setup();
    await openSandbox(world.deps, input());
    const name = nameOf(ORG, PROJECT);
    const row = (await world.store.byProject(PROJECT))!;
    await world.store.move(row.id, [SandboxState.Installing], SandboxState.Stopped, { stoppedAtMs: NOW });
    world.provider.kill(name);
    world.provider.calls.length = 0;

    return world;
  }

  it('resumes explicitly, refreshes the network policy token, and restarts the host on a fresh share', async () => {
    const { deps, provider } = await asleep();

    const woke = await openSandbox(deps, input({ githubToken: 'ghs_2' }));

    expect(woke).toEqual({ outcome: Outcome.Waking, sid: 'sid2', state: SandboxState.Starting });
    expect(provider.calls.map((call) => call.op).filter((op) => ['wake', 'retarget', 'run'].includes(op))).toEqual(['wake', 'retarget', 'run', 'run']);
    expect(JSON.stringify(provider.calls.find((call) => call.op === 'retarget')!.args)).toContain('Bearer ghs_2');
    expect((provider.calls.filter((call) => call.op === 'run').at(-1)!.args as { env: Record<string, string> }).env.FEEGA_SHARE_SID).toBe('sid2');
  });

  it('never reuses the old share on wake: the relay ended it when the host stopped, even if the database still says live', async () => {
    const { deps, store } = await asleep();

    const woke = await openSandbox(deps, input());

    expect(woke).toMatchObject({ sid: 'sid2' });
    expect((await store.byProject(PROJECT))!.shareSessionId).toBe('sid2');
  });

  it('starts a fresh share when the old session has ended', async () => {
    const { deps, store, ended } = await asleep();
    ended.add('sid1');

    const woke = await openSandbox(deps, input());

    expect(woke).toEqual({ outcome: Outcome.Waking, sid: 'sid2', state: SandboxState.Starting });
    expect((await store.byProject(PROJECT))!.shareSessionId).toBe('sid2');
  });

  it('starts a fresh share when the old session has expired', async () => {
    const { deps, expiry } = await asleep();
    expiry.ms = NOW - 1;

    expect(await openSandbox(deps, input())).toMatchObject({ sid: 'sid2' });
  });

  it('installs the pinned host before starting it, and records the version', async () => {
    const { deps, provider, store } = await asleep();
    const row = (await store.byProject(PROJECT))!;
    await store.move(row.id, [SandboxState.Stopped], SandboxState.Stopped, { hostVersion: 'feega@0.5.0' });
    await store.move(row.id, [SandboxState.Stopped], SandboxState.Stopped);
    provider.calls.length = 0;

    await openSandbox(deps, input());

    const scripts = provider.calls.filter((call) => call.op === 'run').map((call) => (call.args as { args: string[] }).args.join(' '));
    expect(scripts[0]).toContain('npm install');
    expect(scripts[0]).toContain('feega@0.5.9');
    expect(scripts[1]).toContain('nohup node');
    expect((await store.byProject(PROJECT))!.hostVersion).toBe('feega@0.5.9');
  });

  it('wakes once when two members click at the same time', async () => {
    const { deps, provider } = await asleep();

    await Promise.all([openSandbox(deps, input()), openSandbox(deps, input({ userId: 'bo' }))]);

    expect(provider.calls.filter((call) => call.op === 'wake')).toHaveLength(1);
  });
});

describe('the lease', () => {
  async function running() {
    const world = setup();
    await openSandbox(world.deps, input());
    world.provider.setStage(nameOf(ORG, PROJECT), 'ready');
    await statusOf(world.deps, { projectId: PROJECT });
    world.provider.calls.length = 0;

    return world;
  }

  it('extends once for a burst of activity, with the provider and the row agreeing', async () => {
    const { deps, provider, clock, store } = await running();
    clock.nowMs = NOW + 2 * MINUTE;

    await activity(deps, { projectId: PROJECT, userId: 'ada' });
    await activity(deps, { projectId: PROJECT, userId: 'ada' });

    const extensions = provider.calls.filter((call) => call.op === 'extend');
    const row = (await store.byProject(PROJECT))!;
    expect(extensions).toHaveLength(1);
    expect(row.deadlineAtMs).toBe(provider.boxes.get(nameOf(ORG, PROJECT))!.deadlineMs);
    expect(row.deadlineAtMs).toBe(NOW + 2 * MINUTE + IDLE_WINDOW_MS);
    expect(row.lastActivityBy).toBe('ada');
  });

  it('keeps the relay session fresh when it extends', async () => {
    const { deps, clock, touched } = await running();
    clock.nowMs = NOW + 2 * MINUTE;

    await activity(deps, { projectId: PROJECT, userId: 'ada' });

    expect(touched).toContain('sid1');
  });

  it('never extends a sandbox that is not running, and never calls the provider', async () => {
    const { deps, provider, store } = await running();
    const row = (await store.byProject(PROJECT))!;
    await store.move(row.id, [SandboxState.Running], SandboxState.Stopped);
    provider.calls.length = 0;

    await activity(deps, { projectId: PROJECT, userId: 'ada' });

    expect(provider.calls).toEqual([]);
  });

  it('closes the row when the provider says the sandbox is gone, instead of extending', async () => {
    const { deps, provider, clock, store } = await running();
    provider.kill(nameOf(ORG, PROJECT));
    clock.nowMs = NOW + 2 * MINUTE;

    await activity(deps, { projectId: PROJECT, userId: 'ada' });

    expect(provider.calls.filter((call) => call.op === 'extend')).toEqual([]);
    expect((await store.byProject(PROJECT))!.state).toBe(SandboxState.Stopped);
  });
});

describe('the status', () => {
  it('moves installing to running when the bootstrap says ready, and shows the warning from the stored deadline', async () => {
    const { deps, provider, clock } = setup();
    await openSandbox(deps, input());
    provider.setStage(nameOf(ORG, PROJECT), 'ready');

    expect(await statusOf(deps, { projectId: PROJECT })).toMatchObject({ state: SandboxState.Running, sid: 'sid1', warnInMs: null });

    clock.nowMs = NOW + SANDBOX_TIMEOUT_MS - 20_000;
    expect(await statusOf(deps, { projectId: PROJECT })).toMatchObject({ state: SandboxState.Running, warnInMs: 20_000 });
  });

  it('stays installing while the stage is not ready', async () => {
    const { deps, provider } = setup();
    await openSandbox(deps, input());
    provider.setStage(nameOf(ORG, PROJECT), 'installing');

    expect(await statusOf(deps, { projectId: PROJECT })).toMatchObject({ state: SandboxState.Installing });
  });

  it('fails the row when the bootstrap reports a failure, and stops the sandbox', async () => {
    const { deps, provider } = setup();
    await openSandbox(deps, input());
    provider.setStage(nameOf(ORG, PROJECT), 'failed');

    expect(await statusOf(deps, { projectId: PROJECT })).toMatchObject({ state: SandboxState.Failed });
    expect(provider.boxes.get(nameOf(ORG, PROJECT))!.state).toBe(RunState.Stopped);
  });

  it('tells the page why the boot failed: the stage and the last feega line', async () => {
    const { deps, provider } = setup();
    await openSandbox(deps, input());
    provider.setStage(nameOf(ORG, PROJECT), 'failed:share:feega: share failed: The app does not answer.');
    await statusOf(deps, { projectId: PROJECT });

    expect(await statusOf(deps, { projectId: PROJECT })).toMatchObject({ state: SandboxState.Failed, failedStage: 'share', failedReason: 'feega: share failed: The app does not answer.' });
  });

  it('fails a woken sandbox whose host could not share, with the reason', async () => {
    const world = setup();
    await openSandbox(world.deps, input());
    const name = nameOf(ORG, PROJECT);
    const row = (await world.store.byProject(PROJECT))!;
    await world.store.move(row.id, [SandboxState.Installing], SandboxState.Starting);
    world.provider.setStage(name, 'failed:share:feega: share failed: the relay refused the connection (410)');

    expect(await statusOf(world.deps, { projectId: PROJECT })).toMatchObject({ state: SandboxState.Failed, failedStage: 'share', failedReason: 'feega: share failed: the relay refused the connection (410)' });
  });

  it.each([SandboxState.Installing, SandboxState.Starting])('fails a sandbox that stays %s past the ceiling', async (state) => {
    const { deps, provider, store, clock } = setup();
    await openSandbox(deps, input());
    const row = (await store.byProject(PROJECT))!;
    await store.move(row.id, [SandboxState.Installing], state);
    provider.setStage(nameOf(ORG, PROJECT), 'starting');
    clock.nowMs = NOW + STUCK_MS + 1;

    expect(await statusOf(deps, { projectId: PROJECT })).toMatchObject({ state: SandboxState.Failed, failedStage: 'timeout', failedReason: expect.stringContaining('15 minutes') });
  });

  it('keeps waiting before the ceiling', async () => {
    const { deps, provider, clock } = setup();
    await openSandbox(deps, input());
    provider.setStage(nameOf(ORG, PROJECT), 'installing');
    clock.nowMs = NOW + STUCK_MS - 1;

    expect(await statusOf(deps, { projectId: PROJECT })).toMatchObject({ state: SandboxState.Installing });
  });

  it('says the app is down, and why, while the sandbox itself is live', async () => {
    const { deps, provider } = setup();
    await openSandbox(deps, input());
    provider.setStage(nameOf(ORG, PROJECT), 'ready');
    provider.setApp(nameOf(ORG, PROJECT), 'down:feega: No dev script in package.json (scripts: build).');

    expect(await statusOf(deps, { projectId: PROJECT })).toMatchObject({ state: SandboxState.Running, app: { state: 'down', reason: 'feega: No dev script in package.json (scripts: build).' } });
  });

  it('says the app is up when the host reports it answers', async () => {
    const { deps, provider } = setup();
    await openSandbox(deps, input());
    provider.setStage(nameOf(ORG, PROJECT), 'ready');
    provider.setApp(nameOf(ORG, PROJECT), 'up');

    expect(await statusOf(deps, { projectId: PROJECT })).toMatchObject({ state: SandboxState.Running, app: { state: 'up', reason: null } });
  });

  it('asks nothing of the sandbox about the app until it runs', async () => {
    const { deps, provider } = setup();
    await openSandbox(deps, input());
    provider.setStage(nameOf(ORG, PROJECT), 'installing');

    expect(await statusOf(deps, { projectId: PROJECT })).toMatchObject({ app: null });
  });

  it('is unknown for a project that never opened one', async () => {
    const { deps } = setup();

    expect(await statusOf(deps, { projectId: PROJECT })).toEqual({ state: null, sid: null, deadlineMs: null, warnInMs: null, failedStage: null, failedReason: null, app: null });
  });
});

describe('the sandbox name', () => {
  it('is a hash of org and project: stable, short, and not a truncation of either', () => {
    expect(nameOf(ORG, PROJECT)).toBe(nameOf(ORG, PROJECT));
    expect(nameOf(ORG, PROJECT)).toMatch(/^fs-[0-9a-f]{24}$/);
    expect(nameOf(ORG, PROJECT)).not.toBe(nameOf(ORG, '44444444-4444-4444-8444-444444444444'));
  });
});
