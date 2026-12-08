import { describe, expect, it } from 'vitest';
import { isTextBearing } from './kinds';

describe('isTextBearing', () => {
  it('keeps the files a site renders', () => {
    expect(['src/routes/+page.svelte', 'src/lib/copy.ts', 'content/post.md'].every(isTextBearing)).toBe(true);
  });

  it('skips tests, end-to-end specs and build scripts, which repeat the site texts', () => {
    const skipped = ['src/lib/home.test.ts', 'src/lib/home.spec.ts', 'e2e/download.spec.ts', 'tests/home.ts', 'src/__tests__/home.ts', 'scripts/og-video/page.html'];

    expect(skipped.filter(isTextBearing)).toEqual([]);
  });
});
