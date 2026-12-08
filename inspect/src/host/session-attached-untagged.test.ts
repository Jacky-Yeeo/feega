import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LiveProp } from '@feega/live-edit/live-fields';
import { UNTRACKED_ELEMENT } from '@feega/live-edit/refusal';
import { MATCHED_BY_TEXT } from './guess-refusal';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { memoryAccountStore } from './account';
import { memoryOnboardingStore } from './onboarding';
import { memorySupportStore } from './support';
import type { Platform } from './platform';

const dev = vi.hoisted(() => ({ upstream: '', attached: true, framework: 'vite' }));

vi.mock('./dev-server', async (original) => ({
  ...(await original<typeof import('./dev-server')>()),
  startDev: async () => ({
    url: dev.upstream,
    upstream: dev.upstream,
    plan: { framework: dev.framework, appDir: '' },
    launch: 'script',
    attached: dev.attached,
    pid: null,
    command: 'vite',
    stop: () => undefined,
    exited: () => undefined
  })
}));

const { inspectSession } = await import('./session');

const open: Server[] = [];
const PAGE = 'export const App = () => <h1>Hello</h1>;\n';

async function setup(attached: boolean, framework = 'vite') {
  dev.attached = attached;
  dev.framework = framework;
  const server = createServer();
  open.push(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  dev.upstream = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
  const root = mkdtempSync(join(tmpdir(), 'feega-attached-'));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'src/App.tsx'), PAGE);
  const sent: ViewMessage[] = [];
  let handle: (m: HostMessage) => unknown = () => undefined;
  const platform = {
    version: '1',
    launcher: '',
    send: (m: ViewMessage) => sent.push(m),
    receive: (h: typeof handle) => void (handle = h),
    settings: () => ({}),
    stored: () => undefined,
    store: async () => undefined,
    log: () => undefined,
    notify: () => undefined,
    warn: async () => false,
    account: memoryAccountStore(),
    onboarding: memoryOnboardingStore(),
    support: memorySupportStore()
  } as unknown as Platform;
  const session = inspectSession(platform, root);
  await session.start();

  return { root, session, sent, send: async (m: HostMessage) => void (await handle(m)) };
}

const TEXT_EDIT: HostMessage = { kind: ToHost.Edit, ask: { at: 'src/App.tsx:1:26', prop: LiveProp.Text, value: 'Bye', was: 'Hello' } };

const edited = (sent: ViewMessage[]) => sent.filter((m) => m.kind === ToView.Edited);

afterEach(() => open.splice(0).forEach((s) => s.close()));

describe('an attached dev server whose page Feega could not tag', () => {
  it('refuses the edit with the way out, and writes nothing', async () => {
    const t = await setup(true);

    await t.send({ kind: ToHost.Tags, guessed: true });
    await t.send(TEXT_EDIT);

    expect(edited(t.sent)).toEqual([{ kind: ToView.Edited, ok: false, reason: UNTRACKED_ELEMENT }]);
    expect(readFileSync(join(t.root, 'src/App.tsx'), 'utf8')).toBe(PAGE);
    t.session.stop();
  });

  it('edits again once the page is tagged', async () => {
    const t = await setup(true);

    await t.send({ kind: ToHost.Tags, guessed: true });
    await t.send({ kind: ToHost.Tags, guessed: false });
    await t.send(TEXT_EDIT);

    expect(edited(t.sent)).toMatchObject([{ ok: true }]);
    expect(readFileSync(join(t.root, 'src/App.tsx'), 'utf8')).toBe(PAGE.replace('Hello', 'Bye'));
    t.session.stop();
  });

  it('does not refuse a server Feega started itself', async () => {
    const t = await setup(false);

    await t.send({ kind: ToHost.Tags, guessed: true });
    await t.send(TEXT_EDIT);

    expect(edited(t.sent)).toMatchObject([{ ok: true }]);
    t.session.stop();
  });
});

describe('a server Feega started whose framework has no plugin and whose elements were matched to files by text', () => {
  it('refuses the edit and sends the user to the agent, writing nothing', async () => {
    const t = await setup(false, 'generic');

    await t.send({ kind: ToHost.Tags, guessed: true });
    await t.send(TEXT_EDIT);

    expect(edited(t.sent)).toEqual([{ kind: ToView.Edited, ok: false, reason: MATCHED_BY_TEXT }]);
    expect(readFileSync(join(t.root, 'src/App.tsx'), 'utf8')).toBe(PAGE);
    t.session.stop();
  });
});
