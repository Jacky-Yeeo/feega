import { DASHBOARD_PATH, DASHBOARD_SETTINGS_HOME, DASHBOARD_SETTINGS_PATH, TEAM_PATH } from '$lib/settings/paths';
import { LINKS_PATH, PROJECT_PATH } from '$lib/projects/paths';

export enum NavItem {
  Projects = 'projects',
  Links = 'links',
  Studios = 'studios',
  Team = 'team',
  Settings = 'settings',
  Download = 'download'
}

export const STUDIOS_PATH = `${DASHBOARD_PATH}/studios`;
const DOWNLOAD_URL = 'https://www.feega.app/download';

type NavEntry = { id: NavItem; href: string; labelKey: string; exact: string[]; under: string[] };

export const NAV_ITEMS: NavEntry[] = [
  { id: NavItem.Projects, href: DASHBOARD_PATH, labelKey: 'app.nav.projects', exact: [DASHBOARD_PATH], under: [PROJECT_PATH] },
  { id: NavItem.Links, href: LINKS_PATH, labelKey: 'app.nav.links', exact: [LINKS_PATH], under: [] },
  { id: NavItem.Studios, href: STUDIOS_PATH, labelKey: 'app.nav.studios', exact: [STUDIOS_PATH], under: [] },
  { id: NavItem.Team, href: TEAM_PATH, labelKey: 'app.nav.team', exact: [TEAM_PATH], under: [] },
  { id: NavItem.Settings, href: DASHBOARD_SETTINGS_HOME, labelKey: 'app.nav.settings', exact: [], under: [DASHBOARD_SETTINGS_PATH] },
  { id: NavItem.Download, href: DOWNLOAD_URL, labelKey: 'app.nav.download', exact: [], under: [] }
];

export function activeNav(pathname: string): NavItem | null {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  const hit = NAV_ITEMS.find((item) => item.exact.includes(path) || item.under.some((root) => path.startsWith(`${root}/`)));

  return hit?.id ?? null;
}
