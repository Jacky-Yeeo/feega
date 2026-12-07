import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { exchange, registerClient, revoke, verifyAccess, clientNameOf, MCP_SCOPE, SCOPE_LEVEL, type OAuthError } from './oauth';
import type { OAuthStore } from './oauth-store';
import type { McpPorts } from './ports';
import { clientOf } from '../../../../inspect/src/sources';
import { buildServer } from './tools';

export type McpDeps = {
  store: OAuthStore;
  ports: McpPorts;
  orgIdsOf: (userId: string) => Promise<string[]>;
  editOrgIdsOf: (userId: string) => Promise<string[]>;
  now: () => number;
  sessions?: (source: string) => unknown;
};

const MS_PER_S = 1000;
const BEARER = /^Bearer\s+(\S+)$/i;
const PROTECTED_RESOURCE_PATH = '/.well-known/oauth-protected-resource/mcp';

enum Http {
  Ok = 200,
  Created = 201,
  BadRequest = 400,
  Unauthorized = 401,
  MethodNotAllowed = 405
}

const JSON_HEADERS = { 'content-type': 'application/json', 'cache-control': 'no-store' };

const answer = (payload: unknown, status: number = Http.Ok) => new Response(JSON.stringify(payload), { status, headers: JSON_HEADERS });

const seconds = (now: () => number) => Math.floor(now() / MS_PER_S);

export const resourceOf = (origin: string) => `${origin}/mcp`;

export function protectedResourceMetadata(origin: string) {
  return {
    resource: resourceOf(origin),
    authorization_servers: [origin],
    bearer_methods_supported: ['header'],
    scopes_supported: [MCP_SCOPE],
    resource_name: 'Feega'
  };
}

export function authServerMetadata(origin: string) {
  return {
    issuer: origin,
    authorization_endpoint: `${origin}/oauth/authorize`,
    token_endpoint: `${origin}/oauth/token`,
    registration_endpoint: `${origin}/oauth/register`,
    revocation_endpoint: `${origin}/oauth/revoke`,
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'],
    scopes_supported: [MCP_SCOPE]
  };
}

const oauthFailure = (failure: OAuthError) => answer(failure, Http.BadRequest);

async function metadataOf(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const metadata = JSON.parse(await request.text());

    return metadata && typeof metadata === 'object' && !Array.isArray(metadata) ? metadata : null;
  } catch {
    return null;
  }
}

export async function handleRegister(request: Request, { store, now }: McpDeps): Promise<Response> {
  const metadata = await metadataOf(request);
  if (!metadata) {
    return oauthFailure({ error: 'invalid_client_metadata', error_description: 'body must be a JSON object' });
  }

  const result = await registerClient(store, metadata, seconds(now));

  return 'error' in result ? oauthFailure(result) : answer(result, Http.Created);
}

export async function handleToken(request: Request, { store, now }: McpDeps): Promise<Response> {
  const form = new URLSearchParams(await request.text());
  const result = await exchange(store, new URL(request.url).origin, form, seconds(now));

  return 'error' in result ? oauthFailure(result) : answer(result);
}

export async function handleRevoke(request: Request, { store }: McpDeps): Promise<Response> {
  const token = new URLSearchParams(await request.text()).get('token');
  if (token) {
    await revoke(store, token);
  }

  return answer({});
}

function challenge(origin: string, token: string | null): Response {
  const error = token ? ', error="invalid_token"' : '';

  return new Response(JSON.stringify({ error: 'unauthorized' }), {
    status: Http.Unauthorized,
    headers: { ...JSON_HEADERS, 'www-authenticate': `Bearer resource_metadata="${origin}${PROTECTED_RESOURCE_PATH}"${error}` }
  });
}

const INITIALIZE = 'initialize';

type Call = { method?: string; params?: { clientInfo?: { name?: unknown } } } | null;

async function opening(request: Request): Promise<Call> {
  try {
    const body = JSON.parse(await request.clone().text());
    const calls: Call[] = Array.isArray(body) ? body : [body];

    return calls.find((call) => call?.method === INITIALIZE) ?? null;
  } catch {
    return null;
  }
}

async function noteSession(request: Request, deps: McpDeps) {
  if (!deps.sessions) {
    return;
  }

  const call = await opening(request);
  if (!call) {
    return;
  }

  const name = call.params?.clientInfo?.name;

  try {
    await deps.sessions(clientOf(typeof name === 'string' ? name : undefined));
  } catch {
    return;
  }
}

export async function handleMcp(request: Request, deps: McpDeps): Promise<Response> {
  const origin = new URL(request.url).origin;
  const token = BEARER.exec(request.headers.get('authorization') ?? '')?.[1] ?? null;
  const verified = token ? await verifyAccess(deps.store, token, seconds(deps.now), resourceOf(origin)) : null;
  if (!verified) {
    return challenge(origin, token);
  }

  if (request.method !== 'POST') {
    return new Response(null, { status: Http.MethodNotAllowed, headers: { allow: 'POST' } });
  }

  await noteSession(request, deps);

  const caller = { userId: verified.userId, orgIds: await deps.orgIdsOf(verified.userId), editOrgIds: await deps.editOrgIdsOf(verified.userId), client: await clientNameOf(deps.store, verified.clientId), grant: SCOPE_LEVEL[MCP_SCOPE] };
  const server = buildServer(deps.ports, caller);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);

  return transport.handleRequest(request);
}
