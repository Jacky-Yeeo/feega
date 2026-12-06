import { env } from '$env/dynamic/private';
import type { RequestHandler } from './$types';
import { deleteHandler, listHandler, putHandler } from '$lib/server/cloud-env/handlers';

export const GET: RequestHandler = ({ request, params }) => listHandler(request, params.id, env);

export const PUT: RequestHandler = ({ request, params }) => putHandler(request, params.id, env);

export const DELETE: RequestHandler = ({ request, params }) => deleteHandler(request, params.id, env);
