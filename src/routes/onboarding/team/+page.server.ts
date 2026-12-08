import { fail, redirect } from '@sveltejs/kit';
import type { RequestEvent } from '@sveltejs/kit';
import { can, OrgAction, OrgRoleName } from '$lib/org-roles';
import { emailsOf, inviteRoles, MAX_TEAM_INVITES, startFor } from '$lib/onboarding/profile';
import { NEXT_PARAM, safeNext } from '$lib/server/onboarding/onboarding';
import { readAnswers } from '$lib/server/onboarding/profile';
import { memberRole } from '$lib/server/repos/orgs';
import { teamContext } from '$lib/server/team/page-actions';
import { signedInUser } from '$lib/server/team/page';
import { runTeamOp, TeamOp } from '$lib/server/team/team';
import { ENTRY_DEPS, enterApp } from '$lib/server/tenancy/entry';
import { ORG_COOKIE } from '$lib/server/tenancy/context';
import type { Actions, PageServerLoad } from './$types';

const SEE_OTHER = 303;
const BAD_REQUEST = 400;

type Result = { email: string; ok: true } | { email: string; ok: false; error: string; message?: string };

const nextOf = (event: RequestEvent) => safeNext(event.url.searchParams.get(NEXT_PARAM));

async function stepOf(event: RequestEvent) {
  const { db, user } = await signedInUser(event);
  const { orgId } = await enterApp(db, ENTRY_DEPS, user, event.cookies.get(ORG_COOKIE) ?? null);
  const [role, answers] = await Promise.all([memberRole(db, { userId: user.id, orgId }), readAnswers(db, user.id)]);

  return { role, answers };
}

export const load: PageServerLoad = async (event) => {
  const { role, answers } = await stepOf(event);
  const next = nextOf(event);

  if (!role || !can(role, OrgAction.Invite)) {
    throw redirect(SEE_OTHER, next);
  }

  const audience = answers?.audience ?? null;

  return { next, roles: inviteRoles(audience), start: startFor(audience), max: MAX_TEAM_INVITES };
};

export const actions: Actions = {
  invite: async (event) => {
    const { answers } = await stepOf(event);
    const form = await event.request.formData();
    const emails = emailsOf(String(form.get('emails') ?? ''));

    if (!emails.length) {
      return fail(BAD_REQUEST, { error: 'no_emails' });
    }

    const roles = inviteRoles(answers?.audience ?? null);
    const sent = String(form.get('role') ?? '');
    const role = roles.find((candidate) => candidate === sent) ?? OrgRoleName.Developer;
    const ctx = await teamContext(event);

    const results: Result[] = [];
    for (const email of emails) {
      const outcome = await runTeamOp(ctx, { op: TeamOp.Invite, email, role });
      if (outcome.ok) {
        results.push({ email, ok: true });
        continue;
      }
      const message = typeof outcome.detail?.message === 'string' ? outcome.detail.message : undefined;
      results.push({ email, ok: false, error: outcome.refusal, message });
    }

    if (results.every((result) => result.ok)) {
      throw redirect(SEE_OTHER, nextOf(event));
    }

    return { results };
  },

  skip: async (event) => {
    throw redirect(SEE_OTHER, nextOf(event));
  }
};
