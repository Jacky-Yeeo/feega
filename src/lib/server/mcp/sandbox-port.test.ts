import { describe, expect, it, vi } from 'vitest';
import { Denial } from '$lib/server/cloud-sandbox/abuse';
import { Outcome, Refusal, Switched, type Status } from '$lib/server/cloud-sandbox/service';
import { SandboxState } from '$lib/server/cloud-sandbox/states';
import { Phase, type Caller, type ProjectInfo } from './ports';
import { sandboxPortOf, type SandboxPortDeps } from './sandbox-port';

const PROJECT: ProjectInfo = { id: 'p1', orgId: 'org', name: 'traidue', repo: 'acme/traidue', branch: 'main', lastEditedAt: null, lastEditedBy: null };
const CALLER: Caller = { userId: 'u1', orgIds: ['org'], editOrgIds: ['org'] };
const ACCOUNT = { emailConfirmed: true, createdAtMs: 0 };
const ALLOWANCE = { concurrentPerUser: 1, concurrentPerOrg: 2, dailyHoursPerUser: 4, skipsAccountAge: false, onCloudPlan: true };
const ENGINE = {} as never;

const statusOf = (state: SandboxState | null, over: Partial<Status> = {}): Status => ({ state, sid: null, deadlineMs: null, warnInMs: null, failedStage: null, failedReason: null, app: null, readiness: null, ...over });

function rig(over: Partial<SandboxPortDeps> = {}) {
  const deps: SandboxPortDeps = {
    engine: () => ENGINE,
    cloud: { link: vi.fn(async () => ({ ok: true as const, url: 'u' })), liveLink: () => '' },
    account: async () => ACCOUNT,
    allowance: async () => ALLOWANCE,
    nameOf: async (id) => `name of ${id}`,
    github: async () => ({ headOf: async () => 'sha1', token: async () => 'gho_token' }),
    statusOf: vi.fn(async () => statusOf(SandboxState.Stopped)),
    openSandbox: vi.fn(async () => ({ outcome: Outcome.Started as const, sid: 's', state: SandboxState.Installing })),
    switchApp: vi.fn(async () => Switched.Restarted),
    ...over
  };

  return { deps, port: sandboxPortOf(deps) };
}

describe('the phase of a sandbox', () => {
  it.each([
    [null, Phase.Asleep],
    [SandboxState.Stopped, Phase.Asleep],
    [SandboxState.Deleted, Phase.Asleep],
    [SandboxState.Creating, Phase.Waking],
    [SandboxState.Installing, Phase.Waking],
    [SandboxState.Starting, Phase.Waking],
    [SandboxState.Stopping, Phase.Waking],
    [SandboxState.Running, Phase.Awake],
    [SandboxState.Warning, Phase.Awake],
    [SandboxState.Failed, Phase.Failed]
  ])('maps %s to %s', async (state, phase) => {
    const { port } = rig({ statusOf: async () => statusOf(state) });

    expect((await port.status(PROJECT)).phase).toBe(phase);
  });

  it('carries why a start failed', async () => {
    const { port } = rig({ statusOf: async () => statusOf(SandboxState.Failed, { failedReason: 'npm install failed' }) });

    expect(await port.status(PROJECT)).toEqual({ phase: Phase.Failed, failure: 'npm install failed', appDown: null, appStarting: false, apps: [] });
  });

  it('carries that the app is down, with the host reason', async () => {
    const app = { state: 'down' as const, reason: 'feega: No dev script', apps: [], env: [] };
    const { port } = rig({ statusOf: async () => statusOf(SandboxState.Running, { app }) });

    expect(await port.status(PROJECT)).toMatchObject({ phase: Phase.Awake, appDown: 'feega: No dev script' });
  });

  it('carries the apps the host found when the repository holds several', async () => {
    const apps = [{ dir: 'apps/web', framework: 'next' }, { dir: 'apps/docs', framework: 'astro' }];
    const app = { state: 'down' as const, reason: 'feega: this repository holds 2 apps: choose one', apps, env: [] };
    const { port } = rig({ statusOf: async () => statusOf(SandboxState.Running, { app }) });

    expect(await port.status(PROJECT)).toMatchObject({ apps });
  });

  it('says asleep when the engine is not configured', async () => {
    const { port } = rig({ engine: () => null });

    expect((await port.status(PROJECT)).phase).toBe(Phase.Asleep);
  });
});

describe('opening a sandbox', () => {
  it('opens a stopped sandbox with the account, the plan allowance and the head of the repo, because no files are kept', async () => {
    const { port, deps } = rig();

    expect(await port.open(PROJECT, CALLER)).toEqual({ ok: true, paused: null });
    expect(deps.openSandbox).toHaveBeenCalledWith(ENGINE, { userId: 'u1', orgId: 'org', project: { id: 'p1', name: 'traidue', repo: 'acme/traidue' }, sha: 'sha1', githubToken: 'gho_token', account: ACCOUNT, allowance: ALLOWANCE });
  });

  describe('a project that never ran in the Cloud', () => {
    const NEVER = { statusOf: async () => statusOf(null) };

    it('creates the sandbox with the head of the repo and the token of the user', async () => {
      const { port, deps } = rig(NEVER);

      expect(await port.open(PROJECT, CALLER)).toEqual({ ok: true, paused: null });
      expect(deps.openSandbox).toHaveBeenCalledWith(ENGINE, expect.objectContaining({ sha: 'sha1', githubToken: 'gho_token' }));
    });

    it('asks to connect GitHub when the user has no connection', async () => {
      const { port, deps } = rig({ ...NEVER, github: async () => null });

      expect(await port.open(PROJECT, CALLER)).toMatchObject({ ok: false, reason: expect.stringMatching(/connect GitHub/i) });
      expect(deps.openSandbox).not.toHaveBeenCalled();
    });

    it('says the repo cannot be read when GitHub gives no head, as for a private repo without a grant', async () => {
      const { port, deps } = rig({ ...NEVER, github: async () => ({ headOf: async () => Promise.reject(new Error('404')), token: async () => 't' }) });

      expect(await port.open(PROJECT, CALLER)).toMatchObject({ ok: false, reason: expect.stringContaining('acme/traidue') });
      expect(deps.openSandbox).not.toHaveBeenCalled();
    });
  });

  it('opens on the app the caller names, and says nothing of one when none is named', async () => {
    const { port, deps } = rig();

    await port.open(PROJECT, CALLER, 'apps/web');

    expect(deps.openSandbox).toHaveBeenCalledWith(ENGINE, expect.objectContaining({ appDir: 'apps/web' }));
  });

  it('refuses an app folder that is not plain, with no sandbox call', async () => {
    const { port, deps } = rig();

    expect(await port.open(PROJECT, CALLER, '../etc')).toMatchObject({ ok: false });
    expect(await port.chooseApp(PROJECT, CALLER, 'a b')).toMatchObject({ ok: false });
    expect(deps.openSandbox).not.toHaveBeenCalled();
  });

  it('switches the running sandbox to the app', async () => {
    const switchApp = vi.fn(async () => Switched.Restarted);
    const { port } = rig({ switchApp });

    expect(await port.chooseApp(PROJECT, CALLER, 'apps/docs')).toEqual({ ok: true, paused: null });
    expect(switchApp).toHaveBeenCalledWith(ENGINE, { projectId: 'p1', orgId: 'org', userId: 'u1', appDir: 'apps/docs' });
  });

  it('says the sandbox is not running when it cannot switch', async () => {
    const { port } = rig({ switchApp: async () => Switched.NotRunning });

    expect(await port.chooseApp(PROJECT, CALLER, 'apps/docs')).toMatchObject({ ok: false });
  });

  it('names the project it paused to make room', async () => {
    const { port } = rig({ openSandbox: async () => ({ outcome: Outcome.Started, sid: 's', state: SandboxState.Installing, paused: 'p7' }) });

    expect(await port.open(PROJECT, CALLER)).toEqual({ ok: true, paused: 'name of p7' });
  });

  it.each([Refusal.CapDaily, Refusal.NoCommit, Denial.LimitConcurrent, Denial.LimitDaily, Denial.EmailUnconfirmed, Refusal.Killed])('says in words why %s refuses', async (why) => {
    const { port } = rig({ openSandbox: async () => ({ outcome: Outcome.Refused, why }) });

    const opening = await port.open(PROJECT, CALLER);

    expect(opening.ok).toBe(false);
    expect((opening as { reason: string }).reason.length).toBeGreaterThan(20);
  });

  it('tells Claude a free org needs Feega Cloud and can open the project on the computer', async () => {
    const { port } = rig({ openSandbox: async () => ({ outcome: Outcome.Refused, why: Denial.NeedsPlan }) });

    const { reason } = (await port.open(PROJECT, CALLER)) as { reason: string };

    expect(reason).toMatch(/needs Feega Cloud/);
    expect(reason).toMatch(/desktop app/);
    expect(reason).toMatch(/npx feega/);
  });

  it('asks the user to open the project once in Feega when there is nothing to wake', async () => {
    const { port } = rig({ openSandbox: async () => ({ outcome: Outcome.Refused, why: Refusal.NoCommit }) });

    expect(await port.open(PROJECT, CALLER)).toMatchObject({ ok: false, reason: expect.stringMatching(/open the project once in Feega Cloud/i) });
  });

  it('respects the plan: no wake when the plan does not allow Cloud', async () => {
    const { port, deps } = rig({ cloud: { link: async () => ({ ok: false, reason: 'Feega Cloud needs a paid plan.' }), liveLink: () => '' } });

    expect(await port.open(PROJECT, CALLER)).toEqual({ ok: false, reason: 'Feega Cloud needs a paid plan.' });
    expect(deps.openSandbox).not.toHaveBeenCalled();
  });

  it('refuses a project without a repo, which cannot run in the Cloud', async () => {
    const { port } = rig();

    expect((await port.open({ ...PROJECT, repo: null }, CALLER)).ok).toBe(false);
  });

  it('refuses when the sandbox engine is not configured', async () => {
    const { port } = rig({ engine: () => null });

    expect(await port.open(PROJECT, CALLER)).toMatchObject({ ok: false, reason: expect.stringMatching(/not available/i) });
  });
});
