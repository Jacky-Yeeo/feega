import { env } from '$env/dynamic/private';
import type { RequestHandler } from './$types';
import { deleteHandler, listHandler, putHandler } from '$lib/server/cloud-env/handlers';
import { envDb } from '$lib/server/cloud-env/service-db';

const context = { env, db: envDb };

export const GET: RequestHandler = ({ request, params }) => listHandler(request, params.id, context);

export const PUT: RequestHandler = ({ request, params }) => putHandler(request, params.id, context);

export const DELETE: RequestHandler = ({ request, params }) => deleteHandler(request, params.id, context);
