import { generateKeyPairSync } from 'node:crypto';
import { decodeJwt } from 'jose';
import { beforeEach, describe, expect, it } from 'vitest';
import { githubAppIdOf, githubAppRepo } from './github-repo';
import { ToolRefusal } from './ports';

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
const TARGET = { repo: 'acme/landing', branch: 'main', orgId: 'o1' };
const SETTINGS_URL = 'https://oh.feega.app/app/settings/github';
const NOW = 1_800_000_000_000;
const INSTALL_URL = 'https://github.com/apps/feega/installations/new';

type Call = { method: string; path: string; auth: string; body: any };

let calls: Call[];
let routes: Record<string, () => Response>;

const answer = (status: number, body: unknown) => () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const send = (async (url: string, init: RequestInit = {}) => {
  const path = new URL(url).pathname + new URL(url).search;
  const method = init.method ?? 'GET';
  calls.push({ method, path, auth: (init.headers as Record<string, string>).authorization, body: init.body ? JSON.parse(init.body as string) : null });
  const route = routes[`${method} ${path}`] ?? routes[`${method} ${new URL(url).pathname}`];

  return route ? route() : new Response('{}', { status: 404 });
}) as typeof fetch;

let installations: number[];

const repoWith = (key: string) => githubAppRepo({ appId: '123', privateKey: key, installUrl: INSTALL_URL, settingsUrl: SETTINGS_URL, installationsOf: async () => installations, send, now: () => NOW });

const repo = () => repoWith(privateKey);

const b64 = (value: string) => Buffer.from(value).toString('base64');

beforeEach(() => {
  calls = [];
  installations = [77];
  routes = {
    'GET /repos/acme/landing/installation': answer(200, { id: 77 }),
    'POST /app/installations/77/access_tokens': answer(201, { token: 'inst-token' }),
    'GET /repos/acme/landing/contents/src/a.ts?ref=main': answer(200, { type: 'file', sha: 'blob1', content: b64('export const a = 1;\n'), encoding: 'base64' }),
    'PUT /repos/acme/landing/contents/src/a.ts': answer(200, { commit: { html_url: 'https://github.com/acme/landing/commit/abc' } })
  };
});

describe('githubAppRepo', () => {
  it('signs an app JWT for the installation lookup', async () => {
    await repo().read(TARGET, 'src/a.ts');
    const jwt = decodeJwt(calls[0].auth.replace('Bearer ', ''));

    expect(jwt.iss).toBe('123');
    expect(jwt.exp).toBeGreaterThan(NOW / 1000);
    expect(jwt.exp as number).toBeLessThanOrEqual(NOW / 1000 + 600);
  });

  it('reads a file with the installation token', async () => {
    const content = await repo().read(TARGET, 'src/a.ts');

    expect(content).toBe('export const a = 1;\n');
    expect(calls.at(-1)).toMatchObject({ path: '/repos/acme/landing/contents/src/a.ts?ref=main', auth: 'Bearer inst-token' });
  });

  it('lists a directory', async () => {
    routes['GET /repos/acme/landing/contents/src?ref=main'] = answer(200, [{ name: 'a.ts', type: 'file' }, { name: 'lib', type: 'dir' }]);

    expect(await repo().read(TARGET, 'src')).toBe('a.ts\nlib/');
  });

  it('commits an edit on the branch with the file sha', async () => {
    const { commitUrl } = await repo().edit(TARGET, { path: 'src/a.ts', content: 'new', message: 'Edit via Feega MCP: x' });
    const put = calls.find((call) => call.method === 'PUT');

    expect(commitUrl).toBe('https://github.com/acme/landing/commit/abc');
    expect(put?.body).toEqual({ message: 'Edit via Feega MCP: x', content: b64('new'), branch: 'main', sha: 'blob1' });
  });

  it('creates a file that does not exist yet, without a sha', async () => {
    routes['GET /repos/acme/landing/contents/src/new.ts?ref=main'] = answer(404, { message: 'Not Found' });
    routes['PUT /repos/acme/landing/contents/src/new.ts'] = answer(201, { commit: { html_url: 'https://github.com/acme/landing/commit/def' } });
    await repo().edit(TARGET, { path: 'src/new.ts', content: 'x', message: 'm' });

    expect(calls.find((call) => call.method === 'PUT')?.body).not.toHaveProperty('sha');
  });

  it('refuses with the install link when the app is not installed on the repo', async () => {
    routes['GET /repos/acme/landing/installation'] = answer(404, { message: 'Not Found' });
    const failure = await repo().read(TARGET, 'src/a.ts').catch((error) => error);

    expect(failure).toBeInstanceOf(ToolRefusal);
    expect(failure.message).toContain('acme/landing');
    expect(failure.message).toContain(INSTALL_URL);
  });

  it('refuses an account that never connected GitHub, and points at the settings page', async () => {
    installations = [];
    const failure = await repo().edit(TARGET, { path: 'src/a.ts', content: 'x', message: 'm' }).catch((error) => error);

    expect(failure).toBeInstanceOf(ToolRefusal);
    expect(failure.message).toContain(SETTINGS_URL);
    expect(calls.some((call) => call.method === 'PUT')).toBe(false);
  });

  it('refuses a repo whose installation is not one of the account installations', async () => {
    installations = [5];
    const failure = await repo().read(TARGET, 'src/a.ts').catch((error) => error);

    expect(failure).toBeInstanceOf(ToolRefusal);
    expect(failure.message).toContain('acme/landing');
    expect(failure.message).toContain(SETTINGS_URL);
    expect(calls.some((call) => call.path.startsWith('/app/installations'))).toBe(false);
  });

  it('asks the installations of the team that owns the project', async () => {
    const asked: string[] = [];
    await githubAppRepo({ appId: '123', privateKey, installUrl: INSTALL_URL, settingsUrl: SETTINGS_URL, installationsOf: async (orgId) => (asked.push(orgId), [77]), send, now: () => NOW }).read(TARGET, 'src/a.ts');

    expect(asked).toEqual(['o1']);
  });

  it('refuses when GitHub rejects the commit', async () => {
    routes['PUT /repos/acme/landing/contents/src/a.ts'] = answer(403, { message: 'Resource not accessible by integration' });
    const failure = await repo().edit(TARGET, { path: 'src/a.ts', content: 'x', message: 'm' }).catch((error) => error);

    expect(failure).toBeInstanceOf(ToolRefusal);
    expect(failure.message).toContain('Contents');
  });

  it('refuses clearly when the app credentials are not configured', async () => {
    const failure = await githubAppRepo({ appId: '', privateKey: '', installUrl: INSTALL_URL, settingsUrl: SETTINGS_URL, installationsOf: async () => [77], send, now: () => NOW }).read(TARGET, 'a').catch((error) => error);

    expect(failure).toBeInstanceOf(ToolRefusal);
    expect(failure.message).toContain('not configured');
  });

  it('says when the file does not exist on the branch', async () => {
    const failure = await repo().read(TARGET, 'nope.ts').catch((error) => error);

    expect(failure).toBeInstanceOf(ToolRefusal);
    expect(failure.message).toContain('nope.ts');
  });
});

describe('GitHub App credentials', () => {
  it('signs with a PKCS#1 private key as downloaded from GitHub', async () => {
    const pkcs1 = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs1', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } }).privateKey;
    await repoWith(pkcs1).read(TARGET, 'src/a.ts');

    expect(decodeJwt(calls[0].auth.replace('Bearer ', '')).iss).toBe('123');
  });

  it('accepts a key with escaped newlines', async () => {
    const escaped = privateKey.replace(/\n/g, '\\n');
    await repoWith(escaped).read(TARGET, 'src/a.ts');

    expect(calls[0].auth).toMatch(/^Bearer /);
  });

  it('refuses with a clear message when the key is not a private key', async () => {
    const failure = await repoWith('not a key').read(TARGET, 'src/a.ts').catch((error) => error);

    expect(failure).toBeInstanceOf(ToolRefusal);
    expect(failure.message).toContain('private key');
  });

  it('falls back to the client id when there is no app id', () => {
    expect(githubAppIdOf({ GITHUB_APP_CLIENT_ID: 'Iv1.abc' })).toBe('Iv1.abc');
    expect(githubAppIdOf({ GITHUB_APP_ID: '42', GITHUB_APP_CLIENT_ID: 'Iv1.abc' })).toBe('42');
    expect(githubAppIdOf({})).toBe('');
  });
});
