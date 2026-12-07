---
title: Data views
description: Ask your agent to write views of your data, then open them full screen in CMS mode and edit them in a row sheet where the view allows it.
sidebar:
  order: 17
---

A data view shows your data inside Feega, full screen: signups from your database, the visits your own API reports, the entries of a changelog folder. It is a table, cards, a list, a number or a chart.

Your agent writes the view. Click CMS in the top bar: the views are listed on the left as collections, grouped by source (Database, API, Files), under your Pages. The one you pick fills the main area and the page preview is hidden. Search narrows the list.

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

A view has a `title`, a `source` that says where the rows come from and a `show` that says how to draw them. `description`, `mode` and `audience` are optional. `"audience": "client"` also shows the view to clients of a shared session, read and write as the view allows. Without it only your team sees it.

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

In a Feega Cloud sandbox, the names resolve from the Environment variables of the project, the same values your app gets. They win over `.env` files. Nothing else of the sandbox is readable by a view.

## Keys and least privilege

- A view file holds the name of a variable, never its value. Do not put a connection string, key or password in a view or anywhere in the repository.
- Give a view the least access that works. A Postgres view should use a read-only database role. A Supabase view should use the anon key with row level security, never the service role key.
- Prefer a public endpoint or a file in the repository over a direct database connection.
- On your machine, set the variable in `.env`. In Feega Cloud, add it in the project's Environment variables: they are encrypted and write-only, so nobody can read a value back after it is saved.
- For a client on a remote setup, use those Environment variables, or an endpoint of your own such as `/api/cms`.

## How a view is drawn

| `shape` | Settings |
|---|---|
| `table` | `columns`, `sort` such as `"created_at desc"`. Click a header to sort, type to search |
| `cards` | `title`, `subtitle`, `body`, `badge` |
| `list` | `title`, `subtitle` |
| `number` | `value`, `label` |
| `chart` | `x`, `y`, `chart` as `line` or `bar` |

The names are column names of the rows. Feega shows the first 200 rows and a Load more button adds 200 more, up to 5000. The header stays in place while you scroll, and the header bar shows when the view was last updated. Refresh runs it again.

## Show on the page

Add `"highlight": { "selector": "[data-testimonial=\"{value}\"]", "column": "id" }`. A row then has a Show on page button, in the table and in the side sheet. It switches to Design mode and flashes the element whose selector matches, with `{value}` replaced by that row's `id`. If the element is not visible, nothing flashes. A view without `highlight` has no button.

## Edit a row

A view is read-only and says Read only in its header. To edit, the agent sets `"mode": "write"` and lists the columns that may change:

```json
{
  "mode": "write",
  "write": { "table": "testimonials", "key": "id", "columns": ["published", "quote"] }
}
```

This works for `postgres` only. The key column must be in the rows. Click a row, in a table, cards or a list, to open a full-height sheet on the right with every field as an input: text, long text, number, switch, date, image, or JSON. Columns that cannot be edited are disabled. Escape closes the sheet, and the arrows move to the previous or next row.

Edits are not written yet. The sheet counts them: Save 3 and Cancel. A value of the wrong type, such as text in a number column, is marked and blocks Save. Save asks you to confirm, then writes each change. A change that fails stays in the cell with its reason, and the others are saved.

Column types come from the rows. To fix one, add `"types": { "seen": "date" }` to `write`. A type is `text`, `number`, `boolean` or `date` (`2026-12-07` or a full timestamp). Clearing a number or date cell writes null. Feega checks every value against its type before it reaches your database.

Nothing outside the listed columns can be edited.

## Errors

Feega says what went wrong: a variable missing from `.env`, a refused connection, a query that is not a `SELECT`, a URL that did not answer with JSON, a file that does not exist. Fix it and the view refreshes by itself when its file or `.env` changes. Use Refresh to run it again.

## Ask your agent

Open CMS and choose Copy prompt for your agent, at the bottom of the collections or on the empty screen. Paste it into Claude Code, Cursor or Codex. The agent looks at your project, proposes two or three views and waits for your pick. Then it writes the files.

You can also ask in your own words, for example: "Add a Feega view of orders per day".

## Safety

- A view runs on your machine. Nothing is sent to Feega.
- The connection string, keys and passwords stay in `.env`, or in the encrypted Environment variables of a Cloud project. They are not sent to the editor page, and they are removed from error messages.
- A postgres view runs in a read-only transaction. A hidden write inside a query is refused by the database.
- Only a view with `"mode": "write"` can change data, only the columns it lists, only with a value that fits the column type, and only after you confirm.
- A file view cannot leave the repository.
- Views are not shown to people you share the editor with, except a view with `"audience": "client"`, shown to clients only.

## The prompt

Copy this text, or use the button in CMS mode.

```text
Feega is an editor for this project. Its CMS mode shows the project's pages and views of its data full screen, as collections on the left. A view is one JSON file at .feega/views/<name>.json. Feega runs it on this machine. Never write code or a secret into it.
{ "title": "Waitlist signups", "description": "optional", "source": { ... }, "show": { ... }, "mode": "read" }
- source.kind "postgres": { "urlEnv": "DATABASE_URL", "query": "select ..." }. urlEnv is the NAME of the variable that holds the connection string. Feega runs the query in a READ ONLY transaction and rejects anything but one SELECT.
- source.kind "http": { "url": "/api/stats" or "https://...", "headers": {}, "path": "data.items" }. A url starting with / is a route of the running dev server. Write secrets as placeholders, for example "apikey": "${SUPABASE_ANON_KEY}", read from the variables of the project. Supabase works as Postgres through its connection string, or as http through its REST URL.
- source.kind "files": { "path": "content/posts", "format": "json" | "csv" | "markdown" | "ts", "at": "optional" }. A path is a file or a folder inside the repository. A ts file must hold plain data: a default export, or the export named in "at".
- show.shape "table" { columns?, sort?: "created_at desc" }, "cards" { title, subtitle?, body?, badge? }, "list" { title, subtitle? }, "number" { value?, label? }, "chart" { x, y, chart?: "line" | "bar" }. The names are column names of the rows.
- mode is "read" unless I ask for editing. Editing is only for postgres: "mode": "write" with "write": { "table": "...", "key": "id", "columns": ["published"], "types": { "seen": "date" } }. Only the listed columns can be edited. types is optional: "text", "number", "boolean" or "date", else Feega reads the type from the rows. Feega asks me to confirm every change.
- Optional "audience": "client" shows the view to clients of a shared session in CMS. Without it only the team sees the view.
- Optional "highlight": { "selector": "[data-id=\"{value}\"]", "column": "id" } lets me jump from a row to that element on the page with Show on page.

First, inspect this project: database and ORM, API routes, auth, content files. Then propose 2 or 3 useful views. Give one line of why for each. Stop and wait for my pick.

Rules for secrets:
- Never write a connection string, key or password into a view file or anywhere in the repository. Name the variable only.
- Use the least privilege that works. A Postgres view gets a read-only database role, never the owner. A Supabase view gets the anon key with RLS policies, never the service role key.
- Prefer a public endpoint or a file in the repository over a direct database connection.
- On this machine the variable lives in .env. In a Feega Cloud sandbox it comes from the project's Environment variables, which are encrypted and write-only: I add them on the Environment page of the project. For a client's remote setup, use those, or an endpoint of the agency's own such as /api/cms.

After I pick, write the view files. Follow the format above. If a variable is missing, tell me which one to add and where. When you are done, tell me to switch to CMS in the Feega top bar and pick the view in the collections on the left.
```
