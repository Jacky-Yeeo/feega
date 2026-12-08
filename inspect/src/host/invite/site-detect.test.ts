import { describe, expect, it } from 'vitest';
import { memoryFiles } from './memory-files';
import { detectSite } from './site-detect';

const siteOf = (map: Record<string, string>) => detectSite(memoryFiles(map));

describe('detectSite', () => {
  it('reads package.json homepage', async () => {
    expect(await siteOf({ 'package.json': '{"homepage":"https://acme.com/blog"}' })).toBe('https://acme.com');
  });

  it('reads the Astro site option', async () => {
    expect(await siteOf({ 'astro.config.mjs': "export default defineConfig({ site: 'https://astro.example.org', })" })).toBe('https://astro.example.org');
  });

  it('reads the Netlify production URL', async () => {
    expect(await siteOf({ 'netlify.toml': '[context.production.environment]\n  URL = "https://nl.example.com"' })).toBe('https://nl.example.com');
  });

  it('reads a Wrangler route pattern', async () => {
    expect(await siteOf({ 'wrangler.toml': 'name = "w"\nroute = "cf.example.com/*"' })).toBe('https://cf.example.com');
    expect(await siteOf({ 'wrangler.jsonc': '{ "routes": [{ "pattern": "cfj.example.com/*", "zone_name": "example.com" }] }' })).toBe('https://cfj.example.com');
  });

  it('reads the first Vercel alias', async () => {
    expect(await siteOf({ 'vercel.json': '{"alias":["vc.example.com","other.example.com"]}' })).toBe('https://vc.example.com');
  });

  it('derives the vercel.app address from the linked project', async () => {
    expect(await siteOf({ '.vercel/project.json': '{"projectId":"p","projectName":"my-site"}' })).toBe('https://my-site.vercel.app');
  });

  it('reads a Next config site URL', async () => {
    expect(await siteOf({ 'next.config.mjs': "export default { env: { SITE_URL: 'https://next.example.com' } }" })).toBe('https://next.example.com');
  });

  it('reads a CNAME file', async () => {
    expect(await siteOf({ CNAME: 'pages.example.com\n' })).toBe('https://pages.example.com');
  });

  it('prefers the earlier detector', async () => {
    expect(await siteOf({ 'package.json': '{"homepage":"https://first.com"}', 'astro.config.mjs': "site: 'https://second.com'" })).toBe('https://first.com');
  });

  it('skips a detector that finds nothing and returns null when none do', async () => {
    expect(await siteOf({ 'package.json': '{"name":"x"}', 'astro.config.mjs': 'export default {}' })).toBeNull();
    expect(await siteOf({})).toBeNull();
  });

  it('ignores a malformed package.json', async () => {
    expect(await siteOf({ 'package.json': '{oops', 'CNAME': 'a.example.com' })).toBe('https://a.example.com');
  });
});
