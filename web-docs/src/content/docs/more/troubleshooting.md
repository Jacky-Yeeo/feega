---
title: Troubleshooting
description: Fixes for the common problems.
sidebar:
  order: 3
---

## The dev server is not found or does not start

Set [`feegaInspect.devCommand`](/more/settings/) to the command you use, such as `npm run dev`. With several apps in one folder, the editor asks which one to open; you can also pass the app folder: `npx feega ./apps/web`.

## The dev server stopped while the editor was open

A notice at the bottom of the left bar says why: the exit code or signal, and the last lines the server printed. When Feega started the server, it restarts it on the same port and reloads the preview. After three stops in a minute it gives up and the notice shows **Restart**. When the server was already running before Feega attached, Feega does not start one: the notice says nothing answers, with **Let Feega start it**.

## Attached to a dev server Feega didn't start

When your own dev server is already running, Feega attaches to it. Selecting works, but a server without Feega's plugin gives positions Feega cannot trust, so the layers have no component names and edits are refused. The editor shows a notice once: `Attached to a dev server Feega didn't start: selecting works, editing needs Feega's plugin or Let Feega start it.` Click **Add the Feega plugin** (Vite: add `feega-source-map` to `vite.config`, then restart your server) or **Let Feega start the server**. Once the page carries Feega's tags, edits work in attached mode too.

## This element is set in a component or an untracked server

Feega refuses an edit when the element is not where the page says: the file moved on, the text is written in a parent that passes it down, or the page comes from a server Feega does not track. Edit it where it is used, or let Feega start the dev server.

## No app found, an API, or an invalid package.json

Feega edits web UIs. It looks in the current folder and up to three levels below it, skipping `node_modules`, `.git` and build folders. What it prints depends on what it found:

| Feega prints | What it means | What to do |
|---|---|---|
| `package.json is not valid JSON (line 3: …). Fix it, then run npx feega again.` | The `package.json` cannot be read. Feega exits and does not start the editor. | Fix the line it names. |
| `This looks like an API (express). Feega edits web UIs. Run it in your frontend folder.` | The project depends on Express, Fastify, Koa, Hono or Nest and on no frontend framework, or its server answers JSON instead of a page. Feega stops the server it started. | Run `npx feega` in the folder of the frontend, or `npx feega ./web`. |
| `Found a Python project. …` | The folder has `requirements.txt`, `pyproject.toml` or `manage.py`. | Run it in your frontend folder. |
| `Looked here and 3 levels down, found no web app. Run: npx feega <app-folder>` | A repository, a docs folder or an empty folder. | Pass the app folder. |

Every message links to [Supported frameworks](/frameworks/supported-frameworks/).

- One project found: Feega uses it and prints `Using ./apps/web`.
- Several found: `npx feega` in a terminal shows a numbered list, and asks again after a number that is not in it. Without a terminal it prints the command for each, such as `npx feega ./apps/web`, and asks nothing. The editor shows a picker.
- None found, in a terminal: Feega shows the message above, then **Open another folder** or **Make a new app here**. A folder that does not exist, or has no app, is explained and asked for again.
- A folder you pass that does not exist: `npx feega ./nope` prints `…/nope does not exist` and exits.

When the dev server cannot start, the editor says why in place of the wait: the reason, what to try next and **Show logs**. Stopping Feega stops every server it started.

In a monorepo started from its root, Feega works in the app that owns the dev server, so edits land in that app's files.

## No dev script in package.json

When the project uses a known framework, Feega runs its own dev command without a script: `vite`, `vite dev` (SvelteKit), `next dev`, `astro dev`, `nuxt dev`, `react-router dev`, `gatsby develop`, `ng serve` or `react-scripts start`.

Otherwise, in a terminal, Feega lists the scripts of `package.json` and asks which one starts your app, or asks for the command when there are none. Without a terminal it prints `No dev script in package.json (scripts: build, test). Add "dev": "<command>", or start it yourself and run: npx feega --url <address>`, and the editor shows the same. Your answer is saved as [`feegaInspect.devCommand`](/more/settings/), so it asks once.

## Dependencies are not installed

When `node_modules` is missing, Feega installs the dependencies before it starts the dev server, with the package manager of your lockfile (npm, pnpm, yarn or bun). It prints `Installing dependencies with pnpm (first run only)…`, the install output, and the time it took. If the install fails, it shows the last lines of the error and the exact command to run yourself.

To turn it off, set `FEEGA_NO_INSTALL=1` in the environment, or switch off [`feegaInspect.autoInstall`](/more/settings/). Feega then stops and prints the install command.

## The dev server stops on a missing module

Feega reads the module name from the dev server output and says which one is missing, for example `The module "rollup" is missing`. It reinstalls the dependencies once and starts the dev server again. If it stops again, run the install yourself and check that module. With `FEEGA_NO_INSTALL=1` it does not reinstall.

## The dev server is slow to start

Feega waits longer for frameworks that compile slowly: five minutes for Angular, four for Gatsby, three for Next.js and Nuxt, two for the rest. While it waits it prints `Still starting…` with the elapsed time.

## The app answers with HTTP 500

Feega prints the last error lines from the dev server in the terminal and in the Logs, for example a plugin that throws because an environment variable is missing. Fix it and the page reloads.

## The port is taken

`npx feega --port 5180` sets the editor port. The dev server keeps the port your own script sets, such as `nuxt dev --port 3100`. Otherwise Feega picks a free one. When a port is in use, Feega names it: stop the process using it or pick another port in your dev script, then run Feega again.

## The page reloads on every edit

Feega keeps its layout and history outside your project, so they do not trigger reloads. If an older version left a `.feega/` folder in your app, add it to your ignore file, so Tailwind and the dev server stop scanning it.

## Layers is empty

It fills in after the first update from the app. Interact with the page or make an edit.

## An edit is refused

Feega refuses what it cannot write safely: text from data, class names built by an expression. The message points at the source line.

## Clicking selects nothing on Next.js

Update the extension, or run `npx feega@latest`.

## Startup timings

Set `FEEGA_DEBUG=1` to print how long each start step took.

## Still stuck

Open an issue: [github.com/andreabuttarelli/feega/issues](https://github.com/andreabuttarelli/feega/issues).
