import type { SupabaseClient } from '@supabase/supabase-js';
import { json } from '@sveltejs/kit';
import { can, OrgAction } from '$lib/org-roles';
import { openOrg, type Signed } from '$lib/server/cli-auth';
import { Http, orgRoleOf, reject } from '$lib/server/cloud/access';
import { planOf, SANDBOX_ALLOWANCE } from '$lib/server/cloud/plan';
import type { CloudCall } from '$lib/server/cloud-vm/api';
import { asBearer } from '$lib/server/projects/handlers';
import { isProjectId } from '$lib/server/projects/validate';
import type { Account } from './abuse';
import { sandboxDeps } from './deps';
import { githubFactsOf } from './github-facts';
import { chosenAppOf } from './bootstrap';
import { StopCause, StopResult, Switched, activity, openSandbox, statusOf, stopSandbox, switchApp, type Deps, type Opened } from './service';
import { SandboxState } from './states';

const STOP_FAILURE: Record<StopResult, { error: string; status: number } | null> = {
  [StopResult.Stopped]: null,
  [StopResult.Unverified]: { error: 'stop_unverified', status: Http.BadGateway },
  [StopResult.Unsaved]: { error: 'unsaved_changes', status: Http.Conflict }
};

type Call = Pick<CloudCall, 'userId' | 'hub'> & { sessionToken?: string };

type Known = { deps: Deps; project: { id: string; orgId: string; name: string; repo: string | null }; userId: string; user: Signed; supabase: SupabaseClient };

async function known(call: Call, body: Record<string, unknown>, action: OrgAction): Promise<Known | Response> {
  const id = typeof body.project === 'string' ? body.project : '';
  if (!isProjectId(id)) {
    return reject('invalid_project', Http.BadRequest);
  }

  const opened = await openOrg(asBearer(call.sessionToken ?? '', {}));
  if (opened.error) {
    return opened.error;
  }

  const { supabase, user } = opened.call;
  const { data } = await supabase.from('team_projects').select('id, org_id, name, repo').eq('id', id).maybeSingle();
  const row = data as { id: string; org_id: string; name: string; repo: string | null } | null;
  if (!row) {
    return reject('project_not_found', Http.NotFound);
  }

  const role = await orgRoleOf(supabase, row.org_id, user.id);
  if (!role || !can(role, action)) {
    return reject('view_only', Http.Forbidden);
  }

  const deps = sandboxDeps();
  if (!deps) {
    return reject('sandbox_not_configured', Http.Unavailable);
  }

  return { deps, userId: user.id, user, supabase, project: { id: row.id, orgId: row.org_id, name: row.name, repo: row.repo } };
}

const accountOf = (user: Signed): Account => ({ emailConfirmed: Boolean(user.email_confirmed_at), createdAtMs: Date.parse(user.created_at ?? '') || Date.now() });

type Named = { id: string; name: string };

async function namedOf(supabase: SupabaseClient, id: string | undefined): Promise<Named | undefined> {
  if (!id) {
    return undefined;
  }

  const { data } = await supabase.from('team_projects').select('name').eq('id', id).maybeSingle();

  return { id, name: (data as { name: string } | null)?.name ?? id };
}

async function withNames(supabase: SupabaseClient, opened: Opened) {
  const { rival, paused, ...rest } = opened as Opened & { rival?: string; paused?: string };
  const [rivalNamed, pausedNamed] = await Promise.all([namedOf(supabase, rival), namedOf(supabase, paused)]);

  return { ...rest, ...(rivalNamed && { rival: rivalNamed }), ...(pausedNamed && { paused: pausedNamed }) };
}

export async function openHandler(call: Call, body: Record<string, unknown>): Promise<Response> {
  const found = await known(call, body, OrgAction.Edit);
  if (found instanceof Response) {
    return found;
  }
  if (!call.hub) {
    return reject('github_not_connected', Http.Unauthorized);
  }

  const { deps, project, userId, user, supabase } = found;
  if (!project.repo) {
    return reject('project_has_no_repo', Http.BadRequest);
  }

  const { state } = await planOf(supabase, project.orgId);
  const facts = await githubFactsOf(call.hub, project.repo);
  const opened = await openSandbox(deps, {
    userId,
    orgId: project.orgId,
    project: { id: project.id, name: project.name, repo: project.repo },
    sha: facts?.sha ?? null,
    githubToken: facts?.githubToken ?? null,
    account: accountOf(user),
    allowance: SANDBOX_ALLOWANCE[state]
  });

  return json(await withNames(supabase, opened));
}

export async function appHandler(call: Call, body: Record<string, unknown>): Promise<Response> {
  const found = await known(call, body, OrgAction.Edit);
  if (found instanceof Response) {
    return found;
  }

  const appDir = typeof body.app === 'string' ? chosenAppOf(body.app) : null;
  if (appDir === null) {
    return reject('invalid_app', Http.BadRequest);
  }

  const { deps, project, userId } = found;
  const switched = await switchApp(deps, { projectId: project.id, orgId: project.orgId, userId, appDir });

  return switched === Switched.Restarted ? json({ outcome: switched }) : reject('not_running', Http.Conflict);
}

export async function statusHandler(call: Call, body: Record<string, unknown>): Promise<Response> {
  const found = await known(call, body, OrgAction.View);

  return found instanceof Response ? found : json(await statusOf(found.deps, { projectId: found.project.id }));
}

export async function activityHandler(call: Call, body: Record<string, unknown>): Promise<Response> {
  const found = await known(call, body, OrgAction.Edit);

  return found instanceof Response ? found : json(await activity(found.deps, { projectId: found.project.id, userId: found.userId }));
}

export async function stayHandler(call: Call, body: Record<string, unknown>): Promise<Response> {
  const found = await known(call, body, OrgAction.Edit);
  if (found instanceof Response) {
    return found;
  }

  const { deps, project, userId } = found;
  const row = await deps.store.byProject(project.id);
  if (row?.state !== SandboxState.Running) {
    return reject('not_running', Http.Conflict);
  }

  return json(await activity(deps, { projectId: project.id, userId }));
}

export async function stopHandler(call: Call, body: Record<string, unknown>): Promise<Response> {
  const found = await known(call, body, OrgAction.Edit);
  if (found instanceof Response) {
    return found;
  }

  const row = await found.deps.store.byProject(found.project.id);
  const stopped = row ? await stopSandbox(found.deps, row, body.discard === true ? StopCause.Confirmed : StopCause.User) : StopResult.Stopped;
  const failure = STOP_FAILURE[stopped];

  return failure ? json({ ok: false, error: failure.error }, { status: failure.status }) : json({ ok: true });
}
