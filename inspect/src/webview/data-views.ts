import { CopyState, copyFlash } from './share-view';

export const DATA_VIEWS_DOCS_URL = 'https://docs.feega.app/editing/data-views/';

export const DATA_VIEW_PROMPT = `Feega is an editor for this project. Its Data mode shows read-only views of the project's data: a table, a number or a chart. A view is one TypeScript file at .feega/views/<name>.ts that default-exports { title, kind, query }.
- title: a short string.
- kind: 'table', 'number' or 'chart'.
- query: async (ctx: { root: string; env: Record<string, string | undefined> }) => rows. Feega runs it on this machine and loads the project's .env into env.
- Rows are an array of flat objects with string, number or null values. A 'table' shows every column. A 'number' shows the first value of the first row. A 'chart' plots the first column on the x axis and the second on the y axis. Feega keeps the first 500 rows and stops a query after 15 seconds.

First, inspect this project: database and ORM, API routes, auth, content files. Then propose 2 or 3 useful views. Give one line of why for each. Stop and wait for my pick.

After I pick, write the view files. Follow the format above. Views are read-only: run SELECT queries and reads only, never insert, update, delete or call an endpoint that changes data. Never write a secret into a file: read it from ctx.env. When you are done, tell me to open the Data menu in the Feega top bar and pick the view.`;

export async function copyPrompt(write: (text: string) => Promise<void>, onstate: (state: CopyState) => void): Promise<void> {
  await write(DATA_VIEW_PROMPT);
  copyFlash(onstate).fire();
}
