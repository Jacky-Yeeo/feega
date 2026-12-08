import { json } from '@sveltejs/kit';
import { openOrg } from '$lib/server/cli-auth';
import { Endpoint, refuseUnless } from '$lib/server/org-access';
import { bodyOf, Http, reject } from '$lib/server/cloud/access';
import { qualifyReferral } from '$lib/server/referrals/referrals';
import { beat, BeatOutcome, seenProject } from './store';
import { isProjectId, parsePresence, parseSeen } from './validate';
import { whoIs } from './who';

export async function markSeen(request: Request): Promise<Response> {
  const opened = await openOrg(request);
  if (opened.error) {
    return opened.error;
  }

  const refusal = await refuseUnless(opened.call, Endpoint.ProjectsSeen);
  if (refusal) {
    return refusal;
  }

  const input = parseSeen(await bodyOf(request));
  if (!input) {
    return reject('invalid_project', Http.BadRequest);
  }

  const { supabase, user, orgId } = opened.call;
  const id = await seenProject(supabase, orgId, await whoIs(supabase, user.id), input, new Date());

  await qualifyReferral(user.id);

  return json({ id }, { status: Http.Ok });
}

export async function markPresence(request: Request, projectId: string): Promise<Response> {
  const opened = await openOrg(request);
  if (opened.error) {
    return opened.error;
  }

  const refusal = await refuseUnless(opened.call, Endpoint.ProjectPresence);
  if (refusal) {
    return refusal;
  }

  if (!isProjectId(projectId)) {
    return reject('project_not_found', Http.NotFound);
  }

  const input = parsePresence(await bodyOf(request));
  if (!input) {
    return reject('invalid_presence', Http.BadRequest);
  }

  const { supabase, user, orgId } = opened.call;
  const outcome = await beat(supabase, orgId, await whoIs(supabase, user.id), projectId, input, new Date());
  if (outcome === BeatOutcome.NotFound) {
    return reject('project_not_found', Http.NotFound);
  }

  return json({ ok: true }, { status: Http.Ok });
}

export function asBearer(sessionToken: string, body: Record<string, unknown>): Request {
  return new Request('https://oh.feega.app/api/v1/projects', {
    method: 'POST',
    headers: { authorization: `Bearer ${sessionToken}`, 'content-type': 'application/json' },
    body: JSON.stringify(body)
  });
}
