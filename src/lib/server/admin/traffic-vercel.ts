import { VERCEL_TEAM_ID } from './traffic-sites';

export enum TrafficStatus {
  Ok = 'ok',
  Disabled = 'disabled',
  Failed = 'failed',
  NoToken = 'no-token'
}

export type TrafficDim = 'day' | 'week' | 'requestPath' | 'referrerHostname' | 'country' | 'deviceType';

export type TrafficQuery = { projectId: string; by: TrafficDim; since: string; until: string; limit?: number };

export type TrafficRow = { key: string; visitors: number; pageviews: number };

export type TrafficResult = { status: TrafficStatus.Ok; rows: TrafficRow[] } | { status: TrafficStatus.Disabled | TrafficStatus.Failed | TrafficStatus.NoToken };

export type TrafficSource = { visits: (query: TrafficQuery) => Promise<TrafficResult> };

type Options = { token: string | undefined; fetcher: typeof fetch; clock?: () => number };

type RawRow = Record<string, string | number | undefined> & { visitors: number; pageviews: number };

const ENDPOINT = 'https://api.vercel.com/v1/query/web-analytics/visits/aggregate';
const CACHE_MS = 10 * 60_000;
const BAD_REQUEST = 400;
const TIME_KEY = 'timestamp';
const DISABLED_CODE = 'web_analytics_not_enabled';

const TIME_DIMS: TrafficDim[] = ['day', 'week'];

const keyOf = (query: TrafficQuery, row: RawRow) => String(row[TIME_DIMS.includes(query.by) ? TIME_KEY : query.by] ?? '');

function urlOf(query: TrafficQuery) {
  const params = new URLSearchParams({ projectId: query.projectId, teamId: VERCEL_TEAM_ID, by: query.by, since: query.since, until: query.until });
  if (query.limit) {
    params.set('limit', String(query.limit));
  }

  return `${ENDPOINT}?${params}`;
}

async function read(url: string, query: TrafficQuery, token: string, fetcher: typeof fetch): Promise<TrafficResult> {
  const response = await fetcher(url, { headers: { Authorization: `Bearer ${token}` } });
  const body = (await response.json()) as { data?: RawRow[]; error?: { code?: string } };

  if (response.ok) {
    return { status: TrafficStatus.Ok, rows: (body.data ?? []).map((row) => ({ key: keyOf(query, row), visitors: row.visitors, pageviews: row.pageviews })) };
  }
  if (response.status === BAD_REQUEST && body.error?.code === DISABLED_CODE) {
    return { status: TrafficStatus.Disabled };
  }

  throw new Error(`vercel analytics ${response.status} ${body.error?.code ?? ''}`);
}

export function vercelTraffic({ token, fetcher, clock = Date.now }: Options): TrafficSource {
  const cache = new Map<string, { at: number; value: Promise<TrafficResult> }>();

  async function fetched(url: string, query: TrafficQuery, secret: string): Promise<TrafficResult> {
    try {
      return await read(url, query, secret, fetcher);
    } catch (error) {
      console.error('admin traffic: read failed', error instanceof Error ? error.message : 'unknown');
      cache.delete(url);

      return { status: TrafficStatus.Failed };
    }
  }

  return {
    visits: (query) => {
      if (!token) {
        return Promise.resolve({ status: TrafficStatus.NoToken });
      }

      const url = urlOf(query);
      const hit = cache.get(url);
      if (hit && clock() - hit.at <= CACHE_MS) {
        return hit.value;
      }

      const value = fetched(url, query, token);
      cache.set(url, { at: clock(), value });

      return value;
    }
  };
}
