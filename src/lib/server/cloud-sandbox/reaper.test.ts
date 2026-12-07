import { describe, expect, it } from 'vitest';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { sandboxStore } from './ledger-db';
import { IDLE_DELETE_MS, IDLE_WINDOW_MS, MAX_SESSION_MS, REAP_GRACE_MS, SANDBOX_TIMEOUT_MS } from './limits';
import { reap, stopAll } from './reaper';
import { RunState } from './provider';
import { Outcome, activity, nameOf, openSandbox, statusOf, type Deps } from './service';
import { SandboxState } from './states';
import { fakeProvider } from './testing/fake-provider';
import { ROOMY_ALLOWANCE, TRUSTED_ACCOUNT } from './testing/trusted';

const NOW = Date.UTC(2026, 11, 5, 12, 0, 0);
const ORG = '11111111-1111-4111-8111-111111111111';
const PROJECT = '33333333-3333-4333-8333-333333333333';
const MINUTE = 60_000;
const READY_ENV = { SANDBOX_ORG_IDS: ORG, VERCEL_SANDBOX_TOKEN: 't', VERCEL_SANDBOX_TEAM_ID: 'team', VERCEL_SANDBOX_PROJECT_ID: 'prj' };
const UNIQUE = { cloud_sandboxes: ['project_id'], cloud_sandbox_sessions: ['provider_session_id'] };

function setup(env: Record<string, string | undefined> = READY_ENV) {
  const provider = fakeProvider(NOW);
  const store = sandboxStore(fakeDb({}, { unique: UNIQUE }));
  const clock = { nowMs: NOW };
  const touched: string[] = [];
  const deps: Deps = {
    provider,
    store,
    env,
    nowMs: () => clock.nowMs,
    host: { spec: 'feega@0.5.9' },
    projectEnv: async () => ({}),
    region: 'fra1',
    shares: {
      fresh: async () => null, visitors: async () => 0,
      session: async (sid) => ({ sid, url: 'https://oh.feega.app/s/sid1', expiresAtMs: NOW + 12 * 3_600_000, ended: false }),
      start: async () => ({ sid: 'sid1', url: 'https://oh.feega.app/s/sid1', expiresAtMs: NOW + 12 * 3_600_000, ended: false }),
      touch: async (sid) => void touched.push(sid),
      close: async () => undefined,
      hostToken: async () => 'host'
    }
  };

  return { deps, provider, store, clock, touched };
}

async function running(world: ReturnType<typeof setup>, project = PROJECT) {
  await openSandbox(world.deps, { userId: 'ada', orgId: ORG, project: { id: project, name: 'shop', repo: 'acme/shop' }, sha: 'abc123', githubToken: null, account: TRUSTED_ACCOUNT, allowance: ROOMY_ALLOWANCE });
  world.provider.setStage(nameOf(ORG, project), 'ready');
  await statusOf(world.deps, { projectId: project });

  return nameOf(ORG, project);
}

const session = (over: Record<string, unknown> = {}) => ({ id: 'sess_1', startedAtMs: NOW, stoppedAtMs: NOW + 10 * MINUTE, durationMs: 10 * MINUTE, activeCpuMs: 30_000, ingressBytes: 1, egressBytes: 2, stopReason: 'timeout', ...over });

describe('the reaper', () => {
  it('closes a row the provider already stopped, and books its session from provider data', async () => {
    const world = setup();
    const name = await running(world);
    world.provider.kill(name);
    world.provider.sessionList.set(name, [session()]);

    const tally = await reap(world.deps);

    expect(tally.closed).toBe(1);
    expect((await world.store.byProject(PROJECT))!.state).toBe(SandboxState.Stopped);
    expect(await world.store.sessionsSince(ORG, NOW - 1)).toContainEqual(expect.objectContaining({ providerSessionId: 'sess_1', activeCpuMs: 30_000, costIsWorstCase: false }));
  });

  it('books a session with unknown CPU at worst case', async () => {
    const world = setup();
    const name = await running(world);
    world.provider.kill(name);
    world.provider.sessionList.set(name, [session({ activeCpuMs: null })]);

    await reap(world.deps);

    const booked = (await world.store.sessionsSince(ORG, NOW - 1)).find((one) => one.providerSessionId === 'sess_1')!;
    expect(booked.costIsWorstCase).toBe(true);
    expect(booked.costMicros).toBeGreaterThan(Math.round((10 * MINUTE * 42_400) / 3_600_000));
  });

  it('books a session that has no duration up to the deadline, at worst case', async () => {
    const world = setup();
    const name = await running(world);
    world.provider.kill(name);
    world.provider.sessionList.set(name, [session({ durationMs: null, activeCpuMs: null })]);

    await reap(world.deps);

    expect((await world.store.sessionsSince(ORG, NOW - 1)).find((one) => one.providerSessionId === 'sess_1')!.costIsWorstCase).toBe(true);
  });

  it('stops a sandbox the provider still runs past its deadline and the grace', async () => {
    const world = setup();
    const name = await running(world);
    world.clock.nowMs = NOW + SANDBOX_TIMEOUT_MS + REAP_GRACE_MS + 1;

    const tally = await reap(world.deps);

    expect(tally.stopped).toBe(1);
    expect(world.provider.boxes.get(name)!.state).toBe(RunState.Stopped);
  });

  it('leaves a running sandbox inside its deadline alone and keeps its relay session fresh', async () => {
    const world = setup();
    const name = await running(world);
    world.provider.calls.length = 0;
    world.clock.nowMs = NOW + MINUTE;

    await reap(world.deps);

    expect(world.provider.calls.filter((call) => call.op === 'stop' || call.op === 'remove')).toEqual([]);
    expect(world.provider.boxes.get(name)!.state).toBe(RunState.Running);
    expect(world.touched).toContain('sid1');
  });

  it('deletes a tagged sandbox that no row knows, and leaves untagged ones alone', async () => {
    const world = setup();
    await world.provider.create({ name: 'fs-orphan', tags: { app: 'feega-sandbox', org: ORG, project: 'gone' }, timeoutMs: 1000, networkPolicy: 'deny-all' });
    await world.provider.create({ name: 'someone-elses', tags: {}, timeoutMs: 1000, networkPolicy: 'deny-all' });

    const tally = await reap(world.deps);

    expect(tally.orphans).toBe(1);
    expect(world.provider.boxes.has('fs-orphan')).toBe(false);
    expect(world.provider.boxes.has('someone-elses')).toBe(true);
  });

  it('does not take a stopped sandbox with a row for an orphan', async () => {
    const world = setup();
    const name = await running(world);
    world.provider.kill(name);
    await reap(world.deps);

    const tally = await reap(world.deps);

    expect(tally.orphans).toBe(0);
    expect(world.provider.boxes.has(name)).toBe(true);
  });

  it('deletes a sandbox idle for seven days, with its snapshots', async () => {
    const world = setup();
    const name = await running(world);
    world.provider.kill(name);
    await reap(world.deps);
    world.clock.nowMs = NOW + IDLE_DELETE_MS + MINUTE;

    const tally = await reap(world.deps);

    expect(tally.deleted).toBe(1);
    expect(world.provider.calls.some((call) => call.op === 'remove' && call.name === name)).toBe(true);
    expect((await world.store.byProject(PROJECT))!.state).toBe(SandboxState.Deleted);
  });

  it('stops the running sandboxes of an org that went over its cap', async () => {
    const world = setup({ ...READY_ENV, SANDBOX_DAILY_CAP_USD: '0.01' });
    const name = await running(world);
    world.clock.nowMs = NOW + 2 * 3_600_000;
    world.provider.boxes.get(name)!.deadlineMs = NOW + 3 * 3_600_000;
    const row = (await world.store.byProject(PROJECT))!;
    await world.store.move(row.id, [SandboxState.Running], SandboxState.Running, { deadlineAtMs: NOW + 3 * 3_600_000 });

    const tally = await reap(world.deps);

    expect(tally.capped).toBe(1);
    expect(world.provider.boxes.get(name)!.state).toBe(RunState.Stopped);
  });

  it('fails a sandbox stuck installing for too long', async () => {
    const world = setup();
    await openSandbox(world.deps, { userId: 'ada', orgId: ORG, project: { id: PROJECT, name: 'shop', repo: 'acme/shop' }, sha: 'abc123', githubToken: null, account: TRUSTED_ACCOUNT, allowance: ROOMY_ALLOWANCE });
    world.provider.boxes.get(nameOf(ORG, PROJECT))!.deadlineMs = NOW + 3 * 3_600_000;
    world.clock.nowMs = NOW + 20 * MINUTE;

    await reap(world.deps);

    expect((await world.store.byProject(PROJECT))!.state).toBe(SandboxState.Failed);
    expect(world.provider.boxes.get(nameOf(ORG, PROJECT))!.state).toBe(RunState.Stopped);
  });
});

describe('reconciling the provider with the ledger', () => {
  const stray = async (world: ReturnType<typeof setup>, to: SandboxState) => {
    const name = await running(world);
    const row = (await world.store.byProject(PROJECT))!;
    await world.store.move(row.id, [SandboxState.Running], to);

    return name;
  };

  it('stops a provider sandbox that still runs while its row says stopped', async () => {
    const world = setup();
    const name = await stray(world, SandboxState.Stopped);

    const tally = await reap(world.deps);

    expect(tally.strays).toBe(1);
    expect(world.provider.boxes.get(name)!.state).toBe(RunState.Stopped);
    expect(await world.store.reconcilesSince(0)).toContainEqual(expect.objectContaining({ action: 'stop_stray', providerName: name }));
  });

  it('stops a provider sandbox that still runs while its row says failed or deleted', async () => {
    for (const state of [SandboxState.Failed, SandboxState.Deleted]) {
      const world = setup();
      const name = await stray(world, state);

      await reap(world.deps);

      expect(world.provider.boxes.get(name)!.state).toBe(RunState.Stopped);
    }
  });

  it('stops a provider sandbox that no row knows, and records it as an orphan', async () => {
    const world = setup();
    await world.provider.create({ name: 'fs-orphan', tags: { app: 'feega-sandbox' }, timeoutMs: 1000, networkPolicy: 'deny-all' });

    await reap(world.deps);

    expect(world.provider.boxes.has('fs-orphan')).toBe(false);
    expect(await world.store.reconcilesSince(0)).toContainEqual(expect.objectContaining({ action: 'remove_orphan', providerName: 'fs-orphan' }));
  });

  it('stops a sandbox past its maximum lifetime however far its deadline was pushed', async () => {
    const world = setup();
    const name = await running(world);
    world.clock.nowMs = NOW + MAX_SESSION_MS + MINUTE;
    const row = (await world.store.byProject(PROJECT))!;
    await world.store.extend(row.id, { readMs: row.deadlineAtMs as number, nextMs: world.clock.nowMs + IDLE_WINDOW_MS, by: 'ada', atMs: world.clock.nowMs });

    const tally = await reap(world.deps);

    expect(tally.expired).toBe(1);
    expect(world.provider.boxes.get(name)!.state).toBe(RunState.Stopped);
  });

  it('stops a sandbox nobody touched for the idle window, whatever its deadline says', async () => {
    const world = setup();
    const name = await running(world);
    const row = (await world.store.byProject(PROJECT))!;
    const later = NOW + 3 * 3_600_000;
    world.provider.boxes.get(name)!.deadlineMs = later;
    await world.store.move(row.id, [SandboxState.Running], SandboxState.Running, { deadlineAtMs: later });
    world.clock.nowMs = NOW + IDLE_WINDOW_MS + REAP_GRACE_MS + MINUTE;

    const tally = await reap(world.deps);

    expect(tally.idle).toBe(1);
    expect(world.provider.boxes.get(name)!.state).toBe(RunState.Stopped);
  });

  it('keeps a sandbox whose user was active inside the idle window', async () => {
    const world = setup();
    const name = await running(world);
    world.clock.nowMs = NOW + 2 * MINUTE;
    await activity(world.deps, { projectId: PROJECT, userId: 'ada' });
    world.clock.nowMs = NOW + 8 * MINUTE;

    const tally = await reap(world.deps);

    expect(tally.idle + tally.stopped + tally.expired).toBe(0);
    expect(world.provider.boxes.get(name)!.state).toBe(RunState.Running);
  });

  it('stops again a row stuck stopping while its sandbox still runs', async () => {
    const world = setup();
    const name = await stray(world, SandboxState.Stopping);

    await reap(world.deps);

    expect(world.provider.boxes.get(name)!.state).toBe(RunState.Stopped);
    expect((await world.store.byProject(PROJECT))!.state).toBe(SandboxState.Stopped);
  });

  it('keeps reaping the other rows when one of them fails', async () => {
    const world = setup();
    const first = await running(world);
    const second = await running(world, '55555555-5555-4555-8555-555555555555');
    world.provider.kill(second);
    const view = world.provider.view;
    world.provider.view = async (name) => (name === first ? Promise.reject(new Error('provider down')) : view(name));

    const tally = await reap(world.deps);

    expect(tally.errors).toBe(1);
    expect(tally.closed).toBe(1);
  });

  it('closes the share of a row whose sandbox the provider already stopped', async () => {
    const world = setup();
    const closed: string[] = [];
    world.deps.shares.close = async (sid) => void closed.push(sid);
    const name = await running(world);
    world.provider.kill(name);

    await reap(world.deps);

    expect(closed).toEqual(['sid1']);
  });
});

describe('stop all', () => {
  it('stops every tagged sandbox and closes every row, whatever the kill switch says', async () => {
    const world = setup();
    const first = await running(world);
    const second = await running(world, '55555555-5555-4555-8555-555555555555');

    const tally = await stopAll(world.deps);

    expect(tally.stopped).toBe(2);
    expect([first, second].map((name) => world.provider.boxes.get(name)!.state)).toEqual([RunState.Stopped, RunState.Stopped]);
    expect((await world.store.live()).length).toBe(0);
  });

  it('stops a tagged sandbox no row knows about too', async () => {
    const world = setup();
    await world.provider.create({ name: 'fs-orphan', tags: { app: 'feega-sandbox' }, timeoutMs: 1000, networkPolicy: 'deny-all' });

    await stopAll(world.deps);

    expect(world.provider.boxes.get('fs-orphan')!.state).toBe(RunState.Stopped);
  });

  it('does nothing about untagged sandboxes', async () => {
    const world = setup();
    await world.provider.create({ name: 'someone-elses', tags: {}, timeoutMs: 1000, networkPolicy: 'deny-all' });

    await stopAll(world.deps);

    expect(world.provider.boxes.get('someone-elses')!.state).toBe(RunState.Running);
    expect(Outcome.Busy).toBe('busy');
  });
});
