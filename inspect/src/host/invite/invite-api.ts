import type { AdminRequest, SiteTarget, TeamStatus } from './invite-run';

type Call = <T>(verb: string, path: string, body?: unknown) => Promise<T>;

export type InviteApi = {
  status: () => Promise<TeamStatus>;
  askAdmin: (request: AdminRequest) => Promise<void>;
  registerSite: (site: SiteTarget) => Promise<void>;
  putKeys: (origin: string, vars: { key: string; value: string }[]) => Promise<void>;
  invite: (orgId: string, email: string) => Promise<{ emailSent: boolean }>;
  origin: string;
  connectUrl: string;
  studioUrl: (origin: string) => string;
};

const CONNECT_PATH = '/api/cloud/github?next=%2Fapp%2Fstudios';
const CONTENT_EDITOR = 'content_editor';
const ALREADY = new Set(['already_invited', 'already_member']);

export function inviteApi(call: Call, base: string): InviteApi {
  return {
    status: async () => {
      const { orgId, role, github } = await call<TeamStatus>('GET', '/site-edit/invite-status');

      return { orgId, role, github };
    },
    askAdmin: async (request) => void (await call('POST', '/site-edit/admin-requests', request)),
    registerSite: async (site) => void (await call('PUT', '/site-edit/sites', site)),
    putKeys: async (origin, vars) => void (await call('PUT', '/site-edit/invite-keys', { origin, vars })),
    invite: async (orgId, email) => {
      try {
        const sent = await call<{ email_sent?: boolean }>('POST', `/orgs/${orgId}/team`, { op: 'invite', email, role: CONTENT_EDITOR });

        return { emailSent: sent.email_sent !== false };
      } catch (error) {
        if (ALREADY.has((error as Error).message)) {
          return { emailSent: true };
        }
        throw error;
      }
    },
    origin: base,
    connectUrl: `${base}${CONNECT_PATH}`,
    studioUrl: (origin) => `${base}/studio/${new URL(origin).host}`
  };
}
