import { AdminPage } from '$lib/admin/pages';
import { pageCache } from './page-cache';
import type { StatsRange } from './stats-range';
import { loadErrors } from './stats-errors';
import { loadFunnel } from './stats-funnel';
import { loadSources } from './stats-sources';
import { memoizeSource } from './ttl-cache';
import { liveTraffic } from './stats-live';
import { usageRowsDb } from './usage-rows-db';

const SOURCE_TTL_MS = 60_000;

const rows = memoizeSource(usageRowsDb, SOURCE_TTL_MS);
const cached = pageCache();

type Event = { parent: () => Promise<{ range: StatsRange }>; url: URL };

export const funnelPageLoad = async ({ parent, url }: Event) => {
  const { range } = await parent();

  return cached(AdminPage.Funnel, range, url.search, () => loadFunnel(rows, range, url.searchParams, liveTraffic, new Date()));
};

export const errorsPageLoad = async ({ parent, url }: Event) => {
  const { range } = await parent();

  return cached(AdminPage.Errors, range, url.search, async () => ({ ...(await loadErrors(rows, range, url.searchParams)), range }));
};

export const sourcesPageLoad = async ({ parent, url }: Event) => {
  const { range } = await parent();

  return cached(AdminPage.Sources, range, url.search, async () => ({ ...(await loadSources(rows, range, url.searchParams)), range }));
};

export const timelineSource = rows;
