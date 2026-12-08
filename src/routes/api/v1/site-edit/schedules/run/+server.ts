import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { cronAuthorized } from '$lib/server/cron-auth';
import { hubForOrg } from '$lib/server/site-edit/live-hub';
import { runDue } from '$lib/server/site-edit/schedule-run';
import { scheduleDb } from '$lib/server/site-edit/service-db';

const UNAUTHORIZED = 401;

export const GET: RequestHandler = async ({ request }) => {
  if (!cronAuthorized(request)) {
    return new Response('Unauthorized', { status: UNAUTHORIZED });
  }

  return json(await runDue({ db: scheduleDb(), hubFor: hubForOrg, now: () => new Date() }));
};
