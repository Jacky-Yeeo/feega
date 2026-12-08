import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { bodyOf, openSite } from '$lib/server/site-edit/access';
import { putLocalKeys } from '$lib/server/site-edit/invite-flow';
import { realVault } from '$lib/server/site-edit/vault';

export const PUT: RequestHandler = async ({ request }) => {
  const body = await bodyOf(request);
  const { studio, error } = await openSite(request, body?.origin);
  if (error) {
    return error;
  }
  const out = await putLocalKeys(studio, body, realVault());

  return json(out.body, { status: out.status });
};
