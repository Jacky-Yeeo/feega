import type { Cookies } from '@sveltejs/kit';
import type { User } from '@supabase/supabase-js';
import type { Db } from '$lib/server/db/client';
import { ensureProfile, recordTermsAcceptance } from '$lib/server/repos/profiles';
import { acceptInvite } from '$lib/server/tenancy/bootstrap';
import { setActiveOrg } from '$lib/server/repos/orgs';
import { Joined, joinedPath } from '$lib/team/joined';
import { ENTRY_DEPS, homePathFor } from '$lib/server/tenancy/entry';
import { ORG_COOKIE } from '$lib/server/tenancy/context';
import { CURRENT_TERMS_VERSION } from '$lib/legal-links';
import { ProductEvent, track } from '$lib/server/product-events/track';
import { markSignedUp } from '$lib/server/core-usage';
import { takeReturn } from '$lib/server/cloud/return-path';
import { onboardingPathFor } from '$lib/server/onboarding/onboarding';
import { sendWelcome } from '$lib/server/cloud-emails/welcome';
import { TOUR_PATH } from '$lib/onboarding/tour';

export const INVITE_PARAM = 'invite_token';
export const INVITE_ERROR_PARAM = 'invite_error';

export type LandingDeps = {
  ensureProfile: typeof ensureProfile;
  recordTermsAcceptance: typeof recordTermsAcceptance;
  acceptInvite: typeof acceptInvite;
  homePathFor: typeof homePathFor;
  track: typeof track;
  onboardingPathFor: typeof onboardingPathFor;
  setActiveOrg: typeof setActiveOrg;
  sendWelcome: typeof sendWelcome;
};

const LANDING_DEPS: LandingDeps = { ensureProfile, recordTermsAcceptance, acceptInvite, homePathFor, track, onboardingPathFor, setActiveOrg, sendWelcome };

const ORG_COOKIE_MAX_AGE_S = 60 * 60 * 24 * 365;

async function recordFirstAcceptance(db: Db, deps: LandingDeps, user: User, termsAcceptedAt: string | null): Promise<boolean> {
  if (termsAcceptedAt) {
    return false;
  }
  const userId = user.id;
  await deps.recordTermsAcceptance(db, userId, CURRENT_TERMS_VERSION);
  await deps.track(ProductEvent.SignupCompleted, { userId }, {});
  markSignedUp(userId, new Date().toISOString());
  await deps.sendWelcome(user).catch((error) => console.error('welcome email failed', error));

  return true;
}

export function inviteTokenIn(params: URLSearchParams | FormData): string | null {
  const token = params.get(INVITE_PARAM);
  return typeof token === 'string' && token ? token : null;
}

export async function landingPath(
  db: Db,
  user: User,
  cookies: Cookies,
  inviteToken: string | null,
  deps: LandingDeps = LANDING_DEPS
): Promise<string> {
  const profile = await deps.ensureProfile(db, user);
  const first = await recordFirstAcceptance(db, deps, user, profile.termsAcceptedAt);

  if (!inviteToken) {
    const returnPath = takeReturn(cookies);
    if (returnPath) {
      return returnPath;
    }

    const chosenOrgId = cookies.get(ORG_COOKIE) ?? null;
    const dashboard = await deps.homePathFor(db, ENTRY_DEPS, user, chosenOrgId);
    const home = first ? TOUR_PATH : dashboard;
    return (await deps.onboardingPathFor(db, user, chosenOrgId, home)) ?? home;
  }

  const result = await deps.acceptInvite({ token: inviteToken, userId: user.id, email: user.email ?? '' });
  if (result.outcome !== 'accepted') {
    return `/login?${INVITE_ERROR_PARAM}=${result.outcome}`;
  }

  await deps.track(ProductEvent.TeamInviteAccepted, { userId: user.id, orgId: result.orgId }, { role: result.role });

  await deps.setActiveOrg(db, { userId: user.id, orgId: result.orgId });
  cookies.set(ORG_COOKIE, result.orgId, { path: '/', maxAge: ORG_COOKIE_MAX_AGE_S, sameSite: 'lax', httpOnly: false });

  const joined = joinedPath(result.already ? Joined.Already : Joined.New);
  return (await deps.onboardingPathFor(db, user, result.orgId, joined)) ?? joined;
}
