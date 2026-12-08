import { json } from '@sveltejs/kit';
import type { SupabaseClient } from '@supabase/supabase-js';
import { can, OrgAction, type OrgRole } from '$lib/org-roles';
import { openOrg } from '$lib/server/cli-auth';
import type { Editor } from '@feega/site-text/service';
import { Http } from './handlers';
import { hubForOrg } from './live-hub';
import type { SiteHub } from './repo-port';
import { originOfAddress, sameSite } from '@feega/site-text/address';
import { sitesOf, type OrgSite } from './sites';

export const NOT_REGISTERED = 'This site is not registered for your team. Ask your agency to add it';

export type Membership = { orgId: string; role: OrgRole };

export type Studio = { site: OrgSite; role: OrgRole; userId: string; editor: Editor; hub: SiteHub | null; db: SupabaseClient };

export async function membershipsOf(db: SupabaseClient, userId: string): Promise<Membership[]> {
  const { data, error } = await db.from('orgs_members').select('org_id, role').eq('user_id', userId);
  if (error) {
    throw new Error(`memberships: ${error.message}`);
  }

  return (data ?? []).map((row: { org_id: string; role: OrgRole }) => ({ orgId: row.org_id, role: row.role }));
}

async function editorOf(db: SupabaseClient, user: { id: string; email?: string }): Promise<Editor> {
  const { data } = await db.from('profiles').select('name').eq('id', user.id).maybeSingle();
  const name = (data as { name?: string | null } | null)?.name?.trim();

  return { name: name || (user.email ?? user.id).split('@')[0], email: user.email ?? '' };
}

export const bodyOf = (request: Request): Promise<Record<string, unknown> | null> => request.json().catch(() => null);

export const refusal = (status: Http, error: string, extra: Record<string, unknown> = {}) => json({ ok: false, error, ...extra }, { status });

export async function usableSites(db: SupabaseClient, userId: string, action: OrgAction = OrgAction.UseStudio): Promise<{ sites: OrgSite[]; roles: Map<string, OrgRole> }> {
  const memberships = (await membershipsOf(db, userId)).filter(({ role }) => can(role, action));
  const roles = new Map(memberships.map(({ orgId, role }) => [orgId, role]));

  return { sites: await sitesOf(db, [...roles.keys()]), roles };
}

export async function openSite(request: Request, origin: unknown): Promise<{ studio: Studio; error?: undefined } | { studio?: undefined; error: Response }> {
  const opened = await openOrg(request);
  if (opened.error) {
    return { error: opened.error };
  }
  const { supabase, user } = opened.call;
  const wanted = originOfAddress(origin);
  if (!wanted) {
    return { error: refusal(Http.BadRequest, 'origin is required') };
  }
  const { sites, roles } = await usableSites(supabase, user.id);
  const site = sites.find((candidate) => sameSite(candidate.origin, wanted));
  if (!site) {
    return { error: refusal(Http.Forbidden, NOT_REGISTERED, { registered: false }) };
  }

  return { studio: { site, role: roles.get(site.orgId)!, userId: user.id, editor: await editorOf(supabase, user), hub: await hubForOrg(site.orgId), db: supabase } };
}
