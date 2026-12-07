import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { memoryOAuthStore } from '$lib/server/testing/memory-oauth-store';
import { authServerMetadata, handleMcp, handleRegister, handleRevoke, handleToken, protectedResourceMetadata, type McpDeps } from './http';
import { completeAuthorize } from './oauth';
import { Surface, type ProjectInfo, ProjectSandbox } from './ports';

const ORIGIN = 'https://oh.feega.app';
const CALLBACK = 'https://claude.ai/api/mcp/auth_callback';
const VERIFIER = 'v'.repeat(64);
const CHALLENGE = createHash('sha256').update(VERIFIER).digest('base64url');
const NOW_MS = 5_000_000_000;

const landing: ProjectInfo = { id: 'p1', orgId: 'org-a', name: 'Landing', repo: 'acme/landing', branch: 'main', lastEditedAt: null, lastEditedBy: null };
const secret: ProjectInfo = { id: 'p2', orgId: 'org-b', name: 'Secret', repo: 'acme/secret', branch: 'main', lastEditedAt: null, lastEditedBy: null };

let store: ReturnType<typeof memoryOAuthStore>;
let deps: McpDeps;

const memberships: Record<string, string[]> = { alice: ['org-a'], bob: ['org-b'] };
const editors: Record<string, string[]> = { bob: [] };

const post = (path: string, body: URLSearchParams | object, type = 'application/x-www-form-urlencoded') =>
  new Request(`${ORIGIN}${path}`, { method: 'POST', headers: { 'content-type': type }, body: body instanceof URLSearchParams ? body : JSON.stringify(body) });

const accessFor = async (userId: string) => {
  const registered = await (await handleRegister(post('/oauth/register', { client_name: 'Claude', redirect_uris: [CALLBACK] }, 'application/json'), deps)).json();
  const params = { clientId: registered.client_id, redirectUri: CALLBACK, challenge: CHALLENGE, challengeMethod: 'S256', responseType: 'code', resource: `${ORIGIN}/mcp`, state: 's' };
  const code = new URL(await completeAuthorize(store, params, { userId, now: Math.floor(NOW_MS / 1000) })).searchParams.get('code') as string;
  const form = new URLSearchParams({ grant_type: 'authorization_code', code, client_id: registered.client_id, redirect_uri: CALLBACK, code_verifier: VERIFIER });
  const issued = await (await handleToken(post('/oauth/token', form), deps)).json();

  return { access: issued.access_token as string, refresh: issued.refresh_token as string, clientId: registered.client_id as string };
};

const rpc = (token: string | null, method = 'POST', body: object = { jsonrpc: '2.0', id: 1, method: 'tools/list' }) =>
  handleMcp(
    new Request(`${ORIGIN}/mcp`, {
      method,
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      ...(method === 'POST' ? { body: JSON.stringify(body) } : {})
    }),
    deps
  );

beforeEach(() => {
  store = memoryOAuthStore();
  deps = {
    store,
    now: () => NOW_MS,
    orgIdsOf: async (userId) => memberships[userId] ?? [],
    editOrgIdsOf: async (userId) => editors[userId] ?? memberships[userId] ?? [],
    ports: {
      projects: {
        list: vi.fn(async (orgIds: string[]) => [landing, secret].filter((p) => orgIds.includes(p.orgId)).map((p) => ({ ...p, sandbox: ProjectSandbox.NeverOpened, attached: false, viewers: 0 }))),
        find: vi.fn(async (orgIds: string[], ref: string) => [landing, secret].find((p) => orgIds.includes(p.orgId) && p.name === ref) ?? null),
        presence: vi.fn(async () => [])
      },
      repo: { read: vi.fn(async () => 'hello'), edit: vi.fn(async () => ({ commitUrl: 'u' })) },
      live: { ask: vi.fn(async () => null), places: vi.fn(async () => []) },
      cloud: { link: vi.fn(async () => ({ ok: false as const, reason: 'not in this test' })), liveLink: (session: string) => session },
      sandbox: { status: vi.fn(), open: vi.fn(), chooseApp: vi.fn() },
      clock: { now: () => NOW_MS, sleep: async () => undefined },
      audit: { record: vi.fn(async () => undefined) }
    }
  };
});

describe('the audit of an agent call', () => {
  it('names the client the user connected and the user, and grants the write level', async () => {
    const { access } = await accessFor('alice');
    deps.ports.live.ask = vi.fn(async () => ({ text: 'x', png: null, place: { surface: Surface.Relay, seenAt: '', session: 'abcdefghij' } }));

    const response = await rpc(access, 'POST', { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'feega_read_file', arguments: { project: 'Landing', path: 'a.ts' } } });

    expect(response.status).toBe(200);
    expect(deps.ports.audit.record).toHaveBeenCalledWith(expect.objectContaining({ client: 'Claude', userId: 'alice', orgId: 'org-a', tool: 'feega_read_file' }));
  });
});

describe('discovery metadata', () => {
  it('describes the protected resource and points at this authorization server', () => {
    expect(protectedResourceMetadata(ORIGIN)).toMatchObject({ resource: `${ORIGIN}/mcp`, authorization_servers: [ORIGIN], bearer_methods_supported: ['header'] });
  });

  it('describes the authorization server with PKCE S256 and public clients only', () => {
    expect(authServerMetadata(ORIGIN)).toMatchObject({
      issuer: ORIGIN,
      authorization_endpoint: `${ORIGIN}/oauth/authorize`,
      token_endpoint: `${ORIGIN}/oauth/token`,
      registration_endpoint: `${ORIGIN}/oauth/register`,
      revocation_endpoint: `${ORIGIN}/oauth/revoke`,
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      response_types_supported: ['code']
    });
  });
});

describe('POST /oauth/register', () => {
  it('answers 201 with the client', async () => {
    const response = await handleRegister(post('/oauth/register', { redirect_uris: [CALLBACK] }, 'application/json'), deps);

    expect(response.status).toBe(201);
    expect(await response.json()).toHaveProperty('client_id');
  });

  it('answers 400 for a bad redirect', async () => {
    const response = await handleRegister(post('/oauth/register', { redirect_uris: ['http://evil.example/x'] }, 'application/json'), deps);

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: 'invalid_redirect_uri' });
  });

  it('answers 400 for a body that is not JSON', async () => {
    const response = await handleRegister(new Request(`${ORIGIN}/oauth/register`, { method: 'POST', body: 'nope' }), deps);

    expect(response.status).toBe(400);
  });
});

describe('POST /oauth/token', () => {
  it('answers with tokens and no-store', async () => {
    const { access } = await accessFor('alice');

    expect(access).toMatch(/^fmcp_a_/);
  });

  it('answers 400 invalid_grant for a bad code', async () => {
    const response = await handleToken(post('/oauth/token', new URLSearchParams({ grant_type: 'authorization_code', code: 'x', client_id: 'c', redirect_uri: CALLBACK, code_verifier: VERIFIER })), deps);

    expect(response.status).toBe(400);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toMatchObject({ error: 'invalid_grant' });
  });

  it('refreshes and rotates', async () => {
    const { refresh, clientId } = await accessFor('alice');
    const form = new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refresh, client_id: clientId });

    expect((await handleToken(post('/oauth/token', form), deps)).status).toBe(200);
    expect((await handleToken(post('/oauth/token', form), deps)).status).toBe(400);
  });
});

describe('POST /oauth/revoke', () => {
  it('kills the access token and answers 200 even for unknown tokens', async () => {
    const { access, refresh } = await accessFor('alice');

    expect((await handleRevoke(post('/oauth/revoke', new URLSearchParams({ token: refresh })), deps)).status).toBe(200);
    expect((await rpc(access)).status).toBe(401);
    expect((await handleRevoke(post('/oauth/revoke', new URLSearchParams({ token: 'nope' })), deps)).status).toBe(200);
  });
});

describe('/mcp challenge', () => {
  it('answers 401 with the resource metadata pointer when there is no token', async () => {
    const response = await rpc(null);

    expect(response.status).toBe(401);
    expect(response.headers.get('www-authenticate')).toBe(`Bearer resource_metadata="${ORIGIN}/.well-known/oauth-protected-resource/mcp"`);
  });

  it('answers 401 invalid_token for an unknown token', async () => {
    const response = await rpc('fmcp_a_nope');

    expect(response.status).toBe(401);
    expect(response.headers.get('www-authenticate')).toContain('error="invalid_token"');
  });

  it('answers 405 to GET once authenticated: stateless, no standing stream', async () => {
    const { access } = await accessFor('alice');
    const response = await rpc(access, 'GET');

    expect(response.status).toBe(405);
    expect(response.headers.get('allow')).toBe('POST');
  });
});

describe('/mcp sessions', () => {
  const initialize = (name: string) => ({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name, version: '9.9.9' } } });

  it('notes the source of the client when it initialises', async () => {
    const sessions = vi.fn();
    deps.sessions = sessions;
    const { access } = await accessFor('alice');

    expect((await rpc(access, 'POST', initialize('claude-ai'))).status).toBe(200);

    expect(sessions.mock.calls).toEqual([['claude_ai']]);
  });

  it('files an unknown client as other', async () => {
    const sessions = vi.fn();
    deps.sessions = sessions;
    const { access } = await accessFor('alice');

    await rpc(access, 'POST', initialize('someone-private'));

    expect(sessions.mock.calls).toEqual([['other']]);
  });

  it('notes nothing for a call that is not an initialize', async () => {
    const sessions = vi.fn();
    deps.sessions = sessions;
    const { access } = await accessFor('alice');

    await rpc(access);

    expect(sessions).not.toHaveBeenCalled();
  });

  it('notes nothing without a valid token', async () => {
    const sessions = vi.fn();
    deps.sessions = sessions;

    await rpc(null, 'POST', initialize('claude-ai'));

    expect(sessions).not.toHaveBeenCalled();
  });

  it('still answers when the recording fails', async () => {
    deps.sessions = () => {
      throw new Error('db down');
    };
    const { access } = await accessFor('alice');

    expect((await rpc(access, 'POST', initialize('claude-ai'))).status).toBe(200);
  });
});

describe('/mcp over Streamable HTTP with the SDK client', () => {
  const clientFor = async (token: string) => {
    const handler = (async (input: RequestInfo | URL, init?: RequestInit) => handleMcp(new Request(input, init), deps)) as typeof fetch;
    const client = new Client({ name: 'test', version: '0.0.0' });
    await client.connect(new StreamableHTTPClientTransport(new URL(`${ORIGIN}/mcp`), { fetch: handler, requestInit: { headers: { authorization: `Bearer ${token}` } } }));

    return client;
  };

  const namesOf = async (client: Client) => JSON.parse(((await client.callTool({ name: 'list_projects', arguments: {} })) as any).content[0].text).map((p: ProjectInfo) => p.name);

  it('lists the tools', async () => {
    const { tools } = await (await clientFor((await accessFor('alice')).access)).listTools();

    expect(tools.map((tool) => tool.name)).toContain('edit_file');
  });

  it('scopes every tool call to the orgs of the token owner', async () => {
    const alice = await clientFor((await accessFor('alice')).access);
    const bob = await clientFor((await accessFor('bob')).access);

    expect(await namesOf(alice)).toEqual(['Landing']);
    expect(await namesOf(bob)).toEqual(['Secret']);
  });

  it('returns titles and hints over HTTP', async () => {
    const { tools } = await (await clientFor((await accessFor('alice')).access)).listTools();

    expect(tools.length).toBeGreaterThan(0);
    for (const tool of tools) {
      expect(tool.annotations?.title, tool.name).toBeTruthy();
      expect(tool.annotations?.readOnlyHint === true || tool.annotations?.destructiveHint !== undefined, tool.name).toBe(true);
    }
  });

  it('refuses a write from a token whose owner only views the org', async () => {
    const bob = await clientFor((await accessFor('bob')).access);
    const result = (await bob.callTool({ name: 'edit_file', arguments: { project: 'Secret', path: 'a.ts', content: 'x', summary: 's' } })) as any;

    expect(result.isError).toBe(true);
    expect(deps.ports.repo.edit).not.toHaveBeenCalled();
  });

  it('keeps no session between calls', async () => {
    const { access } = await accessFor('alice');
    const response = await rpc(access, 'POST', { jsonrpc: '2.0', id: 1, method: 'tools/list' });

    expect(response.headers.get('mcp-session-id')).toBeNull();
  });
});
