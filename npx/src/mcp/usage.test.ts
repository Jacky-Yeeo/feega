import { describe, expect, it } from 'vitest';
import type { UsageEvent } from '../../../inspect/src/host/usage';
import { mcpUsage } from './usage';

const INSTALL = '3f1c9a52-5b0e-4c1d-9a54-0d2f6f1e7a10';

function setup(env: NodeJS.ProcessEnv = {}) {
  const sent: UsageEvent[][] = [];
  const usage = mcpUsage({ cwd: '/nonexistent-project', env, version: '0.6.4', install: { get: () => INSTALL, set: () => undefined }, send: async (events) => void sent.push(events) });

  return { usage, sent };
}

describe('mcpUsage', () => {
  it('sends the tool name only', async () => {
    const t = setup();
    t.usage.called('feega_edit');
    await t.usage.end();

    const call = t.sent.flat().find((e) => e.event === 'mcp_tool_call');
    expect(call).toMatchObject({ tool: 'feega_edit', editor: 'npx', install_id: INSTALL });
    expect(JSON.stringify(t.sent)).not.toContain('nonexistent-project');
  });

  it('reports the desktop app when the desktop engine runs it', async () => {
    const t = setup({ FEEGA_SURFACE: 'desktop' });
    t.usage.called('feega_edit');
    await t.usage.end();

    expect(t.sent.flat()[0]).toMatchObject({ editor: 'desktop' });
  });

  it('records the client and the launching environment of a session', async () => {
    const t = setup({ CLAUDECODE: '1', FEEGA_SOURCE: 'orca' });
    t.usage.connected('claude-code');
    await t.usage.end();

    const session = t.sent.flat().find((e) => e.event === 'mcp_session');
    expect(session).toMatchObject({ agent: 'claude_code', launched_by: 'orca', editor: 'npx' });
    expect(JSON.stringify(session)).not.toContain('claude-code');
  });

  it('files an unknown client as other', async () => {
    const t = setup();
    t.usage.connected('my-private-client-1.0');
    await t.usage.end();

    expect(t.sent.flat().find((e) => e.event === 'mcp_session')).toMatchObject({ agent: 'other' });
  });

  it('opens an agent session, never an editor one', async () => {
    const t = setup();
    await t.usage.end();

    const kinds = t.sent.flat().map((e) => e.event);
    expect(kinds).toContain('mcp_opened');
    expect(kinds).not.toContain('opened');
    expect(kinds).not.toContain('session_start');
    expect(kinds).not.toContain('session_end');
  });

  it('sends nothing when the user opted out', async () => {
    const t = setup({ DO_NOT_TRACK: '1' });
    t.usage.called('feega_edit');
    await t.usage.end();

    expect(t.sent).toEqual([]);
  });
});
