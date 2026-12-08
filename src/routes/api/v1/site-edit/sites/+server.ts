import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { can, OrgAction } from '$lib/org-roles';
import { openOrg } from '$lib/server/cli-auth';
import { adoptTeamGrant } from '$lib/server/github-account/team-live';
import { orgConnectionOf } from '$lib/server/repos/github-connections';
import { membershipsOf, refusal, usableSites } from '$lib/server/site-edit/access';
import { Http } from '$lib/server/site-edit/handlers';
import { isPublicHost, policyOf, HostPolicy } from '$lib/server/site-edit/live-page';
import { saveSite, siteOf, slugOf } from '$lib/server/site-edit/sites';

const NOT_ADMIN = 'Only an owner or admin registers sites';
const PRIVATE_HOST = 'This site address is not reachable from Feega';

export const GET: RequestHandler = async ({ request }) => {
  const opened = await openOrg(request);
  if (opened.error) {
    return opened.error;
  }
  const { supabase, user } = opened.call;
  const { sites, roles } = await usableSites(supabase, user.id);
  const managed = [...roles].filter(([, role]) => can(role, OrgAction.ManageSites)).map(([orgId]) => orgId);
  const seeing = [...roles].filter(([, role]) => can(role, OrgAction.Edit)).map(([orgId]) => orgId);
  const connections = await Promise.all(
    seeing.map(async (orgId) => {
      managed.includes(orgId) && (await adoptTeamGrant(orgId));

      return [orgId, await orgConnectionOf(supabase, orgId)] as const;
    })
  );

  return json(
    {
      ok: true,
      sites: sites.map((site) => ({ origin: site.origin, slug: slugOf(site.origin), orgId: site.orgId, ...(managed.includes(site.orgId) && { repo: site.repo, branch: site.branch }) })),
      teams: connections.map(([orgId, connection]) => ({ orgId, canManage: managed.includes(orgId), github: connection ? { login: connection.login, avatar: connection.avatar } : null }))
    },
    { status: Http.Ok }
  );
};

export const PUT: RequestHandler = async ({ request }) => {
  const opened = await openOrg(request);
  if (opened.error) {
    return opened.error;
  }
  const { supabase, user, orgId } = opened.call;
  const role = (await membershipsOf(supabase, user.id)).find((membership) => membership.orgId === orgId)?.role;
  if (!role || !can(role, OrgAction.ManageSites)) {
    return refusal(Http.Forbidden, NOT_ADMIN);
  }
  const site = siteOf(await request.json().catch(() => null));
  if (!site) {
    return refusal(Http.BadRequest, 'origin, repo and branch are required');
  }
  if (policyOf(process.env) === HostPolicy.PublicOnly && !isPublicHost(new URL(site.origin).host)) {
    return refusal(Http.BadRequest, PRIVATE_HOST);
  }
  await saveSite(supabase, { userId: user.id, orgId }, site);

  return json({ ok: true }, { status: Http.Ok });
};
