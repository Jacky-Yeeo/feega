type Eventful = { install_id: string; event: string };

export const AGENT_EVENTS: readonly string[] = ['mcp_session', 'mcp_tool_call', 'mcp_opened'];

export const EDITOR_EVENTS: readonly string[] = ['project_detected', 'preview_ready', 'element_selected', 'edit'];

const installsWith = (rows: Eventful[], events: readonly string[]) => new Set(rows.filter((row) => events.includes(row.event)).map((row) => row.install_id));

export function agentOnlyInstalls(rows: Eventful[]) {
  const edited = installsWith(rows, EDITOR_EVENTS);

  return new Set([...installsWith(rows, AGENT_EVENTS)].filter((id) => !edited.has(id)));
}

export function editorRows<Row extends Eventful>(rows: Row[]) {
  const agentOnly = agentOnlyInstalls(rows);

  return rows.filter((row) => !agentOnly.has(row.install_id) && !AGENT_EVENTS.includes(row.event));
}
