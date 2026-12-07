import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DOWNLOADS } from './desktop-downloads';

const LANDING_LINKS = readFileSync('landing/src/lib/site/links.ts', 'utf8');

describe('desktop downloads', () => {
  it.each(DOWNLOADS)('$label points at an asset the landing also ships', ({ file, href }) => {
    expect(LANDING_LINKS).toContain(file);
    expect(href).toBe(`https://github.com/andreabuttarelli/feega/releases/download/desktop-latest/${file}`);
  });
});
