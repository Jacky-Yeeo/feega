import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { bodyOf, openSite } from '$lib/server/site-edit/access';
import { reviewPending } from '$lib/server/site-edit/studio-handlers';

export const POST: RequestHandler = async ({ request }) => {
  const body = await bodyOf(request);
  const { studio, error } = await openSite(request, body?.origin);
  if (error) {
    return error;
  }
  const out = await reviewPending(studio, body);

  return json(out.body, { status: out.status });
};
