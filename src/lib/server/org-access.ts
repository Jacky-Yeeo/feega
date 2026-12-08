import type { SupabaseClient } from '@supabase/supabase-js';
import { json } from '@sveltejs/kit';
import { can, OrgAction, OrgRoleName, type OrgRole } from '$lib/org-roles';
import type { Db } from '$lib/server/db/client';
import { listMemberships, type Membership } from '$lib/server/repos/orgs';
import { chooseOrg } from '$lib/server/tenancy/context';

const FORBIDDEN = 403;
const STUDIO_PATH = '/studio';

export enum Endpoint {
  ProjectsList = 'projects_list',
  ProjectsSeen = 'projects_seen',
  ProjectPresence = 'project_presence',
  CloudPlan = 'cloud_plan',
  LibraryPro = 'library_pro'
}

export const ACTION_OF: Record<Endpoint, OrgAction> = {
  [Endpoint.ProjectsList]: OrgAction.View,
  [Endpoint.ProjectsSeen]: OrgAction.View,
  [Endpoint.ProjectPresence]: OrgAction.View,
  [Endpoint.CloudPlan]: OrgAction.View,
  [Endpoint.LibraryPro]: OrgAction.View
};

type Call = { supabase: SupabaseClient; orgId: string; user: { id: string } };

async function roleOf({ supabase, orgId, user }: Call): Promise<OrgRole | null> {
  const { data } = await supabase.from('orgs_members').select('role').eq('org_id', orgId).eq('user_id', user.id).maybeSingle();

  return (data as { role: OrgRole } | null)?.role ?? null;
}

export async function refuseUnless(call: Call, endpoint: Endpoint): Promise<Response | null> {
  const role = await roleOf(call);
  if (role && can(role, ACTION_OF[endpoint])) {
    return null;
  }

  const body = { error: 'role_forbidden', role, ...(role === OrgRoleName.ContentEditor && { studio: STUDIO_PATH }) };

  return json(body, { status: FORBIDDEN });
}

export async function sendsToStudio(db: Db, userId: string, chosenOrgId: string | null, list: (db: Db, userId: string) => Promise<Membership[]> = listMemberships): Promise<boolean> {
  const membership = chooseOrg(await list(db, userId), chosenOrgId);

  return !!membership && !can(membership.role, OrgAction.View) && can(membership.role, OrgAction.UseStudio);
}
