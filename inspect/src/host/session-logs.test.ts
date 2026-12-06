import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { LogLevel, LogsMode, ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { memoryAccountStore } from './account';
import { LogStream } from './dev-log';
import { memoryOnboardingStore } from './onboarding';
import { memorySupportStore } from './support';
import type { StartHooks } from './dev-server';
import type { Platform } from './platform';

const dev = vi.hoisted(() => ({ hooks: null as StartHooks | null }));

vi.mock('./dev-server', async (original) => ({
  ...(await original<typeof import('./dev-server')>()),
  startDev: async (_root: string, _launcher: string, hooks: StartHooks) => ((dev.hooks = hooks), { refused: 'stopped for the test' })
}));

const { inspectSession } = await import('./session');

async function setup() {
  const views: ViewMessage[] = [];
  const logged: string[] = [];
  let handle: (m: HostMessage) => unknown = () => undefined;
  const platform = {
    version: '1',
    launcher: '',
    send: (m: ViewMessage) => views.push(m),
    receive: (h: typeof handle) => void (handle = h),
    settings: () => ({}),
    stored: () => undefined,
    store: async () => undefined,
    log: (line: string) => void logged.push(line),
    notify: () => undefined,
    warn: async () => false,
    account: memoryAccountStore(),
    onboarding: memoryOnboardingStore(),
    support: memorySupportStore()
  } as unknown as Platform;
  const session = inspectSession(platform, mkdtempSync(join(tmpdir(), 'feega-logs-')));
  await session.start();
  const logsViews = () => views.filter((m): m is Extract<ViewMessage, { kind: ToView.Logs }> => m.kind === ToView.Logs);

  return { session, logged, logsViews, send: async (m: HostMessage) => void (await handle(m)) };
}

describe('project secrets in the session logs', () => {
  const SECRET = 'postgres://app:s3cr3t-pass@db.internal/shop';

  it('are hidden in the log file, the logs frame and the last error', async () => {
    process.env.FEEGA_APP_ENV_NAMES = 'DATABASE_URL';
    process.env.DATABASE_URL = SECRET;
    try {
      const t = await setup();

      dev.hooks!.log(`Error: cannot connect to ${SECRET}\n`, LogStream.Err);

      expect(JSON.stringify(t.logged)).not.toContain('s3cr3t');
      expect(JSON.stringify(t.logsViews())).not.toContain('s3cr3t');
      expect(t.logged[0]).toContain('[hidden]');
    } finally {
      delete process.env.FEEGA_APP_ENV_NAMES;
      delete process.env.DATABASE_URL;
    }
  });
});

describe('dev server output in the session', () => {
  it('sends each stderr chunk to the view as error lines', async () => {
    const t = await setup();

    dev.hooks!.log('TypeError: boom\n    at load (+page.server.ts:4:9)\n', LogStream.Err);

    expect(t.logsViews().at(-1)).toMatchObject({ mode: LogsMode.Append, lines: [{ level: LogLevel.Error, text: 'TypeError: boom' }, { level: LogLevel.Error }] });
    expect(t.logged).toContain('TypeError: boom\n    at load (+page.server.ts:4:9)\n');
  });

  it('treats a chunk without a stream as stdout', async () => {
    const t = await setup();

    dev.hooks!.log('compiled\n');

    expect(t.logsViews().at(-1)?.lines[0].level).toBe(LogLevel.Info);
  });

  it('empties the buffer when the view clears the logs', async () => {
    const t = await setup();
    dev.hooks!.log('old line\n');

    await t.send({ kind: ToHost.LogsClear });

    expect(t.logsViews().at(-1)).toEqual({ kind: ToView.Logs, mode: LogsMode.Replace, lines: [] });
  });

  it('replays what was printed before the view loaded, when the view is ready', async () => {
    const t = await setup();
    dev.hooks!.log('printed while starting\n');

    await t.send({ kind: ToHost.Ready });

    expect(t.logsViews().at(-1)).toMatchObject({ mode: LogsMode.Replace, lines: [{ text: 'printed while starting' }] });
  });
});
