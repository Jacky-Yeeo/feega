import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ServerAction, ServerState, ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { SettingKey } from '../settings';
import { memoryAccountStore } from './account';
import { memoryOnboardingStore } from './onboarding';
import { Stored, type Platform } from './platform';
import { memorySupportStore } from './support';
import { inspectSession } from './session';

const manifest = (name: string, deps: Record<string, string>) => JSON.stringify({ name, scripts: { dev: 'x' }, dependencies: deps });

const TWO_APPS = {
  'package.json': '{"private":true}',
  'apps/web/package.json': manifest('web', { next: '15' }),
  'apps/docs/package.json': manifest('docs', { astro: '5' })
};

function repo(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'feega-picker-'));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }

  return root;
}

function launcher(): string {
  const dir = mkdtempSync(join(tmpdir(), 'feega-launcher-'));
  writeFileSync(join(dir, 'bridge.js'), 'export {};');

  return dir;
}

function open(files = TWO_APPS, stored: Record<string, unknown> = {}) {
  const sent: ViewMessage[] = [];
  const memory = new Map<string, unknown>(Object.entries(stored));
  let handle: (m: HostMessage) => unknown = () => undefined;
  const platform = {
    version: '1',
    launcher: launcher(),
    send: (m: ViewMessage) => void sent.push(m),
    receive: (h: typeof handle) => void (handle = h),
    settings: () => ({ [SettingKey.AutoInstall]: false }),
    stored: (key: string) => memory.get(key),
    store: async (key: string, value: unknown) => void memory.set(key, value),
    log: () => undefined,
    notify: () => undefined,
    warn: async () => false,
    chooseApp: async () => null,
    chooseScript: async () => null,
    account: memoryAccountStore(),
    onboarding: memoryOnboardingStore(),
    support: memorySupportStore()
  } as unknown as Platform;
  const workspace = repo(files);
  const session = inspectSession(platform, workspace);
  const send = async (m: HostMessage) => {
    await handle(m);
    await new Promise((r) => setTimeout(r, 30));
  };
  const offered = () => sent.filter((m): m is Extract<ViewMessage, { kind: ToView.Apps }> => m.kind === ToView.Apps);

  return { session, sent, memory, send, offered, workspace };
}

const sessions: ReturnType<typeof open>[] = [];
const opened = (...args: Parameters<typeof open>) => (sessions.push(open(...args)), sessions.at(-1)!);

afterEach(async () => {
  await Promise.all(sessions.splice(0).map((t) => t.session.stop()));
});

describe('a repository with several apps opened where nobody can answer a prompt', () => {
  it('offers the apps in the editor instead of waiting', async () => {
    const t = opened();
    await t.session.start();

    expect(t.offered().at(-1)).toMatchObject({ current: null, apps: [expect.objectContaining({ name: 'docs', path: 'apps/docs', framework: 'Astro' }), expect.objectContaining({ name: 'web', path: 'apps/web', framework: 'Next.js' })] });
    expect(t.sent).toContainEqual(expect.objectContaining({ kind: ToView.Server, state: ServerState.Stopped }));
  });

  it('offers them again to an editor that connects after the host gave up', async () => {
    const t = opened();
    await t.session.start();
    t.sent.length = 0;
    await t.send({ kind: ToHost.Ready });

    expect(t.offered()).toHaveLength(1);
    expect(t.offered()[0].apps).toHaveLength(2);
  });

  it('does not offer them again once one is picked', async () => {
    const t = opened();
    await t.session.start();
    await t.send({ kind: ToHost.PickApp, app: 'apps/web' });
    t.sent.length = 0;
    await t.send({ kind: ToHost.Ready });

    expect(t.offered()).toEqual([]);
  });

  it('starts the app picked in the editor and closes the picker', async () => {
    const t = opened();
    await t.session.start();
    t.sent.length = 0;
    await t.send({ kind: ToHost.PickApp, app: 'apps/web' });

    expect(t.session.root().endsWith(join('apps', 'web'))).toBe(true);
    expect(t.sent.findIndex((m) => m.kind === ToView.Apps)).toBeLessThan(t.sent.findIndex((m) => m.kind === ToView.Server && m.state === ServerState.Starting));
    expect(t.offered().at(-1)).toMatchObject({ apps: [] });
  });

  it('remembers the pick for the next time the repository is opened', async () => {
    const t = opened();
    await t.session.start();
    await t.send({ kind: ToHost.PickApp, app: 'apps/docs' });

    expect(t.memory.get(Stored.App)).toBe('apps/docs');
  });

  it('refuses a pick that is not one of the offered apps', async () => {
    const t = opened();
    await t.session.start();
    await t.send({ kind: ToHost.PickApp, app: '../outside' });
    await t.send({ kind: ToHost.PickApp, app: 'packages/ui' });

    expect(t.session.root()).toBe(t.workspace);
    expect(t.memory.has(Stored.App)).toBe(false);
  });
});

describe('a repository opened again after its app was picked', () => {
  it('starts the remembered app without asking', async () => {
    const t = opened(TWO_APPS, { [Stored.App]: 'apps/docs' });
    await t.session.start();

    expect(t.offered()).toEqual([]);
    expect(t.session.root().endsWith(join('apps', 'docs'))).toBe(true);
  });

  it('asks again when the remembered app is gone', async () => {
    const t = opened(TWO_APPS, { [Stored.App]: 'apps/gone' });
    await t.session.start();

    expect(t.offered().at(-1)?.apps).toHaveLength(2);
  });
});

describe('switching the app of a repository later', () => {
  it('opens the picker with the current app marked', async () => {
    const t = opened(TWO_APPS, { [Stored.App]: 'apps/docs' });
    await t.session.start();
    await t.send({ kind: ToHost.Server, action: ServerAction.ChooseApp });

    expect(t.offered().at(-1)).toMatchObject({ current: 'apps/docs' });
    expect(t.offered().at(-1)?.apps).toHaveLength(2);
  });
});
