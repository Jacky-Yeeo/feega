# Feega for Orca

Click any element of your running app and edit it. Feega writes the change to your code.

## Use

- Command palette: **Feega: Start** runs `npx feega@latest` with telemetry off in a terminal of the focused workspace. **Feega: Stop** closes that terminal.
- Sidebar panel **Feega**: start, stop, the editor link and links to the docs.
- Open the editor link from the panel. Orca plugins cannot open a browser tab from a command.

To let your agents drive Feega, add `https://oh.feega.app/mcp` in Orca under Settings, MCP servers.

## Permissions

| Capability | Why |
|---|---|
| `workspace:read` | Find the focused workspace |
| `terminal:send` | Open and close the Feega terminal |
| `terminal:read` | Read the terminal output to find the editor link |
| `storage:own` | Remember the terminal between sessions |

The plugin starts `npx feega` with `FEEGA_TELEMETRY=0` and `DO_NOT_TRACK=1`. It collects nothing.

## Develop

```sh
npm test
```

Docs: https://docs.feega.app/integrations/orca/

MIT
