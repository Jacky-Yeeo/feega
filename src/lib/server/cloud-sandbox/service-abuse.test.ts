import { describe, expect, it } from 'vitest';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { Denial, ELIGIBILITY } from './abuse';
import { Subject } from './anomaly';
import { HOUR_MS } from './limits';
import { sandboxStore } from './ledger-db';
import { SandboxState } from './states';
import { Outcome, Refusal, nameOf, openSandbox, stopSandbox, type Deps, type OpenInput } from './service';
import { fakeProvider } from './testing/fake-provider';

const NOW = Date.UTC(2026, 11, 6, 12, 0, 0);
const ORG = '11111111-1111-4111-8111-111111111111';
const PROJECT = '33333333-3333-4333-8333-333333333333';
const OTHER_PROJECT = '44444444-4444-4444-8444-444444444444';
const UNIQUE = { cloud_sandboxes: ['project_id'], cloud_sandbox_sessions: ['provider_session_id'], cloud_sandbox_flags: ['subject_kind', 'subject_id', 'resolved_at'] };
const READY_ENV = { SANDBOX_ORG_IDS: ORG, VERCEL_SANDBOX_TOKEN: 't', VERCEL_SANDBOX_TEAM_ID: 'team', VERCEL_SANDBOX_PROJECT_ID: 'prj' };
const FREE = { concurrentPerUser: 1, concurrentPerOrg: 2, dailyHoursPerUser: 4, skipsAccountAge: false, onCloudPlan: true };

const input = (over: Partial<OpenInput> = {}): OpenInput => ({
  userId: 'ada',
  orgId: ORG,
  project: { id: PROJECT, name: 'shop', repo: 'acme/shop' },
  sha: 'abc123',
  githubToken: 'ghs_1',
  account: { emailConfirmed: true, createdAtMs: NOW - 48 * HOUR_MS },
  allowance: FREE,
  ...over
});

function setup() {
  const crowd: Record<string, number> = {};
  const provider = fakeProvider(NOW);
  const store = sandboxStore(fakeDb({}, { unique: UNIQUE }));
  const deps: Deps = {
    provider,
    store,
    env: READY_ENV,
    nowMs: () => NOW,
    host: { spec: 'feega@0.5.9' },
    projectEnv: async () => ({}),
    region: 'fra1',
    shares: {
      fresh: async () => null, visitors: async (sid) => crowd[sid] ?? 0,
      session: async () => null,
      start: async () => ({ sid: 'sid1', url: 'https://oh.feega.app/s/sid1', expiresAtMs: NOW + 12 * HOUR_MS, ended: false }),
      touch: async () => undefined,
      close: async () => undefined,
      hostToken: async () => 'host'
    }
  };

  return { deps, provider, store, crowd };
}

const untouched = (provider: ReturnType<typeof fakeProvider>) => provider.calls.filter((call) => ['create', 'run', 'write'].includes(call.op));

describe('opening a sandbox past the abuse gate', () => {
  it('refuses an unconfirmed email without touching the provider', async () => {
    const { deps, provider } = setup();

    expect(await openSandbox(deps, input({ account: { emailConfirmed: false, createdAtMs: NOW - 48 * HOUR_MS } }))).toEqual({ outcome: Outcome.Refused, why: Denial.EmailUnconfirmed, retryAtMs: null });
    expect(untouched(provider)).toEqual([]);
  });

  it('refuses a new free account and says when it can come back', async () => {
    const { deps, provider } = setup();
    const createdAtMs = NOW - HOUR_MS;

    expect(await openSandbox(deps, input({ account: { emailConfirmed: true, createdAtMs } }))).toEqual({ outcome: Outcome.Refused, why: Denial.AccountTooNew, retryAtMs: createdAtMs + ELIGIBILITY.minAccountAgeMs });
    expect(untouched(provider)).toEqual([]);
  });

  it('opens a new account that is on a paid plan', async () => {
    const { deps } = setup();
    const paid = { ...FREE, skipsAccountAge: true, onCloudPlan: true };

    expect(await openSandbox(deps, input({ allowance: paid, account: { emailConfirmed: true, createdAtMs: NOW - HOUR_MS } }))).toMatchObject({ outcome: Outcome.Started });
  });

  it('refuses a paused user, and an org that is paused', async () => {
    const { deps, store, provider } = setup();
    await store.flag(Subject.User, 'ada', 'user opens 21 > 20', NOW);
    await store.flag(Subject.Org, ORG, 'org cost 7 > 6', NOW);

    expect(await openSandbox(deps, input())).toEqual({ outcome: Outcome.Refused, why: Denial.Paused, retryAtMs: null });
    expect(await openSandbox(deps, input({ userId: 'bo' }))).toMatchObject({ why: Denial.Paused });
    expect(untouched(provider)).toEqual([]);
  });

  it('opens again once the pause is lifted', async () => {
    const { deps, store } = setup();
    await store.flag(Subject.User, 'ada', 'user opens 21 > 20', NOW);
    await store.resolve((await store.flags())[0].id, 'boss', NOW);

    expect(await openSandbox(deps, input())).toMatchObject({ outcome: Outcome.Started });
  });

  const OTHER = { id: OTHER_PROJECT, name: 'blog', repo: 'acme/blog' };

  it('stops the sandbox nobody else is in to open the next one', async () => {
    const { deps, store, provider } = setup();
    await openSandbox(deps, input());

    expect(await openSandbox(deps, input({ project: OTHER }))).toMatchObject({ outcome: Outcome.Started, paused: PROJECT });
    expect((await store.byProject(PROJECT))?.state).toBe(SandboxState.Stopped);
    expect((await store.byProject(OTHER_PROJECT))?.state).toBe(SandboxState.Installing);
    expect(provider.calls.some((call) => call.op === 'stop')).toBe(true);
  });

  it('refuses to swap away from a sandbox that holds unsaved changes, and stops nothing', async () => {
    const { deps, store, provider } = setup();
    await openSandbox(deps, input());
    provider.setChanges(nameOf(ORG, PROJECT), 2);

    expect(await openSandbox(deps, input({ project: OTHER }))).toEqual({ outcome: Outcome.Refused, why: Refusal.UnsavedChanges, retryAtMs: null, rival: PROJECT });
    expect((await store.byProject(PROJECT))?.state).toBe(SandboxState.Installing);
    expect(await store.byProject(OTHER_PROJECT)).toBeNull();
  });

  it('opens the paused sandbox again later by swapping back', async () => {
    const { deps, store } = setup();
    await openSandbox(deps, input());
    await openSandbox(deps, input({ project: OTHER }));

    expect(await openSandbox(deps, input())).toMatchObject({ outcome: Outcome.Started, paused: OTHER_PROJECT });
    expect((await store.byProject(OTHER_PROJECT))?.state).toBe(SandboxState.Stopped);
  });

  it('refuses and names the sandbox when someone else is in it', async () => {
    const { deps, store, crowd } = setup();
    await openSandbox(deps, input());
    crowd.sid1 = 1;

    expect(await openSandbox(deps, input({ project: OTHER }))).toEqual({ outcome: Outcome.Refused, why: Denial.LimitConcurrent, retryAtMs: null, rival: PROJECT });
    expect((await store.byProject(PROJECT))?.state).toBe(SandboxState.Installing);
    expect(await store.byProject(OTHER_PROJECT)).toBeNull();
  });

  it('never stops a sandbox somebody else started', async () => {
    const { deps, store } = setup();
    await openSandbox(deps, input({ userId: 'bob' }));

    expect(await openSandbox(deps, input({ project: OTHER }))).toMatchObject({ outcome: Outcome.Started });
    expect((await store.byProject(PROJECT))?.state).toBe(SandboxState.Installing);
  });

  it('opens once the user stops the one that had visitors', async () => {
    const { deps, store, crowd } = setup();
    await openSandbox(deps, input());
    crowd.sid1 = 1;
    await stopSandbox(deps, (await store.byProject(PROJECT))!);

    expect(await openSandbox(deps, input({ project: OTHER }))).toMatchObject({ outcome: Outcome.Started });
  });

  it('still lets the same project be joined or reopened while live', async () => {
    const { deps } = setup();
    await openSandbox(deps, input());

    expect(await openSandbox(deps, input())).toMatchObject({ outcome: Outcome.Busy });
  });

  it('refuses the user who used up the hours of the day, with the time it frees up', async () => {
    const { deps, store } = setup();
    const row = (await store.insert({ orgId: ORG, projectId: OTHER_PROJECT, providerName: 'fs-old', region: 'fra1', repo: 'acme/blog', shareSessionId: null, hostVersion: '0.5.9', createdBy: 'ada', baseSha: null }, NOW - 10 * HOUR_MS))!;
    await store.move(row.id, [SandboxState.Creating], SandboxState.Stopped);
    await store.book({ providerSessionId: 'old', sandboxId: row.id, orgId: ORG, projectId: OTHER_PROJECT, startedAtMs: NOW - 10 * HOUR_MS, stoppedAtMs: NOW - 5 * HOUR_MS, stopReason: null, durationMs: 5 * HOUR_MS, activeCpuMs: 0, ingressBytes: 0, egressBytes: 0, costMicros: 1, costIsWorstCase: false, reconciledAtMs: NOW });

    expect(await openSandbox(deps, input())).toEqual({ outcome: Outcome.Refused, why: Denial.LimitDaily, retryAtMs: NOW - 10 * HOUR_MS + 24 * HOUR_MS });
  });
});
