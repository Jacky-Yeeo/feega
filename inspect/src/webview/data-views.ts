import { CopyState, copyFlash } from './share-view';

export const DATA_VIEWS_DOCS_URL = 'https://docs.feega.app/editing/data-views/';

export const DATA_VIEW_PROMPT = `Feega is an editor for this project. Its CMS mode shows the project's pages and views of its data full screen, as collections on the left. A view is one JSON file at .feega/views/<name>.json. Feega runs it on this machine. Never write code or a secret into it.
{ "title": "Waitlist signups", "description": "optional", "source": { ... }, "show": { ... }, "mode": "read" }
- source.kind "postgres": { "urlEnv": "DATABASE_URL", "query": "select ..." }. urlEnv is the NAME of the variable that holds the connection string. Feega runs the query in a READ ONLY transaction and rejects anything but one SELECT.
- source.kind "http": { "url": "/api/stats" or "https://...", "headers": {}, "path": "data.items" }. A url starting with / is a route of the running dev server. Write secrets as placeholders, for example "apikey": "\${SUPABASE_ANON_KEY}", read from the variables of the project. Supabase works as Postgres through its connection string, or as http through its REST URL.
- source.kind "files": { "path": "content/posts", "format": "json" | "csv" | "markdown" | "ts", "at": "optional" }. A path is a file or a folder inside the repository. A ts file must hold plain data: a default export, or the export named in "at".
- show.shape "table" { columns?, sort?: "created_at desc" }, "cards" { title, subtitle?, body?, badge? }, "list" { title, subtitle? }, "number" { value?, label? }, "chart" { x, y, chart?: "line" | "bar" }. The names are column names of the rows.
- mode is "read" unless I ask for editing. Editing is only for postgres: "mode": "write" with "write": { "table": "...", "key": "id", "columns": ["published"], "types": { "seen": "date" } }. Only the listed columns can be edited. types is optional: "text", "number", "boolean" or "date", else Feega reads the type from the rows. Feega asks me to confirm every change.
- Optional "audience": "client" shows the view to clients of a shared session in CMS. Without it only the team sees the view.
- Optional "highlight": { "selector": "[data-id=\\"{value}\\"]", "column": "id" } lets me jump from a row to that element on the page with Show on page.

First, inspect this project: database and ORM, API routes, auth, content files. Then propose 2 or 3 useful views. Give one line of why for each. Stop and wait for my pick.

Rules for secrets:
- Never write a connection string, key or password into a view file or anywhere in the repository. Name the variable only.
- Use the least privilege that works. A Postgres view gets a read-only database role, never the owner. A Supabase view gets the anon key with RLS policies, never the service role key.
- Prefer a public endpoint or a file in the repository over a direct database connection.
- On this machine the variable lives in .env. In a Feega Cloud sandbox it comes from the project's Environment variables, which are encrypted and write-only: I add them on the Environment page of the project. For a client's remote setup, use those, or an endpoint of the agency's own such as /api/cms.

After I pick, write the view files. Follow the format above. If a variable is missing, tell me which one to add and where. When you are done, tell me to switch to CMS in the Feega top bar and pick the view in the collections on the left.`;

export async function copyPrompt(write: (text: string) => Promise<void>, onstate: (state: CopyState) => void): Promise<void> {
  await write(DATA_VIEW_PROMPT);
  copyFlash(onstate).fire();
}
