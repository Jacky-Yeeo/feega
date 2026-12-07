import { cloudRoute } from '$lib/server/cloud-vm/call';
import { appHandler } from '$lib/server/cloud-sandbox/handlers';

export const POST = cloudRoute((call, _url, body) => appHandler(call, body));
