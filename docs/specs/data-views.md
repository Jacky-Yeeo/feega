# Data views

Data mode shows the repo's own data next to the live app. A view is a file the user's coding agent writes into the repo. Feega runs it on the host and draws the rows below the page.

## Decisions

**Declarative JSON, not code.** The prototype (`proto/views`) ran a TypeScript file with `query(ctx)` in a child process: any code, any secret in the file, read-only only by prompt. A view is now `.feega/views/<name>.json`: it declares a source and a shape. The host owns every I/O, so read-only, env handling and path fences are enforced in one place and testable. Cost: no custom transforms. The agent shapes data in the SQL, the API route or the file.

**Location.** `.feega/views/` in the app folder (same as the prototype and the docs). Folder-fenced reads reach the whole repository, so a landing in `landing/` reads `../src/lib/content/changelog`.

**Bottom dock.** A picked view opens under the live page, the page stays visible. The right Data tab lists the views. The Data menu lists them and opens one. Tables need width the right bar does not have.

**Not built.** Module-export source (it runs repo code: not trivial and safe). Pagination (1000 rows cap). Non-boolean row edits (UI toggles booleans only; the host accepts any scalar for a declared column).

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
- Writes: `mode: "write"` plus a `write` block (table, key, columns), a source that can write, a column from the block, a message with `confirmed: true` from the UI confirm bar. Identifiers are validated and quoted, values are parameters, one row must change.
- Visitors: Data messages are host-only in the share gate and view filter.
- Files: realpath inside the repo root, symlinks included.

## Errors

Missing env variable (names it), connection refused, non-SELECT, HTTP status or non-JSON, missing file, unreadable ts file (names the file), invalid view JSON (names the field). Shown in the dock with the cause.

## Layers

`data-model.ts` (types and enums, shared) <- `sources.ts`, `view-spec.ts` <- `data-host.ts` (discovery, run, write; ports for Postgres and HTTP) <- `session.ts`. The webview only sends `Data`, `DataRun`, `DataWrite` and draws `DataList`, `DataResult`, `DataWritten`. `pg-port.ts` and `source-http.ts` are the only network code.

## Tests

`inspect/src/host/data/*.test.ts` (parse, env, guard, literal, files, http, postgres, host), `postgres.integration.test.ts` (starts a temp local Postgres, skips when `initdb` is missing), `inspect/src/webview/data-view.test.ts`. Screens: `inspect/test/data-shots.mts` (fixture `inspect/test/fixtures/data-landing`) and `data-landing-shots.mts` (this repo's landing).
