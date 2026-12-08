import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { Http, orgRoleOf, reject } from '$lib/server/cloud/access';
import { allows, CloudAction, planOf } from '$lib/server/cloud/plan';
import { openOrg } from '$lib/server/cli-auth';
import { Endpoint, refuseUnless } from '$lib/server/org-access';

export const GET: RequestHandler = async ({ request }) => {
  const opened = await openOrg(request);
  if (opened.error) {
    return opened.error;
  }

  const { supabase, user, orgId } = opened.call;
  const role = await orgRoleOf(supabase, orgId, user.id);
  if (!role) {
    return reject('not_a_member', Http.Forbidden);
  }

  const refusal = await refuseUnless(opened.call, Endpoint.CloudPlan);
  if (refusal) {
    return refusal;
  }

  const plan = await planOf(supabase, orgId);

  return json({
    state: plan.state,
    editors: plan.editors,
    seats: plan.seats,
    shareLink: allows(plan, CloudAction.ShareLink, role),
    shareOrg: allows(plan, CloudAction.ShareOrg, role)
  });
};
