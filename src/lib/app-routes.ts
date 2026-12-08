import { isEnvPath, isProjectPath, LINKS_PATH } from '$lib/projects/paths';
import { GITHUB_SETTINGS_PATH } from '$lib/github-account/status';
import { TEAM_PATH } from '$lib/settings/paths';
import { ADMIN_PAGES } from '$lib/admin/pages';
import { STUDIOS_PATH } from '$lib/app/nav';

const SANDBOX_PAGE = /^\/app\/sandbox\/[^/]+$/;

export const DASHBOARD_PATH = '/app';
export const NEW_PROJECT_FLOW_PATH = '/app/new';

const REACHABLE_PATHS: readonly string[] = [DASHBOARD_PATH, NEW_PROJECT_FLOW_PATH, LINKS_PATH, '/app/settings/profile', '/app/settings/billing', GITHUB_SETTINGS_PATH, TEAM_PATH, STUDIOS_PATH, ...ADMIN_PAGES.map((page) => page.href)];

export function isReachable(pathname: string): boolean {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return REACHABLE_PATHS.includes(path) || isProjectPath(path) || isEnvPath(path) || SANDBOX_PAGE.test(path);
}
