---
title: Data views
description: Ask your agent to write views of your data, then open them from the Data menu.
sidebar:
  order: 17
---

A data view is a small file that reads your data and shows it in Feega as a table, a number or a chart. Think of orders, signups or a list of pages with a missing title.

Your agent writes the view. You open it from the Data menu in the top bar.

## Where a view lives

Views are in `.feega/views/` in your project. One file is one view, named after it, for example `.feega/views/signups.ts`. They are part of your repository, so you can review and commit them.

## What a view looks like

```ts
export default {
  title: 'Signups last 14 days',
  kind: 'chart',
  query: async ({ root, env }) => [
    { day: '2026-12-01', signups: 12 },
    { day: '2026-12-02', signups: 18 }
  ]
};
```

- `title` is the name in the menu.
- `kind` is `table`, `number` or `chart`.
- `query` returns rows. A row is a flat object with text, numbers or null.
- `root` is the project folder. `env` has your `.env` values.

A table shows every column. A number shows the first value of the first row. A chart plots the first column on the x axis and the second on the y axis.

## What a view can show

Anything your code can read. A database through your ORM or a driver. A file in the repo. A response from your own API. Feega shows the first 500 rows.

## Ask your agent

Open the Data menu and choose Copy prompt for your agent. Paste it into Claude Code, Cursor or Codex. The agent looks at your project, proposes two or three views and waits for your pick. Then it writes the files.

You can also ask in your own words, for example: "Add a Feega view of orders per day".

When the file exists, it appears in the Data menu. Pick it to run it. Use Refresh to run it again.

## Safety

- A view runs on your machine. Nothing is sent to Feega.
- Each run is a separate process. It stops after 15 seconds.
- Views are meant to be read only. The prompt tells the agent to use SELECT queries and reads. Feega does not check this, so read the file before you run a new view.
- Secrets stay in `.env`. A view reads them from `env`. Never write a key into the file.
- Views are code in your repo. Review them in a pull request like any other code.

## The prompt

Copy this text, or use the button in the Data menu.

```text
Feega is an editor for this project. Its Data mode shows read-only views of the project's data: a table, a number or a chart. A view is one TypeScript file at .feega/views/<name>.ts that default-exports { title, kind, query }.
- title: a short string.
- kind: 'table', 'number' or 'chart'.
- query: async (ctx: { root: string; env: Record<string, string | undefined> }) => rows. Feega runs it on this machine and loads the project's .env into env.
- Rows are an array of flat objects with string, number or null values. A 'table' shows every column. A 'number' shows the first value of the first row. A 'chart' plots the first column on the x axis and the second on the y axis. Feega keeps the first 500 rows and stops a query after 15 seconds.

First, inspect this project: database and ORM, API routes, auth, content files. Then propose 2 or 3 useful views. Give one line of why for each. Stop and wait for my pick.

After I pick, write the view files. Follow the format above. Views are read-only: run SELECT queries and reads only, never insert, update, delete or call an endpoint that changes data. Never write a secret into a file: read it from ctx.env. When you are done, tell me to open the Data menu in the Feega top bar and pick the view.
```
