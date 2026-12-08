import { describe, expect, it } from 'vitest';
import { buildSources, type SourceRow } from './sources';

const RANGE = { from: '2026-12-01', to: '2026-12-07' };

let counter = 0;

const row = (over: Partial<SourceRow>): SourceRow => ({
  install_id: `install-${counter++}`,
  created_at: '2026-12-03T10:00:00Z',
  event: 'opened',
  editor: 'vscode',
  host: null,
  launched_by: null,
  agent: null,
  ci: null,
  session_id: null,
  ...over
});

const lifecycle = (install: string, over: Partial<SourceRow>, edited = false): SourceRow[] => [
  row({ install_id: install, event: 'install', ...over }),
  row({ install_id: install, event: 'opened', ...over }),
  ...(edited ? [row({ install_id: install, event: 'first_edit', ...over })] : [])
];

describe('buildSources hosts', () => {
  it('counts installs, active devices and activation per host', () => {
    const rows = [...lifecycle('a', { editor: 'other', host: 'kiro' }, true), ...lifecycle('b', { editor: 'other', host: 'kiro' }), ...lifecycle('c', { editor: 'cursor', host: 'cursor' }, true)];

    const { hosts } = buildSources(rows, RANGE);

    expect(hosts.find((line) => line.id === 'kiro')).toMatchObject({ label: 'Kiro', installs: 2, active: 2, activated: 1, share: 67, rate: 50 });
    expect(hosts.find((line) => line.id === 'cursor')).toMatchObject({ installs: 1, share: 33, rate: 100 });
  });

  it('orders the biggest first', () => {
    const rows = [...lifecycle('a', { host: 'trae' }), ...lifecycle('b', { host: 'kiro' }), ...lifecycle('c', { host: 'kiro' })];

    expect(buildSources(rows, RANGE).hosts.map((line) => line.id)).toEqual(['kiro', 'trae']);
  });

  it('reads a row from before the host column by its editor', () => {
    const rows = lifecycle('a', { editor: 'windsurf', host: null });

    expect(buildSources(rows, RANGE).hosts[0]).toMatchObject({ id: 'windsurf', installs: 1 });
  });

  it('leaves terminal installs out of the hosts', () => {
    const rows = lifecycle('a', { editor: 'npx', host: null, launched_by: 'warp' });

    expect(buildSources(rows, RANGE).hosts).toEqual([]);
  });

  it('counts an install once under the host it reported last', () => {
    const rows = [row({ install_id: 'a', event: 'install', host: 'vscode', created_at: '2026-12-02T10:00:00Z' }), row({ install_id: 'a', event: 'opened', host: 'kiro', created_at: '2026-12-04T10:00:00Z' })];

    const { hosts } = buildSources(rows, RANGE);

    expect(hosts.map((line) => [line.id, line.installs, line.active])).toEqual([['kiro', 1, 1]]);
  });

  it('ignores events outside the range', () => {
    const rows = lifecycle('a', { host: 'kiro', created_at: '2026-11-20T10:00:00Z' });

    expect(buildSources(rows, RANGE).hosts).toEqual([]);
  });

  it('gives no rate when a host has no installs yet, only active devices', () => {
    const rows = [row({ install_id: 'a', event: 'opened', host: 'kiro' })];

    expect(buildSources(rows, RANGE).hosts[0]).toMatchObject({ installs: 0, active: 1, share: 0, rate: null });
  });
});

describe('buildSources launchers', () => {
  it('groups terminal and desktop installs by launching environment', () => {
    const rows = [...lifecycle('a', { editor: 'npx', launched_by: 'orca' }, true), ...lifecycle('b', { editor: 'npx', launched_by: 'orca' }), ...lifecycle('c', { editor: 'desktop', launched_by: 'terminal' }), ...lifecycle('d', { editor: 'vscode', launched_by: 'vscode' })];

    const { launchers } = buildSources(rows, RANGE);

    expect(launchers.map((line) => [line.id, line.installs, line.rate])).toEqual([['orca', 2, 50], ['terminal', 1, 0]]);
  });
});

describe('buildSources clients', () => {
  it('counts mcp sessions per client with their share', () => {
    const rows = [row({ event: 'mcp_session', editor: 'other', agent: 'claude_ai' }), row({ event: 'mcp_session', editor: 'other', agent: 'claude_ai' }), row({ event: 'mcp_session', editor: 'npx', agent: 'codex' }), row({ event: 'mcp_session', editor: 'other', agent: 'other' })];

    const { clients } = buildSources(rows, RANGE);

    expect(clients.map((line) => [line.id, line.sessions, line.share])).toEqual([['claude_ai', 2, 50], ['codex', 1, 25], ['other', 1, 25]]);
  });

  it('counts a session without a client as other', () => {
    expect(buildSources([row({ event: 'mcp_session', agent: null })], RANGE).clients[0]).toMatchObject({ id: 'other', sessions: 1 });
  });
});

describe('buildSources totals', () => {
  it('is empty without rows', () => {
    expect(buildSources([], RANGE)).toEqual({ hosts: [], launchers: [], clients: [], installs: 0, sessions: 0, launches: 0 });
  });
});

describe('buildSources agent launches', () => {
  const agent = (install: string, session: string, event = 'mcp_opened') => row({ install_id: install, event, editor: 'npx', session_id: session });

  it('counts launches per session across agent events', () => {
    const rows = [agent('a', 's1'), agent('a', 's1', 'mcp_session'), agent('a', 's2'), agent('b', 's3', 'mcp_tool_call')];

    expect(buildSources(rows, RANGE).launches).toBe(3);
  });

  it('keeps agent-only installs out of the active editors', () => {
    const rows = [...lifecycle('editor', { editor: 'cursor', host: 'cursor' }), ...lifecycle('agent', { editor: 'cursor', host: 'cursor' }), row({ install_id: 'agent', event: 'mcp_session', editor: 'cursor', host: 'cursor', session_id: 's9' })];

    expect(buildSources(rows, RANGE).hosts.find((line) => line.id === 'cursor')).toMatchObject({ installs: 2, active: 1 });
  });
});
