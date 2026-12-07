import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Level } from '../../../../packages/share-protocol/src/ask';
import type { OAuthStore, TokenGrant } from './oauth-store';

export type AuthorizeParams = {
  clientId: string;
  redirectUri: string;
  challenge: string;
  challengeMethod: string;
  responseType: string;
  resource: string;
  state: string;
};

export type OAuthError = { error: string; error_description: string };

export type AuthorizeError = OAuthError & { redirect: boolean };

export type TokenResponse = { access_token: string; token_type: 'Bearer'; expires_in: number; refresh_token: string; scope: string };

export type Verified = { userId: string; clientId: string };

export const MCP_SCOPE = 'mcp';

export const SCOPE_LEVEL: Record<typeof MCP_SCOPE, Level> = { [MCP_SCOPE]: Level.Write };
export const ACCESS_TTL_S = 3600;
export const REFRESH_TTL_S = 30 * 24 * 3600;
export const CODE_TTL_S = 600;

const TOKEN_BYTES = 32;
const AUTH_METHOD_NONE = 'none';
const CHALLENGE_METHOD = 'S256';
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
const GRANT_TYPES = ['authorization_code', 'refresh_token'];
const MAX_REDIRECT_URIS = 10;

const failure = (error: string, error_description: string): OAuthError => ({ error, error_description });

const hashOf = (value: string) => createHash('sha256').update(value).digest('hex');

const secret = () => randomBytes(TOKEN_BYTES).toString('base64url');

const challengeOf = (verifier: string) => createHash('sha256').update(verifier).digest('base64url');

function validRedirect(raw: unknown): boolean {
  if (typeof raw !== 'string') {
    return false;
  }

  try {
    const url = new URL(raw);
    if (url.hash) {
      return false;
    }

    return url.protocol === 'https:' || (url.protocol === 'http:' && LOOPBACK_HOSTS.has(url.hostname));
  } catch {
    return false;
  }
}

export async function registerClient(store: OAuthStore, body: Record<string, unknown>, now: number) {
  const uris = body.redirect_uris;
  if (!Array.isArray(uris) || !uris.length || uris.length > MAX_REDIRECT_URIS) {
    return failure('invalid_client_metadata', 'redirect_uris is required');
  }
  if (!uris.every(validRedirect)) {
    return failure('invalid_redirect_uri', 'redirect URIs must be https, or http on localhost');
  }

  const method = body.token_endpoint_auth_method ?? AUTH_METHOD_NONE;
  if (method !== AUTH_METHOD_NONE) {
    return failure('invalid_client_metadata', 'only public clients (token_endpoint_auth_method none) are supported');
  }

  const name = typeof body.client_name === 'string' && body.client_name.trim() ? body.client_name.trim().slice(0, 80) : 'MCP client';
  const id = randomUUID();
  await store.saveClient({ id, name, redirectUris: uris as string[], createdAt: now });

  return {
    client_id: id,
    client_name: name,
    redirect_uris: uris as string[],
    token_endpoint_auth_method: AUTH_METHOD_NONE,
    grant_types: GRANT_TYPES,
    response_types: ['code'],
    scope: MCP_SCOPE,
    client_id_issued_at: now
  };
}

export async function authorizeError(store: OAuthStore, params: AuthorizeParams, resource: string): Promise<AuthorizeError | null> {
  const client = await store.client(params.clientId);
  if (!client) {
    return { ...failure('invalid_client', 'unknown client'), redirect: false };
  }
  if (!client.redirectUris.includes(params.redirectUri)) {
    return { ...failure('invalid_request', 'redirect_uri is not registered for this client'), redirect: false };
  }
  if (params.responseType !== 'code') {
    return { ...failure('unsupported_response_type', 'only response_type=code'), redirect: true };
  }
  if (!params.challenge || params.challengeMethod !== CHALLENGE_METHOD) {
    return { ...failure('invalid_request', 'PKCE with code_challenge_method=S256 is required'), redirect: true };
  }
  if (params.resource && params.resource !== resource) {
    return { ...failure('invalid_target', 'resource is not this server'), redirect: true };
  }

  return null;
}

export async function clientNameOf(store: OAuthStore, clientId: string): Promise<string> {
  return (await store.client(clientId))?.name ?? 'MCP client';
}

export async function completeAuthorize(store: OAuthStore, params: AuthorizeParams, { userId, now }: { userId: string; now: number }): Promise<string> {
  const code = secret();
  await store.saveCode({
    hash: hashOf(code),
    clientId: params.clientId,
    userId,
    redirectUri: params.redirectUri,
    challenge: params.challenge,
    resource: params.resource,
    expiresAt: now + CODE_TTL_S
  });

  return redirectWith(params.redirectUri, { code, state: params.state });
}

export function denyRedirect({ redirectUri, state }: Pick<AuthorizeParams, 'redirectUri' | 'state'>): string {
  return redirectWith(redirectUri, { error: 'access_denied', state });
}

export function errorRedirect(params: Pick<AuthorizeParams, 'redirectUri' | 'state'>, { error, error_description }: OAuthError): string {
  return redirectWith(params.redirectUri, { error, error_description, state: params.state });
}

function redirectWith(base: string, fields: Record<string, string>): string {
  const url = new URL(base);
  for (const [name, value] of Object.entries(fields)) {
    if (value) {
      url.searchParams.set(name, value);
    }
  }

  return url.toString();
}

async function issue(store: OAuthStore, grant: Pick<TokenGrant, 'clientId' | 'userId' | 'resource'>, now: number): Promise<TokenResponse> {
  const access = `fmcp_a_${secret()}`;
  const refresh = `fmcp_r_${secret()}`;
  await store.saveGrant({
    ...grant,
    accessHash: hashOf(access),
    refreshHash: hashOf(refresh),
    accessExpiresAt: now + ACCESS_TTL_S,
    refreshExpiresAt: now + REFRESH_TTL_S
  });

  return { access_token: access, token_type: 'Bearer', expires_in: ACCESS_TTL_S, refresh_token: refresh, scope: MCP_SCOPE };
}

async function fromCode(store: OAuthStore, resource: string, form: URLSearchParams, now: number) {
  const code = await store.takeCode(hashOf(form.get('code') ?? ''));
  const invalid = failure('invalid_grant', 'the code is invalid, used or expired');
  if (!code || code.expiresAt < now) {
    return invalid;
  }
  if (code.clientId !== form.get('client_id') || code.redirectUri !== form.get('redirect_uri')) {
    return invalid;
  }
  if (challengeOf(form.get('code_verifier') ?? '') !== code.challenge) {
    return invalid;
  }

  const asked = form.get('resource');
  if (asked && asked !== code.resource) {
    return failure('invalid_target', 'resource does not match the authorization');
  }

  return issue(store, { clientId: code.clientId, userId: code.userId, resource: code.resource || resource }, now);
}

async function fromRefresh(store: OAuthStore, form: URLSearchParams, now: number) {
  const old = await store.takeByRefresh(hashOf(form.get('refresh_token') ?? ''));
  if (!old || old.refreshExpiresAt < now || old.clientId !== form.get('client_id')) {
    return failure('invalid_grant', 'the refresh token is invalid or expired');
  }

  return issue(store, { clientId: old.clientId, userId: old.userId, resource: old.resource }, now);
}

export async function exchange(store: OAuthStore, origin: string, form: URLSearchParams, now: number): Promise<TokenResponse | OAuthError> {
  const type = form.get('grant_type');
  if (type === 'authorization_code') {
    return fromCode(store, `${origin}/mcp`, form, now);
  }
  if (type === 'refresh_token') {
    return fromRefresh(store, form, now);
  }

  return failure('unsupported_grant_type', 'use authorization_code or refresh_token');
}

export async function verifyAccess(store: OAuthStore, token: string, now: number, resource: string): Promise<Verified | null> {
  const grant = await store.grantByAccess(hashOf(token));
  if (!grant || grant.accessExpiresAt < now || grant.resource !== resource) {
    return null;
  }

  return { userId: grant.userId, clientId: grant.clientId };
}

export async function revoke(store: OAuthStore, token: string): Promise<void> {
  await store.revoke(hashOf(token));
}
