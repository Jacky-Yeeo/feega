import { draftOfParams, type Draft } from './draft';

export const PROJECT_PATH = '/app/p';
export const NEW_PROJECT = 'new';
export const NEW_PROJECT_PATH = `${PROJECT_PATH}/${NEW_PROJECT}`;
export const SANDBOX_PATH = '/app/sandbox';
export const ENV_PATH = '/app/env';
export const LINKS_PATH = '/app/links';
export const LEGACY_OPEN_PATH = '/app/cloud/open';

const DESKTOP_LINK = 'feega://open';
const SLUG_SEPARATOR = '--';
const REPO = /^[\w.-]+\/[\w.-]+$/;
const SANDBOX_PAGE = /^\/app\/sandbox\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ENV_PAGE = /^\/app\/env\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const PROJECT_PAGE = /^\/app\/p\/[^/]+\/?$/;
const KEPT_PARAMS = ['ref', 'room', 'path'];

export function slugOfRepo(repo: string): string {
  return repo.replace('/', SLUG_SEPARATOR);
}

export function repoOfSlug(slug: string): string | null {
  const at = slug.indexOf(SLUG_SEPARATOR);
  const repo = `${slug.slice(0, at)}/${slug.slice(at + SLUG_SEPARATOR.length)}`;

  return at > 0 && REPO.test(repo) ? repo : null;
}

export function projectPathOf(repo: string): string {
  return `${PROJECT_PATH}/${slugOfRepo(repo)}`;
}

export function desktopLinkOf(repo: string | null, branch: string | null): string {
  if (!repo) {
    return DESKTOP_LINK;
  }

  const params = new URLSearchParams({ repo });
  if (branch) {
    params.set('branch', branch);
  }

  return `${DESKTOP_LINK}?${params}`;
}

export const sandboxPathOf = (projectId: string): string => `${SANDBOX_PATH}/${projectId}`;

export const envPathOf = (projectId: string): string => `${ENV_PATH}/${projectId}`;

export const isEnvPath = (pathname: string): boolean => ENV_PAGE.test(pathname);

export const isSandboxPath = (pathname: string): boolean => SANDBOX_PAGE.test(pathname);

export function isProjectPath(pathname: string): boolean {
  return PROJECT_PAGE.test(pathname);
}

export const draftPathOf = (draft: Draft): string => `${NEW_PROJECT_PATH}?${new URLSearchParams(draft)}`;

export function isEditorPath(pathname: string, search = ''): boolean {
  const picker = pathname.replace(/\/$/, '') === NEW_PROJECT_PATH && !draftOfParams(new URLSearchParams(search));

  return (isProjectPath(pathname) && !picker) || isSandboxPath(pathname);
}

export function projectLocationOf(params: URLSearchParams): string {
  const repo = params.get('repo') ?? '';
  if (!REPO.test(repo)) {
    return NEW_PROJECT_PATH;
  }

  const kept = new URLSearchParams();
  for (const name of KEPT_PARAMS) {
    const value = params.get(name);
    if (value) {
      kept.set(name, value);
    }
  }

  const query = kept.toString();
  return query ? `${projectPathOf(repo)}?${query}` : projectPathOf(repo);
}

export function projectReturnOf(next: string | null): string {
  const [path, query = ''] = (next ?? '').split('?');
  if (path === LEGACY_OPEN_PATH) {
    return projectLocationOf(new URLSearchParams(query));
  }

  return next && isProjectPath(path) ? next : NEW_PROJECT_PATH;
}
