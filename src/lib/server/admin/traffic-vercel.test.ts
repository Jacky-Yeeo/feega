import { describe, expect, it, vi } from 'vitest';
import { TrafficStatus, vercelTraffic } from './traffic-vercel';

const QUERY = { projectId: 'prj_1', by: 'country', since: '2026-11-01T00:00:00.000Z', until: '2026-12-05T23:59:59.999Z', limit: 5 } as const;

const json = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;

const setup = (respond: () => Response, token: string | null = 'secret-token') => {
  const fetcher = vi.fn(async () => respond());
  let now = 0;
  const source = vercelTraffic({ token: token ?? undefined, fetcher: fetcher as unknown as typeof fetch, clock: () => now });

  return { source, fetcher, advance: (ms: number) => (now += ms) };
};

describe('vercel traffic', () => {
  it('reads rows keyed by the dimension asked for', async () => {
    const { source } = setup(() => json(200, { data: [{ country: 'IT', visitors: 5, pageviews: 9 }] }));

    expect(await source.visits(QUERY)).toEqual({ status: TrafficStatus.Ok, rows: [{ key: 'IT', visitors: 5, pageviews: 9 }] });
  });

  it('keys weekly rows by their timestamp', async () => {
    const { source } = setup(() => json(200, { data: [{ timestamp: '2026-11-30T00:00:00.000Z', visitors: 1, pageviews: 2 }] }));

    const result = await source.visits({ ...QUERY, by: 'week' });

    expect(result).toMatchObject({ rows: [{ key: '2026-11-30T00:00:00.000Z' }] });
  });

  it('keys daily rows by their timestamp', async () => {
    const { source } = setup(() => json(200, { data: [{ timestamp: '2026-12-01T00:00:00.000Z', visitors: 3, pageviews: 4 }] }));

    expect(await source.visits({ ...QUERY, by: 'day' })).toMatchObject({ rows: [{ key: '2026-12-01T00:00:00.000Z', visitors: 3 }] });
  });

  it('asks the aggregate endpoint with the project, team, dimension and range', async () => {
    const { source, fetcher } = setup(() => json(200, { data: [] }));

    await source.visits(QUERY);

    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    const parsed = new URL(url);
    expect(parsed.origin + parsed.pathname).toBe('https://api.vercel.com/v1/query/web-analytics/visits/aggregate');
    expect(Object.fromEntries(parsed.searchParams)).toMatchObject({ projectId: 'prj_1', teamId: 'team_wWk9EtwETritPiiIdh0CHqua', by: 'country', since: QUERY.since, until: QUERY.until, limit: '5' });
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer secret-token');
  });

  it('says analytics are not enabled for a project that has them off', async () => {
    const { source } = setup(() => json(400, { error: { code: 'web_analytics_not_enabled', message: 'Web Analytics is not enabled for this project' } }));

    expect(await source.visits(QUERY)).toEqual({ status: TrafficStatus.Disabled });
  });

  it('does not call Vercel without a token', async () => {
    const { source, fetcher } = setup(() => json(200, { data: [] }), null);

    expect(await source.visits(QUERY)).toEqual({ status: TrafficStatus.NoToken });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('reports a failure for any other error without leaking the token', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { source } = setup(() => json(403, { error: { code: 'forbidden' } }));

    expect(await source.visits(QUERY)).toEqual({ status: TrafficStatus.Failed });
    expect(JSON.stringify(log.mock.calls)).not.toContain('secret-token');
    log.mockRestore();
  });

  it('reports a failure when the network throws', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const source = vercelTraffic({ token: 't', fetcher: (async () => Promise.reject(new Error('down'))) as unknown as typeof fetch, clock: () => 0 });

    expect(await source.visits(QUERY)).toEqual({ status: TrafficStatus.Failed });
    log.mockRestore();
  });

  it('serves the same query from the cache for ten minutes', async () => {
    const { source, fetcher, advance } = setup(() => json(200, { data: [] }));

    await source.visits(QUERY);
    advance(9 * 60_000);
    await source.visits(QUERY);
    expect(fetcher).toHaveBeenCalledTimes(1);

    advance(2 * 60_000);
    await source.visits(QUERY);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('does not cache a failure', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { source, fetcher } = setup(() => json(500, {}));

    await source.visits(QUERY);
    await source.visits(QUERY);

    expect(fetcher).toHaveBeenCalledTimes(2);
    log.mockRestore();
  });
});
