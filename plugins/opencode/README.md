# opencode-feega

[Feega](https://www.feega.app) plugin for [OpenCode](https://opencode.ai). Ask the agent to open the visual editor for your running app. Edits land in your source.

## Tools

| Tool | What it does |
|---|---|
| `feega_start` | Runs `npx feega@latest` in the project directory, waits for the editor, returns its URL. The agent tells you to open it. |
| `feega_stop` | Stops the editor and the dev server it started. |

Feega also stops when OpenCode exits.

## Install

Add the plugin to `opencode.jsonc`.

OpenCode 2:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["opencode-feega"]
}
```

OpenCode 1:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugin": ["opencode-feega"]
}
```

Then ask: "Open Feega for this app."

## Feega MCP

Optional. Gives the agent Feega's tools next to the editor.

Remote server, OpenCode 2:

```sh
opencode mcp add feega --url https://oh.feega.app/mcp
```

Or in `opencode.jsonc`:

```jsonc
{
  "mcp": {
    "servers": {
      "feega": { "type": "remote", "url": "https://oh.feega.app/mcp" }
    }
  }
}
```

OpenCode 1 puts server names directly under `mcp`:

```jsonc
{
  "mcp": {
    "feega": { "type": "remote", "url": "https://oh.feega.app/mcp", "enabled": true }
  }
}
```

Local server instead of remote (OpenCode 2):

```jsonc
{
  "mcp": {
    "servers": {
      "feega": { "type": "local", "command": ["npx", "-y", "feega", "mcp"] }
    }
  }
}
```

## Requirements

Node 20 or later and a web project Feega supports. See [docs.feega.app](https://docs.feega.app).

## Develop

Source lives in [`plugins/opencode`](https://github.com/andreabuttarelli/feega/tree/main/plugins/opencode) of the main repo.

```sh
cd plugins/opencode
bun install
bun test
bun run build
```

## License

MIT
