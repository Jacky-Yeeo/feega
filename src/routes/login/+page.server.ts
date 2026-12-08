import { swallow } from '$lib/server/swallow';
import { fail, redirect } from '@sveltejs/kit';
import { createAdminClient } from '$lib/server/supabase-admin';
import { sendEmail, passwordResetEmailSubject, passwordResetEmailHtml, passwordResetEmailText } from '$lib/server/email';
import { emailLocale } from '$lib/server/email-i18n';
import { sanitizeWebsiteParam } from '$lib/website-param';
import { appOrigin } from '$lib/server/app-url';
import { inviteErrorOf } from '$lib/team/invite-errors';
import { INVITE_ERROR_PARAM, INVITE_PARAM, inviteTokenIn, landingPath } from '$lib/server/tenancy/landing';
import { signInErrorIn } from './sign-in-error';
import { START_URL_PARAM, startUrlOf } from '$lib/start-url';
import { RETURN_PARAM, returnPathOf } from '$lib/return-path';
import { NATIVE_AUTH_BASE, isNativeShell } from '$lib/native-shell';
import { appleSignInFlag, appleSignInShown } from '$lib/apple-sign-in/visibility';
import { env } from '$env/dynamic/private';
import { guestHrefOf } from '$lib/server/cloud/guest';
import { peekReturn } from '$lib/server/cloud/return-path';
import { visitorDb } from '$lib/server/cloud/visitor-db';
import { env as publicEnv } from '$env/dynamic/public';
import { DomainVerdict, signupVerdict } from '$lib/server/email-policy/domain-policy';
import { TURNSTILE_FIELD, TurnstileOutcome, turnstileConfig, verifyTurnstile } from '$lib/server/email-policy/turnstile';
import type { Cookies, RequestEvent } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const MIN_PASSWORD = 6;

/** Homepage/ads URL CTA, pricing plan CTA → open create-account, not sign-in. */
function preferSignup(url: URL): boolean {
  if (url.searchParams.get('next') === 'onboarding') return true;
  if (url.searchParams.get('mode') === 'signup') return true;
  if (sanitizeWebsiteParam(url.searchParams.get('website'))) return true;
  if (startUrlOf(url.searchParams.get(START_URL_PARAM))) return true;
  return false;
}

const inviteErrorIn = (url: URL) => inviteErrorOf(url.searchParams.get(INVITE_ERROR_PARAM));

const NOT_FOUND = 404;

async function challengeFailed(data: FormData): Promise<boolean> {
  const outcome = await verifyTurnstile(String(data.get(TURNSTILE_FIELD) ?? ''), turnstileConfig(env));
  return outcome === TurnstileOutcome.Failed;
}

function appleSignInHere(url: URL, request: Request): boolean {
  return appleSignInShown({
    host: url.host,
    userAgent: request.headers.get('user-agent'),
    flag: appleSignInFlag(env.APPLE_SIGN_IN)
  });
}

export const load: PageServerLoad = async ({ url, request, cookies, locals: { safeGetSession, db } }) => {
  const cliPort = url.searchParams.get('cli_port') ?? '';
  const cliState = url.searchParams.get('cli_state') ?? '';
  const inviteToken = inviteTokenIn(url.searchParams);
  const inviteError = inviteErrorIn(url);
  const signInError = signInErrorIn(url);
  const back = peekReturn(cookies);
  const guestHref = back ? await guestHrefOf(visitorDb(), back) : null;
  const page = { guestHref, cliPort, cliState, inviteToken, inviteError, signInError, homeHref: null as string | null, returnTo: returnPathOf(url.searchParams.get(RETURN_PARAM)), preferSignup: preferSignup(url), appleSignIn: appleSignInHere(url, request), turnstileSiteKey: publicEnv.PUBLIC_TURNSTILE_SITE_KEY ?? '' };

  const { session, user } = await safeGetSession();
  const client = session && user ? await db() : null;
  if (!user || !client) {
    return page;
  }

  if (inviteError) {
    return { ...page, homeHref: await landingPath(client, user, cookies, null) };
  }

  if (cliPort) throw redirect(303, `/cli/callback?cli_port=${cliPort}&cli_state=${cliState}`);
  throw redirect(303, page.returnTo ?? (await landingPath(client, user, cookies, inviteToken)));
};

// Public origin for absolute email / OAuth links. Prefer the live request host (www vs apex)
// so Supabase redirect allow-lists match; see appOrigin().
function appBase(url: URL): string {
  return appOrigin(url);
}

// Dopo un accesso riuscito (stessa logica della callback OAuth): il CLI alla sua callback,
// tutti gli altri all'app. Lancia sempre.
async function routeAfterAuth(
  data: FormData,
  cliPort: string,
  cliState: string,
  cookies: Cookies,
  locals: RequestEvent['locals']
): Promise<never> {
  if (cliPort) {
    throw redirect(303, `/cli/callback?cli_port=${encodeURIComponent(cliPort)}&cli_state=${encodeURIComponent(cliState)}`);
  }

  const back = returnPathOf(String(data.get(RETURN_PARAM) ?? ''));
  if (back) {
    throw redirect(303, back);
  }

  const invite = inviteTokenIn(data);
  const { user } = await locals.safeGetSession();
  const db = user ? await locals.db() : null;
  if (!user || !db) {
    throw redirect(303, invite ? `/login?${new URLSearchParams({ [INVITE_PARAM]: invite })}` : '/login');
  }
  throw redirect(303, await landingPath(db, user, cookies, invite));
}

export const actions: Actions = {
  // Email + password sign-in. Wrong creds come back as a generic code (no account enumeration).
  login: async ({ request, cookies, locals }) => {
    const data = await request.formData();
    const email = String(data.get('email') ?? '').trim().toLowerCase();
    const password = String(data.get('password') ?? '');
    const cliPort = String(data.get('cli_port') ?? '');
    const cliState = String(data.get('cli_state') ?? '');

    if (!EMAIL_RE.test(email)) return fail(400, { errorCode: 'invalidEmail', email });
    if (!password) return fail(400, { errorCode: 'invalidCredentials', email });

    const { error } = await locals.supabase.auth.signInWithPassword({ email, password });
    if (error) {
      // "Invalid login credentials" / "Email not confirmed" → one generic message.
      const code = /invalid login|not confirmed/i.test(error.message) ? 'invalidCredentials' : null;
      return code ? fail(400, { errorCode: code, email }) : fail(400, { error: error.message, email });
    }

    return routeAfterAuth(data, cliPort, cliState, cookies, locals);
  },

  // Sign-up. We create an already-confirmed user via the admin API (no confirmation email — the
  // product decision is instant login) and then sign in on the SSR client to set the session
  // cookies. This is robust to the dashboard "Confirm email" toggle either way.
  signup: async ({ request, cookies, locals }) => {
    const data = await request.formData();
    const email = String(data.get('email') ?? '').trim().toLowerCase();
    const password = String(data.get('password') ?? '');
    const cliPort = String(data.get('cli_port') ?? '');
    const cliState = String(data.get('cli_state') ?? '');

    if (!EMAIL_RE.test(email)) return fail(400, { errorCode: 'invalidEmail', email });
    if (password.length < MIN_PASSWORD) return fail(400, { errorCode: 'weakPassword', email });
    if (signupVerdict(email) !== DomainVerdict.Allowed) return fail(400, { errorCode: 'blockedDomain', email });
    if (await challengeFailed(data)) return fail(400, { errorCode: 'captchaFailed', email });

    const admin = createAdminClient();
    const { error: createErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true
    });
    if (createErr) {
      if (/already|registered|exists|duplicate/i.test(createErr.message)) {
        return fail(400, { errorCode: 'emailExists', email });
      }
      return fail(400, { error: createErr.message, email });
    }

    const { error: signErr } = await locals.supabase.auth.signInWithPassword({ email, password });
    if (signErr) return fail(400, { error: signErr.message, email });

    return routeAfterAuth(data, cliPort, cliState, cookies, locals);
  },

  // Forgot-password. Generate a recovery link server-side (service role) and email it ourselves via
  // Resend — we never use Supabase's built-in mailer. We verify the token at /auth/confirm, so the
  // link points straight there (no redirect-allow-list config needed). Always returns the same
  // "sent" state, even for unknown emails, to avoid account enumeration.
  reset: async ({ request, url, cookies }) => {
    const data = await request.formData();
    const email = String(data.get('email') ?? '').trim().toLowerCase();
    if (!EMAIL_RE.test(email)) return fail(400, { errorCode: 'invalidEmail', email });
    if (await challengeFailed(data)) return fail(400, { errorCode: 'captchaFailed', email });
    if (signupVerdict(email) !== DomainVerdict.Allowed) return { reset: true, email };

    const locale = emailLocale(String(data.get('locale') ?? ''));
    try {
      const admin = createAdminClient();
      const { data: link, error } = await admin.auth.admin.generateLink({ type: 'recovery', email });
      const hashed = link?.properties?.hashed_token;
      if (!error && hashed) {
        const base = appBase(url);
        const confirmUrl = `${base}/auth/confirm?token_hash=${encodeURIComponent(hashed)}&type=recovery&next=${encodeURIComponent(resetPasswordPath(inviteTokenIn(data), null))}`;
        await sendEmail({
          to: email,
          subject: passwordResetEmailSubject(locale),
          html: passwordResetEmailHtml(locale, confirmUrl, base),
          text: passwordResetEmailText(locale, confirmUrl)
        });
      }
    } catch (error) { swallow('deliver password reset', error); }

    return { reset: true, email };
  },

  // GitHub / Google OAuth. Returns a provider URL to bounce through; the PKCE verifier is stashed in
  // cookies by the SSR client, and /auth/callback exchanges the code on return.
  github: (event) => oauthSignIn(event, 'github'),
  google: (event) => oauthSignIn(event, 'google'),

  apple: (event) => (appleSignInHere(event.url, event.request) ? oauthSignIn(event, 'apple') : fail(NOT_FOUND)),

  appleIdToken: async ({ request, url, cookies, locals }) => {
    if (!appleSignInHere(url, request)) {
      return fail(NOT_FOUND);
    }

    const data = await request.formData();
    const token = String(data.get('token') ?? '');
    const nonce = String(data.get('nonce') ?? '');
    if (!token || !nonce) {
      return fail(400, { error: 'Missing Apple identity token' });
    }

    const { error } = await locals.supabase.auth.signInWithIdToken({ provider: 'apple', token, nonce });
    if (error) {
      return fail(400, { error: error.message });
    }

    return routeAfterAuth(data, String(data.get('cli_port') ?? ''), String(data.get('cli_state') ?? ''), cookies, locals);
  }
};

function resetPasswordPath(inviteToken: string | null, startUrl: string | null): string {
  const query = new URLSearchParams();
  if (inviteToken) {
    query.set(INVITE_PARAM, inviteToken);
  }
  if (startUrl) {
    query.set(START_URL_PARAM, startUrl);
  }
  return query.size ? `/auth/reset-password?${query}` : '/auth/reset-password';
}

function buildRedirectTo(authBase: string, cliPort: string, cliState: string, inviteToken: string | null, returnTo: string | null): string {
  const cb = new URLSearchParams();
  if (returnTo) {
    cb.set(RETURN_PARAM, returnTo);
  }
  if (cliPort) {
    cb.set('cli_port', cliPort);
    cb.set('cli_state', cliState);
  }
  if (inviteToken) {
    cb.set(INVITE_PARAM, inviteToken);
  }
  return `${authBase}/callback${cb.toString() ? `?${cb}` : ''}`;
}

// Shared OAuth kickoff: ask Supabase for the provider URL and bounce the browser there.
async function oauthSignIn({ request, cookies, locals: { supabase }, url }: RequestEvent, provider: 'github' | 'google' | 'apple') {
  const data = await request.formData();
  const cliPort = String(data.get('cli_port') ?? '');
  const cliState = String(data.get('cli_state') ?? '');
  const authBase = isNativeShell(request.headers.get('user-agent')) ? NATIVE_AUTH_BASE : `${appBase(url)}/auth`;
  const redirectTo = buildRedirectTo(authBase, cliPort, cliState, inviteTokenIn(data), returnPathOf(String(data.get(RETURN_PARAM) ?? '')));
  const { data: oauth, error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo } });

  if (error || !oauth?.url) return fail(400, { error: error?.message ?? `Could not start ${provider} sign-in` });
  throw redirect(303, oauth.url);
}
