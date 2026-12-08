import { OrgAction } from '$lib/org-roles';
import { cloudApi } from '$lib/server/cloud-vm/api';
import { cloudRoute } from '$lib/server/cloud-vm/call';

export const POST = cloudRoute(cloudApi.bootFailure, OrgAction.View);
