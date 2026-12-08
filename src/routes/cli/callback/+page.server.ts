import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { HOME_PATH } from '$lib/home-path';
import { ORG_COOKIE } from '$lib/server/tenancy/context';
import { env } from '$env/dynamic/private';
import { clientOf, CliClient } from '$lib/cli-client';
import { challengeOfState, sealHandoff, type HandoffSession } from '$lib/server/cli-handoff';
import { onboardingPathFor } from '$lib/server/onboarding/onboarding';

const LOOPBACK_ORIGIN = 'http://127.0.0.1';
const HANDOFF_PATH = '/callback';
const MS_PER_SECOND = 1000;
const PORT_PATTERN = /^\d{1,5}$/;
const EXTENSION_ID = /^[a-p]{32}$/;
const EXTENSION_STATE_ID_PART = 1;
const EXTENSION_HOST_SUFFIX = 'chromiumapp.org';

function handoffBaseOf(port: string, state: string): string | null {
  if (clientOf(state) === CliClient.Extension) {
    const id = state.split('.')[EXTENSION_STATE_ID_PART];

    return EXTENSION_ID.test(id) ? `https://${id}.${EXTENSION_HOST_SUFFIX}${HANDOFF_PATH}` : null;
  }

  return PORT_PATTERN.test(port) ? `${LOOPBACK_ORIGIN}:${port}${HANDOFF_PATH}` : null;
}

async function handoffUrlOf(port: string, state: string, session: HandoffSession): Promise<string | null> {
  const secret = env.RELAY_SIGNING_SECRET;
  const base = handoffBaseOf(port, state);
  if (!secret || !base || !challengeOfState(state)) {
    return null;
  }

  const code = await sealHandoff({ session, state, secret, now: Math.floor(Date.now() / MS_PER_SECOND) });

  return `${base}?${new URLSearchParams({ code, state })}`;
}

export const load: PageServerLoad = async ({ url, cookies, locals: { safeGetSession, db } }) => {
  const cliPort = url.searchParams.get('cli_port') ?? '';
  const cliState = url.searchParams.get('cli_state') ?? '';

  if (!cliPort || !cliState) throw redirect(303, HOME_PATH);

  const { session, user } = await safeGetSession();
  if (!session || !user) {
    throw redirect(303, `/login?cli_port=${encodeURIComponent(cliPort)}&cli_state=${encodeURIComponent(cliState)}`);
  }

  const client = await db();
  const onboarding = client ? await onboardingPathFor(client, user, cookies.get(ORG_COOKIE) ?? null, `${url.pathname}${url.search}`) : null;
  if (onboarding) throw redirect(303, onboarding);

  const tokens = { access_token: session.access_token, refresh_token: session.refresh_token, expires_at: session.expires_at ?? 0 };

  return {
    handoffUrl: await handoffUrlOf(cliPort, cliState, tokens),
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
    expiresAt: session.expires_at ?? 0,
    cliPort,
    cliState,
    userEmail: user.email ?? ''
  };
};
