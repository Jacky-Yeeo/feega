import type { PresenceBody, ProjectFacts } from '../../../packages/project-sync/src/sync';
import type { ShareVisibility } from './share-port';
import { githubMenuOf, githubSettingsUrl } from './github-account';
import { inviteApi } from './invite/invite-api';
import { Surface } from '@feega/site-text/service';
import type { TeamApi, TeamDraft } from './content/team-mode';
import { teamPageUrl, type Team } from './teams';
import type { InviteResult, ProfileView } from './onboarding-profile';

export const CLOUD_BASE = 'https://oh.feega.app';

const HTTP_UNAUTHORIZED = 401;
const HTTP_PAYMENT_REQUIRED = 402;
const PLAN_REQUIRED = 'plan_required';
const SEATS_EXHAUSTED = 'seats_exhausted';
const SEATS_REQUIRED = 'seats_required';
const TEAM_REQUIRED = 'team_required';
const BILLING_PATH = '/app/settings/billing';

export enum VisitorRole {
  Viewer = 'viewer',
  Editor = 'editor',
  Client = 'client'
}

export enum CloudFailure {
  NotSignedIn = 'not-signed-in',
  PlanRequired = 'plan-required',
  SeatsExhausted = 'seats-exhausted',
  SeatsRequired = 'seats-required',
  TeamRequired = 'team-required',
  Http = 'http'
}

export class CloudError extends Error {
  constructor(
    readonly failure: CloudFailure,
    message: string,
    readonly status?: number
  ) {
    super(message);
  }
}

export type CloudComment = {
  id: string;
  sessionId: string;
  authorId: string;
  authorName: string;
  body: string;
  selector: string;
  sourceFile: string;
  sourceLine: number;
  sourceCol: number;
  parentId: string | null;
  revisionId?: string | null;
  createdAt: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
};

export type CommentDraft = { body: string; selector: string; sourceFile: string; sourceLine: number; sourceCol: number; parentId?: string };

export type RevisionChange = { file: string; prop: string; value: string };

export type ReviewStatus = 'open' | 'changes_requested' | 'approved';

export type RevisionVerdict = { reviewerId: string; reviewerName: string; verdict: 'approved' | 'changes_requested'; note: string | null; decidedAt: string };

export type CloudRevision = { id: string; sessionId: string; number: number; authorId: string; summary: string; changes: RevisionChange[]; createdAt: string; verdicts: RevisionVerdict[]; status: ReviewStatus };

export type CloudRevisions = { status: ReviewStatus; revisions: CloudRevision[] };

export type CloudReview = { status: ReviewStatus; revision: CloudRevision | null; openComments: CloudComment[] };

export type ProFile = { path: string; content: string };

export type CloudPlan = { state: string; editors: number; seats: number; shareLink: boolean; shareOrg: boolean };

export type StartedSession = { id: string; url: string; hostToken: string; expiresAt: string };

export type LiveSession = { id: string; url: string; projectName: string; hostName: string; startedAt: string; expiresAt: string; status: string };


export type CloudDeps = { base?: string; token: () => Promise<string | null>; fetch?: typeof fetch };

export type CloudApi = ReturnType<typeof cloudApi>;

enum Verb {
  Get = 'GET',
  Post = 'POST',
  Patch = 'PATCH',
  Put = 'PUT',
  Delete = 'DELETE'
}

const verbOf = (name: string): Verb => Object.values(Verb).find((verb) => verb === name) ?? Verb.Get;

export function cloudApi({ base = CLOUD_BASE, token, fetch: send = fetch }: CloudDeps) {
  async function call<T>(verb: Verb, path: string, body?: unknown): Promise<T> {
    const bearer = await token();
    if (!bearer) {
      throw new CloudError(CloudFailure.NotSignedIn, 'not signed in to Feega');
    }
    const response = await send(`${base}/api/v1${path}`, {
      method: verb,
      headers: { authorization: `Bearer ${bearer}`, ...(body !== undefined && { 'content-type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const payload = (await response.json().catch(() => ({}))) as { error?: string; message?: string };
    if (payload.error === SEATS_EXHAUSTED) {
      throw new CloudError(CloudFailure.SeatsExhausted, 'No editor seats left', response.status);
    }
    if (payload.error === SEATS_REQUIRED) {
      throw new CloudError(CloudFailure.SeatsRequired, `Live share is part of Feega Cloud. Upgrade at ${base}${BILLING_PATH}`, response.status);
    }
    if (payload.error === TEAM_REQUIRED) {
      throw new CloudError(CloudFailure.TeamRequired, 'Sharing with collaborators only needs a Feega Cloud team', response.status);
    }
    if (response.status === HTTP_PAYMENT_REQUIRED || payload.error === PLAN_REQUIRED) {
      throw new CloudError(CloudFailure.PlanRequired, 'Feega Cloud needs a paid plan', response.status);
    }
    if (response.status === HTTP_UNAUTHORIZED) {
      throw new CloudError(CloudFailure.NotSignedIn, 'not signed in to Feega', response.status);
    }
    if (!response.ok) {
      throw new CloudError(CloudFailure.Http, payload.message ?? payload.error ?? `request failed (${response.status})`, response.status);
    }
    return payload as T;
  }

  const commentsPath = (id: string) => `/sessions/${id}/comments`;

  const SITE_EDIT = '/site-edit';

  const siteEdit: TeamApi = {
    match: async (repo, branch) => {
      const { site } = await call<{ site: { origin: string; slug: string } | null }>(Verb.Get, `${SITE_EDIT}/sites/match?${new URLSearchParams({ repo, branch })}`);

      return site && { origin: site.origin, slug: site.slug };
    },
    drafts: async (origin) => (await call<{ drafts: TeamDraft[] }>(Verb.Get, `${SITE_EDIT}/drafts?${new URLSearchParams({ origin })}`)).drafts,
    saveDraft: async (origin, route, original, text) => void (await call<unknown>(Verb.Put, `${SITE_EDIT}/drafts`, { origin, route, original, text })),
    publish: async (origin, routes) => void (await call<unknown>(Verb.Post, `${SITE_EDIT}/publish`, { origin, routes, surface: Surface.Editor })),
    schedule: async (origin, runAt) => void (await call<unknown>(Verb.Post, `${SITE_EDIT}/schedules`, { origin, runAt, surface: Surface.Editor }))
  };

  return {
    startSession: (projectName: string, visitorRole: VisitorRole, visibility: ShareVisibility, teamProjectId?: string, repo?: string) => call<StartedSession>(Verb.Post, '/sessions', { projectName, visitorRole, visibility, ...(teamProjectId && { teamProjectId }), ...(teamProjectId && repo && { repo }) }),
    profileName: async () => (await call<{ name?: string }>(Verb.Get, '/me/profile')).name,
    githubUrl: githubSettingsUrl(base),
    github: async () => githubMenuOf(await call<{ state?: string; login?: string | null }>(Verb.Get, '/me/github'), base),
    teamUrl: teamPageUrl(base),
    invite: inviteApi((verb, path, body) => call(verbOf(verb), path, body), base),
    siteEdit,
    onboarding: () => call<ProfileView>(Verb.Get, '/me/onboarding'),
    answerOnboarding: (input: { role: string; audience: string; other?: string }) => call<ProfileView>(Verb.Put, '/me/onboarding', input),
    skipOnboarding: () => call<ProfileView>(Verb.Post, '/me/onboarding', {}),
    inviteTeam: async (orgId: string, email: string, role: string): Promise<InviteResult> => {
      await call<unknown>(Verb.Post, `/orgs/${orgId}/team`, { op: 'invite', email, role });

      return { email, ok: true };
    },
    teams: async () => (await call<{ orgs: Team[] }>(Verb.Get, '/orgs')).orgs,
    chooseTeam: (orgId: string) => call<unknown>(Verb.Put, '/orgs/active', { org_id: orgId }),
    cloudPlan: () => call<CloudPlan>(Verb.Get, '/cloud/plan'),
    closeSession: (id: string) => call<{ snapshotUploadUrl: string }>(Verb.Post, `/sessions/${id}/close`),
    removeMember: (id: string, userId: string) => call<unknown>(Verb.Delete, `/sessions/${id}/members/${userId}`),
    heartbeat: (id: string) => call<{ ok: boolean }>(Verb.Post, `/sessions/${id}/heartbeat`),
    liveSessions: async () => (await call<{ sessions: LiveSession[] }>(Verb.Get, '/sessions?status=live')).sessions,
    snapshot: (id: string, name: string) => call<{ url: string }>(Verb.Post, `/sessions/${id}/snapshots`, { name }),
    comments: async (id: string, openOnly: boolean) => (await call<{ comments: CloudComment[] }>(Verb.Get, `${commentsPath(id)}${openOnly ? '?open=1' : ''}`)).comments,
    addComment: (id: string, draft: CommentDraft, as?: string) => call<CloudComment>(Verb.Post, commentsPath(id), { ...draft, ...(as && { as }) }),
    resolve: (id: string, commentId: string, note?: string) => call<CloudComment>(Verb.Patch, `${commentsPath(id)}/${commentId}`, { resolved: true, ...(note && { note }) }),
    revisions: (id: string) => call<CloudRevisions>(Verb.Get, `/sessions/${id}/revisions`),
    publishRevision: (id: string, summary: string, changes: RevisionChange[]) => call<{ id: string; number: number }>(Verb.Post, `/sessions/${id}/revisions`, { summary, changes }),
    review: (id: string) => call<CloudReview>(Verb.Get, `/sessions/${id}/review`),
    setMember: (id: string, userId: string, role: VisitorRole) => call<unknown>(Verb.Post, `/sessions/${id}/members/${userId}`, { role }),
    projectSeen: (facts: ProjectFacts) => call<{ id: string }>(Verb.Post, '/projects/seen', facts),
    projectPresence: (id: string, body: PresenceBody) => call<{ ok: boolean }>(Verb.Post, `/projects/${id}/presence`, body),
    libraryPro: async (id: string, framework: string) => (await call<{ files: ProFile[] }>(Verb.Get, `/library/pro/${id}?framework=${framework}`)).files
  };
}
