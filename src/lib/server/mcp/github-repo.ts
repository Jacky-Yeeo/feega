import { createPrivateKey } from 'node:crypto';
import { SignJWT, importPKCS8 } from 'jose';
import { ToolRefusal, type FileEdit, type RepoPort, type RepoTarget } from './ports';

type Send = typeof fetch;
type Payload = any;

type Options = { appId: string; privateKey: string; installUrl: string; settingsUrl: string; installationsOf: (orgId: string) => Promise<number[]>; send?: Send; now?: () => number };

const API = 'https://api.github.com';
const RS256 = 'RS256';
const MS_PER_S = 1000;
const JWT_BACKDATE_S = 60;
const JWT_TTL_S = 540;
const HTTP_NOT_FOUND = 404;
const HTTP_FORBIDDEN = 403;
const BASE_HEADERS = { accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' };

export function githubAppIdOf(env: Record<string, string | undefined>): string {
  return env.GITHUB_APP_ID ?? env.GITHUB_APP_CLIENT_ID ?? '';
}

function refuseKey(): never {
  throw new ToolRefusal('The Feega GitHub App private key on this server is not valid.');
}

function pkcs8Of(pem: string): string {
  try {
    return createPrivateKey(pem.replace(/\\n/g, '\n')).export({ type: 'pkcs8', format: 'pem' }).toString();
  } catch {
    return refuseKey();
  }
}

const encodedPath = (path: string) => path.split('/').map(encodeURIComponent).join('/');

export function githubAppRepo({ appId, privateKey, installUrl, settingsUrl, installationsOf, send = fetch, now = Date.now }: Options): RepoPort {
  async function appJwt(): Promise<string> {
    if (!appId || !privateKey) {
      throw new ToolRefusal('The Feega GitHub App is not configured on this server.');
    }

    const key = await importPKCS8(pkcs8Of(privateKey), RS256).catch(refuseKey);
    const issued = Math.floor(now() / MS_PER_S);

    return new SignJWT({}).setProtectedHeader({ alg: RS256 }).setIssuer(appId).setIssuedAt(issued - JWT_BACKDATE_S).setExpirationTime(issued + JWT_TTL_S).sign(key);
  }

  const call = (method: string, path: string, token: string, body?: Payload) =>
    send(`${API}${path}`, {
      method,
      headers: { ...BASE_HEADERS, authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {})
    });

  async function installationToken(target: RepoTarget): Promise<string> {
    const jwt = await appJwt();
    const found = await call('GET', `/repos/${target.repo}/installation`, jwt);
    if (!found.ok) {
      throw new ToolRefusal(`Feega cannot reach ${target.repo}. Install the Feega GitHub App on it: ${installUrl}`);
    }

    const { id } = await found.json();
    const connected = await installationsOf(target.orgId);
    if (!connected.includes(id)) {
      throw new ToolRefusal(`Your team's GitHub connection does not cover ${target.repo}. An admin connects or refreshes GitHub in the team settings: ${settingsUrl}`);
    }

    const minted = await call('POST', `/app/installations/${id}/access_tokens`, jwt);
    if (!minted.ok) {
      throw new ToolRefusal(`GitHub would not give Feega access to ${target.repo} (${minted.status}).`);
    }

    return (await minted.json()).token;
  }

  const contentsPath = ({ repo, branch }: RepoTarget, path: string) => `/repos/${repo}/contents/${encodedPath(path)}?ref=${encodeURIComponent(branch)}`;

  async function read(target: RepoTarget, path: string): Promise<string> {
    const token = await installationToken(target);
    const response = await call('GET', contentsPath(target, path), token);
    if (response.status === HTTP_NOT_FOUND) {
      throw new ToolRefusal(`${path} does not exist on ${target.repo}@${target.branch}.`);
    }
    if (!response.ok) {
      throw new ToolRefusal(`GitHub refused to read ${path} (${response.status}).`);
    }

    const body: Payload = await response.json();
    if (Array.isArray(body)) {
      return body.map((entry: Payload) => (entry.type === 'dir' ? `${entry.name}/` : entry.name)).join('\n');
    }

    return Buffer.from(body.content, 'base64').toString('utf8');
  }

  async function edit(target: RepoTarget, { path, content, message }: FileEdit) {
    const token = await installationToken(target);
    const existing = await call('GET', contentsPath(target, path), token);
    const sha = existing.ok ? (await existing.json()).sha : null;
    const response = await call('PUT', `/repos/${target.repo}/contents/${encodedPath(path)}`, token, {
      message,
      content: Buffer.from(content).toString('base64'),
      branch: target.branch,
      ...(sha ? { sha } : {})
    });
    if (response.status === HTTP_FORBIDDEN || response.status === HTTP_NOT_FOUND) {
      throw new ToolRefusal(`GitHub refused the commit to ${target.repo}@${target.branch}. The Feega app needs Contents: write on this repo, and the branch must allow it.`);
    }
    if (!response.ok) {
      throw new ToolRefusal(`GitHub rejected the commit (${response.status}).`);
    }

    return { commitUrl: (await response.json()).commit.html_url as string };
  }

  return { read, edit };
}
