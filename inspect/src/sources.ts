export const OTHER_SOURCE = 'other';
export const TERMINAL_SOURCE = 'terminal';
export const SOURCE_ENV = 'FEEGA_SOURCE';
export const HOST_ENV = 'FEEGA_HOST';
export const CLOUD_SANDBOX_HOST = 'cloud-sandbox';

export type Source = {
  id: string;
  label: string;
  apps?: string[];
  schemes?: string[];
  appHosts?: string[];
  env?: string[];
  clients?: string[];
};

export const SOURCES: readonly Source[] = [
  { id: 'orca', label: 'Orca', env: ['ORCA_*'], clients: ['orca'] },
  { id: 'conductor', label: 'Conductor', env: ['CONDUCTOR_*'], clients: ['conductor'] },
  { id: 't3_code', label: 'T3 Code', clients: ['t3'] },
  { id: 'vibe_kanban', label: 'Vibe Kanban' },
  { id: 'crystal', label: 'Crystal' },
  { id: 'claude_squad', label: 'Claude Squad' },
  { id: 'claude_code', label: 'Claude Code', env: ['CLAUDECODE'], clients: ['claude-code'] },
  { id: 'claude_ai', label: 'Claude.ai', clients: ['claude-ai', 'claude.ai'] },
  { id: 'cursor', label: 'Cursor', apps: ['cursor'], schemes: ['cursor'], env: ['CURSOR_TRACE_ID', 'CURSOR_AGENT'], clients: ['cursor'] },
  { id: 'codex', label: 'Codex', env: ['CODEX_*'], clients: ['codex'] },
  { id: 'gemini', label: 'Gemini CLI', env: ['GEMINI_CLI'], clients: ['gemini'] },
  { id: 'windsurf', label: 'Windsurf', apps: ['windsurf'], schemes: ['windsurf'], clients: ['windsurf'] },
  { id: 'kiro', label: 'Kiro', apps: ['kiro'], schemes: ['kiro'] },
  { id: 'trae', label: 'Trae', apps: ['trae'], schemes: ['trae'] },
  { id: 'void', label: 'Void', apps: ['void'], schemes: ['void'] },
  { id: 'pearai', label: 'PearAI', apps: ['pearai', 'pear ai'], schemes: ['pearai'] },
  { id: 'positron', label: 'Positron', apps: ['positron'], schemes: ['positron'] },
  { id: 'antigravity', label: 'Antigravity', apps: ['antigravity'], schemes: ['antigravity'] },
  { id: 'firebase_studio', label: 'Firebase Studio', apps: ['firebase studio', 'project idx'], appHosts: ['idx.google.com'] },
  { id: 'vscodium', label: 'VSCodium', apps: ['codium'], schemes: ['vscodium'] },
  { id: 'vscode', label: 'VS Code', apps: ['visual studio code'], schemes: ['vscode', 'vscode-insiders'], env: ['TERM_PROGRAM=vscode'], clients: ['visual studio code', 'vscode'] },
  { id: 'warp', label: 'Warp', env: ['TERM_PROGRAM=WarpTerminal', '__CFBundleIdentifier=dev.warp.*'] },
  { id: 'zed', label: 'Zed', env: ['ZED_TERM', 'TERM_PROGRAM=zed', '__CFBundleIdentifier=dev.zed.*'], clients: ['zed'] },
  { id: 'jetbrains', label: 'JetBrains', env: ['TERMINAL_EMULATOR=JetBrains-JediTerm'], clients: ['jetbrains', 'intellij'] },
  { id: TERMINAL_SOURCE, label: 'Terminal' },
  { id: CLOUD_SANDBOX_HOST, label: 'Feega Cloud' },
  { id: OTHER_SOURCE, label: 'Other' }
];

export const SOURCE_IDS = SOURCES.map((source) => source.id) as [string, ...string[]];

export const labelOf = (id: string): string => SOURCES.find((source) => source.id === id)?.label ?? id;

export type HostIdentity = { appName: string; uriScheme: string; appHost: string };

const first = (matches: (source: Source) => boolean): string | undefined => SOURCES.find(matches)?.id;

const hasAny = (needles: string[] | undefined, haystack: string, test: (needle: string, value: string) => boolean) => (needles ?? []).some((needle) => haystack !== '' && test(needle, haystack));

const contains = (needle: string, value: string) => value.includes(needle);

const equals = (needle: string, value: string) => value === needle;

export function hostOf({ appName, uriScheme, appHost }: HostIdentity): string {
  const name = appName.toLowerCase();
  const scheme = uriScheme.toLowerCase();
  const where = appHost.toLowerCase();

  return (
    first((source) => hasAny(source.apps, name, contains)) ??
    first((source) => hasAny(source.appHosts, where, contains)) ??
    first((source) => hasAny(source.schemes, scheme, equals)) ??
    OTHER_SOURCE
  );
}

const envMatches = (rule: string, env: NodeJS.ProcessEnv): boolean => {
  const [name, expected] = rule.split('=');

  if (expected === undefined) {
    return name.endsWith('*') ? Object.keys(env).some((key) => key.startsWith(name.slice(0, -1))) : Boolean(env[name]);
  }

  const value = env[name] ?? '';

  return expected.endsWith('*') ? value.startsWith(expected.slice(0, -1)) && value !== '' : value === expected;
};

const known = (id: string) => SOURCES.some((source) => source.id === id);

const explicitOf = (env: NodeJS.ProcessEnv): string | undefined => {
  const id = (env[SOURCE_ENV] ?? '').trim().toLowerCase();

  return known(id) ? id : undefined;
};

export const launcherOf = (env: NodeJS.ProcessEnv): string => explicitOf(env) ?? first((source) => (source.env ?? []).some((rule) => envMatches(rule, env))) ?? TERMINAL_SOURCE;

export const clientOf = (name: string | undefined): string => {
  const client = (name ?? '').toLowerCase();

  return first((source) => hasAny(source.clients, client, contains)) ?? OTHER_SOURCE;
};

export const hostOfEnv = (env: NodeJS.ProcessEnv): { host?: string } => (env[HOST_ENV] === CLOUD_SANDBOX_HOST ? { host: CLOUD_SANDBOX_HOST } : {});
