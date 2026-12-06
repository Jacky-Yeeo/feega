import type { StartedSession } from '../../inspect/src/host/cloud-api';
import type { ShareApi } from '../../inspect/src/host/share/share-host';

export type AttachedShare = { sid: string; hostToken: string; url: string; expiresAt: string; project?: string };

const HOST_NAME = 'Feega Cloud';

export const shareApiOf = <Api extends ShareApi>(attached: AttachedShare | null, real: Api): Api => (attached ? { ...real, ...attachedShareApi(attached) } : real);

export function attachedShareApi({ sid, hostToken, url, expiresAt }: AttachedShare): ShareApi {
  const session: StartedSession = { id: sid, url, hostToken, expiresAt };

  return {
    startSession: async () => session,
    heartbeat: async () => ({ ok: true }),
    closeSession: async () => ({ snapshotUploadUrl: '' }),
    setMember: async () => undefined,
    cloudPlan: async () => ({ state: 'sandbox', editors: 0, seats: 0, shareLink: true, shareOrg: true }),
    profileName: async () => HOST_NAME
  };
}
