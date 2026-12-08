import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { openOrg } from '$lib/server/cli-auth';
import { usableSites } from '$lib/server/site-edit/access';
import { Http } from '$lib/server/site-edit/handlers';
import { slugOf } from '$lib/server/site-edit/sites';

const sameRepo = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export const GET: RequestHandler = async ({ request, url }) => {
  const opened = await openOrg(request);
  if (opened.error) {
    return opened.error;
  }
  const repo = url.searchParams.get('repo') ?? '';
  const branch = url.searchParams.get('branch') ?? '';
  const { sites } = await usableSites(opened.call.supabase, opened.call.user.id);
  const ofRepo = sites.filter((site) => sameRepo(site.repo, repo));
  const site = ofRepo.find((one) => one.branch === branch) ?? ofRepo[0];

  return json({ ok: true, site: site ? { origin: site.origin, slug: slugOf(site.origin), orgId: site.orgId } : null }, { status: Http.Ok });
};
