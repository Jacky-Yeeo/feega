import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { can, OrgAction } from '$lib/org-roles';
import { inviteRoles, MAX_TEAM_INVITES, startFor } from '$lib/onboarding/profile';
import { bearerOf, type Bearer } from '$lib/server/api/bearer-page';
import { profilePending, readAnswers, saveAnswers, SaveAnswers, skipProfile } from '$lib/server/onboarding/profile';
import { memberRole } from '$lib/server/repos/orgs';
import { ENTRY_DEPS, enterApp } from '$lib/server/tenancy/entry';

const BAD_REQUEST = 400;

async function viewOf({ db, user }: Bearer, orgId: string) {
  const [pending, answers, role] = await Promise.all([profilePending(db, user.id), readAnswers(db, user.id), memberRole(db, { userId: user.id, orgId })]);
  const audience = answers?.audience ?? null;

  return { pending, orgId, canInvite: Boolean(role && can(role, OrgAction.Invite)), roles: inviteRoles(audience), start: startFor(audience), max: MAX_TEAM_INVITES };
}

async function callerOf(request: Request): Promise<{ bearer: Bearer; orgId: string } | Response> {
  const bearer = await bearerOf(request);
  if (bearer instanceof Response) {
    return bearer;
  }

  const { orgId } = await enterApp(bearer.db, ENTRY_DEPS, bearer.user);

  return { bearer, orgId };
}

export const GET: RequestHandler = async ({ request }) => {
  const caller = await callerOf(request);
  if (caller instanceof Response) {
    return caller;
  }

  return json(await viewOf(caller.bearer, caller.orgId));
};

export const PUT: RequestHandler = async ({ request }) => {
  const caller = await callerOf(request);
  if (caller instanceof Response) {
    return caller;
  }

  const body = (await request.json().catch(() => ({}))) as { role?: unknown; audience?: unknown; other?: unknown };
  const { bearer, orgId } = caller;

  const outcome = await saveAnswers(bearer.db, { userId: bearer.user.id, orgId }, { role: body.role, audience: body.audience, other: body.other });
  if (outcome === SaveAnswers.Invalid) {
    return json({ error: 'invalid_answers' }, { status: BAD_REQUEST });
  }

  return json(await viewOf(bearer, orgId));
};

export const POST: RequestHandler = async ({ request }) => {
  const caller = await callerOf(request);
  if (caller instanceof Response) {
    return caller;
  }

  const { bearer, orgId } = caller;
  await skipProfile(bearer.db, { userId: bearer.user.id, orgId });

  return json(await viewOf(bearer, orgId));
};
