import { env } from '$env/dynamic/private';
import { stripe } from '$lib/server/stripe';
import type { AdminPage } from '$lib/admin/pages';
import type { BillingSource } from './billing-metrics';
import { stripeBilling, type StripeReader } from './billing-stripe';
import { collabDb } from './collab-db';
import { isMissingFunction, withFallback } from './fallback';
import { growthPaged, growthSql } from './growth-db';
import { sandboxStore } from '$lib/server/cloud-sandbox/ledger-db';
import { sandboxDb } from '$lib/server/cloud-sandbox/service-db';
import { pageCache } from './page-cache';
import type { SandboxCostSource } from './sandbox-cost';
import { loadAdminPage } from './stats-page';
import { insightsPaged, insightsSql, statsDb } from './stats-db';
import { projectsPaged, projectsSql } from './projects-db';
import type { StatsRange } from './stats-range';
import { TRAFFIC_TOKEN_ENV } from './traffic-sites';
import { vercelTraffic, type TrafficSource } from './traffic-vercel';
import { memoizeSource } from './ttl-cache';

const SOURCE_TTL_MS = 60_000;

const liveSandbox: SandboxCostSource = {
  sessionsSince: async (sinceMs) =>
    (await sandboxStore(sandboxDb()).allSessionsSince(sinceMs)).map(({ orgId, startedAtMs, stoppedAtMs, costMicros, costIsWorstCase }) => ({ orgId, startedAtMs, stoppedAtMs, costMicros, costIsWorstCase }))
};

const stats = memoizeSource(statsDb, SOURCE_TTL_MS);
const insights = withFallback(insightsSql, insightsPaged, isMissingFunction);
const growth = memoizeSource(withFallback(growthSql, growthPaged, isMissingFunction), SOURCE_TTL_MS);
const projects = memoizeSource(withFallback(projectsSql, projectsPaged, isMissingFunction), SOURCE_TTL_MS);
const cached = pageCache();

let reader: BillingSource | null = null;

const liveBilling: BillingSource = {
  snapshot: () => {
    reader ??= stripeBilling(stripe() as unknown as StripeReader);
    return reader.snapshot();
  }
};

let visits: TrafficSource | null = null;

export const liveTraffic: TrafficSource = {
  visits: (query) => {
    visits ??= vercelTraffic({ token: env[TRAFFIC_TOKEN_ENV], fetcher: fetch });
    return visits.visits(query);
  }
};

export const adminPageLoad = (page: AdminPage) => async ({ parent, url }: { parent: () => Promise<{ range: StatsRange }>; url: URL }) => {
  const { range } = await parent();
  const sources = { stats, insights, growth, billing: liveBilling, projects, traffic: liveTraffic, sandbox: liveSandbox, collab: collabDb, search: url.search };

  return cached(page, range, url.search, () => loadAdminPage(page, range, { ...sources, now: new Date() }));
};
