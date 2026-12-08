import type { Grant } from './grant-cookie';

type Send = typeof fetch;
type Clock = () => number;
type Payload = any;
type Keeper = { current: () => Promise<string>; renew: () => Promise<string> };
type Method = 'GET' | 'POST' | 'PATCH';

const API = 'https://api.github.com';
const AUTHORIZE = 'https://github.com/login/oauth/authorize';
const ACCESS_TOKEN = 'https://github.com/login/oauth/access_token';
const INSTALL = 'https://github.com/apps';
const FILE_MODE = '100644';
const BRANCH_PREFIX = 'feega/';
const PAGE_SIZE = 100;
const JSON_TYPE = 'application/json';
const SECOND_MS = 1000;
const REFRESH_MARGIN_MS = 60 * SECOND_MS;
const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_TOO_MANY = 429;
const HTTP_UNPROCESSABLE = 422;
const NOT_INTEGRATED = 'Resource not accessible by integration';

export enum Readability {
  Readable = 'readable',
  Unreadable = 'unreadable',
  Unavailable = 'unavailable'
}

const rateLimited = (response: Response) => response.status === HTTP_TOO_MANY || response.headers.get('x-ratelimit-remaining') === '0';

const READABILITY: [(response: Response) => boolean, Readability][] = [
  [(response) => response.ok, Readability.Readable],
  [rateLimited, Readability.Unavailable],
  [(response) => [HTTP_UNAUTHORIZED, HTTP_FORBIDDEN, HTTP_NOT_FOUND].includes(response.status), Readability.Unreadable]
];

const readabilityOf = (response: Response) => READABILITY.find(([matches]) => matches(response))?.[1] ?? Readability.Unavailable;

export enum RepoRefusal {
  NameTaken = 'name-taken',
  NoPermission = 'no-permission'
}

export class RepoRefused extends Error {
  refusal: RepoRefusal;

  constructor(refusal: RepoRefusal) {
    super(`GitHub refused the repo: ${refusal}`);
    this.refusal = refusal;
  }
}

export class GitHubStatus extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

export class AccessError extends Error {
  installUrl: string;

  constructor(installUrl: string) {
    super(`Feega cannot reach this repo. Give Feega access to your repos: ${installUrl}`);
    this.installUrl = installUrl;
  }
}

export const authorizeUrl = ({ clientId, state, redirect }: { clientId: string; state: string; redirect: string }) => `${AUTHORIZE}?${new URLSearchParams({ client_id: clientId, state, redirect_uri: redirect })}`;

export const installUrlOf = (slug: string) => `${INSTALL}/${slug}/installations/new`;

async function exchange(fields: Record<string, string | null>, send: Send, now: Clock): Promise<Grant> {
  const response = await send(ACCESS_TOKEN, {
    method: 'POST',
    headers: { accept: JSON_TYPE, 'content-type': JSON_TYPE },
    body: JSON.stringify(fields)
  });
  const answer: Payload = await response.json();
  if (!answer.access_token) {
    throw new Error(`GitHub refused the sign-in: ${answer.error ?? response.status}`);
  }

  const at = now();
  return {
    token: answer.access_token,
    expiresAt: at + (answer.expires_in ?? Infinity) * SECOND_MS,
    refreshToken: answer.refresh_token ?? null,
    refreshExpiresAt: at + (answer.refresh_token_expires_in ?? Infinity) * SECOND_MS
  };
}

type GrantRequest = { clientId: string; secret: string; code: string; send?: Send; now?: Clock };

export const grantOf = ({ clientId, secret, code, send = fetch, now = Date.now }: GrantRequest): Promise<Grant> => exchange({ client_id: clientId, client_secret: secret, code }, send, now);

type KeeperOptions = { grant: Grant; app: { clientId: string; secret: string }; send?: Send; now?: Clock; onRenew?: (grant: Grant) => void };

export function keeperOf({ grant, app, send = fetch, now = Date.now, onRenew = () => {} }: KeeperOptions): Keeper {
  let held = grant;
  let pending: Promise<string> | null = null;

  async function refresh() {
    held = await exchange({ client_id: app.clientId, client_secret: app.secret, grant_type: 'refresh_token', refresh_token: held.refreshToken }, send, now);
    onRenew(held);
    return held.token;
  }

  function renew(): Promise<string> {
    pending ??= refresh().finally(() => (pending = null));
    return pending;
  }

  async function current() {
    if (now() < held.expiresAt - REFRESH_MARGIN_MS) {
      return held.token;
    }

    return renew();
  }

  return { current, renew };
}

async function repoRefusal(response: Response): Promise<RepoRefusal | null> {
  if (response.status === HTTP_UNPROCESSABLE) {
    return RepoRefusal.NameTaken;
  }

  const notIntegrated = [HTTP_FORBIDDEN, HTTP_NOT_FOUND].includes(response.status) && (await response.clone().text()).includes(NOT_INTEGRATED);

  return notIntegrated || response.status === HTTP_FORBIDDEN ? RepoRefusal.NoPermission : null;
}

async function refusal(response: Response, installUrl: string) {
  const refused = response.status === HTTP_FORBIDDEN || (response.status === HTTP_NOT_FOUND && (await response.clone().text()).includes(NOT_INTEGRATED));
  return refused ? new AccessError(installUrl) : null;
}

type RepoStart = { repo: string; branch: string; files: Record<string, string>; message: string };

type PullRequest = { repo: string; ref?: string | null; commit?: string | null; id: string; files: Record<string, string | null>; title: string; body: string };

export function github(keeper: Keeper, { send = fetch, installUrl = '' }: { send?: Send; installUrl?: string } = {}) {
  const base = { accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' };

  async function attempt(method: Method, path: string, body: Payload, token: string) {
    const headers = { ...base, authorization: `Bearer ${token}` };
    const init = body ? { method, headers: { ...headers, 'content-type': JSON_TYPE }, body: JSON.stringify(body) } : { method, headers };
    return send(`${API}${path}`, init);
  }

  async function answer(method: Method, path: string, body?: Payload) {
    const response = await attempt(method, path, body, await keeper.current());
    if (response.status !== HTTP_UNAUTHORIZED) {
      return response;
    }

    return attempt(method, path, body, await keeper.renew());
  }

  async function call(method: Method, path: string, body?: Payload) {
    const response = await answer(method, path, body);
    if (response.ok) {
      return response;
    }

    throw (await refusal(response, installUrl)) ?? new GitHubStatus(response.status, `GitHub ${method} ${path.split('?')[0]}: ${response.status}`);
  }

  const read = async (path: string): Promise<Payload> => (await call('GET', path)).json();
  const write = async (path: string, body: Payload): Promise<Payload> => (await call('POST', path, body)).json();

  async function user() {
    const { login, avatar_url } = await read('/user');
    return { login, avatar: avatar_url };
  }

  async function pages(path: string, key: string): Promise<Payload[]> {
    const all: Payload[] = [];
    for (let page = 1; ; page++) {
      const batch = (await read(`${path}?per_page=${PAGE_SIZE}&page=${page}`))[key];
      all.push(...batch);
      if (batch.length < PAGE_SIZE) {
        return all;
      }
    }
  }

  async function installationIds(): Promise<number[]> {
    return (await pages('/user/installations', 'installations')).map((i: Payload) => i.id);
  }

  async function account() {
    const { id, login, avatar_url } = await read('/user');
    return { githubUserId: id as number, login: login as string, avatar: (avatar_url ?? '') as string, installationIds: await installationIds() };
  }

  async function repos() {
    const installations = await pages('/user/installations', 'installations');
    const lists = await Promise.all(installations.map((i: Payload) => pages(`/user/installations/${i.id}/repositories`, 'repositories')));
    return lists.flat().map((r: Payload) => ({ name: r.full_name, private: r.private, branch: r.default_branch, updated: r.pushed_at }));
  }

  async function branches(repo: string) {
    const list = await read(`/repos/${repo}/branches?per_page=${PAGE_SIZE}`);
    return list.map((b: Payload) => b.name);
  }

  async function canRead(repo: string) {
    try {
      return readabilityOf(await answer('GET', `/repos/${repo}`));
    } catch {
      return Readability.Unavailable;
    }
  }

  async function permissionsOf(repo: string): Promise<{ pull: boolean; push: boolean } | null> {
    const response = await answer('GET', `/repos/${repo}`);
    if (!response.ok) {
      return null;
    }

    const { permissions } = await response.json();

    return { pull: Boolean(permissions?.pull), push: Boolean(permissions?.push) };
  }

  const tarball = async (repo: string, ref: string) => (await call('GET', `/repos/${repo}/tarball/${ref}`)).body;

  async function headOf(repo: string, ref: string) {
    const { sha } = await read(`/repos/${repo}/commits/${ref}`);
    return sha;
  }

  async function entryOf(repo: string, path: string, content: string | null) {
    if (content === null) {
      return { path, mode: FILE_MODE, type: 'blob', sha: null };
    }

    const { sha } = await write(`/repos/${repo}/git/blobs`, { content, encoding: 'utf-8' });
    return { path, mode: FILE_MODE, type: 'blob', sha };
  }

  async function pullRequest({ repo, ref, commit, id, files, title, body }: PullRequest) {
    const base = ref || (await read(`/repos/${repo}`)).default_branch;
    const parent = commit ?? (await headOf(repo, base));
    const { tree } = await read(`/repos/${repo}/git/commits/${parent}`);
    const entries = await Promise.all(Object.entries(files).map(([path, content]) => entryOf(repo, path, content)));
    const changed = await write(`/repos/${repo}/git/trees`, { base_tree: tree.sha, tree: entries });
    const made = await write(`/repos/${repo}/git/commits`, { message: title, tree: changed.sha, parents: [parent] });
    const head = `${BRANCH_PREFIX}${id}`;
    await write(`/repos/${repo}/git/refs`, { ref: `refs/heads/${head}`, sha: made.sha });
    const pull = await write(`/repos/${repo}/pulls`, { title, head, base, body });

    return pull.html_url;
  }

  async function treeAt(repo: string, commit: string): Promise<{ path: string; sha: string; size: number }[]> {
    const { tree } = await read(`/repos/${repo}/git/commits/${commit}`);
    const listed = await read(`/repos/${repo}/git/trees/${tree.sha}?recursive=1`);

    return listed.tree.filter((entry: Payload) => entry.type === 'blob').map((entry: Payload) => ({ path: entry.path, sha: entry.sha, size: entry.size ?? 0 }));
  }

  async function blobText(repo: string, sha: string): Promise<string> {
    const { content } = await read(`/repos/${repo}/git/blobs/${sha}`);

    return Buffer.from(content, 'base64').toString('utf8');
  }

  async function commitFiles({ repo, branch, parent, files, message }: { repo: string; branch: string; parent: string; files: Record<string, string>; message: string }) {
    const { tree } = await read(`/repos/${repo}/git/commits/${parent}`);
    const entries = await Promise.all(Object.entries(files).map(([path, content]) => entryOf(repo, path, content)));
    const changed = await write(`/repos/${repo}/git/trees`, { base_tree: tree.sha, tree: entries });
    const made = await write(`/repos/${repo}/git/commits`, { message, tree: changed.sha, parents: [parent] });
    await call('PATCH', `/repos/${repo}/git/refs/heads/${branch}`, { sha: made.sha });

    return made.sha as string;
  }

  async function createRepo(name: string) {
    const response = await answer('POST', '/user/repos', { name, private: true, auto_init: true });
    if (!response.ok) {
      const refusal = await repoRefusal(response);
      throw refusal ? new RepoRefused(refusal) : new Error(`GitHub POST /user/repos: ${response.status}`);
    }

    const made: Payload = await response.json();

    return { repo: made.full_name as string, branch: made.default_branch as string };
  }

  async function startHistory({ repo, branch, files, message }: RepoStart) {
    const entries = await Promise.all(Object.entries(files).map(([path, content]) => entryOf(repo, path, content)));
    const { sha: tree } = await write(`/repos/${repo}/git/trees`, { tree: entries });
    const { sha } = await write(`/repos/${repo}/git/commits`, { message, tree, parents: [] });
    await call('PATCH', `/repos/${repo}/git/refs/heads/${branch}`, { sha, force: true });
  }

  return { token: keeper.current, user, account, createRepo, startHistory, repos, canRead, permissionsOf, branches, tarball, headOf, pullRequest, treeAt, blobText, commitFiles };
}
