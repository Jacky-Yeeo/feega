import { HERO_HEADLINE } from './home';
import { SITE_URL } from './links';
import { NOINDEX_PLUGIN_PATHS } from './plugins/plugins';
import { NOINDEX_PATHS } from './templates/paths';
import { THANKS_PATH } from './download/path';

export const HOME_META = {
  title: 'Feega: the visual editor for real apps',
  description: 'Feega lets you edit your running web app like in Figma and writes every change to your code. Built for Claude Code, Cursor and Codex users. Free.'
} as const;

export const OG_IMAGE_ALT = `Feega: ${HERO_HEADLINE}. The Feega logo top left, a free and open source chip top right, and a large screenshot of the editor below with the Layers panel, a heading selected in the app and the Properties panel.`;

export const OG = {
  image: { url: `${SITE_URL}/og.png?v=${__OG_IMAGE_VERSION__}`, type: 'image/png', width: 1200, height: 630, alt: OG_IMAGE_ALT },
  video: { url: `${SITE_URL}/og.mp4`, type: 'video/mp4', width: 1200, height: 630 }
} as const;

export const PRICING_META = {
  title: 'Pricing: Feega is free, Team from €15 | Feega',
  description: 'Feega is free. Team is €15 per editor a month, or €12 billed annually, with live share, collaboration, GitHub sync, roles, sections and templates. Viewers are free.'
} as const;

export const PLUGINS_META = {
  title: 'Plugins for Feega | Feega',
  description: 'Browse the plugins for Feega: mesh gradients, 3D objects and more. You choose which ones are on, and each lists the permissions it asks for.'
} as const;

export const ICONS_META = {
  title: 'Icon and logo plugins: Lucide, Phosphor, Heroicons | Feega',
  description: 'Four Feega plugins for icons and brand logos: Lucide, Phosphor, Heroicons and over 3,000 brand logos. What each holds and what it can touch.'
} as const;

const ROBOTS_DEFAULT = 'max-image-preview:large';
const ROBOTS_NOINDEX = `noindex, follow, ${ROBOTS_DEFAULT}`;

export const robotsFor = (path: string): string => ([...NOINDEX_PATHS, ...NOINDEX_PLUGIN_PATHS, THANKS_PATH].includes(path) ? ROBOTS_NOINDEX : ROBOTS_DEFAULT);

export const DOWNLOAD_META = {
  title: 'Download Feega: free VS Code extension | Feega',
  description: 'Download Feega for VS Code, Cursor, Windsurf and VSCodium, or run npx feega. Free, open source, no account.'
} as const;

export const THANKS_META = {
  title: 'Thanks for downloading Feega | Feega',
  description: 'Your Feega download starts on its own. Open the app, open your project folder and connect your agent.'
} as const;
