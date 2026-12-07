import { publishLocal } from './local-bridge/publish';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, statSync } from 'node:fs';
import { mkdtemp, rename, writeFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ToView } from '../messages';
import { SETTINGS_FILE_ENV, settingsWith, type SettingValue } from '../settings';
import { pluginsRoot } from '@feega/plugin-store/registry';
import { fileAccountStore, type AccountStore } from './account';
import { machineAgents } from './agents';
import { terminalOnboardingStore, type OnboardingStore } from './onboarding';
import { fileSupportStore, type SupportStore } from './support';
import { nodeGit } from './node-git';
import { catalogFile } from './library';
import { openTarget } from './open-source';
import { Stored, type Platform, type Transport } from './platform';
import type { PluginsHost } from './plugins-session';
import { HintSurface, nodeSkillHint } from './skill-hint';
import { changelogFile, fileNoticeStore, npmLatest, subscribeAt, type NoticeHost } from './whats-new';
import { CLOUD_BASE } from './cloud-api';
import { deviceDimsOf, nodeMachine } from './device-dims';
import { nodeDeviceId } from './device-id';
import { Device, terminalEditor, fileFirstEdit, fileInstallStore, installOf, nodeUsageEnabled, type FirstEditFlag, type InstallStore } from './usage';
import { hostOfEnv } from '../sources';

const FEEGA_DIR = '.feega';
const ADAPTERS_DIR = 'adapters';
const CHAT_IMAGES_DIR = 'chat-images';
const SETTINGS_FILE = 'settings.json';
const STATE_FILE = 'state.json';
const CACHE_DIR = 'feega';
const STATE_KEY_LENGTH = 16;
const OPENERS: Partial<Record<NodeJS.Platform, string[]>> = { darwin: ['open'], win32: ['cmd', '/c', 'start', ''] };
const LINUX_OPENER = ['xdg-open'];
const SESSION_ONLY = new Set<string>([Stored.History]);
const VSCODE_CLIS = ['code', '/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code'];
const NO_DIFF_EDITOR = 'VS Code was not found: opened the file instead of the diff';

type Step = [command: string, args: string[]];

export type Launch = (command: string, args: string[]) => Promise<boolean>;

export type NodeHost = { root: string; launcher: string; version: string; transport: Transport; print: (line: string) => void; launch?: Launch; env?: NodeJS.ProcessEnv; account?: AccountStore; onboarding?: OnboardingStore; support?: SupportStore; install?: InstallStore; firstEdit?: FirstEditFlag; cloud?: Platform['cloud']; share?: Platform['share']; projects?: Platform['projects']; teams?: Platform['teams']; plugins?: PluginsHost };

export const launchDetached: Launch = (command, args) =>
  new Promise((resolve) => {
    const child = spawn(command, args, { stdio: 'ignore', detached: true });
    child.once('error', () => resolve(false));
    child.once('spawn', () => (child.unref(), resolve(true)));
  });

const readJson = (path: string): Record<string, unknown> => {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return {};
  }
};

const modifiedAt = (path: string): number => {
  try {
    return statSync(path).mtimeMs;
  } catch {
    return 0;
  }
};

const cacheRoot = (env: NodeJS.ProcessEnv) => join(env.XDG_CACHE_HOME || join(homedir(), '.cache'), CACHE_DIR);

const stateDirFor = (root: string, env: NodeJS.ProcessEnv) => {
  const key = createHash('sha256').update(root).digest('hex').slice(0, STATE_KEY_LENGTH);
  return join(cacheRoot(env), key);
};

const DESKTOP_ENV = 'ELECTRON_RUN_AS_NODE';
const NPX_UPDATE_HOW = 'Run npx feega@latest';

const nodeNotices = (launcher: string, env: NodeJS.ProcessEnv): NoticeHost => {
  const base = { store: fileNoticeStore(), entries: changelogFile(join(dirname(launcher), 'changelog.json')), subscribe: subscribeAt(CLOUD_BASE) };
  if (env[DESKTOP_ENV]) {
    return base;
  }

  return { ...base, fetchLatest: npmLatest(), updateHow: NPX_UPDATE_HOW };
};

export function nodePlatform({ root, launcher, version, transport, print, launch = launchDetached, env = process.env, account = fileAccountStore(), onboarding = terminalOnboardingStore(env), support = fileSupportStore(), install = fileInstallStore(), firstEdit = fileFirstEdit(), cloud, share, projects, teams, plugins = { root: pluginsRoot(), dev: () => [] } }: NodeHost): Platform {
  const dir = join(root, FEEGA_DIR);
  const settingsPath = env[SETTINGS_FILE_ENV] || join(dir, SETTINGS_FILE);
  const stateDir = stateDirFor(root, env);
  const statePath = join(stateDir, STATE_FILE);
  let settings = readJson(settingsPath) as Record<string, SettingValue>;
  let settingsSeen = modifiedAt(settingsPath);
  const currentSettings = () => {
    const modified = modifiedAt(settingsPath);
    if (modified !== settingsSeen) {
      settings = readJson(settingsPath) as Record<string, SettingValue>;
      settingsSeen = modified;
    }
    return settings;
  };
  const state = readJson(statePath);
  const session = new Map<string, unknown>();

  let saving: Promise<unknown> = Promise.resolve();

  const save = (path: string, value: object) => {
    const text = `${JSON.stringify(value, null, 2)}\n`;
    const write = async () => {
      mkdirSync(dirname(path), { recursive: true });
      const staged = `${path}.${process.pid}.${randomUUID()}.tmp`;
      await writeFile(staged, text);
      await rename(staged, path);
    };
    saving = saving.then(write, write);
    return saving;
  };

  const opener = (target: string): Step => {
    const [command, ...args] = OPENERS[process.platform] ?? LINUX_OPENER;
    return [command, [...args, target]];
  };

  const firstLaunched = async (steps: Step[]) => {
    for (const [command, args] of steps) {
      if (await launch(command, args)) {
        return true;
      }
    }
    return false;
  };

  const userEditor = (path: string): Step[] => {
    const editor = env.VISUAL || env.EDITOR;
    return editor ? [[editor, [path]]] : [];
  };

  async function edit(path: string, line = 0, col = 0) {
    const spot = `${path}:${line + 1}:${col + 1}`;
    const url = `vscode://file${pathToFileURL(path).pathname}:${line + 1}:${col + 1}`;
    const steps: Step[] = [...VSCODE_CLIS.map((cli): Step => [cli, ['-g', spot]]), ...userEditor(path), opener(url), opener(path)];
    print(spot);
    await firstLaunched(steps);
  }

  async function showDiff(path: string, before: string) {
    const left = join(await mkdtemp(join(tmpdir(), 'feega-before-')), basename(path));
    await writeFile(left, before);
    if (await firstLaunched(VSCODE_CLIS.map((cli): Step => [cli, ['--diff', left, path]]))) {
      return;
    }
    print(`before: ${left}\nnow:    ${path}`);
    await transport.send({ kind: ToView.Status, text: NO_DIFF_EDITOR });
    await edit(path);
  }

  const openExternal = (url: string) => {
    const [command, args] = opener(url);
    return launch(command, args);
  };

  return {
    version,
    launcher,
    ...transport,
    settings: () => settingsWith((row) => currentSettings()[row.key]),
    setSetting: async (key, value) => {
      currentSettings()[key] = value;
      await save(settingsPath, settings);
      settingsSeen = modifiedAt(settingsPath);
    },
    stored: <T>(key: Stored) => (SESSION_ONLY.has(key) ? session.get(key) : state[key]) as T | undefined,
    store: async (key, value) => {
      if (SESSION_ONLY.has(key)) {
        session.set(key, value);
        return;
      }
      state[key] = value;
      await save(statePath, state);
    },
    log: (line) => print(line.trimEnd()),
    showLogs: () => print('feega: the dev server logs are in this terminal'),
    openSource: (from, at) => {
      const target = openTarget(from, at, undefined);
      return edit(target.path, target.line, target.col);
    },
    showDiff,
    confirm: async () => true,
    chooseApp: async (apps, workspace) => (print(`feega: ${workspace} holds several apps, run npx feega on one of:\n${apps.map((app) => `  ${join(workspace, app)}`).join('\n')}`), null),
    chooseScript: async (scripts, app) => (print(`feega: ${app} has no dev script. Scripts:\n${scripts.map((script) => `  ${script}`).join('\n')}\nSet feegaInspect.devCommand in .feega/settings.json to the one that starts the app.`), null),
    openExternal,
    openSettings: async () => {
      await save(settingsPath, currentSettings());
      return edit(settingsPath);
    },
    sourceControl: () => print(`feega: review the changes with \`git -C ${root} diff\``),
    git: (at) => nodeGit(at, env),
    notify: (text) => print(`feega: ${text}`),
    warn: async (text) => (print(`feega: ${text}`), false),
    alerts: { show: async (alert) => (await transport.send({ kind: ToView.Alert, alert }), false), clear: (chat) => void transport.send({ kind: ToView.AlertClear, chat }) },
    library: catalogFile(join(dirname(launcher), 'library.json')),
    account,
    cloud,
    share,
    projects,
    teams,
    plugins,
    onboarding,
    notices: nodeNotices(launcher, env),
    support,
    skillHint: nodeSkillHint(HintSurface.Terminal),
    localBridge: publishLocal,
    adapterDir: join(cacheRoot(env), ADAPTERS_DIR),
    chatImagesDir: join(stateDir, CHAT_IMAGES_DIR),
    agents: () => machineAgents(),
    usage: {
      identity: () => ({ ...installOf(install), version, editor: terminalEditor(env), ...hostOfEnv(env), os: process.platform, arch: process.arch, device: Device.Cli, deviceId: nodeDeviceId() }),
      device: () => deviceDimsOf(nodeMachine(), null),
      enabled: () => nodeUsageEnabled(env, settingsWith((row) => currentSettings()[row.key]), version),
      firstEdit
    }
  };
}
