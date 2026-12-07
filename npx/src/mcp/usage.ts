import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { clientOf, hostOfEnv, launcherOf } from '../../../inspect/src/sources';
import { settingsWith, type SettingValue } from '../../../inspect/src/settings';
import { Device, Lifecycle, terminalEditor, fileInstallStore, installOf, nodeUsageEnabled, usageSession, UsageKind, type InstallStore, type Send } from '../../../inspect/src/host/usage';

const SETTINGS_PATH = join('.feega', 'settings.json');
const TOOL_NAME = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,63}$/;
const UNKNOWN_TOOL = 'unknown';

export type McpUsageHost = { cwd: string; env: NodeJS.ProcessEnv; version: string; install?: InstallStore; send?: Send };

const settingsAt = (cwd: string): Record<string, SettingValue> => {
  try {
    return JSON.parse(readFileSync(join(cwd, SETTINGS_PATH), 'utf8'));
  } catch {
    return {};
  }
};

export function mcpUsage({ cwd, env, version, install = fileInstallStore(), send }: McpUsageHost) {
  const session = usageSession({
    lifecycle: Lifecycle.Agent,
    identity: () => ({ ...installOf(install), version, editor: terminalEditor(env), ...hostOfEnv(env), os: process.platform, arch: process.arch, device: Device.Cli }),
    enabled: () => nodeUsageEnabled(env, settingsWith((row) => settingsAt(cwd)[row.key]), version),
    send
  });
  session.begin();

  return {
    connected: (client: string | undefined) => session.track(UsageKind.McpSession, { agent: clientOf(client), launched_by: launcherOf(env) }),
    called: (tool: string) => session.track(UsageKind.McpToolCall, { tool: TOOL_NAME.test(tool) ? tool : UNKNOWN_TOOL }),
    end: () => session.end()
  };
}
