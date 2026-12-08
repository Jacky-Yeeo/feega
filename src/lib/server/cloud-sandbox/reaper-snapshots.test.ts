import { describe, expect, it } from 'vitest';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { sandboxStore } from './ledger-db';
import { IDLE_WINDOW_MS, REAP_GRACE_MS, SNAPSHOT_GRACE_MS } from './limits';
import { reap } from './reaper';
import { SandboxState } from './states';
import { nameOf, openSandbox, type Deps } from './service';
import { fakeProvider } from './testing/fake-provider';
import { ROOMY_ALLOWANCE, TRUSTED_ACCOUNT } from './testing/trusted';

const NOW = Date.UTC(2026, 11, 7, 12, 0, 0);
const ORG = '11111111-1111-4111-8111-111111111111';
const PROJECT = '33333333-3333-4333-8333-333333333333';
const BASE = 'snap_base';
const OLD = NOW - SNAPSHOT_GRACE_MS - 1;
const READY_ENV = { SANDBOX_ORG_IDS: ORG, VERCEL_SANDBOX_TOKEN: 't', VERCEL_SANDBOX_TEAM_ID: 'team', VERCEL_SANDBOX_PROJECT_ID: 'prj' };
const UNIQUE = { cloud_sandboxes: ['project_id'], cloud_sandbox_sessions: ['provider_session_id'] };

async function world() {
  const provider = fakeProvider(NOW);
  const store = sandboxStore(fakeDb({}, { unique: UNIQUE }));
  const clock = { nowMs: NOW };
  const deps: Deps = {
    provider,
    store,
    env: READY_ENV,
    projectEnv: async () => ({}),
    nowMs: () => clock.nowMs,
    host: { spec: 'feega@0.5.9' },
    region: 'fra1',
    baseSnapshotId: BASE,
    shares: {
      fresh: async () => null,
      visitors: async () => 0,
      session: async (sid) => ({ sid, url: 'https://oh.feega.app/s/sid1', expiresAtMs: NOW + 12 * 3_600_000, ended: false }),
      start: async () => ({ sid: 'sid1', url: 'https://oh.feega.app/s/sid1', expiresAtMs: NOW + 12 * 3_600_000, ended: false }),
      touch: async () => undefined,
      close: async () => undefined,
      hostToken: async () => 'host'
    }
  };
  await openSandbox(deps, { userId: 'ada', orgId: ORG, project: { id: PROJECT, name: 'shop', repo: 'acme/shop' }, sha: 'abc123', githubToken: null, account: TRUSTED_ACCOUNT, allowance: ROOMY_ALLOWANCE });

  return { deps, provider, store, clock, name: nameOf(ORG, PROJECT) };
}

describe('the reaper and snapshots', () => {
  it('deletes every snapshot but the base once it is past the grace, even one a sandbox row owns', async () => {
    const { deps, provider, name } = await world();
    provider.addSnapshot('snap_parity', null, OLD);
    provider.addSnapshot('snap_project', name, OLD);

    const tally = await reap(deps);

    expect(provider.shots.has('snap_parity')).toBe(false);
    expect(provider.shots.has('snap_project')).toBe(false);
    expect(tally.snapshots).toBe(2);
  });

  it('keeps the current base snapshot, however old', async () => {
    const { deps, provider } = await world();
    provider.addSnapshot(BASE, null, OLD - 30 * 86_400_000);

    await reap(deps);

    expect(provider.shots.has(BASE)).toBe(true);
  });

  it('never touches a snapshot younger than the grace, so an in-flight one survives', async () => {
    const { deps, provider } = await world();
    provider.addSnapshot('snap_fresh', null, NOW - SNAPSHOT_GRACE_MS + 1);

    await reap(deps);

    expect(provider.shots.has('snap_fresh')).toBe(true);
  });

  it('deletes every snapshot when no base is configured', async () => {
    const { deps, provider } = await world();
    deps.baseSnapshotId = null;
    provider.addSnapshot(BASE, null, OLD);

    await reap(deps);

    expect(provider.shots.size).toBe(0);
  });

  it('writes one action log per delete', async () => {
    const { deps, provider, store } = await world();
    provider.addSnapshot('snap_a', null, OLD);
    provider.addSnapshot('snap_b', null, OLD);

    await reap(deps);

    const logs = (await store.reconcilesSince(0)).filter((one) => one.action === 'delete_snapshot');
    expect(logs.map((one) => one.providerName).sort()).toEqual(['snap_a', 'snap_b']);
  });

  it('counts an error and keeps going when one delete fails', async () => {
    const { deps, provider } = await world();
    provider.addSnapshot('snap_a', null, OLD);
    provider.addSnapshot('snap_b', null, OLD);
    const drop = provider.dropSnapshot;
    provider.dropSnapshot = async (id) => (id === 'snap_a' ? Promise.reject(new Error('in use')) : drop(id));

    const tally = await reap(deps);

    expect(tally.errors).toBe(1);
    expect(provider.shots.has('snap_b')).toBe(false);
  });
});

describe('the reaper and unsaved changes', () => {
  async function idle() {
    const w = await world();
    const row = (await w.store.byProject(PROJECT))!;
    await w.store.move(row.id, [SandboxState.Installing], SandboxState.Running, { deadlineAtMs: NOW + 10 * 3_600_000 });
    w.provider.boxes.get(w.name)!.deadlineMs = NOW + 10 * 3_600_000;
    w.clock.nowMs = NOW + IDLE_WINDOW_MS + REAP_GRACE_MS + 1;

    return w;
  }

  it('stops an idle sandbox with nothing to lose', async () => {
    const { deps, store } = await idle();

    const tally = await reap(deps);

    expect(tally.idle).toBe(1);
    expect((await store.byProject(PROJECT))!.state).toBe(SandboxState.Stopped);
  });

  it('does not stop an idle sandbox that holds unsaved changes, and says so', async () => {
    const { deps, provider, store, name } = await idle();
    provider.setChanges(name, 3);
    const before = provider.boxes.get(name)!.deadlineMs!;

    const tally = await reap(deps);

    expect(tally.held).toBe(1);
    expect(tally.idle).toBe(0);
    expect((await store.byProject(PROJECT))!.state).toBe(SandboxState.Running);
    expect(provider.calls.some((call) => call.op === 'stop')).toBe(false);
    expect(provider.boxes.get(name)!.deadlineMs).toBeGreaterThan(before);
  });
});

describe('the reaper and test leftovers', () => {
  const HOUR = 3_600_000;

  async function withBox(tags: Record<string, string>, ageMs: number) {
    const w = await world();
    await w.provider.create({ name: 'leftover-1', tags, timeoutMs: 1000, networkPolicy: 'deny-all' });
    w.provider.boxes.get('leftover-1')!.createdAtMs = NOW - ageMs;

    return w;
  }

  it.each(['feega-parity', 'feega-sweep', 'feega-devtry', 'feega-devtry2', 'feega-e2e'])('removes a %s sandbox older than an hour, with its snapshots', async (app) => {
    const { deps, provider, store } = await withBox({ app }, 2 * HOUR);
    provider.addSnapshot('snap_test', 'leftover-1', OLD);

    const tally = await reap(deps);

    expect(provider.boxes.has('leftover-1')).toBe(false);
    expect(provider.shots.has('snap_test')).toBe(false);
    expect(tally.leftovers).toBe(1);
    expect((await store.reconcilesSince(0)).filter((one) => one.action === 'remove_leftover')).toHaveLength(1);
  });

  it('removes a sandbox with no feega tag once it is older than an hour', async () => {
    const { deps, provider } = await withBox({}, 2 * HOUR);

    await reap(deps);

    expect(provider.boxes.has('leftover-1')).toBe(false);
  });

  it('leaves a test sandbox younger than an hour, so a run in progress survives', async () => {
    const { deps, provider } = await withBox({ app: 'feega-parity' }, HOUR / 2);

    await reap(deps);

    expect(provider.boxes.has('leftover-1')).toBe(true);
  });

  it('never takes a sandbox of a project for a leftover', async () => {
    const { deps, provider, name } = await world();
    provider.boxes.get(name)!.createdAtMs = NOW - 48 * HOUR;

    const tally = await reap(deps);

    expect(provider.boxes.has(name)).toBe(true);
    expect(tally.leftovers).toBe(0);
  });
});
