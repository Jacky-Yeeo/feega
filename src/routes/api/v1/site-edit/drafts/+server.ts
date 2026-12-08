import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { bodyOf, openSite } from '$lib/server/site-edit/access';
import { listDrafts, putDraft } from '$lib/server/site-edit/studio-handlers';

export const GET: RequestHandler = async ({ request, url }) => {
  const { studio, error } = await openSite(request, url.searchParams.get('origin'));
  if (error) {
    return error;
  }
  const out = await listDrafts(studio);

  return json(out.body, { status: out.status });
};

export const PUT: RequestHandler = async ({ request }) => {
  const body = await bodyOf(request);
  const { studio, error } = await openSite(request, body?.origin);
  if (error) {
    return error;
  }
  const out = await putDraft(studio, body);

  return json(out.body, { status: out.status });
};
