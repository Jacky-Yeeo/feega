import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../../messages';
import { dataHost } from './data-host';
import { Decision } from '../content/publish-policy';
import { Audience, ViewMode } from './data-model';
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

function rig(root: string, rows: Record<string, unknown>[] = [{ id: 1, published: false }], decision: Decision = Decision.Auto) {
  const posted: ViewMessage[] = [];
  const queries: { sql: string; mode: ViewMode; params: unknown[] }[] = [];
  const pg: PgPort = { run: async (_u, sql, params, mode) => (queries.push({ sql, mode, params }), { rows, count: 1 }) };
  const http: HttpPort = async () => ({ status: 200, text: '[{"n":1}]' });
  const host = dataHost({ root: () => root, fence: () => root, appUrl: () => 'http://localhost:5199', post: (m) => void posted.push(m), pg, http, writes: async () => decision });
  const send = (m: HostMessage, asking?: Audience) => host.handle(m as never, asking);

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

  describe('in a Feega Cloud sandbox', () => {
    afterEach(() => vi.unstubAllEnvs());

    it('reads the connection from the project Cloud variables and posts no secret', async () => {
      vi.stubEnv('FEEGA_HOST', 'cloud-sandbox');
      vi.stubEnv('FEEGA_APP_ENV_NAMES', 'DATABASE_URL');
      vi.stubEnv('DATABASE_URL', 'postgres://u:cloudpw987654@db/app');
      const root = await project({ [`${VIEWS}/a.json`]: testimonials });
      const urls: string[] = [];
      const posted: ViewMessage[] = [];
      const pg: PgPort = { run: async (url) => (urls.push(url), { rows: [{ id: 1, published: true }], count: 1 }) };
      const host = dataHost({ root: () => root, fence: () => root, appUrl: () => null, post: (m) => void posted.push(m), pg, http: async () => ({ status: 200, text: '[]' }) });
      await host.handle({ kind: ToHost.DataRun, id: 'a' } as never);
      expect(urls).toEqual(['postgres://u:cloudpw987654@db/app']);
      expect(results(posted)[0].rows).toEqual([{ id: 1, published: true }]);
      expect(JSON.stringify(posted)).not.toMatch(/cloudpw987654|DATABASE_URL/);
    });

    it('scrubs a Cloud variable out of a failure message', async () => {
      vi.stubEnv('FEEGA_HOST', 'cloud-sandbox');
      vi.stubEnv('FEEGA_APP_ENV_NAMES', 'DATABASE_URL');
      vi.stubEnv('DATABASE_URL', 'postgres://u:cloudpw987654@db/app');
      const root = await project({ [`${VIEWS}/a.json`]: testimonials });
      const posted: ViewMessage[] = [];
      const failing: PgPort = { run: async () => Promise.reject(new Error('refused postgres://u:cloudpw987654@db/app')) };
      const host = dataHost({ root: () => root, fence: () => root, appUrl: () => null, post: (m) => void posted.push(m), pg: failing, http: async () => ({ status: 200, text: '[]' }) });
      await host.handle({ kind: ToHost.DataRun, id: 'a' } as never);
      expect(results(posted)[0].error).toBe('refused ***');
    });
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
    const host = dataHost({ root: () => root, fence: () => root, appUrl: () => null, post: (m) => void posted.push(m), pg: failing, http: async () => ({ status: 200, text: '[]' }), writes: async () => Decision.Auto });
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

  describe('audience', () => {
    const shared = { ...testimonials, title: 'Shared', audience: 'client' };
    const files = (root: string) => ({ '.env': 'DATABASE_URL=postgres://x/y', [`${VIEWS}/inner.json`]: testimonials, [`${VIEWS}/shared.json`]: shared, [`${VIEWS}/broken.json`]: '{ nope' });

    it('lists every view to the agency, with its audience', async () => {
      const { send, posted } = rig(await project(files('')));
      await send({ kind: ToHost.Data });
      const list = posted.find((m) => m.kind === ToView.DataList) as Extract<ViewMessage, { kind: ToView.DataList }>;

      expect(list.views.map((v) => [v.id, v.audience])).toEqual([['broken', Audience.Agency], ['inner', Audience.Agency], ['shared', Audience.Client]]);
    });

    it('lists to a client only the views the agency opened to clients', async () => {
      const { send, posted } = rig(await project(files('')));
      await send({ kind: ToHost.Data }, Audience.Client);
      const list = posted.find((m) => m.kind === ToView.DataList) as Extract<ViewMessage, { kind: ToView.DataList }>;

      expect(list.views.map((v) => v.id)).toEqual(['shared']);
    });

    it('answers a client who asks for an agency view as if it did not exist, never reaching the source', async () => {
      const { send, posted, queries } = rig(await project(files('')));
      await send({ kind: ToHost.DataRun, id: 'inner' }, Audience.Client);

      expect(results(posted)[0].error).toBe('No view named "inner"');
      expect(results(posted)[0].rows).toEqual([]);
      expect(queries).toEqual([]);
    });

    it('refuses a client write to an agency view and runs one to a client view', async () => {
      const { send, posted, queries } = rig(await project(files('')));
      const write = { kind: ToHost.DataWrite, key: 1, column: 'published', value: true, confirmed: true } as const;
      await send({ ...write, id: 'inner' }, Audience.Client);
      expect(posted).toContainEqual({ kind: ToView.DataWritten, id: 'inner', key: 1, column: 'published', ok: false, reason: 'No view named "inner"', audience: Audience.Agency });
      expect(queries).toEqual([]);

      await send({ ...write, id: 'shared' }, Audience.Client);
      expect(queries.some((q) => q.mode === ViewMode.Write)).toBe(true);
      expect(results(posted).at(-1)?.audience).toBe(Audience.Client);
    });

    it('refuses a client write while the agency wants to approve data changes', async () => {
      const { send, posted, queries } = rig(await project(files('')), undefined, Decision.Approval);

      await send({ kind: ToHost.DataWrite, id: 'shared', key: 1, column: 'published', value: true, confirmed: true }, Audience.Client);

      expect(queries).toEqual([]);
      expect(posted).toContainEqual({ kind: ToView.DataWritten, id: 'shared', key: 1, column: 'published', ok: false, reason: 'Your agency has to approve data changes. Ask them to make this one', audience: Audience.Client });
    });

    it('never holds back the agency own writes', async () => {
      const { send, queries } = rig(await project(files('')), undefined, Decision.Approval);

      await send({ kind: ToHost.DataWrite, id: 'shared', key: 1, column: 'published', value: true, confirmed: true }, Audience.Agency);

      expect(queries.some((q) => q.mode === ViewMode.Write)).toBe(true);
    });
  });

  describe('paging', () => {
    const many = Array.from({ length: 450 }, (_, id) => ({ id, published: false }));

    it('posts one page and the total, and more when asked', async () => {
      const root = await project({ '.env': 'DATABASE_URL=postgres://x/y', [`${VIEWS}/a.json`]: testimonials });
      const { send, posted } = rig(root, many);
      await send({ kind: ToHost.DataRun, id: 'a' });
      await send({ kind: ToHost.DataRun, id: 'a', limit: 400 });
      expect(results(posted).map((r) => [r.rows.length, r.total])).toEqual([[200, 450], [400, 450]]);
    });

    it('never posts more than the hard cap', async () => {
      const root = await project({ '.env': 'DATABASE_URL=postgres://x/y', [`${VIEWS}/a.json`]: testimonials });
      const { send, posted } = rig(root, Array.from({ length: 6000 }, (_, id) => ({ id })));
      await send({ kind: ToHost.DataRun, id: 'a', limit: 999999 });
      expect(results(posted)[0].rows).toHaveLength(5000);
    });

    it('keeps the page size when a write refreshes the rows', async () => {
      const root = await project({ '.env': 'DATABASE_URL=postgres://x/y', [`${VIEWS}/a.json`]: testimonials });
      const { send, posted } = rig(root, many);
      await send({ kind: ToHost.DataRun, id: 'a', limit: 400 });
      await send({ kind: ToHost.DataWrite, id: 'a', key: 1, column: 'published', value: true, confirmed: true });
      expect(results(posted).map((r) => r.rows.length)).toEqual([400, 400]);
    });
  });

  describe('writes', () => {
    const change = { kind: ToHost.DataWrite, id: 'a', key: 1, column: 'published', value: true } as const;

    it('refuses without confirmation, touching nothing', async () => {
      const root = await project({ '.env': 'DATABASE_URL=postgres://x/y', [`${VIEWS}/a.json`]: testimonials });
      const { send, posted, queries } = rig(root);
      await send({ ...change, confirmed: false });
      expect(posted).toContainEqual({ kind: ToView.DataWritten, id: 'a', key: 1, column: 'published', ok: false, reason: 'Confirm the change to write it', audience: Audience.Agency });
      expect(queries).toEqual([]);
    });

    it('writes after confirmation, in a write transaction, then refreshes the rows', async () => {
      const root = await project({ '.env': 'DATABASE_URL=postgres://x/y', [`${VIEWS}/a.json`]: testimonials });
      const { send, posted, queries } = rig(root);
      await send({ ...change, confirmed: true });
      expect(queries[0]).toEqual({ sql: 'UPDATE "testimonials" SET "published" = $1 WHERE "id" = $2', mode: ViewMode.Write, params: [true, 1] });
      expect(queries[1].mode).toBe(ViewMode.Read);
      expect(posted).toContainEqual({ kind: ToView.DataWritten, id: 'a', key: 1, column: 'published', ok: true, audience: Audience.Agency });
      expect(results(posted)).toHaveLength(1);
    });

    it('refuses a column the view did not declare', async () => {
      const root = await project({ '.env': 'DATABASE_URL=postgres://x/y', [`${VIEWS}/a.json`]: testimonials });
      const { send, posted, queries } = rig(root);
      await send({ ...change, column: 'body', confirmed: true });
      expect(posted).toContainEqual({ kind: ToView.DataWritten, id: 'a', key: 1, column: 'body', ok: false, reason: 'The view does not allow editing "body"', audience: Audience.Agency });
      expect(queries).toEqual([]);
    });

    it('refuses a view that is read-only', async () => {
      const root = await project({ '.env': 'DATABASE_URL=postgres://x/y', [`${VIEWS}/a.json`]: { ...testimonials, mode: 'read' } });
      const { send, posted, queries } = rig(root);
      await send({ ...change, confirmed: true });
      expect(posted).toContainEqual({ kind: ToView.DataWritten, id: 'a', key: 1, column: 'published', ok: false, reason: 'This view is read-only', audience: Audience.Agency });
      expect(queries).toEqual([]);
    });

    describe('column types', () => {
      const typed = { ...testimonials, write: { table: 'testimonials', key: 'id', columns: ['published', 'quote', 'stars', 'seen'], types: { seen: 'date' } } };

      async function attempt(column: string, value: unknown) {
        const root = await project({ '.env': 'DATABASE_URL=postgres://x/y', [`${VIEWS}/a.json`]: typed });
        const out = rig(root);
        await out.send({ kind: ToHost.DataWrite, id: 'a', key: 1, column, value, confirmed: true } as never);

        return out;
      }

      it('writes text, numbers, booleans and dates as parameters', async () => {
        for (const [column, value] of [['quote', 'Nice'], ['stars', 5], ['published', true], ['seen', '2026-12-07']] as const) {
          const { queries } = await attempt(column, value);
          expect(queries[0].params).toEqual([value, 1]);
        }
      });

      it('writes a cleared cell as null', async () => {
        const { queries } = await attempt('seen', null);
        expect(queries[0].params).toEqual([null, 1]);
      });

      it('refuses a date column given something that is not a date, touching nothing', async () => {
        const { posted, queries } = await attempt('seen', 'tomorrow');
        expect(posted).toContainEqual({ kind: ToView.DataWritten, id: 'a', key: 1, column: 'seen', ok: false, reason: '"seen" expects a date such as 2026-12-07', audience: Audience.Agency });
        expect(queries).toEqual([]);
      });

      it('refuses an object, an array and a non-finite number', async () => {
        for (const value of [{ a: 1 }, [1], Number.NaN]) {
          const { queries } = await attempt('stars', value);
          expect(queries).toEqual([]);
        }
      });
    });
  });
});
