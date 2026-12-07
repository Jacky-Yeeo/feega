import { describe, expect, it } from 'vitest';
import { MAX_IMAGE_BYTES, PublicDir, imageRefusal, publicDirOf } from './image-rules';

describe('publicDirOf', () => {
  const cases: [string, string[], string[], PublicDir][] = [
    ['SvelteKit', ['@sveltejs/kit'], [], PublicDir.Static],
    ['Next', ['next'], [], PublicDir.Public],
    ['Nuxt', ['nuxt'], [], PublicDir.Public],
    ['Astro', ['astro'], [], PublicDir.Public],
    ['Gatsby', ['gatsby'], [], PublicDir.Static],
    ['Vite', ['vite'], [], PublicDir.Public],
    ['an unknown setup with only a static folder', [], ['static'], PublicDir.Static],
    ['an unknown setup with both folders', [], ['public', 'static'], PublicDir.Public],
    ['nothing at all', [], [], PublicDir.Public]
  ];

  it.each(cases)('finds the folder for %s', (_name, deps, folders, dir) => {
    expect(publicDirOf(deps, folders)).toBe(dir);
  });
});

describe('imageRefusal', () => {
  it('accepts the usual image types', () => {
    for (const name of ['a.png', 'a.jpg', 'a.JPEG', 'a.webp', 'a.avif', 'a.gif', 'a.svg']) {
      expect(imageRefusal(name, 10)).toBeNull();
    }
  });

  it('refuses anything that is not an image', () => {
    expect(imageRefusal('notes.pdf', 10)).toBe('Choose an image: PNG, JPG, WebP, AVIF, GIF or SVG');
    expect(imageRefusal('run.html', 10)).not.toBeNull();
    expect(imageRefusal('noextension', 10)).not.toBeNull();
  });

  it('refuses an empty or too large file', () => {
    expect(imageRefusal('a.png', 0)).toBe('This file is empty');
    expect(imageRefusal('a.png', MAX_IMAGE_BYTES + 1)).toBe('This image is larger than 5 MB');
    expect(imageRefusal('a.png', MAX_IMAGE_BYTES)).toBeNull();
  });
});
