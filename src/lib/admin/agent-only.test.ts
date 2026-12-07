import { describe, expect, it } from 'vitest';
import { agentOnlyInstalls, editorRows } from './agent-only';

const row = (install_id: string, event: string) => ({ install_id, event });

describe('agentOnlyInstalls', () => {
  const rows = [row('agent', 'opened'), row('agent', 'mcp_session'), row('both', 'mcp_session'), row('both', 'edit'), row('editor', 'opened'), row('editor', 'preview_ready'), row('tool', 'mcp_tool_call'), row('launch', 'mcp_opened')];

  it('flags an install with agent events and no editor events', () => {
    expect([...agentOnlyInstalls(rows)].sort()).toEqual(['agent', 'launch', 'tool']);
  });

  it('keeps an install that edited, even when it also runs an agent', () => {
    expect(agentOnlyInstalls(rows).has('both')).toBe(false);
  });

  it('keeps an install with no agent events and no editor events', () => {
    expect(agentOnlyInstalls([row('idle', 'opened')]).size).toBe(0);
  });
});

describe('editorRows', () => {
  it('drops agent-only installs and agent events', () => {
    const rows = [row('agent', 'opened'), row('agent', 'mcp_session'), row('both', 'mcp_session'), row('both', 'edit'), row('both', 'opened')];

    expect(editorRows(rows).map((entry) => `${entry.install_id}:${entry.event}`)).toEqual(['both:edit', 'both:opened']);
  });
});
