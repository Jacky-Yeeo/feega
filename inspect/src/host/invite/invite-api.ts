import { InviteProblem, Problem } from './invite-problems';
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
const SITE_EDIT_PREFIX = '/site-edit';
const NOT_SIGNED_IN = 'not-signed-in';
const HTTP_UNAUTHORIZED = 401;
const HTTP_NOT_FOUND = 404;
const HTTP_SERVER_ERROR = 500;
const ALREADY = new Set(['already_invited', 'already_member']);

function problemOf(error: unknown, path: string): InviteProblem | null {
  const { status, failure } = error as { status?: number; failure?: string };
  if (error instanceof InviteProblem) {
    return error;
  }
  if (failure === NOT_SIGNED_IN) {
    return new InviteProblem(Problem.SignedOut);
  }
  if (status === undefined) {
    return new InviteProblem(Problem.Unreachable);
  }
  if (status === HTTP_NOT_FOUND && path.startsWith(SITE_EDIT_PREFIX)) {
    return new InviteProblem(Problem.NotAvailable);
  }
  if (status === HTTP_UNAUTHORIZED) {
    return new InviteProblem(Problem.SignedOut);
  }

  return status >= HTTP_SERVER_ERROR ? new InviteProblem(Problem.Unreachable) : null;
}

export function inviteApi(send: Call, base: string): InviteApi {
  const call: Call = async (verb, path, body) => {
    try {
      return await send(verb, path, body);
    } catch (error) {
      throw problemOf(error, path) ?? error;
    }
  };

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
