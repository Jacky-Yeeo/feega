import { describe, expect, it } from 'vitest';
import { SOURCES, SOURCE_IDS, clientOf, hostOf, hostOfEnv, launcherOf } from './sources';

describe('hostOf', () => {
  it.each([
    [{ appName: 'Visual Studio Code', uriScheme: 'vscode', appHost: 'desktop' }, 'vscode'],
    [{ appName: 'Visual Studio Code - Insiders', uriScheme: 'vscode-insiders', appHost: 'desktop' }, 'vscode'],
    [{ appName: 'Cursor', uriScheme: 'cursor', appHost: 'desktop' }, 'cursor'],
    [{ appName: 'Windsurf', uriScheme: 'windsurf', appHost: 'desktop' }, 'windsurf'],
    [{ appName: 'Kiro', uriScheme: 'kiro', appHost: 'desktop' }, 'kiro'],
    [{ appName: 'Trae', uriScheme: 'trae', appHost: 'desktop' }, 'trae'],
    [{ appName: 'Void', uriScheme: 'void', appHost: 'desktop' }, 'void'],
    [{ appName: 'PearAI', uriScheme: 'pearai', appHost: 'desktop' }, 'pearai'],
    [{ appName: 'VSCodium', uriScheme: 'vscodium', appHost: 'desktop' }, 'vscodium'],
    [{ appName: 'Positron', uriScheme: 'positron', appHost: 'desktop' }, 'positron'],
    [{ appName: 'Antigravity', uriScheme: 'antigravity', appHost: 'desktop' }, 'antigravity'],
    [{ appName: 'Firebase Studio', uriScheme: 'vscode', appHost: 'idx.google.com' }, 'firebase_studio'],
    [{ appName: 'Some New Fork', uriScheme: 'newfork', appHost: 'desktop' }, 'other']
  ])('%j is %s', (identity, expected) => {
    expect(hostOf(identity)).toBe(expected);
  });

  it('falls back to the uri scheme when the app name is renamed', () => {
    expect(hostOf({ appName: 'My Editor', uriScheme: 'kiro', appHost: 'desktop' })).toBe('kiro');
  });

  it('is case insensitive', () => {
    expect(hostOf({ appName: 'CURSOR', uriScheme: '', appHost: '' })).toBe('cursor');
  });
});

describe('launcherOf', () => {
  it.each([
    [{ CLAUDECODE: '1' }, 'claude_code'],
    [{ CURSOR_TRACE_ID: 'x' }, 'cursor'],
    [{ CODEX_SANDBOX: 'seatbelt' }, 'codex'],
    [{ GEMINI_CLI: '1' }, 'gemini'],
    [{ CONDUCTOR_WORKSPACE_NAME: 'w' }, 'conductor'],
    [{ ORCA_WORKTREE: 'x' }, 'orca'],
    [{ TERM_PROGRAM: 'WarpTerminal' }, 'warp'],
    [{ ZED_TERM: 'true' }, 'zed'],
    [{ TERM_PROGRAM: 'vscode' }, 'vscode'],
    [{ TERM_PROGRAM: 'iTerm.app' }, 'terminal'],
    [{}, 'terminal']
  ])('%j is %s', (env, expected) => {
    expect(launcherOf(env)).toBe(expected);
  });

  it('puts an orchestrator ahead of the agent it runs', () => {
    expect(launcherOf({ CONDUCTOR_WORKSPACE_NAME: 'w', CLAUDECODE: '1' })).toBe('conductor');
  });

  it('puts an agent ahead of the terminal it runs in', () => {
    expect(launcherOf({ CLAUDECODE: '1', TERM_PROGRAM: 'WarpTerminal' })).toBe('claude_code');
  });

  it('reads the macOS bundle identifier', () => {
    expect(launcherOf({ __CFBundleIdentifier: 'dev.warp.Warp-Stable' })).toBe('warp');
  });

  it('lets an explicit FEEGA_SOURCE win over detection', () => {
    expect(launcherOf({ FEEGA_SOURCE: 'orca', CLAUDECODE: '1' })).toBe('orca');
  });

  it('normalises the explicit value', () => {
    expect(launcherOf({ FEEGA_SOURCE: ' Orca ' })).toBe('orca');
  });

  it('ignores an explicit value the table does not know', () => {
    expect(launcherOf({ FEEGA_SOURCE: '/Users/me/secret', CLAUDECODE: '1' })).toBe('claude_code');
  });

  it('ignores an empty explicit value', () => {
    expect(launcherOf({ FEEGA_SOURCE: '', GEMINI_CLI: '1' })).toBe('gemini');
  });
});

describe('clientOf', () => {
  it.each([
    ['claude-ai', 'claude_ai'],
    ['claude-code', 'claude_code'],
    ['cursor-vscode', 'cursor'],
    ['codex-mcp-client', 'codex'],
    ['Visual Studio Code', 'vscode'],
    ['orca', 'orca'],
    ['mcp-remote', 'other'],
    ['', 'other'],
    [undefined, 'other']
  ])('%s is %s', (name, expected) => {
    expect(clientOf(name)).toBe(expected);
  });
});

describe('the table', () => {
  it('has unique ids and the other fallback', () => {
    expect(new Set(SOURCE_IDS).size).toBe(SOURCES.length);
    expect(SOURCE_IDS).toContain('other');
  });
});

describe('hostOfEnv', () => {
  it('names the Cloud sandbox from FEEGA_HOST', () => {
    expect(hostOfEnv({ FEEGA_HOST: 'cloud-sandbox' })).toEqual({ host: 'cloud-sandbox' });
    expect(SOURCE_IDS).toContain('cloud-sandbox');
  });

  it('names nothing otherwise', () => {
    expect(hostOfEnv({})).toEqual({});
    expect(hostOfEnv({ FEEGA_HOST: 'vscode' })).toEqual({});
  });
});
