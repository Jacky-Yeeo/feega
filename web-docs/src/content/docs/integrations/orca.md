---
title: Orca
description: Start Feega from Orca with the Feega plugin, connect the Feega MCP server in Orca and install the Feega skill for the agents it runs.
sidebar:
  order: 8
---

[Orca](https://orca.dev) is an open-source environment for running coding agents in parallel
worktrees. Feega works in it three ways: a plugin that starts the editor, the MCP server, and the
skill.

## Start Feega with the plugin

The plugin is [`plugins/orca`](https://github.com/andreabuttarelli/feega/tree/main/plugins/orca). It
needs Orca 1.4.291 or later.

```bash
orca plugin install andreabuttarelli.feega-orca
```

Orca lists what the plugin may do before you
turn it on: read the focused workspace, open and read a terminal, and keep its own storage.

It adds:

- **Feega: Start** in the command palette. It runs `npx feega@latest` in a new terminal of the
  focused workspace.
- **Feega: Stop**. It closes that terminal.
- A **Feega** panel in the sidebar with Start and Stop, the status and the editor link.

Orca plugins cannot open a browser tab from a command. When the editor is ready, open the
**Feega** panel and choose **Open the editor**.

The plugin starts `npx feega` with telemetry off (`FEEGA_TELEMETRY=0`, `DO_NOT_TRACK=1`), see [Telemetry](/integrations/telemetry/).

## Connect the MCP server

In Orca, open Settings, then MCP servers, then **Add a server**, then **Custom server**. Paste:

```
https://oh.feega.app/mcp
```

Orca signs in to the server in your browser once and every agent it runs can use it. New agent
sessions pick it up. To use the local server instead, which reads your selection without signing
in, paste `npx -y feega mcp`. See [Connect your agent via MCP](/more/connect-your-agent-via-mcp/).

## Install the skill

```bash
npx skills add andreabuttarelli/feega
```

The skill teaches your agent to set a project up for Feega and to write code Feega can edit. See
[Use Feega with AI agents](/more/ai-agents/).
