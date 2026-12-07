# Data views

Data mode shows the repo's own data full screen. A view is a file the user's coding agent writes into the repo. Feega runs it on the host and draws the rows in a left list plus a main area. Where the view allows it, the rows are editable.

## Decisions

**Declarative JSON, not code.** The prototype (`proto/views`) ran a TypeScript file with `query(ctx)` in a child process: any code, any secret in the file, read-only only by prompt. A view is now `.feega/views/<name>.json`: it declares a source and a shape. The host owns every I/O, so read-only, env handling and path fences are enforced in one place and testable. Cost: no custom transforms. The agent shapes data in the SQL, the API route or the file.

**Location.** `.feega/views/` in the app folder (same as the prototype and the docs). Folder-fenced reads reach the whole repository, so a landing in `landing/` reads `../src/lib/content/changelog`.

**Full screen.** Data mode replaces the editor body, no live page, no webview. The top bar keeps the Design | Content | Data switch (Data is a plain button). The left column (`DataViewsList.svelte`) lists views grouped by source kind (`groupViews` in `data-edit.ts`), with search and, at the bottom, Copy prompt and Read the docs. `DataPanel.svelte` draws the picked view and does not know about modes, so the merge of Content and Data into one mode, with the list as a "Data" section of a wider sidebar, moves the two components as they are. The right-bar Data tab and the bottom dock are gone. With no view, `DataEmpty.svelte` shows the prompt and docs actions. Entering Data opens the first view.

**Editing.** Cells of a declared column are inputs (text, number, date) or a switch (boolean). Cards and lists open a side sheet. Edits are staged in `Pending` (`data-edit.ts`), one entry per row key and column, dropped when the value returns to the original. A bar counts them: Discard, Save. Save asks for confirmation, then sends one `DataWrite` per change with `confirmed: true`. `DataWritten` carries the key and column, so a refusal is shown in its own cell and the saved ones leave the pending set. A failed change stays staged.

**Column types.** One table, `RULES` in `column-types.ts`: `text`, `number`, `boolean`, `date`, each with `fits`, the message and how typed text is read. The type is `write.types[column]` when declared, else read from the rows (webview) or from the value sent (host). The host refuses a value that does not fit before the database is reached; any type accepts null.

**Paging.** The host sends 200 rows and the total. `DataRun` takes a `limit`, clamped to 5000; the host remembers it per view so the refresh after a write keeps the loaded rows. Load more asks for 200 more.

**Show on page.** Only when the view declares `highlight`. The action switches to Design mode, finds the element and flashes it.

**Not built.** Module-export source (it runs repo code: not trivial and safe). Row counts in the list (it would run every view on entry). Inserts and deletes.

## Source model

One table, `SOURCES` in `inspect/src/host/data/sources.ts`, keyed by `SourceKind`. A row says how to parse the declaration, how to read, and how to write (`null` = read-only). A new source is a new row.

| Kind | Declares | Reads | Writes |
|---|---|---|---|
| `postgres` | `urlEnv` (a variable name), `query` | one `SELECT`/`WITH` inside `BEGIN READ ONLY` | `UPDATE` of a declared column by key, after confirmation |
| `http` | `url` (`/route` of the dev server or `http(s)://`), `headers`, `path` | GET, JSON, 10 s, 5 MB | no |
| `files` | `path`, `format` (`json`, `csv`, `markdown`, `ts`), `at` | a file or a folder inside the repository fence | no |

Supabase is `postgres` (connection string) or `http` (REST URL plus `apikey` header placeholder). `ts` files are parsed as data literals (`literal.ts`), never executed.

Shapes (`show.shape`): `table` (sort, search), `cards`, `list`, `number`, `chart` (line or bar, inline SVG, no dependency). `show` field requirements live in one table, `SHAPE_NEEDS` in `view-spec.ts`.

## Safety rules, and where each is held

- Secrets: only env variable names or `${NAME}` placeholders appear in a view. Values come from the app folder's `.env*` files, never `process.env`. A secret header (`apikey`, `authorization`, ...) written in plain text is rejected at parse. Host results carry rows and the `show` spec, never the source. Error text is scrubbed of every env value (`env-file.ts`).
- Read-only: `readOnlySql` rejects anything but one SELECT, and the transaction is `READ ONLY` (the database refuses a `WITH x AS (DELETE ...)`). Both tested, the second against a real Postgres.
- Writes: `mode: "write"` plus a `write` block (table, key, columns, optional types), a source that can write, a column from the block, a scalar value that fits the column type, a message with `confirmed: true` from the UI confirm bar. Identifiers are validated and quoted, values are parameters, one row must change.
- Visitors: Data messages are host-only in the share gate and view filter.
- Files: realpath inside the repo root, symlinks included.

## Errors

Missing env variable (names it), connection refused, non-SELECT, HTTP status or non-JSON, missing file, unreadable ts file (names the file), invalid view JSON (names the field). Shown in the main area with the cause.

## Layers

`data-model.ts` (types and enums, shared) <- `sources.ts`, `view-spec.ts` <- `data-host.ts` (discovery, run, write; ports for Postgres and HTTP) <- `session.ts`. The webview only sends `Data`, `DataRun`, `DataWrite` and draws `DataList`, `DataResult`, `DataWritten`. `pg-port.ts` and `source-http.ts` are the only network code.

## Tests

`inspect/src/host/data/*.test.ts` (parse, env, guard, literal, files, http, postgres, host), `postgres.integration.test.ts` (starts a temp local Postgres, skips when `initdb` is missing), `column-types.test.ts`, `inspect/src/webview/data-view.test.ts`, `data-edit.test.ts`. Screens: `inspect/test/data-shots.mts` (views list, inline editing, confirm, sheet, empty state; `WIDTH` and `LIGHT` pick the variant; fixture `inspect/test/fixtures/data-landing`) and `data-landing-shots.mts` (this repo's landing).
