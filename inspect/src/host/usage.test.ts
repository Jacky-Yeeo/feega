import { describe, expect, it } from 'vitest';
import { OnboardingStep } from '../messages';
import { SettingKey } from '../settings';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { automated, EditKind, editorOf, fileFirstEdit, installIdOf, installOf, UsageKind, nodeUsageEnabled, usageSession, type Identity, type UsageEvent, type UsageHost } from './usage';

const identity: Identity = { installId: '3f1c9a52-5b0e-4c1d-9a54-0d2f6f1e7a10', version: '0.2.9', editor: 'vscode', os: 'darwin', arch: 'arm64', device: 'desktop' };

function setup(enabled = () => true, extra: Partial<UsageHost> = {}) {
  const sent: UsageEvent[][] = [];
  let clock = 1_000;
  let tick: (() => void) | null = null;
  const session = usageSession(
    {
      identity: () => identity,
      enabled,
      send: async (events) => void sent.push(events),
      now: () => clock,
      every: (_ms, run) => ((tick = run), () => (tick = null)),
      newId: () => '7d9e1c40-2b6a-4f43-8a2e-5c1b9d0e4f77',
      ...extra
    }
  );
  return { session, sent, advance: (ms: number) => (clock += ms), tick: () => tick?.(), ticking: () => tick !== null };
}

describe('usageSession', () => {
  it('sends the whole session in one batch when it ends', async () => {
    const t = setup();
    t.session.begin();
    t.session.edit();
    t.session.edit();
    t.advance(90_000);
    await t.session.end();

    expect(t.sent).toHaveLength(1);
    expect(t.sent[0].map((e) => e.event)).toEqual(['opened', 'session_start', 'edit', 'edit', 'session_end']);
    expect(t.sent[0][4]).toMatchObject({ duration_ms: 90_000, edit_count: 2 });
    expect(t.sent[0][0]).toMatchObject({ install_id: identity.installId, ext_version: '0.2.9', editor: 'vscode', os: 'darwin', arch: 'arm64', device: 'desktop', session_id: '7d9e1c40-2b6a-4f43-8a2e-5c1b9d0e4f77' });
  });

  it('adds the run context to install and opened only', async () => {
    const context = { ci: false, tty: true, container: false, launched_by: 'claude_code' } as const;
    const t = setup(() => true, { context: () => context, identity: () => ({ ...identity, firstRun: true }) });
    t.session.begin();
    t.session.edit();
    await t.session.end();

    const byEvent = (name: string) => t.sent[0].find((e) => e.event === name)!;
    expect(byEvent('install')).toMatchObject(context);
    expect(byEvent('opened')).toMatchObject(context);
    expect(byEvent('session_start')).not.toHaveProperty('launched_by');
    expect(byEvent('edit')).not.toHaveProperty('ci');
  });

  it('every event carries exactly the fields the server accepts', async () => {
    const t = setup();
    t.session.begin();
    await t.session.end();

    expect(Object.keys(t.sent[0][0]).sort()).toEqual(['arch', 'device', 'editor', 'event', 'ext_version', 'install_id', 'os', 'session_id']);
  });

  it('carries the real host app when the identity has one', async () => {
    const t = setup(() => true, { identity: () => ({ ...identity, host: 'kiro' }) });
    t.session.begin();
    await t.session.end();

    expect(t.sent[0].every((e) => e.host === 'kiro')).toBe(true);
  });

  it('the interval flushes what is queued and the end sends only the rest', async () => {
    const t = setup();
    t.session.begin();
    t.session.edit();
    t.tick();
    await Promise.resolve();
    t.session.edit();
    await t.session.end();

    expect(t.sent.map((batch) => batch.map((e) => e.event))).toEqual([['opened', 'session_start', 'edit'], ['edit', 'session_end']]);
  });

  it('ends once, and ignores edits after the end', async () => {
    const t = setup();
    t.session.begin();
    await t.session.end();
    await t.session.end();
    t.session.edit();

    expect(t.sent).toHaveLength(1);
    expect(t.ticking()).toBe(false);
  });

  it('never builds the identity while telemetry is off', async () => {
    let built = 0;
    const session = usageSession({ identity: () => (built++, identity), enabled: () => false, send: async () => undefined, every: () => () => undefined });
    session.begin();
    session.edit();
    await session.end();

    expect(built).toBe(0);
  });

  it('sends nothing while telemetry is off', async () => {
    const t = setup(() => false);
    t.session.begin();
    t.session.edit();
    t.tick();
    await t.session.end();

    expect(t.sent).toEqual([]);
  });

  it('turning telemetry off mid-session drops what was queued', async () => {
    let on = true;
    const t = setup(() => on);
    t.session.begin();
    t.session.edit();
    on = false;
    t.session.recheck();
    on = true;
    await t.session.end();

    expect(t.sent.flatMap((b) => b.map((e) => e.event))).toEqual(['session_end']);
  });

  it('a failing send never throws', async () => {
    const throwing = usageSession({
      identity: () => identity,
      enabled: () => true,
      send: () => {
        throw new Error('offline');
      },
      now: () => 0,
      every: () => () => undefined,
      newId: () => '7d9e1c40-2b6a-4f43-8a2e-5c1b9d0e4f77'
    });
    const rejecting = usageSession({ identity: () => identity, enabled: () => true, send: () => Promise.reject(new Error('503')), now: () => 0, every: () => () => undefined, newId: () => '7d9e1c40-2b6a-4f43-8a2e-5c1b9d0e4f77' });

    throwing.begin();
    rejecting.begin();
    await expect(throwing.end()).resolves.toBeUndefined();
    await expect(rejecting.end()).resolves.toBeUndefined();
  });
});

const firstEditFlag = () => {
  let seen = false;
  return { seen: () => seen, mark: () => void (seen = true) };
};

describe('usageSession funnel', () => {
  it('sends preview_ready once per session', async () => {
    const t = setup();
    t.session.begin();
    t.session.previewReady();
    t.session.previewReady();
    await t.session.end();

    expect(t.sent[0].map((e) => e.event)).toEqual(['opened', 'session_start', 'preview_ready', 'session_end']);
  });

  it('sends first_edit once per install, before the edit', async () => {
    const firstEdit = firstEditFlag();
    const t = setup(() => true, { firstEdit });
    t.session.begin();
    t.session.edit();
    t.session.edit();
    await t.session.end();

    expect(t.sent[0].map((e) => e.event)).toEqual(['opened', 'session_start', 'first_edit', 'edit', 'edit', 'session_end']);

    const next = setup(() => true, { firstEdit });
    next.session.begin();
    next.session.edit();
    await next.session.end();

    expect(next.sent[0].map((e) => e.event)).toEqual(['opened', 'session_start', 'edit', 'session_end']);
  });

  it('edit events carry the edit kind', async () => {
    const t = setup();
    t.session.begin();
    t.session.edit(EditKind.Style);
    t.session.edit();
    await t.session.end();

    expect(t.sent[0].filter((e) => e.event === 'edit').map((e) => e.edit_kind)).toEqual(['style', 'other']);
  });

  it('every event carries framework and signed_in as known at send time', async () => {
    let facts = { framework: null as string | null, signedIn: false };
    const t = setup(() => true, { facts: () => facts });
    t.session.begin();
    facts = { framework: 'next', signedIn: true };
    t.session.edit(EditKind.Text);
    await t.session.end();

    expect(t.sent[0].every((e) => e.framework === 'next' && e.signed_in === true)).toBe(true);
  });

  it('omits framework while it is unknown', async () => {
    const t = setup(() => true, { facts: () => ({ framework: null, signedIn: false }) });
    t.session.begin();
    await t.session.end();

    expect(t.sent[0][0]).not.toHaveProperty('framework');
    expect(t.sent[0][0]).toMatchObject({ signed_in: false });
  });

  it('sends no funnel event while telemetry is off', async () => {
    const t = setup(() => false, { firstEdit: firstEditFlag() });
    t.session.begin();
    t.session.previewReady();
    t.session.edit();
    await t.session.end();

    expect(t.sent).toEqual([]);
  });
});

describe('fileFirstEdit', () => {
  it('is unseen until marked, then stays seen', () => {
    const path = join(mkdtempSync(join(tmpdir(), 'feega-first-')), 'nested', 'first-edit');
    const flag = fileFirstEdit(path);

    expect(flag.seen()).toBe(false);
    flag.mark();

    expect(fileFirstEdit(path).seen()).toBe(true);
  });
});

describe('installIdOf', () => {
  it('creates an id once and reuses it', async () => {
    const stored = new Map<string, string>();
    const store = { get: () => stored.get('id'), set: async (id: string) => void stored.set('id', id) };
    const first = installIdOf(store, () => 'a0000000-0000-4000-8000-000000000000');
    const second = installIdOf(store, () => 'b0000000-0000-4000-8000-000000000000');

    expect(first).toBe('a0000000-0000-4000-8000-000000000000');
    expect(second).toBe(first);
  });

  it('replaces a stored value that is not a uuid', async () => {
    const store = { get: () => 'garbage', set: async () => undefined };

    expect(installIdOf(store, () => 'c0000000-0000-4000-8000-000000000000')).toBe('c0000000-0000-4000-8000-000000000000');
  });
});

describe('usageSession product events', () => {
  const dims = { target: 'tailwind_class', prop_category: 'spacing', file_ext: 'tsx', lines_added: 2, lines_removed: 1, files_count: 1, breakpoint: 'md', state: 'hover', source: 'manual', paths: ['src/Secret.tsx'] };

  it('an edit carries its dimensions and never a path', async () => {
    const t = setup();
    t.session.begin();
    t.session.edit(EditKind.Style, dims);
    await t.session.end();

    const edit = t.sent[0].find((e) => e.event === 'edit')!;
    expect(edit).toMatchObject({ edit_kind: 'style', target: 'tailwind_class', prop_category: 'spacing', file_ext: 'tsx', lines_added: 2, breakpoint: 'md', state: 'hover', source: 'manual' });
    expect(JSON.stringify(t.sent)).not.toContain('Secret');
  });

  it('the session end totals diffs, lines and distinct files', async () => {
    const t = setup();
    t.session.begin();
    t.session.edit(EditKind.Style, dims);
    t.session.edit(EditKind.Style, dims);
    t.session.edit(EditKind.Style, { ...dims, source: 'revert' });
    await t.session.end();

    expect(t.sent[0].at(-1)).toMatchObject({ event: 'session_end', edit_count: 3, diff_count: 2, lines_added: 4, lines_removed: 2, files_count: 1 });
  });

  it('track carries dimensions on any event', async () => {
    const t = setup();
    t.session.begin();
    t.session.track(UsageKind.FocusOpened, { variant: 'variant' });
    await t.session.end();

    expect(t.sent[0].find((e) => e.event === 'focus_opened')).toMatchObject({ variant: 'variant' });
  });

  it('flushes early when the queue is full and never waits for the send', async () => {
    const t = setup();
    t.session.begin();
    for (let i = 0; i < 50; i++) {
      t.session.track(UsageKind.ElementSelected);
    }
    await Promise.resolve();

    expect(t.sent.length).toBeGreaterThan(0);
    expect(t.sent.every((batch) => batch.length <= 50)).toBe(true);
  });

  it('sends nothing while telemetry is off', async () => {
    const t = setup(() => false);
    t.session.begin();
    t.session.track(UsageKind.ElementSelected);
    t.session.edit(EditKind.Style, dims);
    await t.session.end();

    expect(t.sent).toEqual([]);
  });
});

describe('editorOf', () => {
  it.each([
    ['Visual Studio Code', 'vscode'],
    ['Visual Studio Code - Insiders', 'vscode'],
    ['Cursor', 'cursor'],
    ['Windsurf', 'windsurf'],
    ['VSCodium', 'vscodium'],
    ['Void', 'other'],
    ['Something Else', 'other']
  ])('%s is %s', (appName, expected) => {
    expect(editorOf(appName)).toBe(expected);
  });
});

describe('nodeUsageEnabled', () => {
  const settings = (value: unknown) => ({ [SettingKey.Telemetry]: value }) as never;

  it('is on by default', () => {
    expect(nodeUsageEnabled({}, settings(true))).toBe(true);
  });

  it.each([
    ['FEEGA_TELEMETRY=0', { FEEGA_TELEMETRY: '0' }],
    ['DO_NOT_TRACK=1', { DO_NOT_TRACK: '1' }]
  ])('%s turns it off', (_name, env) => {
    expect(nodeUsageEnabled(env, settings(true))).toBe(false);
  });

  it('the setting turns it off', () => {
    expect(nodeUsageEnabled({}, settings(false))).toBe(false);
  });

  it.each(['0.3.0', '0.0.0'])('an unstamped %s build sends nothing', (version) => {
    expect(nodeUsageEnabled({}, settings(true), version)).toBe(false);
  });

  it('an unstamped build sends when FEEGA_TELEMETRY=1', () => {
    expect(nodeUsageEnabled({ FEEGA_TELEMETRY: '1' }, settings(true), '0.3.0')).toBe(true);
  });

  it('a stamped build sends', () => {
    expect(nodeUsageEnabled({}, settings(true), '0.6.4')).toBe(true);
  });
});

describe('webview error loop guard', () => {
  const fail = (t: ReturnType<typeof setup>, hint: string) => t.session.track(UsageKind.ErrorWebview, { error_class: 'Error.other', error_hint: hint });
  const errorsOf = (t: ReturnType<typeof setup>) => t.sent.flat().filter((e) => e.event === 'error_webview');

  it('sends at most 20 per session', async () => {
    const t = setup();
    t.session.begin();
    for (let i = 0; i < 100; i++) {
      t.advance(61_000);
      fail(t, `error ${i}`);
    }
    await t.session.end();

    expect(errorsOf(t)).toHaveLength(20);
  });

  it('sends the same error once a minute', async () => {
    const t = setup();
    t.session.begin();
    fail(t, 'boom');
    t.advance(10_000);
    fail(t, 'boom');
    fail(t, 'other');
    t.advance(60_000);
    fail(t, 'boom');
    await t.session.end();

    expect(errorsOf(t).map((e) => e.error_hint)).toEqual(['boom', 'other', 'boom']);
  });

  it('leaves other events unlimited', async () => {
    const t = setup();
    t.session.begin();
    for (let i = 0; i < 30; i++) {
      t.session.track(UsageKind.CopyForAgent);
    }
    await t.session.end();

    expect(t.sent.flat().filter((e) => e.event === 'copy_for_agent')).toHaveLength(30);
  });
});

describe('automated runs never send usage', () => {
  const settings = { [SettingKey.Telemetry]: true } as never;

  it.each([
    ['CI', { CI: 'true' }],
    ['GITHUB_ACTIONS', { GITHUB_ACTIONS: 'true' }],
    ['BUILDKITE', { BUILDKITE: 'true' }],
    ['GITLAB_CI', { GITLAB_CI: 'true' }],
    ['CIRCLECI', { CIRCLECI: 'true' }],
    ['JENKINS_URL', { JENKINS_URL: 'https://ci.example.com' }],
    ['TF_BUILD', { TF_BUILD: 'True' }],
    ['VITEST', { VITEST: 'true' }],
    ['NODE_ENV=test', { NODE_ENV: 'test' }],
    ['Playwright worker', { TEST_WORKER_INDEX: '0' }]
  ])('%s', (_name, env) => {
    expect(automated(env)).toBe(true);
    expect(nodeUsageEnabled(env, settings)).toBe(false);
  });

  it.each([['CI=false', { CI: 'false' }], ['CI=0', { CI: '0' }], ['CI empty', { CI: '' }], ['nothing', {}]])('%s is not automation', (_name, env) => {
    expect(automated(env)).toBe(false);
  });
});

describe('usageSession account events', () => {
  const MINUTE = 60_000;
  const IDLE = 30 * MINUTE;
  const kinds = (t: ReturnType<typeof setup>) => t.sent.flatMap((b) => b.map((e) => e.event));

  it('sends install before opened on the first run of an install', async () => {
    const t = setup();
    t.session.begin();
    await t.session.end();

    expect(kinds(t).slice(0, 3)).toEqual(['opened', 'session_start', 'session_end']);

    const fresh = setup(() => true, { identity: () => ({ ...identity, firstRun: true }) });
    fresh.session.begin();
    await fresh.session.end();

    expect(kinds(fresh).slice(0, 3)).toEqual(['install', 'opened', 'session_start']);
  });

  it('reports sign in and sign out', async () => {
    const t = setup();
    t.session.begin();
    t.session.signedIn();
    t.session.signedOut();
    await t.session.end();

    expect(kinds(t)).toEqual(['opened', 'session_start', 'sign_in', 'sign_out', 'session_end']);
  });

  it('resumes after the window was away for 30 minutes, not before', async () => {
    const t = setup();
    t.session.begin();
    t.session.away();
    t.advance(IDLE - 1);
    t.session.back();
    t.session.away();
    t.advance(IDLE);
    t.session.back();
    await t.session.end();

    expect(kinds(t).filter((k) => k === 'session_resume')).toHaveLength(1);
  });

  it('ignores back without away', async () => {
    const t = setup();
    t.session.begin();
    t.advance(IDLE * 2);
    t.session.back();
    await t.session.end();

    expect(kinds(t)).not.toContain('session_resume');
  });
});

describe('installOf', () => {
  it('flags the creation of the id, once', () => {
    const stored = new Map<string, string>();
    const store = { get: () => stored.get('id'), set: async (id: string) => void stored.set('id', id) };

    expect(installOf(store, () => 'a0000000-0000-4000-8000-000000000000')).toEqual({ installId: 'a0000000-0000-4000-8000-000000000000', firstRun: true });
    expect(installOf(store, () => 'b0000000-0000-4000-8000-000000000000')).toEqual({ installId: 'a0000000-0000-4000-8000-000000000000', firstRun: false });
  });
});

describe('usageSession lifecycle', () => {
  it('tracks a kind with its step or tier while the session runs', async () => {
    const t = setup();
    t.session.track(UsageKind.OnboardingStep, { step: OnboardingStep.SignIn });
    t.session.begin();
    t.session.track(UsageKind.OnboardingStep, { step: OnboardingStep.SignIn });
    t.session.track(UsageKind.LibraryInsert, { tier: 'pro' });
    await t.session.end();

    expect(t.sent[0].slice(2, 4)).toMatchObject([{ event: 'onboarding_step', step: 'sign_in' }, { event: 'library_insert', tier: 'pro' }]);
    expect(t.sent[0]).toHaveLength(5);
  });
});

describe('usageSession delivery', () => {
  it('a batch the network dropped is sent again with the next flush', async () => {
    const sent: UsageEvent[][] = [];
    let offline = true;
    let tick: () => void = () => undefined;
    const session = usageSession({
      identity: () => identity,
      enabled: () => true,
      send: async (events) => {
        if (offline) {
          throw new Error('offline');
        }
        sent.push(events);
      },
      now: () => 0,
      every: (_ms, run) => ((tick = run), () => undefined),
      newId: () => '7d9e1c40-2b6a-4f43-8a2e-5c1b9d0e4f77'
    });
    session.begin();
    session.previewReady();
    tick();
    await Promise.resolve();
    offline = false;
    await session.end();

    expect(sent.flat().map((e) => e.event)).toEqual(['opened', 'session_start', 'preview_ready', 'session_end']);
  });
});

describe('internal installs', () => {
  it('FEEGA_INTERNAL=1 keeps a team machine out of the telemetry', () => {
    expect(nodeUsageEnabled({ FEEGA_INTERNAL: '1' }, { [SettingKey.Telemetry]: true } as never)).toBe(false);
    expect(nodeUsageEnabled({}, { [SettingKey.Telemetry]: true } as never)).toBe(true);
  });
});

describe('usageSession device and project metadata', () => {
  const dims = { node_major: 22, cpu_bucket: '5-8', ram_bucket: '<=16', host_version: '1.92.0' };
  const meta = {
    dims: { package_manager: 'pnpm', monorepo: false, typescript: true, size_bucket: '<200', component_bucket: '<50' },
    repo: { host: 'github', visibility: 'private', name: 'feega/app', hash: 'a'.repeat(64) }
  } as const;

  it('puts the device id on every event', async () => {
    const t = setup(() => true, { identity: () => ({ ...identity, deviceId: 'b'.repeat(32) }) });
    t.session.begin();
    t.session.edit();
    await t.session.end();

    expect(t.sent[0].every((e) => e.device_id === 'b'.repeat(32))).toBe(true);
  });

  it('adds the device dimensions to install and opened only', async () => {
    const t = setup(() => true, { device: () => dims, identity: () => ({ ...identity, firstRun: true }) });
    t.session.begin();
    t.session.edit();
    await t.session.end();

    const byEvent = (name: string) => t.sent[0].find((e) => e.event === name)!;
    expect(byEvent('install')).toMatchObject(dims);
    expect(byEvent('opened')).toMatchObject(dims);
    expect(byEvent('edit')).not.toHaveProperty('node_major');
  });

  it('adds the project metadata to project_detected only, waiting for it to load', async () => {
    let resolve: (value: typeof meta) => void = () => undefined;
    const project = () => new Promise<typeof meta>((done) => (resolve = done));
    const t = setup(() => true, { project, facts: () => ({ framework: 'next', signedIn: false }) });
    t.session.begin();
    t.session.track(UsageKind.ProjectDetected, { styling: 'tailwind' });
    t.session.edit();
    const ended = t.session.end();
    resolve(meta);
    await ended;

    const detected = t.sent[0].find((e) => e.event === 'project_detected')!;
    expect(detected).toMatchObject({ package_manager: 'pnpm', typescript: true, size_bucket: '<200', repo_visibility: 'private', repo_host: 'github', repo_hash: 'a'.repeat(64) });
    expect(detected).not.toHaveProperty('repo_name');
    expect(t.sent[0].find((e) => e.event === 'edit')).not.toHaveProperty('package_manager');
  });

  it('sends the private repo name once the user is signed in', async () => {
    const t = setup(() => true, { project: async () => meta, facts: () => ({ framework: 'next', signedIn: true }) });
    t.session.begin();
    t.session.track(UsageKind.ProjectDetected);
    await t.session.end();

    expect(t.sent[0].find((e) => e.event === 'project_detected')).toMatchObject({ repo_name: 'feega/app' });
  });

  it('never loads the project while telemetry is off', async () => {
    let loads = 0;
    const t = setup(() => false, { project: async () => (loads++, meta) });
    t.session.begin();
    t.session.track(UsageKind.ProjectDetected);
    await t.session.end();

    expect(loads).toBe(0);
    expect(t.sent).toEqual([]);
  });

  it('still sends project_detected when the project cannot be read', async () => {
    const t = setup(() => true, {
      project: async () => {
        throw new Error('no git');
      }
    });
    t.session.begin();
    t.session.track(UsageKind.ProjectDetected);
    await t.session.end();

    expect(t.sent[0].map((e) => e.event)).toContain('project_detected');
  });
});
