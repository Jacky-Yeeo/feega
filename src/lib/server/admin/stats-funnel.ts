import { editorRows } from '$lib/admin/agent-only';
import { buildFunnel, type FunnelFilters } from '$lib/admin/funnel';
import type { StatsRange } from './stats-range';
import { SITES, Site } from './traffic-sites';
import { TrafficStatus, type TrafficSource } from './traffic-vercel';
import { included, internalState, type UsageRowSource } from './usage-rows';
import { Grain, buildVisitFunnel, type Visits } from '$lib/admin/visit-funnel';

const START_OF_DAY = 'T00:00:00.000Z';
const END_OF_DAY = 'T23:59:59.999Z';
const DAY_LENGTH = 10;
const FUNNEL_SITE = Site.Landing;

export const parseFunnelFilters = (params: URLSearchParams): FunnelFilters => ({
  surface: params.get('surface') ?? '',
  os: params.get('os') ?? '',
  framework: params.get('framework') ?? ''
});

async function visitsOf(source: TrafficSource, range: StatsRange): Promise<Visits | null> {
  const site = SITES.find((entry) => entry.id === FUNNEL_SITE);
  const query = { projectId: site?.projectId ?? '', since: `${range.from}${START_OF_DAY}`, until: `${range.to}${END_OF_DAY}` };

  try {
    const grains = Object.values(Grain);
    const results = await Promise.all(grains.map((by) => source.visits({ ...query, by })));

    if (results.some((result) => result.status !== TrafficStatus.Ok)) {
      return null;
    }

    return Object.fromEntries(grains.map((grain, index) => [grain, new Map((results[index] as { rows: { key: string; visitors: number }[] }).rows.map((row) => [row.key.slice(0, DAY_LENGTH), row.visitors]))])) as Visits;
  } catch {
    return null;
  }
}

export async function loadFunnel(source: UsageRowSource, range: StatsRange, params: URLSearchParams, traffic: TrafficSource, now: Date) {
  const filters = parseFunnelFilters(params);
  const rows = await included(source, await source.since(range.from), params);
  const visits = await visitsOf(traffic, range);

  return {
    funnel: buildFunnel(editorRows(rows), range, filters),
    visitFunnel: buildVisitFunnel(rows, visits, range, now.toISOString().slice(0, DAY_LENGTH)),
    filters,
    internal: internalState(params)
  };
}
