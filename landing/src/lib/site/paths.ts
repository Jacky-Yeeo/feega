import { DOWNLOAD_PATH } from './links';
import { ICONS_PATH, PLUGINS_PATH } from './plugins/plugins';
import { LEGAL_DOCS } from './legal';
import { HUBS } from './topics';
import { topicPath } from './topics/topic';
import { TEMPLATE_PATHS } from './templates';
import { AGENCIES_PATH } from './agencies';
import { HEADLESS_PATH } from './headless';
import { ALTERNATIVES, ALTERNATIVES_PATH, alternativePath } from './alternatives';

export const PRICING_PATH = '/pricing';

export type SiteGroup = { readonly name: string; readonly paths: readonly string[] };

export const SITE_GROUPS: readonly SiteGroup[] = [
  { name: 'pages', paths: ['/', PRICING_PATH, AGENCIES_PATH, HEADLESS_PATH, DOWNLOAD_PATH, '/changelog', ...Object.keys(LEGAL_DOCS).map((slug) => `/${slug}`)] },
  { name: 'plugins', paths: [PLUGINS_PATH, ICONS_PATH] },
  { name: 'alternatives', paths: [ALTERNATIVES_PATH, ...Object.keys(ALTERNATIVES).map(alternativePath)] },
  { name: 'templates', paths: TEMPLATE_PATHS },
  { name: 'integrations', paths: HUBS.flatMap((h) => [h.path, ...Object.keys(h.topics).map((slug) => topicPath(h, slug))]) }
];

export const SITE_PATHS: readonly string[] = SITE_GROUPS.flatMap((g) => g.paths);
