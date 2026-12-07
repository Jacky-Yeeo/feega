import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../../messages';
import { dataHost } from './data-host';
import { ViewMode } from './data-model';
import type { PgPort } from './pg-port';
import type { HttpPort } from './source-http';

const VIEWS = '.feega/views';

async function project(files: Record<string, unknown | string>) {
  const root = await mkdtemp(join(tmpdir(), 'data-'));
  await mkdir(join(root, VIEWS), { recursive: true });
  for (const [name, body] of Object.entries(files)) {
    await mkdir(join(root, name, '..'), { recursive: true });
    await writeFile(join(root, name), typeof body === 'string' ? body : JSON.stringify(body));
  }

  return root;
}

function rig(root: string, rows: Record<string, unknown>[] = [{ id: 1, published: false }]) {
  const posted: ViewMessage[] = [];
  const queries: { sql: string; mode: ViewMode; params: unknown[] }[] = [];
  const pg: PgPort = { run: async (_u, sql, params, mode) => (queries.push({ sql, mode, params }), { rows, count: 1 }) };
  const http: HttpPort = async () => ({ status: 200, text: '[{"n":1}]' });
  const host = dataHost({ root: () => root, fence: () => root, appUrl: () => 'http://localhost:5199', post: (m) => void posted.push(m), pg, http });
  const send = (m: HostMessage) => host.handle(m as never);

  return { host, send, posted, queries };
}

const testimonials = {
  title: 'Testimonials',
  source: { kind: 'postgres', urlEnv: 'DATABASE_URL', query: 'select id, published from testimonials' },
  show: { shape: 'cards', title: 'id', badge: 'published' },
  mode: 'write',
  write: { table: 'testimonials', key: 'id', columns: ['published'] }
};

const results = (posted: ViewMessage[]) => posted.filter((m) => m.kind === ToView.DataResult).map((m) => (m as Extract<ViewMessage, { kind: ToView.DataResult }>).result);

describe('dataHost', () => {
  it('lists the views in the folder, flagging a broken one with its problem', async () => {
    const root = await project({ [`${VIEWS}/a.json`]: testimonials, [`${VIEWS}/broken.json`]: '{ nope', [`${VIEWS}/ignored.txt`]: 'x' });
    const { send, posted } = rig(root);
    await send({ kind: ToHost.Data });
    const list = posted.find((m) => m.kind === ToView.DataList) as Extract<ViewMessage, { kind: ToView.DataList }>;
    expect(list.views.map((v) => [v.id, v.title, v.problem ? 'broken' : 'ok'])).toEqual([
      ['a', 'Testimonials', 'ok'],
      ['broken', 'broken', 'broken']
    ]);
  });

  it('lists nothing when the folder does not exist', async () => {
    const root = await mkdtemp(join(tmpdir(), 'data-empty-'));
    const { send, posted } = rig(root);
    await send({ kind: ToHost.Data });
    expect(posted).toContainEqual({ kind: ToView.DataList, views: [] });
  });

  it('runs a view and posts rows without the source or any secret', async () => {
    const root = await project({ '.env': 'DATABASE_URL=postgres://u:pw123456@localhost/db', [`${VIEWS}/a.json`]: testimonials });
    const { send, posted } = rig(root);
    await send({ kind: ToHost.DataRun, id: 'a' });
    const [result] = results(posted);
    expect(result.rows).toEqual([{ id: 1, published: false }]);
    expect(JSON.stringify(result)).not.toMatch(/pw123456|DATABASE_URL|select id/);
  });

  it('shows the missing variable as the error', async () => {
    const root = await project({ [`${VIEWS}/a.json`]: testimonials });
    const { send, posted } = rig(root);
    await send({ kind: ToHost.DataRun, id: 'a' });
    expect(results(posted)[0].error).toBe('Missing env var DATABASE_URL. Add it to .env');
  });

  it('shows a rejected non-SELECT as the error and never reaches the database', async () => {
    const root = await project({ '.env': 'DATABASE_URL=postgres://x/y', [`${VIEWS}/d.json`]: { ...testimonials, mode: 'read', source: { kind: 'postgres', urlEnv: 'DATABASE_URL', query: 'delete from testimonials' } } });
    const { send, posted, queries } = rig(root);
    await send({ kind: ToHost.DataRun, id: 'd' });
    expect(results(posted)[0].error).toMatch(/Only SELECT/);
    expect(queries).toEqual([]);
  });

  it('scrubs env values out of a failure message', async () => {
    const root = await project({ '.env': 'DATABASE_URL=postgres://u:hunter2hunter2@localhost/db', [`${VIEWS}/a.json`]: testimonials });
    const { posted } = rig(root);
    const failing: PgPort = { run: async () => Promise.reject(new Error('connect ECONNREFUSED postgres://u:hunter2hunter2@localhost/db')) };
    const host = dataHost({ root: () => root, fence: () => root, appUrl: () => null, post: (m) => void posted.push(m), pg: failing, http: async () => ({ status: 200, text: '[]' }) });
    await host.handle({ kind: ToHost.DataRun, id: 'a' } as never);
    expect(results(posted)[0].error).toBe('connect ECONNREFUSED ***');
  });

  it('rejects a view id that escapes the folder', async () => {
    const { send, posted } = rig(await project({}));
    await send({ kind: ToHost.DataRun, id: '../../etc/passwd' });
    expect(results(posted)[0].error).toMatch(/No view/);
  });

  it('runs an http view against the app route', async () => {
    const root = await project({ [`${VIEWS}/h.json`]: { title: 'Visits', source: { kind: 'http', url: '/api/visits' }, show: { shape: 'table' } } });
    const { send, posted } = rig(root);
    await send({ kind: ToHost.DataRun, id: 'h' });
    expect(results(posted)[0].rows).toEqual([{ n: 1 }]);
  });

  describe('writes', () => {
    const change = { kind: ToHost.DataWrite, id: 'a', key: 1, column: 'published', value: true } as const;

    it('refuses without confirmation, touching nothing', async () => {
      const root = await project({ '.env': 'DATABASE_URL=postgres://x/y', [`${VIEWS}/a.json`]: testimonials });
      const { send, posted, queries } = rig(root);
      await send({ ...change, confirmed: false });
      expect(posted).toContainEqual({ kind: ToView.DataWritten, id: 'a', ok: false, reason: 'Confirm the change to write it' });
      expect(queries).toEqual([]);
    });

    it('writes after confirmation, in a write transaction, then refreshes the rows', async () => {
      const root = await project({ '.env': 'DATABASE_URL=postgres://x/y', [`${VIEWS}/a.json`]: testimonials });
      const { send, posted, queries } = rig(root);
      await send({ ...change, confirmed: true });
      expect(queries[0]).toEqual({ sql: 'UPDATE "testimonials" SET "published" = $1 WHERE "id" = $2', mode: ViewMode.Write, params: [true, 1] });
      expect(queries[1].mode).toBe(ViewMode.Read);
      expect(posted).toContainEqual({ kind: ToView.DataWritten, id: 'a', ok: true });
      expect(results(posted)).toHaveLength(1);
    });

    it('refuses a column the view did not declare', async () => {
      const root = await project({ '.env': 'DATABASE_URL=postgres://x/y', [`${VIEWS}/a.json`]: testimonials });
      const { send, posted, queries } = rig(root);
      await send({ ...change, column: 'body', confirmed: true });
      expect(posted).toContainEqual({ kind: ToView.DataWritten, id: 'a', ok: false, reason: 'The view does not allow editing "body"' });
      expect(queries).toEqual([]);
    });

    it('refuses a view that is read-only', async () => {
      const root = await project({ '.env': 'DATABASE_URL=postgres://x/y', [`${VIEWS}/a.json`]: { ...testimonials, mode: 'read' } });
      const { send, posted, queries } = rig(root);
      await send({ ...change, confirmed: true });
      expect(posted).toContainEqual({ kind: ToView.DataWritten, id: 'a', ok: false, reason: 'This view is read-only' });
      expect(queries).toEqual([]);
    });
  });
});
