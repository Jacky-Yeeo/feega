import { DISCORD_ICON, GITHUB_ICON, INSTAGRAM_ICON, X_ICON } from './social-icons';

export const SITE_URL = 'https://www.feega.app';
export const APP_URL = 'https://oh.feega.app';
export const TEAM_URL = `${APP_URL}/app/team`;
export const GITHUB_URL = 'https://github.com/andreabuttarelli/feega';
export const DOCS_URL = 'https://docs.feega.app';
export const DISCORD_URL = 'https://discord.gg/PUp37DG6vr';
export const STORY_URL = 'https://blog.feega.app/';
export const COFFEE_URL = 'https://buy.stripe.com/5kQ00k2A97C08sd94LeME07';

export const EXTENSION_PUBLISHED = true;

export const DESKTOP_PUBLISHED = true;

export const DESKTOP_RELEASE_URL = `${GITHUB_URL}/releases/download/desktop-latest`;

export const DESKTOP_INSTALL_COMMAND = `curl -fsSL ${SITE_URL}/install | sh`;

export const DESKTOP_DMGS = [
  { arch: 'Apple silicon', href: `${DESKTOP_RELEASE_URL}/Feega-mac-arm64.dmg`, target: 'dmg_apple_silicon' },
  { arch: 'Intel', href: `${DESKTOP_RELEASE_URL}/Feega-mac-x64.dmg`, target: 'dmg_intel' }
] as const;

export const DESKTOP_WINDOWS = { href: `${DESKTOP_RELEASE_URL}/Feega-win-x64.exe`, target: 'windows_exe' } as const;

export const DESKTOP_LINUX_FILE = 'Feega-linux-x64.AppImage';

export const DESKTOP_LINUX = { href: `${DESKTOP_RELEASE_URL}/${DESKTOP_LINUX_FILE}`, target: 'linux_appimage' } as const;

export const DOWNLOAD_PATH = '/download';

export const FEEGA_VERSION = __FEEGA_VERSION__;

export const NODE_REQUIREMENT = 'Node 20 or newer';

export const VSCODE_REQUIREMENT = 'VS Code 1.90 or newer';

const EXTENSION_ID = 'andreabuttarelli.feega';

export const OPEN_VSX_URL = 'https://open-vsx.org/extension/AndreaButtarelli/feega';

export const NPX_COMMAND = 'npx feega';

export const NPX_LISTED = true;

export const MARKETPLACE_URL = `https://marketplace.visualstudio.com/items?itemName=${EXTENSION_ID}`;

export type Editor = { id: string; label: string; installUrl: string; webUrl: string; listed: boolean };

export const EDITORS: readonly Editor[] = [
  { id: 'vscode', label: 'VS Code', installUrl: `vscode:extension/${EXTENSION_ID}`, webUrl: MARKETPLACE_URL, listed: true },
  { id: 'cursor', label: 'Cursor', installUrl: `cursor:extension/${EXTENSION_ID}`, webUrl: OPEN_VSX_URL, listed: true },
  { id: 'windsurf', label: 'Windsurf', installUrl: `windsurf:extension/${EXTENSION_ID}`, webUrl: OPEN_VSX_URL, listed: true },
  { id: 'openvsx', label: 'VSCodium / Open VSX', installUrl: OPEN_VSX_URL, webUrl: OPEN_VSX_URL, listed: true }
];

export const HEADER_LINKS = [
  { href: DOWNLOAD_PATH, label: 'Download' },
  { href: '/templates', label: 'Templates' },
  { href: DOCS_URL, label: 'Docs' },
  { href: STORY_URL, label: 'Blog' },
  { href: '/plugins', label: 'Plugins' },
  { href: '/pricing', label: 'Pricing' },
  { href: DISCORD_URL, label: 'Community' }
] as const;

export const LISTING_URLS = [
  'https://www.npmjs.com/package/feega',
  'https://www.npmjs.com/package/feega-source-map',
  'https://www.npmjs.com/package/opencode-feega',
  'https://github.com/andreabuttarelli/feega-orca',
  'https://github.com/andreabuttarelli/grok-feega',
  'https://github.com/andreabuttarelli/opencode-feega',
  'https://github.com/andreabuttarelli/amp-feega'
];

export const TETA_LINKS = [
  'https://www.linkedin.com/company/ondateta',
  'https://www.instagram.com/teta.so',
  'https://www.tiktok.com/@teta.so',
  'https://github.com/ondateta',
  'https://github.com/teta-gh/teta_widgets',
  'https://www.producthunt.com/posts/teta-beta',
  'https://www.producthunt.com/posts/teta-cms'
];

export const THETA_LINKS = ['https://github.com/buildwiththeta/buildwiththeta', 'https://github.com/buildwiththeta/cms-dart', 'https://www.producthunt.com/posts/build-with-theta'];

export const PERSONAL_LINKS = [
  'https://www.andreabuttarelli.com/',
  'https://www.linkedin.com/in/andreabuttarelli/',
  'https://github.com/andreabuttarelli',
  'https://x.com/andreabttrll',
  'https://www.instagram.com/andrea_buttarelli',
  'https://www.threads.net/@andrea_buttarelli'
];

export const SOCIAL_LINKS = [
  { href: DISCORD_URL, label: 'Discord', icon: DISCORD_ICON },
  { href: GITHUB_URL, label: 'GitHub', icon: GITHUB_ICON },
  { href: 'https://x.com/andreabttrll', label: 'X', icon: X_ICON },
  { href: 'https://www.instagram.com/andrea_buttarelli', label: 'Instagram', icon: INSTAGRAM_ICON }
] as const;
