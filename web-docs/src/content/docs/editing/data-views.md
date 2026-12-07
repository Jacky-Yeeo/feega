---
title: Data views
description: Ask your agent to write views of your data, then open them from the Data menu next to your running app.
sidebar:
  order: 17
---

A data view shows your data inside Feega, below the live page: signups from your database, the visits your own API reports, the entries of a changelog folder. It is a table, cards, a list, a number or a chart.

Your agent writes the view. You open it from the Data menu in the top bar.

## Where a view lives

Views are JSON files in `.feega/views/` in your project. One file is one view, named after it, for example `.feega/views/signups.json`. They are part of your repository, so you can review and commit them. A view holds no code and no secrets.

## What a view looks like

```json
{
  "title": "Waitlist signups",
  "source": { "kind": "postgres", "urlEnv": "DATABASE_URL", "query": "select name, email, created_at from waitlist order by created_at desc" },
  "show": { "shape": "table", "columns": ["name", "email", "created_at"] }
}
```

A view has a `title`, a `source` that says where the rows come from and a `show` that says how to draw them. `description` and `mode` are optional.

## Sources

| Source | Reads | Settings |
|---|---|---|
| `postgres` | A Postgres database, including Supabase | `urlEnv`, `query` |
| `http` | JSON from a URL | `url`, `headers`, `path` |
| `files` | Files in your repository | `path`, `format`, `at` |

Feega runs every source on your machine. The page never sees a connection string or a key.

**postgres.** `urlEnv` is the name of a variable in your `.env`, such as `DATABASE_URL`. It is never the connection string itself. The query runs in a read-only transaction, and only one `SELECT` is accepted. For Supabase, use the connection string from the project settings.

**http.** A `url` that starts with `/` is a route of your running dev server, for example `/api/stats`. Any other `url` must start with `http://` or `https://`. Put secrets in `headers` as placeholders: `"apikey": "${SUPABASE_ANON_KEY}"`. Feega fills them from your `.env`. A key written in plain text is refused. `path` picks the list inside the answer, for example `data.items`. This also reads Supabase through its REST URL.

**files.** `path` is a file or a folder inside the repository. `format` is `json`, `csv`, `markdown` or `ts`. A markdown file gives one row with its front matter and a `body` column. A `ts` file must hold plain data, such as a changelog entry or a list. Feega reads the data and never runs the file. `at` names the export to read.

Values are read from `.env`, `.env.development`, `.env.local` and `.env.development.local` in the app folder. Feega never reads the variables of your shell.

## How a view is drawn

| `shape` | Settings |
|---|---|
| `table` | `columns`, `sort` such as `"created_at desc"`. Click a header to sort, type to search |
| `cards` | `title`, `subtitle`, `body`, `badge` |
| `list` | `title`, `subtitle` |
| `number` | `value`, `label` |
| `chart` | `x`, `y`, `chart` as `line` or `bar` |

The names are column names of the rows. Feega shows the first 1000 rows.

## Click a row, see it on the page

Add `"highlight": { "selector": "[data-testimonial=\"{value}\"]", "column": "id" }`. When you click a row, Feega flashes the element on the live page whose selector matches, with `{value}` replaced by that row's `id`. If the element is not visible, nothing flashes.

## Edit a row

A view is read-only. To edit, the agent sets `"mode": "write"` and adds which column may change:

```json
{
  "mode": "write",
  "write": { "table": "testimonials", "key": "id", "columns": ["published"] }
}
```

This works for `postgres` only. A true or false column becomes a switch. Feega asks you to confirm each change before it writes. Nothing else can be edited.

## Errors

Feega says what went wrong: a variable missing from `.env`, a refused connection, a query that is not a `SELECT`, a URL that did not answer with JSON, a file that does not exist. Fix it and the view refreshes by itself when its file or `.env` changes. Use Refresh to run it again.

## Ask your agent

Open the Data menu and choose Copy prompt for your agent. Paste it into Claude Code, Cursor or Codex. The agent looks at your project, proposes two or three views and waits for your pick. Then it writes the files.

You can also ask in your own words, for example: "Add a Feega view of orders per day".

## Safety

- A view runs on your machine. Nothing is sent to Feega.
- The connection string, keys and passwords stay in `.env`. They are not sent to the editor page, and they are removed from error messages.
- A postgres view runs in a read-only transaction. A hidden write inside a query is refused by the database.
- Only a view with `"mode": "write"` can change data, only the columns it lists, and only after you confirm.
- A file view cannot leave the repository.
- Views are not shown to people you share the editor with.

## The prompt

Copy this text, or use the button in the Data menu.

```text
Feega is an editor for this project. Its Data mode shows views of the project's data next to the running app. A view is one JSON file at .feega/views/<name>.json. Feega runs it on this machine. Never write code or a secret into it.
{ "title": "Waitlist signups", "description": "optional", "source": { ... }, "show": { ... }, "mode": "read" }
- source.kind "postgres": { "urlEnv": "DATABASE_URL", "query": "select ..." }. urlEnv is the NAME of the variable in .env that holds the connection string. Feega runs the query in a READ ONLY transaction and rejects anything but one SELECT.
- source.kind "http": { "url": "/api/stats" or "https://...", "headers": {}, "path": "data.items" }. A url starting with / is a route of the running dev server. Write secrets as placeholders, for example "apikey": "${SUPABASE_ANON_KEY}", read from .env on this machine. Supabase works as Postgres through its connection string, or as http through its REST URL.
- source.kind "files": { "path": "content/posts", "format": "json" | "csv" | "markdown" | "ts", "at": "optional" }. A path is a file or a folder inside the repository. A ts file must hold plain data: a default export, or the export named in "at".
- show.shape "table" { columns?, sort?: "created_at desc" }, "cards" { title, subtitle?, body?, badge? }, "list" { title, subtitle? }, "number" { value?, label? }, "chart" { x, y, chart?: "line" | "bar" }. The names are column names of the rows.
- mode is "read" unless I ask for editing. Editing is only for postgres: "mode": "write" with "write": { "table": "...", "key": "id", "columns": ["published"] }. Feega asks me to confirm every change.
- Optional "highlight": { "selector": "[data-id=\"{value}\"]", "column": "id" } flashes that element on the page when I click a row.

First, inspect this project: database and ORM, API routes, auth, content files. Then propose 2 or 3 useful views. Give one line of why for each. Stop and wait for my pick.

After I pick, write the view files. Follow the format above. Never write a connection string, key or password into a file: name the .env variable. If the variable is missing from .env, tell me which one to add. When you are done, tell me to open the Data menu in the Feega top bar and pick the view.
```
