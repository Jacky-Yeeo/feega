import type { SupabaseClient } from '@supabase/supabase-js';
import { json } from '@sveltejs/kit';
import { checkVars } from '$lib/cloud-env/vars';
import { can, OrgAction } from '$lib/org-roles';
import { openOrg } from '$lib/server/cli-auth';
import { bodyOf, Http, orgRoleOf, reject } from '$lib/server/cloud/access';
import { isProjectId } from '$lib/server/projects/validate';
import { keyOf } from './seal';
import { listEnv, putEnv, removeEnv, revealEnv } from './store';

type Env = Record<string, string | undefined>;

type Opened = { db: SupabaseClient; orgId: string; userId: string; sealKey: string };

const REVEAL = 'reveal';
const KEY = 'key';
const FULL = 'too_many';
const NO_KEY = 'env_not_configured';

async function open(request: Request, projectId: string, env: Env): Promise<Opened | Response> {
  if (!isProjectId(projectId)) {
    return reject('project_not_found', Http.NotFound);
  }

  const opened = await openOrg(request);
  if (opened.error) {
    return opened.error;
  }

  const { supabase, user } = opened.call;
  const { data } = await supabase.from('team_projects').select('org_id').eq('id', projectId).maybeSingle();
  const orgId = (data as { org_id: string } | null)?.org_id;
  if (!orgId) {
    return reject('project_not_found', Http.NotFound);
  }

  const role = await orgRoleOf(supabase, orgId, user.id);
  if (!role || !can(role, OrgAction.Edit)) {
    return reject('view_only', Http.Forbidden);
  }

  const sealed = keyOf(env);
  if (sealed.problem !== undefined) {
    return reject(NO_KEY, Http.Unavailable);
  }

  return { db: supabase, orgId, userId: user.id, sealKey: sealed.key };
}

export async function listHandler(request: Request, projectId: string, env: Env): Promise<Response> {
  const found = await open(request, projectId, env);
  if (found instanceof Response) {
    return found;
  }

  const name = new URL(request.url).searchParams.get(REVEAL);
  if (!name) {
    return json({ vars: await listEnv(found.db, projectId) }, { status: Http.Ok });
  }

  const value = await revealEnv(found.db, found.sealKey, projectId, name);

  return value === null ? reject('var_not_found', Http.NotFound) : json({ key: name, value }, { status: Http.Ok });
}

export async function putHandler(request: Request, projectId: string, env: Env): Promise<Response> {
  const found = await open(request, projectId, env);
  if (found instanceof Response) {
    return found;
  }

  const checked = checkVars((await bodyOf(request)).vars);
  if (checked.rejection) {
    return json({ error: checked.rejection, key: checked.key }, { status: Http.BadRequest });
  }

  const written = await putEnv(found.db, found.sealKey, { orgId: found.orgId, projectId, userId: found.userId }, checked.vars, new Date().toISOString());
  if ('full' in written) {
    return reject(FULL, Http.BadRequest);
  }

  return json({ vars: await listEnv(found.db, projectId) }, { status: Http.Ok });
}

export async function deleteHandler(request: Request, projectId: string, env: Env): Promise<Response> {
  const found = await open(request, projectId, env);
  if (found instanceof Response) {
    return found;
  }

  const name = new URL(request.url).searchParams.get(KEY);
  if (!name) {
    return reject('invalid_key', Http.BadRequest);
  }

  await removeEnv(found.db, projectId, name);

  return json({ vars: await listEnv(found.db, projectId) }, { status: Http.Ok });
}
