import { OrgAction } from '$lib/org-roles';
import { cloudApi } from '$lib/server/cloud-vm/api';
import { cloudRoute } from '$lib/server/cloud-vm/call';

export const GET = cloudRoute(cloudApi.connect, OrgAction.View);
