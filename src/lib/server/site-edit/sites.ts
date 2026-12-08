import { originOfAddress, sameSite } from '@feega/site-text/address';
import { targetOf, type Target } from './handlers';

export type Site = Target & { origin: string };

export type OrgSite = Site & { orgId: string };

type SiteDb = { from: (table: string) => any };

const TABLE = 'org_sites';
const COLUMNS = '*';

const ROOT = /^(?!\.\.?(?:\/|$))[\w.-]+(?:\/(?!\.\.?(?:\/|$))[\w.-]+)*$/;

export function siteOf(body: { origin?: unknown; repo?: unknown; branch?: unknown; root?: unknown } | null): Site | null {
  const target = targetOf(body?.repo, body?.branch);
  const origin = originOfAddress(body?.origin);
  if (!target || !origin) {
    return null;
  }
  if (body?.root === undefined || body.root === '') {
    return { origin, ...target };
  }

  return typeof body.root === 'string' && ROOT.test(body.root) ? { origin, ...target, root: body.root } : null;
}

export type SiteEdit = { site: Site; previous?: unknown };

export function editOf(body: (Parameters<typeof siteOf>[0] & { previous?: unknown }) | null): SiteEdit | null {
  const site = siteOf(body);

  return site && { site, previous: body?.previous };
}

export const slugOf = (origin: string): string => new URL(origin).host;

export async function sitesOf(db: SiteDb, orgIds: string[]): Promise<OrgSite[]> {
  if (orgIds.length === 0) {
    return [];
  }
  const { data, error } = await db.from(TABLE).select(COLUMNS).in('org_id', orgIds);
  if (error) {
    throw new Error(`org sites: ${error.message}`);
  }

  return (data ?? []).map((row: { org_id: string; origin: string; repo: string; branch: string; root?: string | null }) => ({ orgId: row.org_id, origin: row.origin, repo: row.repo, branch: row.branch, ...(row.root && { root: row.root }) }));
}

export async function saveSite(db: SiteDb, who: { userId: string; orgId: string }, site: Site): Promise<void> {
  const row = { org_id: who.orgId, created_by: who.userId, ...site, updated_at: new Date().toISOString() };
  const { error } = await db.from(TABLE).upsert(row, { onConflict: 'org_id,origin' });
  if (error) {
    throw new Error(`org sites: ${error.message}`);
  }
}

const SCHEDULED = 'scheduled';
const CANCELLED = 'cancelled';
const DEPENDENTS = ['site_drafts', 'site_schedules'];

export const registeredAs = (sites: OrgSite[], orgId: string, address: unknown): OrgSite | undefined => {
  const origin = originOfAddress(address);

  return origin ? sites.find((site) => site.orgId === orgId && sameSite(site.origin, origin)) : undefined;
};

async function must(done: PromiseLike<{ error: { message: string } | null }>): Promise<void> {
  const { error } = await done;
  if (error) {
    throw new Error(`org sites: ${error.message}`);
  }
}

export async function moveSite(db: SiteDb, orgId: string, from: string, to: string): Promise<void> {
  for (const table of DEPENDENTS) {
    await must(db.from(table).update({ origin: to }).eq('org_id', orgId).eq('origin', from));
  }
  await must(db.from(TABLE).delete().eq('org_id', orgId).eq('origin', from));
}

export async function removeSite(db: SiteDb, orgId: string, origin: string): Promise<void> {
  await must(db.from('site_drafts').delete().eq('org_id', orgId).eq('origin', origin));
  await must(db.from('site_schedules').update({ status: CANCELLED, finished_at: new Date().toISOString() }).eq('org_id', orgId).eq('origin', origin).eq('status', SCHEDULED));
  await must(db.from(TABLE).delete().eq('org_id', orgId).eq('origin', origin));
}
