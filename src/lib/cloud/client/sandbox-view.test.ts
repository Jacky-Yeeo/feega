import { describe, expect, it } from 'vitest';
import { Action, Phase, backoffMs, bootOf, enterEditor, noticeOf, pollMsOf, problemOf, viewOf, type Reply } from './sandbox-view';

const member = true;
const reply = (status: number, body: Record<string, unknown> = {}): Reply => ({ status, body });
const PROJECT = '0b7e2c1a-4d3f-4a8e-9c61-5f2d8a7b3e10';
const ERROR_ID = 'a1b2c3d4e5f60718';

describe('what a failed open shows', () => {
  it('turns a free org into the upgrade offer, not an error', () => {
    const view = problemOf(reply(200, { outcome: 'refused', why: 'needs_plan' }), PROJECT);

    expect(view).toMatchObject({ phase: Phase.Blocked, action: Action.Upgrade, href: '/app/settings/billing' });
    expect(bootOf(view as never, 0)?.problem?.offer).toEqual({ upgradeHref: '/app/settings/billing', computerHref: 'https://www.feega.app/download' });
  });

  it('sends a user without GitHub to connect it and come back here', () => {
    const view = problemOf(reply(401, { error: 'github_not_connected' }), PROJECT);

    expect(view).toMatchObject({ phase: Phase.Blocked, action: Action.ConnectGithub, message: 'Connect GitHub to open this project' });
    expect(view?.href).toBe(`/api/cloud/github?next=${encodeURIComponent(`/app/sandbox/${PROJECT}`)}`);
  });

  it.each([
    [403, 'view_only'],
    [404, 'project_not_found'],
    [400, 'invalid_project'],
    [400, 'project_has_no_repo']
  ])('sends %s %s back to the dashboard', (status, error) => {
    expect(problemOf(reply(status, { error }), PROJECT)).toMatchObject({ phase: Phase.Blocked, action: Action.Dashboard });
  });

  it('says why a refusal happened, with nothing to press', () => {
    const messages = new Set<string>();
    for (const why of ['not_allowed', 'killed', 'unconfigured', 'cap_daily', 'cap_monthly', 'email_unconfirmed', 'account_too_new', 'paused_review', 'limit_concurrent', 'limit_daily']) {
      const view = problemOf(reply(200, { outcome: 'refused', why }), PROJECT);

      expect(view).toMatchObject({ phase: Phase.Blocked, action: Action.None });
      expect(view?.message).not.toMatch(/something went wrong/i);
      messages.add(view?.message ?? '');
    }

    expect(messages.size).toBe(10);
  });

  it('says environment variables cannot be decrypted, with nothing to press', () => {
    const view = problemOf(reply(200, { outcome: 'refused', why: 'env_key_missing' }), PROJECT);

    expect(view).toMatchObject({ phase: Phase.Blocked, action: Action.None, message: "Environment variables can't be decrypted right now. We're on it." });
  });

  it('names the unreadable variable and sends the user to replace it', () => {
    const view = problemOf(reply(200, { outcome: 'refused', why: 'env_unreadable', detail: 'DATABASE_URL' }), PROJECT);

    expect(view).toMatchObject({ phase: Phase.Blocked, action: Action.EnvVars, message: 'Variable DATABASE_URL is unreadable. Replace it in Environment variables.', href: `/app/env/${PROJECT}` });
  });

  it('shows the env page as a link button on the boot screen', () => {
    const boot = bootOf(problemOf(reply(200, { outcome: 'refused', why: 'env_unreadable', detail: 'A' }), PROJECT)!, 0);

    expect(boot?.problem?.action).toEqual({ kind: 'link', label: 'Environment variables', href: `/app/env/${PROJECT}` });
  });

  it('does not put anything but a name into the message', () => {
    const view = problemOf(reply(200, { outcome: 'refused', why: 'env_unreadable' }), PROJECT);

    expect(view?.message).toBe('A variable is unreadable. Replace it in Environment variables.');
  });

  it('tells a new account when sandboxes open, and that Feega Cloud skips the wait', () => {
    expect(problemOf(reply(200, { outcome: 'refused', why: 'account_too_new' }), PROJECT)?.message).toBe('Sandboxes open 24 hours after sign-up, or right away on Feega Cloud.');
  });

  it('keeps the old wording for a refusal it has no sentence for', () => {
    expect(problemOf(reply(200, { outcome: 'refused', why: 'not_ready' }), PROJECT)).toMatchObject({ message: 'Not available right now (not ready).', action: Action.None });
  });

  it('says the sandbox is not set up, without a retry', () => {
    expect(problemOf(reply(503, { error: 'sandbox_not_configured' }), PROJECT)).toMatchObject({ phase: Phase.Blocked, action: Action.None });
  });

  it('tells a 500 from the 401 and shows its error id', () => {
    const view = problemOf(reply(500, { message: 'Internal Error', errorId: ERROR_ID }), PROJECT);

    expect(view).toMatchObject({ phase: Phase.Failed, action: Action.Retry, message: 'Something went wrong', errorId: ERROR_ID });
    expect(view?.message).not.toEqual(problemOf(reply(401, { error: 'github_not_connected' }), PROJECT)?.message);
  });

  it('retries a network failure and a 5xx with no error id', () => {
    expect(problemOf(null, PROJECT)).toMatchObject({ action: Action.Retry, message: 'Something went wrong' });
    expect(problemOf(reply(502), PROJECT)).toMatchObject({ action: Action.Retry });
    expect(problemOf(reply(502), PROJECT)?.errorId).toBeUndefined();
  });

  it('ignores an error id that is not one', () => {
    expect(problemOf(reply(500, { errorId: '<script>' }), PROJECT)?.errorId).toBeUndefined();
  });

  it('shows nothing when the open worked', () => {
    expect(problemOf(reply(200, { outcome: 'started', sid: 's', state: 'installing' }), PROJECT)).toBeNull();
    expect(problemOf(reply(200, { outcome: 'busy', sid: null, state: 'creating' }), PROJECT)).toBeNull();
  });

  it('offers Wake or Retry only for a transient failure', () => {
    const permanent = [
      reply(401, { error: 'github_not_connected' }),
      reply(403, { error: 'view_only' }),
      reply(404, { error: 'project_not_found' }),
      reply(400, { error: 'project_has_no_repo' }),
      reply(503, { error: 'sandbox_not_configured' }),
      reply(418, { error: 'teapot' }),
      reply(200, { outcome: 'refused', why: 'cap_daily' }),
      reply(200, { outcome: 'refused', why: 'not_ready' }),
      reply(200, { outcome: 'refused', why: 'no_commit' })
    ];
    for (const one of permanent) {
      expect([Action.Retry, Action.Wake]).not.toContain(problemOf(one, PROJECT)?.action);
    }

    for (const one of [null, reply(500), reply(502), reply(504)]) {
      expect(problemOf(one, PROJECT)?.action).toBe(Action.Retry);
    }
  });
});

describe('what the page shows while opening', () => {
  it('names the stage the sandbox is in', () => {
    const messages = ['creating', 'installing', 'starting'].map((state) => viewOf({ state, warnInMs: null, member }).message);

    expect(new Set(messages).size).toBe(3);
  });

  it('shows progress while open is in flight even before any status', () => {
    expect(viewOf({ state: null, warnInMs: null, member, opening: true })).toMatchObject({ phase: Phase.Opening, action: Action.None });
    expect(viewOf({ state: 'stopped', warnInMs: null, member, opening: true })).toMatchObject({ phase: Phase.Opening });
  });

  it('names the step the sandbox is really in: the repository first, then the install the host runs while it starts', () => {
    const phase = (state: string) => bootOf(viewOf({ state, warnInMs: null, member }), 0)!.phase;

    expect(phase('installing')).toBe('fetching the repository');
    expect(phase('starting')).toBe('installing and starting');
    expect(phase('creating')).toBe('creating the sandbox');
  });
});

describe('what the shared boot screen is fed', () => {
  const boot = (view: ReturnType<typeof viewOf>, waitMs = 0) => bootOf(view, waitMs)!;

  it('feeds a blocked github with a link and no problem phase text', () => {
    const view = problemOf(reply(401, { error: 'github_not_connected' }), PROJECT)!;

    expect(boot(view)).toMatchObject({ phase: 'failed', problem: { title: 'Cannot open', cause: view.message, action: { kind: 'link', label: 'Connect GitHub', href: view.href } } });
  });

  it('feeds a 5xx with its error id and a retry button', () => {
    const view = problemOf(reply(500, { errorId: ERROR_ID }), PROJECT)!;

    expect(boot(view)).toMatchObject({ phase: 'failed', problem: { title: 'Could not start', errorId: ERROR_ID, action: { kind: 'retry', label: 'Retry', disabled: false } } });
  });

  it('disables the retry and counts down while it waits', () => {
    const view = problemOf(reply(500), PROJECT)!;

    expect(boot(view, 1_200).problem?.action).toMatchObject({ kind: 'retry', label: 'Retry in 2 s', disabled: true });
  });

  it('leaves the way back to the shared screen for a dashboard action', () => {
    expect(boot(problemOf(reply(403, { error: 'view_only' }), PROJECT)!).problem?.action).toBeNull();
  });

  it('feeds a refusal with its reason and nothing to press', () => {
    expect(boot(problemOf(reply(200, { outcome: 'refused', why: 'cap_daily' }), PROJECT)!).problem?.action).toBeNull();
  });

  it('feeds a paused sandbox a Wake button, and a guest nothing', () => {
    expect(boot(viewOf({ state: 'stopped', warnInMs: null, member })).problem).toMatchObject({ title: 'Paused', action: { kind: 'retry', label: 'Wake' } });
    expect(boot(viewOf({ state: 'stopped', warnInMs: null, member: false })).problem?.action).toBeNull();
  });

  it('feeds a failed sandbox a retry', () => {
    expect(boot(viewOf({ state: 'failed', warnInMs: null, member })).problem).toMatchObject({ title: 'Could not start', action: { kind: 'retry', label: 'Retry' } });
  });

  it('keeps the loader up while the editor opens once the sandbox runs', () => {
    expect(bootOf(viewOf({ state: 'running', warnInMs: null, member }), 0)).toEqual({ phase: 'opening the editor', problem: null });
  });

  it('leaves the last-minute prompt to the page', () => {
    expect(bootOf(viewOf({ state: 'running', warnInMs: 30_000, member }), 0)).toBeNull();
  });

  it('feeds the boot screen the stage and reason a sandbox failed with', () => {
    const view = viewOf({ state: 'failed', warnInMs: null, member, failure: { stage: 'start', reason: 'npm install exited with 1' } });

    expect(bootOf(view, 0)?.problem).toMatchObject({ title: 'Could not start', cause: 'The project did not start. npm install exited with 1' });
  });
});

describe('going to the editor', () => {
  const enter = (state: string, warnInMs: number | null, sid: string | null) => {
    const calls: string[] = [];
    const went = enterEditor({ view: viewOf({ state, warnInMs, member }), sid, replace: (href) => calls.push(href) });

    return { went, calls };
  };

  it('replaces the page with the live session as soon as the sandbox runs', () => {
    expect(enter('running', null, 'abc123')).toEqual({ went: true, calls: ['/s/abc123'] });
  });

  it('does not go while the sandbox is still being made', () => {
    for (const state of ['creating', 'installing', 'starting', 'stopped', 'failed']) {
      expect(enter(state, null, 'abc123')).toEqual({ went: false, calls: [] });
    }
  });

  it('does not go without a session', () => {
    expect(enter('running', null, null)).toEqual({ went: false, calls: [] });
  });

  it('does not go in the last minute, where the page asks to stay', () => {
    expect(enter('running', 30_000, 'abc123')).toEqual({ went: false, calls: [] });
  });
});

describe('the wait before a retry', () => {
  it('doubles from two seconds up to thirty', () => {
    expect([0, 1, 2, 3, 4, 5, 9].map(backoffMs)).toEqual([2_000, 4_000, 8_000, 16_000, 30_000, 30_000, 30_000]);
  });
});

describe('how often the sandbox page asks for the status', () => {
  it('asks fast while the sandbox boots, so the editor opens as soon as it is ready, and slowly once it runs', () => {
    expect(['creating', 'installing', 'starting'].map(pollMsOf)).toEqual([1_500, 1_500, 1_500]);
    expect([null, 'stopped', 'running', 'warning', 'failed'].map(pollMsOf)).toEqual([4_000, 4_000, 4_000, 4_000, 4_000]);
  });
});

describe('what the sandbox page shows', () => {
  it('shows progress while the sandbox is being made or woken', () => {
    for (const state of ['creating', 'installing', 'starting']) {
      expect(viewOf({ state, warnInMs: null, member })).toMatchObject({ phase: Phase.Opening, action: Action.None });
    }
  });

  it('shows ready with the editor link when it runs', () => {
    expect(viewOf({ state: 'running', warnInMs: null, member })).toMatchObject({ phase: Phase.Ready, action: Action.OpenEditor });
  });

  it('shows the warning with Stay in the last minute', () => {
    const view = viewOf({ state: 'running', warnInMs: 42_000, member });

    expect(view).toMatchObject({ phase: Phase.Warning, action: Action.Stay });
    expect(view.message).toContain('42');
  });

  it('shows asleep with Wake to a member', () => {
    expect(viewOf({ state: 'stopped', warnInMs: null, member })).toMatchObject({ phase: Phase.Asleep, action: Action.Wake });
  });

  it('shows a guest only that the host is offline, with nothing to press, in the warning too', () => {
    expect(viewOf({ state: 'stopped', warnInMs: null, member: false })).toEqual({ phase: Phase.Asleep, message: 'Host offline. Read only.', action: Action.None });
    expect(viewOf({ state: 'running', warnInMs: 30_000, member: false }).action).toBe(Action.None);
  });

  it('offers a retry when it failed, and a wake when nothing exists yet', () => {
    expect(viewOf({ state: 'failed', warnInMs: null, member })).toMatchObject({ phase: Phase.Failed, action: Action.Retry });
    expect(viewOf({ state: null, warnInMs: null, member })).toMatchObject({ phase: Phase.Asleep, action: Action.Wake });
  });

  it('tells a failed boot apart by its stage and reason', () => {
    const failure = { stage: 'start', reason: 'feega: This looks like an API (express).' };

    expect(viewOf({ state: 'failed', warnInMs: null, member, failure }).message).toBe('The project did not start. feega: This looks like an API (express).');
  });

  it('never shows ready while the app is down: it says so, with the reason the host gave', () => {
    const app = { state: 'down' as const, reason: 'feega: No dev script in package.json (scripts: build).' };

    expect(viewOf({ state: 'running', warnInMs: null, member, app, sid: 'abc' })).toMatchObject({ phase: Phase.NoApp, action: Action.OpenEditor, href: '/s/abc', message: 'The app is not running. feega: No dev script in package.json (scripts: build).' });
  });

  it('keeps ready while the app answers', () => {
    expect(viewOf({ state: 'running', warnInMs: null, member, app: { state: 'up', reason: null }, sid: 'abc' })).toMatchObject({ phase: Phase.Ready });
  });

  it('puts the reason on the boot screen with a link to the editor, and does not enter the editor by itself', () => {
    const view = viewOf({ state: 'running', warnInMs: null, member, app: { state: 'down', reason: 'feega: this repository holds 9 apps: choose one' }, sid: 'abc' });
    const calls: string[] = [];

    expect(bootOf(view, 0)).toEqual({ phase: 'failed', problem: { title: 'The app is not running', cause: 'The app is not running. feega: this repository holds 9 apps: choose one', errorId: undefined, action: { kind: 'link', label: 'Open the editor anyway', href: '/s/abc' } } });
    expect(enterEditor({ view, sid: 'abc', replace: (href) => calls.push(href) })).toBe(false);
    expect(calls).toEqual([]);
  });
});

describe('opening past the per-user limit', () => {
  const rival = { id: '7c1f2a90-0000-4000-8000-000000000001', name: 'anomalia-leads' };
  const refusal = reply(200, { outcome: 'refused', why: 'limit_concurrent', rival });

  it('offers to stop the project that has people in it, and open this one', () => {
    const view = problemOf(refusal, PROJECT, 'traidue');

    expect(view).toMatchObject({ phase: Phase.Blocked, action: Action.Swap, message: 'anomalia-leads is running with other people in it.', swap: { projectId: rival.id, label: 'Stop anomalia-leads and open traidue' } });
  });

  it('puts that offer on the button of the refusal page', () => {
    const boot = bootOf(problemOf(refusal, PROJECT, 'traidue')!, 0);

    expect(boot?.problem).toMatchObject({ title: 'Cannot open', action: { kind: 'retry', label: 'Stop anomalia-leads and open traidue', disabled: false } });
  });

  it('keeps the plain refusal when no project is named', () => {
    const view = problemOf(reply(200, { outcome: 'refused', why: 'limit_concurrent' }), PROJECT, 'traidue');

    expect(view).toMatchObject({ phase: Phase.Blocked, action: Action.None });
    expect(view?.swap).toBeUndefined();
  });

  it('says which project was paused to open this one', () => {
    expect(noticeOf({ outcome: 'started', paused: rival }, 'traidue')).toBe('anomalia-leads was paused to open traidue');
  });

  it('says nothing when nothing was paused', () => {
    expect(noticeOf({ outcome: 'started' }, 'traidue')).toBeNull();
    expect(noticeOf({ outcome: 'refused', why: 'limit_concurrent' }, 'traidue')).toBeNull();
  });
});

describe('choosing the app of a repository that holds several', () => {
  const apps = [{ dir: 'apps/web', framework: 'next' }, { dir: 'apps/docs', framework: 'astro' }];
  const app = { state: 'down' as const, reason: 'feega: this repository holds 2 apps: choose one', apps };
  const view = () => viewOf({ state: 'running', warnInMs: null, member, app, sid: 'abc' });

  it('lists the apps on the boot screen, and keeps the way into the editor', () => {
    expect(bootOf(view(), 0)?.problem).toMatchObject({ title: 'Choose an app', choices: apps, action: { kind: 'link', href: '/s/abc' } });
  });

  it('shows no list to someone who cannot edit', () => {
    const guest = viewOf({ state: 'running', warnInMs: null, member: false, app, sid: 'abc' });

    expect(bootOf(guest, 0)?.problem?.choices).toBeUndefined();
    expect(bootOf(guest, 0)?.problem?.title).toBe('The app is not running');
  });

  it('shows the app starting, not ready, while the host restarts on the chosen one', () => {
    const starting = viewOf({ state: 'running', warnInMs: null, member, app: { state: 'starting', reason: null, apps: [] }, sid: 'abc' });

    expect(starting).toMatchObject({ phase: Phase.Opening, message: 'starting the app' });
    expect(bootOf(starting, 0)).toEqual({ phase: 'starting the app', problem: null });
  });
});
