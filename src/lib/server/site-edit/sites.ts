import { targetOf, type Target } from './handlers';

export type Site = Target & { origin: string };

export type OrgSite = Site & { orgId: string };

type SiteDb = { from: (table: string) => any };

const TABLE = 'org_sites';
const COLUMNS = '*';
export const ORIGIN = /^https?:\/\/[^/\s]{1,253}$/;

const ROOT = /^(?!\.\.?(?:\/|$))[\w.-]+(?:\/(?!\.\.?(?:\/|$))[\w.-]+)*$/;

export function siteOf(body: { origin?: unknown; repo?: unknown; branch?: unknown; root?: unknown } | null): Site | null {
  const target = targetOf(body?.repo, body?.branch);
  if (!target || typeof body?.origin !== 'string' || !ORIGIN.test(body.origin)) {
    return null;
  }
  if (body.root === undefined || body.root === '') {
    return { origin: body.origin, ...target };
  }

  return typeof body.root === 'string' && ROOT.test(body.root) ? { origin: body.origin, ...target, root: body.root } : null;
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
