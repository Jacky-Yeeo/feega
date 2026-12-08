import { OrgAction } from '$lib/org-roles';
import { cloudRoute } from '$lib/server/cloud-vm/call';
import { asBearer, markSeen } from '$lib/server/projects/handlers';

export const POST = cloudRoute((call, _url, body) => markSeen(asBearer(call.sessionToken, body)), OrgAction.View);
