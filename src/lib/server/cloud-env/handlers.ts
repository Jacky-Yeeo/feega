import type { SupabaseClient } from '@supabase/supabase-js';
import { json } from '@sveltejs/kit';
import { checkVars } from '$lib/cloud-env/vars';
import { can, OrgAction } from '$lib/org-roles';
import { openOrg } from '$lib/server/cli-auth';
import { bodyOf, Http, orgRoleOf, reject } from '$lib/server/cloud/access';
import { isProjectId } from '$lib/server/projects/validate';
import { keyringOf, type Keyring } from './seal';
import { listEnv, putEnv, removeEnv } from './store';

type Env = Record<string, string | undefined>;

export type Context = { env: Env; db: () => SupabaseClient };

type Opened = { db: SupabaseClient; orgId: string; userId: string; ring: Keyring };

const KEY = 'key';
const FULL = 'too_many';
const NO_KEY = 'env_not_configured';
const API_KEY = 'api_key_not_allowed';
const NO_STORE = { 'cache-control': 'no-store' };

async function open(request: Request, projectId: string, ctx: Context, action: OrgAction): Promise<Opened | Response> {
  if (!isProjectId(projectId)) {
    return reject('project_not_found', Http.NotFound);
  }

  const opened = await openOrg(request);
  if (opened.error) {
    return opened.error;
  }
  if (opened.call.apiKey) {
    return reject(API_KEY, Http.Forbidden);
  }

  const { supabase, user } = opened.call;
  const { data } = await supabase.from('team_projects').select('org_id').eq('id', projectId).maybeSingle();
  const orgId = (data as { org_id: string } | null)?.org_id;
  if (!orgId) {
    return reject('project_not_found', Http.NotFound);
  }

  const role = await orgRoleOf(supabase, orgId, user.id);
  if (!role || !can(role, action)) {
    return reject('view_only', Http.Forbidden);
  }

  const keyring = keyringOf(ctx.env);
  if (keyring.problem !== undefined) {
    return reject(NO_KEY, Http.Unavailable);
  }

  return { db: ctx.db(), orgId, userId: user.id, ring: keyring.ring };
}

const answer = (body: unknown, status = Http.Ok): Response => json(body, { status, headers: NO_STORE });

export async function listHandler(request: Request, projectId: string, ctx: Context): Promise<Response> {
  const found = await open(request, projectId, ctx, OrgAction.Edit);
  if (found instanceof Response) {
    return found;
  }

  return answer({ vars: await listEnv(found.db, projectId) });
}

export async function putHandler(request: Request, projectId: string, ctx: Context): Promise<Response> {
  const found = await open(request, projectId, ctx, OrgAction.ManageSecrets);
  if (found instanceof Response) {
    return found;
  }

  const checked = checkVars((await bodyOf(request)).vars);
  if (checked.rejection) {
    return answer({ error: checked.rejection, key: checked.key }, Http.BadRequest);
  }

  const written = await putEnv(found.db, found.ring, { orgId: found.orgId, projectId, userId: found.userId }, checked.vars, new Date().toISOString());
  if ('full' in written) {
    return answer({ error: FULL }, Http.BadRequest);
  }

  return answer({ vars: await listEnv(found.db, projectId) });
}

export async function deleteHandler(request: Request, projectId: string, ctx: Context): Promise<Response> {
  const found = await open(request, projectId, ctx, OrgAction.ManageSecrets);
  if (found instanceof Response) {
    return found;
  }

  const name = new URL(request.url).searchParams.get(KEY);
  if (!name) {
    return answer({ error: 'invalid_key' }, Http.BadRequest);
  }

  await removeEnv(found.db, projectId, name);

  return answer({ vars: await listEnv(found.db, projectId) });
}
