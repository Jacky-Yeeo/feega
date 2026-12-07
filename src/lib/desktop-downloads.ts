const RELEASE_URL = 'https://github.com/andreabuttarelli/feega/releases/download/desktop-latest';

export const NPX_COMMAND = 'npx feega';

export type Download = { os: 'mac' | 'windows' | 'linux'; label: string; file: string; href: string };

const download = (os: Download['os'], label: string, file: string): Download => ({ os, label, file, href: `${RELEASE_URL}/${file}` });

export const DOWNLOADS: readonly Download[] = [
  download('mac', 'Mac', 'Feega-mac-arm64.dmg'),
  download('windows', 'Windows', 'Feega-win-x64.exe'),
  download('linux', 'Linux', 'Feega-linux-x64.AppImage')
];
