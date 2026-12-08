import { fail, redirect } from '@sveltejs/kit';
import type { RequestEvent } from '@sveltejs/kit';
import { NEXT_PARAM, safeNext, stepUrl, TEAM_PATH } from '$lib/server/onboarding/onboarding';
import { profilePending, saveAnswers, SaveAnswers, skipProfile } from '$lib/server/onboarding/profile';
import { ENTRY_DEPS, enterApp } from '$lib/server/tenancy/entry';
import { ORG_COOKIE } from '$lib/server/tenancy/context';
import { signedInUser } from '$lib/server/team/page';
import type { Actions, PageServerLoad } from './$types';

const SEE_OTHER = 303;
const BAD_REQUEST = 400;

const nextOf = (event: RequestEvent) => safeNext(event.url.searchParams.get(NEXT_PARAM));

const text = (form: FormData, key: string) => String(form.get(key) ?? '');

async function actorOf(event: RequestEvent) {
  const { db, user } = await signedInUser(event);
  const { orgId } = await enterApp(db, ENTRY_DEPS, user, event.cookies.get(ORG_COOKIE) ?? null);

  return { db, actor: { userId: user.id, orgId } };
}

export const load: PageServerLoad = async (event) => {
  const { db, user } = await signedInUser(event);
  const next = nextOf(event);

  if (!(await profilePending(db, user.id))) {
    throw redirect(SEE_OTHER, next);
  }

  return { next };
};

export const actions: Actions = {
  answer: async (event) => {
    const { db, actor } = await actorOf(event);
    const form = await event.request.formData();
    const input = { role: text(form, 'role'), audience: text(form, 'audience'), other: text(form, 'other') };

    const outcome = await saveAnswers(db, actor, input);
    if (outcome === SaveAnswers.Invalid) {
      return fail(BAD_REQUEST, { error: outcome, ...input });
    }

    throw redirect(SEE_OTHER, stepUrl(TEAM_PATH, nextOf(event)));
  },

  skip: async (event) => {
    const { db, actor } = await actorOf(event);

    await skipProfile(db, actor);
    throw redirect(SEE_OTHER, nextOf(event));
  }
};
