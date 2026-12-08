import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { readVerdictInput, setVerdict, VerdictOutcome } from '$lib/server/cloud/revisions';
import { namesOf, roleIn, sessionById } from '$lib/server/cloud/sessions';
import { isSid } from '$lib/server/cloud/sid';
import { snapshotKeyFor } from '$lib/server/cloud/snapshot-key';
import { guestMintAllowed } from '$lib/server/cloud/guest-rate';
import { LINK_GONE_MESSAGE } from '$lib/cloud/links';
import { relayKey, relaySecret, relayTickets } from '$lib/server/cloud/relay-key';
import { stashReturn } from '$lib/server/cloud/return-path';
import { GUEST_PARAM } from '$lib/server/cloud/guest';
import { VisitKind, visit, visitAsGuest, type Ended } from '$lib/server/cloud/visit';
import { visitorDb } from '$lib/server/cloud/visitor-db';
import { sendsToStudio } from '$lib/server/org-access';
import { onboardingPathFor } from '$lib/server/onboarding/onboarding';
import { ORG_COOKIE } from '$lib/server/tenancy/context';

const SEE_OTHER = 303;
const STUDIO_PATH = '/studio';
const NOT_FOUND = 404;
const FORBIDDEN = 403;
const SERVER_ERROR = 500;
const UNAUTHORIZED = 401;
const BAD_REQUEST = 400;
const TOO_MANY = 429;
const UNKNOWN_ADDRESS = 'unknown';
const LOGIN_PATH = '/login';
const OFFLINE_PARAM = 'offline';
const OFFLINE_ON = '1';

function addressOf(getClientAddress: () => string): string {
  try {
    return getClientAddress();
  } catch {
    return UNKNOWN_ADDRESS;
  }
}

function endedPage(sid: string, ended: Ended) {
  const secret = relaySecret();

  return { sid, ...ended, snapshotKey: secret && ended.snapshot ? snapshotKeyFor(sid, secret, new Date()) : null };
}

export const load: PageServerLoad = async ({ params, url, cookies, getClientAddress, locals: { safeGetSession, db } }) => {
  const here = `${url.pathname}${url.search}`;
  const { user } = await safeGetSession();
  const client = user ? await db() : null;
  if (!user || !client) {
    if (!(isSid(params.id) && (await sessionById(visitorDb(), params.id)))) {
      throw error(NOT_FOUND, LINK_GONE_MESSAGE);
    }

    const key = relayKey();
    if (url.searchParams.get(GUEST_PARAM) && key && !guestMintAllowed(params.id, addressOf(getClientAddress), Date.now())) {
      throw error(TOO_MANY, 'Too many guests are joining this link. Try again in a minute');
    }

    const guest = url.searchParams.get(GUEST_PARAM) && key ? await visitAsGuest(visitorDb(), { sid: params.id, next: url.searchParams.get('next'), secret: key, now: new Date(), tickets: relayTickets() }) : null;
    if (guest?.kind === VisitKind.Enter) {
      throw redirect(SEE_OTHER, guest.url);
    }
    if (guest?.kind === VisitKind.Ended) {
      return endedPage(params.id, guest.ended);
    }

    stashReturn(cookies, here);
    throw redirect(SEE_OTHER, LOGIN_PATH);
  }

  const onboarding = await onboardingPathFor(client, user, cookies.get(ORG_COOKIE) ?? null, here);
  if (onboarding) {
    throw redirect(SEE_OTHER, onboarding);
  }

  if (await sendsToStudio(client, user.id, cookies.get(ORG_COOKIE) ?? null)) {
    throw redirect(SEE_OTHER, STUDIO_PATH);
  }

  const secret = relayKey();
  if (!secret) {
    throw error(SERVER_ERROR, 'Sessions are not configured');
  }

  const outcome = await visit(visitorDb(), {
    sid: params.id,
    userId: user.id,
    next: url.searchParams.get('next'),
    secret,
    now: new Date(),
    tickets: relayTickets(),
    hostOffline: url.searchParams.get(OFFLINE_PARAM) === OFFLINE_ON
  });

  if (outcome.kind === VisitKind.NotFound) {
    throw error(NOT_FOUND, LINK_GONE_MESSAGE);
  }
  if (outcome.kind === VisitKind.OrgOnly) {
    throw error(FORBIDDEN, 'This link is for collaborators only');
  }
  if (outcome.kind === VisitKind.Removed) {
    throw error(FORBIDDEN, 'You were removed from this session');
  }
  if (outcome.kind === VisitKind.Enter) {
    throw redirect(SEE_OTHER, outcome.url);
  }

  return endedPage(params.id, outcome.ended);
};

export const actions: Actions = {
  verdict: async ({ params, request, locals: { safeGetSession, db } }) => {
    const { user } = await safeGetSession();
    const client = user ? await db() : null;
    if (!user || !client) {
      return fail(UNAUTHORIZED, { error: 'signed_out' });
    }

    const supabase = visitorDb();
    const form = await request.formData();
    const input = readVerdictInput({ verdict: form.get('verdict'), note: form.get('note') });
    const session = isSid(params.id) ? await sessionById(supabase, params.id) : null;
    const role = session ? await roleIn(supabase, session, user.id) : null;
    if (!input || !session || !role) {
      return fail(session && role ? BAD_REQUEST : NOT_FOUND, { error: 'invalid_verdict' });
    }

    const name = (await namesOf(supabase, [user.id])).get(user.id) ?? 'Someone';
    const outcome = await setVerdict(supabase, session, String(form.get('revisionId') ?? ''), { id: user.id, name, role }, input);
    if (outcome !== VerdictOutcome.Set) {
      return fail(outcome === VerdictOutcome.OwnRevision ? FORBIDDEN : NOT_FOUND, { error: outcome });
    }

    return { decided: input.verdict };
  }
};
