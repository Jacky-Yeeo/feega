import { describe, expect, it, vi } from 'vitest';
import { AskKind } from '../../../../packages/share-protocol/src/ask';
import { Phase, ToolRefusal, type Caller, type LivePort, type Opening, type ProjectInfo, type SandboxPort, type SandboxView } from './ports';
import { UPDATE_HOST } from './relay-ask';
import { POLL_MS, WAKE_CAP_MS, wake } from './wake';

const PROJECT: ProjectInfo = { id: 'p1', orgId: 'org', name: 'traidue', repo: 'acme/traidue', branch: 'main', lastEditedAt: null, lastEditedBy: null };
const CALLER: Caller = { userId: 'u1', orgIds: ['org'], editOrgIds: ['org'] };

const view = (phase: Phase, failure: string | null = null): SandboxView => ({ phase, failure });
const ANSWERS = { text: '{}', png: null, place: { surface: 'relay' as const, seenAt: '', session: 'abcdefghij' } };

function rig(views: SandboxView[], opening: Opening = { ok: true, paused: null }, answers: (() => Promise<unknown>)[] = []) {
  let clock = 0;
  const seen = [...views];
  const sandbox: SandboxPort = { status: vi.fn(async () => (seen.length > 1 ? seen.shift()! : seen[0])), open: vi.fn(async () => opening), chooseApp: vi.fn(async () => ({ ok: true as const, paused: null })) };
  const live = { places: vi.fn(async () => []), ask: vi.fn(async () => (answers.length ? answers.shift()!() : ANSWERS)) } as unknown as LivePort;
  const clockPort = { now: () => clock, sleep: vi.fn(async (ms: number) => void (clock += ms)) };

  return { sandbox, live, clock: clockPort, run: () => wake({ sandbox, live, clock: clockPort }, PROJECT, CALLER) };
}

describe('wake with an app', () => {
  const app = 'apps/web';

  it('opens a sleeping project on that app', async () => {
    const { sandbox, live, clock } = rig([view(Phase.Asleep), view(Phase.Awake)]);

    await wake({ sandbox, live, clock }, PROJECT, CALLER, app);

    expect(sandbox.open).toHaveBeenCalledWith(PROJECT, CALLER, app);
  });

  it('switches a running project to that app once, and waits while the host restarts on it', async () => {
    const { sandbox, live, clock } = rig([view(Phase.Awake), { phase: Phase.Awake, failure: null, appStarting: true }, view(Phase.Awake)]);

    const woke = await wake({ sandbox, live, clock }, PROJECT, CALLER, app);

    expect(sandbox.chooseApp).toHaveBeenCalledTimes(1);
    expect(sandbox.chooseApp).toHaveBeenCalledWith(PROJECT, CALLER, app);
    expect(woke.ready).toBe(true);
    expect(clock.sleep).toHaveBeenCalled();
  });

  it('refuses with the reason when the app cannot be chosen', async () => {
    const { sandbox, live, clock } = rig([view(Phase.Awake)]);
    (sandbox.chooseApp as ReturnType<typeof vi.fn>).mockResolvedValue({ ok: false, reason: 'No such app.' });

    await expect(wake({ sandbox, live, clock }, PROJECT, CALLER, app)).rejects.toThrow('No such app.');
  });

  it('leaves a running project alone when no app is asked for', async () => {
    const { sandbox, run } = rig([view(Phase.Awake)]);

    await run();

    expect(sandbox.chooseApp).not.toHaveBeenCalled();
  });
});

describe('wake', () => {
  it('returns ready with the reason when the host answers but the app is down', async () => {
    const { run } = rig([{ phase: Phase.Awake, failure: null, appDown: 'feega: this repository holds 9 apps: choose one' }]);

    expect(await run()).toMatchObject({ ready: true, appDown: 'feega: this repository holds 9 apps: choose one' });
  });

  it('returns the apps to choose from when the host found several', async () => {
    const apps = [{ dir: 'apps/web', framework: 'next' }];
    const { run } = rig([{ phase: Phase.Awake, failure: null, appDown: 'feega: this repository holds 2 apps: choose one', apps }]);

    expect(await run()).toMatchObject({ apps });
  });

  it('returns at once when the project is awake and the host answers', async () => {
    const { run, sandbox, clock } = rig([view(Phase.Awake)]);

    expect(await run()).toEqual({ ready: true, waitedMs: 0, paused: null, appDown: null, apps: [] });
    expect(sandbox.open).not.toHaveBeenCalled();
    expect(clock.sleep).not.toHaveBeenCalled();
  });

  it('opens a sleeping project once and waits for it, polling every second and a half', async () => {
    const { run, sandbox, clock } = rig([view(Phase.Asleep), view(Phase.Waking), view(Phase.Waking), view(Phase.Awake)]);

    const woke = await run();

    expect(woke).toEqual({ ready: true, waitedMs: POLL_MS * 3, paused: null, appDown: null, apps: [] });
    expect(sandbox.open).toHaveBeenCalledTimes(1);
    expect(clock.sleep).toHaveBeenCalledWith(POLL_MS);
  });

  it('does not open a project somebody else is already waking', async () => {
    const { run, sandbox } = rig([view(Phase.Waking), view(Phase.Awake)]);

    await run();

    expect(sandbox.open).not.toHaveBeenCalled();
  });

  it('keeps waiting while the host of an awake project does not answer yet', async () => {
    const offline = async () => Promise.reject(new ToolRefusal('Feega could not get an answer. relay: The host of the live link is offline.'));
    const { run } = rig([view(Phase.Awake)], { ok: true, paused: null }, [offline, async () => null]);

    expect(await run()).toMatchObject({ ready: true, waitedMs: POLL_MS * 2 });
  });

  it('refuses with the reason the sandbox gave', async () => {
    const { run } = rig([view(Phase.Asleep)], { ok: false, reason: 'Daily sandbox hours used up.' });

    await expect(run()).rejects.toThrow('Daily sandbox hours used up.');
  });

  it('refuses when the sandbox failed to start', async () => {
    const { run } = rig([view(Phase.Failed, 'npm install failed')]);

    await expect(run()).rejects.toThrow(/npm install failed/);
  });

  it('says the host is old instead of waiting for it', async () => {
    const old = async () => Promise.reject(new ToolRefusal(`Feega could not get an answer. relay: ${UPDATE_HOST}.`));
    const { run } = rig([view(Phase.Awake)], { ok: true, paused: null }, [old]);

    await expect(run()).rejects.toThrow(/older Feega host/);
  });

  it('gives up after ninety seconds and says to ask again', async () => {
    const { run, clock } = rig([view(Phase.Waking)]);

    const woke = await run();

    expect(woke.ready).toBe(false);
    expect(woke.waitedMs).toBeGreaterThanOrEqual(WAKE_CAP_MS);
    expect(clock.sleep.mock.calls.length).toBeLessThanOrEqual(WAKE_CAP_MS / POLL_MS + 1);
  });

  it('names the project it paused to make room', async () => {
    const { run } = rig([view(Phase.Asleep), view(Phase.Awake)], { ok: true, paused: 'Northwind' });

    expect((await run()).paused).toBe('Northwind');
  });

  it('asks the host its status, not a file', async () => {
    const { run, live } = rig([view(Phase.Awake)]);

    await run();

    expect(live.ask).toHaveBeenCalledWith(PROJECT, CALLER, AskKind.Status);
  });
});
