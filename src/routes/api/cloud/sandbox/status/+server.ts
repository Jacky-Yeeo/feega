import { OrgAction } from '$lib/org-roles';
import { cloudRoute } from '$lib/server/cloud-vm/call';
import { statusHandler } from '$lib/server/cloud-sandbox/handlers';

export const GET = cloudRoute((call, url) => statusHandler(call, { project: url.searchParams.get('project') }), OrgAction.View);
