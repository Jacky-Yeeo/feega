import type { RequestEvent } from '@sveltejs/kit';
import type { Db } from '$lib/server/db/client';
import { can, type OrgAction } from '$lib/org-roles';
import { listMemberships } from '$lib/server/repos/orgs';
import { chooseOrg, ORG_COOKIE } from '$lib/server/tenancy/context';

type Event = Pick<RequestEvent, 'locals' | 'cookies'>;

export async function teamOrgOf(event: Event, userId: string, action: OrgAction): Promise<string | null> {
  const db = (await event.locals.db()) as Db | null;
  if (!db) {
    return null;
  }
  const membership = chooseOrg(await listMemberships(db, userId), event.cookies.get(ORG_COOKIE) ?? null);

  return membership && can(membership.role, action) ? membership.org.id : null;
}
