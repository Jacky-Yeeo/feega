import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { openOrg } from '$lib/server/cli-auth';
import { appOrigin } from '$lib/server/app-url';
import { bodyOf, Http, orgRoleOf, refusePlan, reject } from '$lib/server/cloud/access';
import { planOf, refusalFor, SHARE_ACTION } from '$lib/server/cloud/plan';
import { visitorOrigin } from '$lib/server/cloud/hosts';
import { dbNotifyStore } from '$lib/server/cloud/notify-db';
import { notifySessionShared, vapidFromEnv } from '$lib/server/cloud/notify';
import { liveSessions, namesOf, startSession, Visibility, type VisitorRole } from '$lib/server/cloud/sessions';
import { relayKey } from '$lib/server/cloud/relay-key';
import { Audience, signToken } from '$lib/server/cloud/token';
import { can, OrgAction } from '$lib/org-roles';
import { BINDING_MISMATCH, MISMATCH_MESSAGE, Binding, bindingOf, boundProject } from '$lib/server/projects/binding';
import { liveRepoAccess } from '$lib/server/projects/repo-access-github';
import { proven } from '$lib/server/projects/repo-proof';
import { isProjectId } from '$lib/server/projects/validate';

const PROJECT_NAME_MAX_CHARS = 200;
const REPO_MAX_CHARS = 200;
const VISITOR_ROLES: readonly string[] = ['viewer', 'editor'];
const VISIBILITIES: readonly string[] = Object.values(Visibility);
const MS_PER_SECOND = 1000;
const LIVE_STATUS = 'live';

export const POST: RequestHandler = async ({ request, url }) => {
  const opened = await openOrg(request);
  if (opened.error) {
    return opened.error;
  }

  const { supabase, user, orgId } = opened.call;
  const body = await bodyOf(request);
  const projectName = typeof body.projectName === 'string' ? body.projectName.trim() : '';
  if (!projectName || projectName.length > PROJECT_NAME_MAX_CHARS) {
    return reject('invalid_project_name', Http.BadRequest);
  }
  if (typeof body.visitorRole !== 'string' || !VISITOR_ROLES.includes(body.visitorRole)) {
    return reject('invalid_visitor_role', Http.BadRequest);
  }

  const visibility = body.visibility ?? Visibility.Link;
  if (typeof visibility !== 'string' || !VISIBILITIES.includes(visibility)) {
    return reject('invalid_visibility', Http.BadRequest);
  }

  const teamProjectId = body.teamProjectId ?? null;
  if (teamProjectId !== null && (typeof teamProjectId !== 'string' || !isProjectId(teamProjectId))) {
    return reject('invalid_project', Http.BadRequest);
  }

  const repo = typeof body.repo === 'string' && body.repo.length <= REPO_MAX_CHARS ? body.repo.trim() || null : null;

  const role = await orgRoleOf(supabase, orgId, user.id);
  if (!role || !can(role, OrgAction.Edit)) {
    return reject('view_only', Http.Forbidden);
  }

  const project = teamProjectId && (await boundProject(supabase, orgId, teamProjectId));
  const binding = project ? await proven(bindingOf(project, { userId: user.id, repo }), project, orgId, liveRepoAccess()) : Binding.Unbound;
  if (binding === Binding.Mismatch) {
    return json({ error: BINDING_MISMATCH, message: MISMATCH_MESSAGE }, { status: Http.Conflict });
  }

  const plan = await planOf(supabase, orgId);
  const refusal = refusalFor(plan, SHARE_ACTION[visibility as Visibility], role);
  if (refusal) {
    return refusePlan(refusal, plan);
  }

  const secret = relayKey();
  if (!secret) {
    return reject('relay_not_configured', Http.ServerError);
  }

  const session = await startSession(supabase, { orgId, hostId: user.id, projectName, visitorRole: body.visitorRole as VisitorRole, visibility: visibility as Visibility, teamProjectId: project && binding === Binding.Bound ? project.id : null, now: new Date() });
  const hostToken = await signToken(
    { sid: session.id, role: 'host', sub: user.id, org: orgId, exp: Math.floor(new Date(session.expires_at).getTime() / MS_PER_SECOND), aud: Audience.Host },
    secret
  );

  const hostName = (await namesOf(supabase, [user.id])).get(user.id) ?? 'Someone';
  await notifySessionShared({ store: dbNotifyStore, keys: vapidFromEnv() }, session, hostName, appOrigin(url)).catch(() => 0);

  return json({ id: session.id, url: visitorOrigin(session.id), hostToken, expiresAt: session.expires_at }, { status: Http.Created });
};

export const GET: RequestHandler = async ({ request, url }) => {
  const opened = await openOrg(request);
  if (opened.error) {
    return opened.error;
  }

  const { supabase, orgId } = opened.call;
  const status = url.searchParams.get('status') ?? LIVE_STATUS;
  if (status !== LIVE_STATUS) {
    return reject('unsupported_status', Http.BadRequest);
  }

  const sessions = await liveSessions(supabase, orgId, new Date());

  return json({
    sessions: sessions.map(({ row, hostName }) => ({
      id: row.id,
      url: visitorOrigin(row.id),
      projectName: row.project_name,
      hostName,
      startedAt: row.started_at,
      expiresAt: row.expires_at,
      status: row.status
    }))
  });
};
