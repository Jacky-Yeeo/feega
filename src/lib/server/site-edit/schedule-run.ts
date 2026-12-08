import type { SupabaseClient } from '@supabase/supabase-js';
import { Http } from './handlers';
import { publishChanges } from './publish';
import type { SiteHub } from './repo-port';
import { claimDue, ScheduleStatus, settleSchedule } from './schedules';
import { sitesOf } from './sites';

export type RunDeps = { db: SupabaseClient; hubFor: (orgId: string) => Promise<SiteHub | null>; now: () => Date };

export type Ran = { published: number; failed: number };

const SITE_GONE = 'The site is no longer registered';
const CRASHED = 'Publishing failed. Try again or publish by hand';

async function runOne(deps: RunDeps, job: Awaited<ReturnType<typeof claimDue>>[number]): Promise<string | null> {
  const site = (await sitesOf(deps.db, [job.orgId])).find((candidate) => candidate.origin === job.origin);
  if (!site) {
    return SITE_GONE;
  }
  const hub = await deps.hubFor(job.orgId);
  const reply = await publishChanges({ db: deps.db, hub, scope: site, editor: job.by, surface: job.surface }, job.snapshot);

  return reply.status === Http.Ok ? null : String(reply.body.error ?? CRASHED);
}

export async function runDue(deps: RunDeps): Promise<Ran> {
  const ran: Ran = { published: 0, failed: 0 };
  for (const job of await claimDue(deps.db, deps.now())) {
    const reason = await runOne(deps, job).catch((error: unknown) => (console.error('scheduled publish', job.id, error), CRASHED));
    await settleSchedule(deps.db, job.id, reason === null ? ScheduleStatus.Published : ScheduleStatus.Failed, reason ?? undefined);
    ran[reason === null ? 'published' : 'failed'] += 1;
  }

  return ran;
}
