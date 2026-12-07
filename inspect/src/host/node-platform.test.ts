import { mkdtempSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Onboarding } from '../messages';
import { SETTINGS_FILE_ENV, SettingKey } from '../settings';
import { Editor, SURFACE_ENV } from './usage';
import { nodePlatform } from './node-platform';
import type { Transport } from './platform';

const transport = { send: async () => undefined, receive: () => undefined } as unknown as Transport;

const platformWith = (env: NodeJS.ProcessEnv) => {
  const root = mkdtempSync(join(tmpdir(), 'feega-np-'));
  return { root, platform: nodePlatform({ root, launcher: join(root, 'launcher', 'x.js'), version: '0', transport, print: () => undefined, env }) };
};

describe('nodePlatform settings file', () => {
  it('writes to the file named by FEEGA_SETTINGS_FILE instead of the project', async () => {
    const shared = join(mkdtempSync(join(tmpdir(), 'feega-shared-')), 'editor-settings.json');
    const { platform } = platformWith({ [SETTINGS_FILE_ENV]: shared });

    await platform.setSetting(SettingKey.Notifications, false);

    expect(JSON.parse(readFileSync(shared, 'utf8'))).toEqual({ [SettingKey.Notifications]: false });
  });

  it('picks up a change another process wrote to the shared file', () => {
    const shared = join(mkdtempSync(join(tmpdir(), 'feega-shared-')), 'editor-settings.json');
    writeFileSync(shared, '{}');
    const { platform } = platformWith({ [SETTINGS_FILE_ENV]: shared });

    expect(platform.settings()[SettingKey.Notifications]).toBe(true);

    writeFileSync(shared, JSON.stringify({ [SettingKey.Notifications]: false }));
    const later = new Date(Date.now() + 5000);
    utimesSync(shared, later, later);

    expect(platform.settings()[SettingKey.Notifications]).toBe(false);
  });

  it('keeps the project file when the variable is absent', async () => {
    const { root, platform } = platformWith({});

    await platform.setSetting(SettingKey.Notifications, false);

    expect(JSON.parse(readFileSync(join(root, '.feega', 'settings.json'), 'utf8'))).toEqual({ [SettingKey.Notifications]: false });
  });
});

describe('nodePlatform saves', () => {
  it('two editors writing the same shared file at once both succeed', async () => {
    const shared = join(mkdtempSync(join(tmpdir(), 'feega-shared-')), 'editor-settings.json');
    const one = platformWith({ [SETTINGS_FILE_ENV]: shared }).platform;
    const two = platformWith({ [SETTINGS_FILE_ENV]: shared }).platform;

    const writes = Array.from({ length: 20 }, (_, i) => (i % 2 ? one : two).setSetting(SettingKey.Notifications, i % 3 === 0));

    await expect(Promise.all(writes)).resolves.toBeDefined();
  });
});

describe('nodePlatform opening the editor without the code command', () => {
  const calls: string[][] = [];
  const sent: unknown[] = [];
  const launch = async (command: string, args: string[]) => (calls.push([command, ...args]), !command.endsWith('code'));
  const root = mkdtempSync(join(tmpdir(), 'feega-np-'));
  const platform = nodePlatform({ root, launcher: join(root, 'x.js'), version: '0', transport: { send: async (m: unknown) => void sent.push(m), receive: () => undefined } as unknown as Transport, print: () => undefined, launch, env: {} });

  it('opens VS Code at the line through its URL', async () => {
    calls.length = 0;
    await platform.openSource(root, { file: 'src/App.tsx', line: 4, col: 2 });

    expect(calls.flat()).toContain(`vscode://file${join(root, 'src/App.tsx')}:4:2`);
  });

  it('opens the file and says why when the diff cannot open', async () => {
    calls.length = 0;
    sent.length = 0;
    const file = join(root, 'a.css');
    await platform.showDiff(file, 'before');

    expect(calls.flat().some((arg) => arg.startsWith('vscode://file'))).toBe(true);
    expect(sent).toHaveLength(1);
  });
});

describe('nodePlatform teams', () => {
  it('hands the team api to the session, so the Feega menu can list teams', () => {
    const root = mkdtempSync(join(tmpdir(), 'feega-np-'));
    const teams = { teamUrl: 'https://oh.test/app/team', teams: async () => [], chooseTeam: async () => undefined };

    const platform = nodePlatform({ root, launcher: join(root, 'launcher', 'x.js'), version: '0', transport, print: () => undefined, teams });

    expect(platform.teams).toBe(teams);
  });
});

describe('nodePlatform onboarding', () => {
  afterEach(() => vi.unstubAllEnvs());

  it("l'editor dentro la desktop app non mostra il proprio onboarding", async () => {
    vi.stubEnv('HOME', mkdtempSync(join(tmpdir(), 'feega-home-')));
    const { platform } = platformWith({ [SURFACE_ENV]: Editor.Desktop });

    expect(await platform.onboarding.read()).toBe(Onboarding.Seen);
  });

  it('npx mostra ancora il proprio onboarding a chi non lo ha visto', async () => {
    vi.stubEnv('HOME', mkdtempSync(join(tmpdir(), 'feega-home-')));
    const { platform } = platformWith({ [SURFACE_ENV]: Editor.Npx });

    expect(await platform.onboarding.read()).toBe(Onboarding.Pending);
  });
});
