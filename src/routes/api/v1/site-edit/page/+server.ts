import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { openSite } from '$lib/server/site-edit/access';
import { readFields } from '$lib/server/site-edit/handlers';

const MAX_TEXTS = 5000;

const textsOf = (value: unknown): string[] => (Array.isArray(value) ? value.filter((text): text is string => typeof text === 'string').slice(0, MAX_TEXTS) : []);

export const POST: RequestHandler = async ({ request }) => {
  const body = await request.json().catch(() => null);
  const { studio, error } = await openSite(request, body?.origin);
  if (error) {
    return error;
  }
  const route = typeof body?.route === 'string' && body.route.startsWith('/') ? body.route : '/';
  const reply = await readFields(studio.hub, studio.site, route, textsOf(body?.texts));

  return json(reply.body, { status: reply.status });
};
