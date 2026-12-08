import { OrgAction } from '$lib/org-roles';
import type { RequestHandler } from './$types';
import { cloudRoute } from '$lib/server/cloud-vm/call';
import { asBearer, markPresence } from '$lib/server/projects/handlers';

export const POST: RequestHandler = (event) => cloudRoute((call, _url, body) => markPresence(asBearer(call.sessionToken, body), event.params.id), OrgAction.View)(event);
