export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'svg'];

const EXTENSIONS = new Set(IMAGE_EXTENSIONS);
const MEGABYTE = 1024 * 1024;

const extensionOf = (name: string) => name.slice(name.lastIndexOf('.') + 1 || name.length).toLowerCase();

export const NOT_AN_IMAGE = 'Choose an image: PNG, JPG, WebP, AVIF, GIF or SVG';
export const EMPTY_IMAGE = 'This file is empty';
export const TOO_BIG = `This image is larger than ${MAX_IMAGE_BYTES / MEGABYTE} MB`;

export function imageRefusal(name: string, size: number): string | null {
  if (!EXTENSIONS.has(extensionOf(name))) {
    return NOT_AN_IMAGE;
  }
  if (size === 0) {
    return EMPTY_IMAGE;
  }

  return size > MAX_IMAGE_BYTES ? TOO_BIG : null;
}

export enum PublicDir {
  Static = 'static',
  Public = 'public'
}

const FRAMEWORK_DIR: [string, PublicDir][] = [
  ['@sveltejs/kit', PublicDir.Static],
  ['gatsby', PublicDir.Static],
  ['next', PublicDir.Public],
  ['nuxt', PublicDir.Public],
  ['astro', PublicDir.Public],
  ['vite', PublicDir.Public]
];

export function publicDirOf(deps: string[], folders: string[]): PublicDir {
  const known = FRAMEWORK_DIR.find(([name]) => deps.includes(name));
  if (known) {
    return known[1];
  }

  return folders.includes(PublicDir.Static) && !folders.includes(PublicDir.Public) ? PublicDir.Static : PublicDir.Public;
}
