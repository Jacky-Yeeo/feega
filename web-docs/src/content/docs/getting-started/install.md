---
title: Install
description: Install Feega in VS Code, Cursor, Windsurf or VSCodium, or run it with npx feega.
sidebar:
  order: 2
---

## Requirements

- VS Code 1.90 or newer (or Cursor, Windsurf, VSCodium on the same engine).
- A project whose dev server runs with `npm run dev` or similar.
- `npx feega` needs Node 20 or newer.
- macOS, Windows or Linux.

## In your editor

| Editor | Where |
|---|---|
| VS Code | [Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=andreabuttarelli.feega), id `andreabuttarelli.feega` |
| Cursor | [Open VSX](https://open-vsx.org/extension/AndreaButtarelli/feega) |
| Windsurf | [Open VSX](https://open-vsx.org/extension/AndreaButtarelli/feega) |
| VSCodium | [Open VSX](https://open-vsx.org/extension/AndreaButtarelli/feega) |

Or open the Extensions view, search for **Feega** and install. A walkthrough with screenshots is on [Feega in VS Code](https://www.feega.app/integrations/vscode).

## In the browser, with npx

```bash
cd my-app
npx feega
```

Feega finds the app, installs its dependencies on the first run (set `FEEGA_NO_INSTALL=1` to skip), starts its dev server and opens the editor in your browser. The last line is `Open Feega → <url>`.

In a terminal, when Feega finds a project, it asks what to open. Use the arrow keys and Enter; Enter on the first line opens the project:

```
Found my-app (Next.js) in ./apps/web
❯ Open my-app
  Open the Feega dashboard
```

With several projects found, each one is listed, then the dashboard. The dashboard is the same home that opens where there is no project. Feega waits as long as you take. It does not ask without a terminal (CI, pipes, agents), or when you give a `dir`, `--open` or `--yes`.

Run it in a terminal where there is no web project (your home folder, Desktop, an empty folder) and it opens the Feega home in the browser: your recent projects, web apps found in common code folders, a path field, and New project. Pick one and the same `npx feega` switches to editing it. The scan stays on your machine. Feega prints why it found no app (a Python project, nothing) and the address. Without a terminal it prints that reason instead. An invalid `package.json` or an API project stops with its message. A folder of plain pages (an `index.html` and no `package.json`, or a project with no dev script and a page in `public`, `src` or `docs`) is served as a static site, so you can open and edit it without a dev server.

Options:

```
npx feega [dir] [--open | --dashboard] [--port N] [--no-open]
```

| Option | Meaning |
|---|---|
| `dir` | The app folder. Default: the current one, or the one app found up to three levels below it. Giving it skips the question. With several apps inside, the editor lists them (name, folder, framework) and starts the one you click; the choice is remembered for the repository, and **Choose app…** in the server menu switches it. |
| `--open`, `--yes`, `-y` | Open the project without asking. |
| `--dashboard` | Open the Feega dashboard without asking. |
| `--port N` | Port of the editor. Default: a free one. |
| `--no-open` | Print the editor URL instead of opening the browser. Without a terminal the browser never opens. |
| `--help`, `--version` | Help and version. |

Ctrl+C stops the editor and the dev server.

### Always the latest version

`npx feega` checks npm when it starts, waiting at most 1.5 seconds. If a newer version exists, it prints `feega: updated to <version>` and runs that one instead of the copy npx cached. Your arguments and the exit code pass through unchanged.

Feega starts the version you have, silently, when:

- the check fails or times out (offline, npm down). If the newer version cannot be started, Feega says so and runs the one you have.
- `CI` is set.
- you ran it from a local checkout rather than from npm.
- you asked for help or the version (`--help`, `--version`).

To stay on one version, pin it and opt out:

```bash
FEEGA_NO_UPDATE=1 npx feega@0.5.9
```

`FEEGA_NO_UPDATE=1` skips the check on its own. Feega cannot see the version npx was asked for, so pinning with `npx feega@<version>` alone does not stop the update. Add the variable.

### No app in the folder

In a terminal, if the folder has no app, Feega asks:

```
No app found in this folder.
  1. Open another folder
  2. Make a new app here
```

- **1** asks for a folder path and starts Feega there.
- **2** asks for a framework and a template, the same choices as [New project](/getting-started/new-project/) in the desktop app. Feega writes the app into the current folder, installs its dependencies and opens the editor.

Without a terminal (CI, a pipe), Feega prints the same text and exits.

### The `feega` command

The first time you run `npx feega` in a terminal, Feega asks once: "Do you want us to install the `feega` command on this computer? It runs `npm i -g feega`. [y/N]". Enter means no. This prompt belongs to `npx feega` and shows in the terminal only: the extension and the desktop app never ask it. Your answer is remembered in `~/.feega/command.json`, and Feega never asks without a terminal or in CI.

To install it later:

```bash
npm i -g feega
```

Until the command is installed, Feega's help and messages write commands as `npx feega <command>`.
