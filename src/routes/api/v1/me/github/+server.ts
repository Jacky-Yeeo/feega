import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { bearerOf, ORG_PARAM } from '$lib/server/api/bearer-page';
import { githubStatusFor } from '$lib/server/github-account/status';
import { listMemberships } from '$lib/server/repos/orgs';
import { chooseOrg } from '$lib/server/tenancy/context';

const NO_TEAM = 404;

export const GET: RequestHandler = async ({ request, url }) => {
  const bearer = await bearerOf(request);
  if (bearer instanceof Response) {
    return bearer;
  }

  const membership = chooseOrg(await listMemberships(bearer.db, bearer.user.id), url.searchParams.get(ORG_PARAM));
  if (!membership) {
    return json({ error: 'no_team' }, { status: NO_TEAM });
  }

  return json(await githubStatusFor(bearer.db, membership.org.id, membership.role));
};
