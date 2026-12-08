import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { openOrg } from '$lib/server/cli-auth';
import { Http } from '$lib/server/cloud/access';
import { Endpoint, refuseUnless } from '$lib/server/org-access';
import { projectsOf } from '$lib/server/projects/list';

export const GET: RequestHandler = async ({ request }) => {
  const opened = await openOrg(request);
  if (opened.error) {
    return opened.error;
  }

  const { supabase, orgId } = opened.call;
  const refusal = await refuseUnless(opened.call, Endpoint.ProjectsList);
  if (refusal) {
    return refusal;
  }


  return json({ projects: await projectsOf(orgId, supabase) }, { status: Http.Ok });
};
