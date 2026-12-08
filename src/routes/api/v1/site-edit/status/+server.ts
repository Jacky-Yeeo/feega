import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { appOrigin } from '$lib/server/app-url';
import { openSite } from '$lib/server/site-edit/access';
import { Http } from '$lib/server/site-edit/handlers';
import { policyOf } from '$lib/server/site-edit/live-page';
import { checkSite } from '$lib/server/site-edit/site-status';

export const GET: RequestHandler = async ({ request, url }) => {
  const { studio, error } = await openSite(request, url.searchParams.get('origin'));
  if (error) {
    return error;
  }

  return json({ ok: true, ...(await checkSite(studio.site.origin, appOrigin(url), policyOf(process.env))) }, { status: Http.Ok });
};
