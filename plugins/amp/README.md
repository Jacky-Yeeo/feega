Moved to [andreabuttarelli/feega](https://github.com/andreabuttarelli/feega/tree/main/plugins/amp). Development happens in andreabuttarelli/feega. This repo is a read-only mirror of `plugins/amp`.

# amp-feega

[Feega](https://www.feega.app) plugin for [Amp](https://ampcode.com). Start the visual editor for your running app from the command palette. Edits land in your source.

## What it adds

| | |
|---|---|
| Command `Feega: Start` | Runs `npx feega@latest` in the workspace, waits for the editor, shows a notification with its URL. |
| Command `Feega: Stop` | Stops the editor and the dev server it started. |
| Skill `feega:feega` | How to set up a project and write markup Feega can edit. |
| Feega MCP | `https://oh.feega.app/mcp`, bundled with the skill. Its tools appear once the skill loads. |

Feega also stops when Amp unloads the plugin.

## Install

Clone into your system plugins folder:

```sh
git clone https://github.com/andreabuttarelli/amp-feega ~/.config/amp/plugins/feega
```

Or for one project only:

```sh
git clone https://github.com/andreabuttarelli/amp-feega .amp/plugins/feega
```

Then run `thread: reload configuration` in the command palette, or restart Amp. Run `Feega: Start`.

Update with `git pull` in that folder.

## Requirements

Node 20 or later and a web project Feega supports. See [docs.feega.app](https://docs.feega.app).

## Develop

```sh
bun install
bun test
bunx tsc
```

`src/session.ts`, `src/spawn.ts` and `src/url.ts` match [`plugins/opencode`](https://github.com/andreabuttarelli/feega/tree/main/plugins/opencode).

## License

MIT
