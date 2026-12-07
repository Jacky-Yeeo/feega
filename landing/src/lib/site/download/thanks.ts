import { DESKTOP_DMGS, DESKTOP_LINUX, DESKTOP_RELEASE_URL, DESKTOP_WINDOWS } from '../links';
import { isMobile } from '../desktop-download';
import { TARGET_PARAM } from './path';

export { THANKS_PATH, thanksPath } from './path';

export const MIRROR_URL = DESKTOP_RELEASE_URL.replace('/download/', '/tag/');

export enum Mode {
  Auto = 'auto',
  Pick = 'pick',
  Phone = 'phone'
}

export type DesktopFile = { target: string; href: string; label: string };

export const DESKTOP_FILES: readonly DesktopFile[] = [
  ...DESKTOP_DMGS.map((dmg) => ({ target: dmg.target, href: dmg.href, label: `mac · ${dmg.arch.toLowerCase()}` })),
  { ...DESKTOP_WINDOWS, label: 'windows · beta' },
  { ...DESKTOP_LINUX, label: 'linux · appimage' }
];

export type Thanks = { mode: Mode; file: DesktopFile | null };

export const thanksFor = (search: string, userAgent: string): Thanks => {
  const target = new URLSearchParams(search).get(TARGET_PARAM);
  const file = DESKTOP_FILES.find((f) => f.target === target) ?? null;

  if (isMobile(userAgent)) {
    return { mode: Mode.Phone, file };
  }

  return { mode: file ? Mode.Auto : Mode.Pick, file };
};
