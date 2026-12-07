export enum Failure {
  MissingDeps = 'missing-deps',
  PortInUse = 'port-in-use',
  MissingModule = 'missing-module',
  Syntax = 'syntax',
  NeedsEnv = 'needs-env',
  BuildFailed = 'build-failed',
  ChildExited = 'child-exited'
}

export enum FailureAction {
  Install = 'install',
  Restart = 'restart',
  ShowLogs = 'show-logs'
}

type FailureRow = { pattern: RegExp; message: (line: string, text: string) => string; action: FailureAction; fatal: boolean };

const MODULE_NAME = /Cannot find (?:module|package) [\\'"]+([^\\'"]+)[\\'"]+/;
const PORT_IN_LINE = /:(\d{2,5})\b/;
const ENV_NAME = /\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b/g;
const MAX_ENV_NAMES = 6;
const PORT_NEXT_STEP = 'Stop the process using it, or pick another port in your dev script, then run Feega again';

export function moduleOf(text: string): string | null {
  const name = text.match(MODULE_NAME)?.[1] ?? null;

  return name && !name.startsWith('.') && !name.startsWith('/') ? name : null;
}

const portMessage = (line: string, text: string) => `${PORT_IN_LINE.test(text) ? `Port ${text.match(PORT_IN_LINE)![1]} is` : 'The port is'} already in use. ${PORT_NEXT_STEP}`;

const moduleMessage = (_line: string, text: string) => {
  const name = moduleOf(text);

  return name ? `The module "${name}" is missing` : 'A dependency is missing';
};

const envMessage = (_line: string, text: string) => {
  const names = [...new Set(text.match(ENV_NAME) ?? [])].slice(0, MAX_ENV_NAMES);

  return `The app needs environment variables${names.length ? ` (${names.join(', ')})` : ''}. Set them in .env, then start again`;
};

export const FAILURES: Record<Failure, FailureRow> = {
  [Failure.MissingDeps]: { pattern: /command not found|is not recognized as an internal or external command|ENOENT.*spawn/, message: () => "Dependencies aren't installed", action: FailureAction.Install, fatal: false },
  [Failure.PortInUse]: { pattern: /EADDRINUSE|address already in use|Port \d+ is (already )?in use/i, message: portMessage, action: FailureAction.Restart, fatal: false },
  [Failure.MissingModule]: { pattern: /ERR_MODULE_NOT_FOUND|Cannot find (module|package)/, message: moduleMessage, action: FailureAction.Install, fatal: false },
  [Failure.Syntax]: { pattern: /SyntaxError/, message: () => 'The app has a syntax error', action: FailureAction.ShowLogs, fatal: false },
  [Failure.NeedsEnv]: { pattern: /Invalid environment variables|MissingSecret|Please define a [`'"]?secret|AUTH_SECRET|URL and Key are required|Missing required environment variable|environment variables? (?:is |are )?(?:required|missing|not set)/i, message: envMessage, action: FailureAction.ShowLogs, fatal: true },
  [Failure.BuildFailed]: { pattern: /Application bundle generation failed|Module build failed|Build failed with \d+ error|Failed to compile\b/i, message: () => 'The app failed to build', action: FailureAction.ShowLogs, fatal: true },
  [Failure.ChildExited]: { pattern: /Command failed with exit code [1-9]|ELIFECYCLE|\bexited \([1-9]\d*\)|exited with code [1-9]/, message: () => 'A process of the dev server exited with an error', action: FailureAction.ShowLogs, fatal: true }
};

export const INSTALL_FAILURES: readonly Failure[] = [Failure.MissingDeps, Failure.PortInUse, Failure.MissingModule, Failure.Syntax];

export const isFatal = ({ failure }: Failed): boolean => FAILURES[failure].fatal;

const ANSI = /\u001b\[[0-9;]*m/g;
const LOCAL_URL = /Local\b[:\s]+\s*(https?:\/\/[^\s]+)/;

export const plain = (text: string) => text.replace(ANSI, '');

export function localUrlOf(text: string): string | null {
  return plain(text).match(LOCAL_URL)?.[1] ?? null;
}

export type Failed = { failure: Failure; line: string; message: string; action: FailureAction };

export function failureOf(text: string, among: readonly Failure[] = Object.values(Failure)): Failed | null {
  const clean = plain(text);
  for (const line of clean.split('\n')) {
    const found = (Object.entries(FAILURES) as [Failure, FailureRow][]).find(([failure, row]) => among.includes(failure) && row.pattern.test(line));
    if (found) {
      return { failure: found[0], line: line.trim(), message: found[1].message(line, clean), action: found[1].action };
    }
  }
  return null;
}
