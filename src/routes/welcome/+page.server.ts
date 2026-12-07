import { redirect } from '@sveltejs/kit';
import type { RequestEvent } from '@sveltejs/kit';
import { DASHBOARD_PATH } from '$lib/app-routes';
import { isTourStatus, TourMode, tourModeOf, TourStatus } from '$lib/onboarding/tour';
import { saveTour, tourSeen } from '$lib/server/onboarding/tour';
import type { Actions, PageServerLoad } from './$types';

const SEE_OTHER = 303;

async function signedIn({ locals }: Pick<RequestEvent, 'locals'>) {
  const { user } = await locals.safeGetSession();
  const db = user ? await locals.db() : null;
  if (!user || !db) {
    throw redirect(SEE_OTHER, '/login');
  }
  return { user, db };
}

export const load: PageServerLoad = async (event) => {
  const { user, db } = await signedIn(event);
  const mode = tourModeOf(event.url);
  if (mode === TourMode.First && (await tourSeen(db, user.id))) {
    throw redirect(SEE_OTHER, DASHBOARD_PATH);
  }

  return { mode };
};

export const actions: Actions = {
  finish: async (event) => {
    const { user, db } = await signedIn(event);
    if (tourModeOf(event.url) === TourMode.Replay) {
      throw redirect(SEE_OTHER, DASHBOARD_PATH);
    }

    const sent = String((await event.request.formData()).get('status') ?? '');

    await saveTour(db, user.id, isTourStatus(sent) ? sent : TourStatus.Dismissed);
    throw redirect(SEE_OTHER, DASHBOARD_PATH);
  }
};
