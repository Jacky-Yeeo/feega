import { describe, expect, it } from 'vitest';
import { Framework, HeaderTarget, planCode } from './code-plan';
import { memoryFiles } from './memory-files';

const FEEGA = 'https://oh.feega.app';
const SCRIPT = '<script src="https://oh.feega.app/feega-site.js" defer></script>';
const CSP = "frame-ancestors https://oh.feega.app";

const planOf = (map: Record<string, string>) => planCode(memoryFiles(map), FEEGA);
const editOf = (plan: Awaited<ReturnType<typeof planOf>>, path: string) => plan.edits.find((edit) => edit.path === path)?.content;

const pkg = (dep: string) => JSON.stringify({ dependencies: { [dep]: '1' } });

describe('planCode', () => {
  it('Next: snippet in the app layout, headers in a new next.config', async () => {
    const plan = await planOf({ 'package.json': pkg('next'), 'app/layout.tsx': '<html><body>{children}</body></html>' });

    expect(plan.framework).toBe(Framework.Next);
    expect(editOf(plan, 'app/layout.tsx')).toBe(`<html><body>{children}${SCRIPT}</body></html>`);
    expect(editOf(plan, 'next.config.mjs')).toContain(CSP);
    expect(plan.headers).toBe(HeaderTarget.NextConfig);
  });

  it('Next: headers go into an existing next.config', async () => {
    const plan = await planOf({ 'package.json': pkg('next'), 'src/app/layout.tsx': '<body></body>', 'next.config.js': 'const nextConfig = {\n  reactStrictMode: true\n};\nmodule.exports = nextConfig;' });

    expect(editOf(plan, 'next.config.js')).toMatch(/const nextConfig = \{\n\s*async headers\(\)[\s\S]*frame-ancestors https:\/\/oh\.feega\.app[\s\S]*reactStrictMode: true/);
  });

  it('Next on Vercel: headers go into vercel.json', async () => {
    const plan = await planOf({ 'package.json': pkg('next'), 'app/layout.tsx': '<body></body>', 'vercel.json': '{"framework":"nextjs"}' });
    const json = JSON.parse(editOf(plan, 'vercel.json')!);

    expect(plan.headers).toBe(HeaderTarget.VercelJson);
    expect(json.framework).toBe('nextjs');
    expect(json.headers[0]).toEqual({ source: '/(.*)', headers: [{ key: 'Content-Security-Policy', value: CSP }] });
    expect(editOf(plan, 'next.config.mjs')).toBeUndefined();
  });

  it('Astro: snippet in the layout, _headers in public', async () => {
    const plan = await planOf({ 'package.json': pkg('astro'), 'src/layouts/Layout.astro': '<html><body><slot /></body></html>', 'src/pages/index.astro': '<Layout />' });

    expect(plan.framework).toBe(Framework.Astro);
    expect(editOf(plan, 'src/layouts/Layout.astro')).toBe(`<html><body><slot />${SCRIPT}</body></html>`);
    expect(editOf(plan, 'public/_headers')).toBe(`/*\n  Content-Security-Policy: ${CSP}\n`);
  });

  it('Astro on Netlify: headers go into netlify.toml', async () => {
    const plan = await planOf({ 'package.json': pkg('astro'), 'src/layouts/Base.astro': '<body></body>', 'netlify.toml': '[build]\n  command = "astro build"\n' });

    expect(plan.headers).toBe(HeaderTarget.NetlifyToml);
    expect(editOf(plan, 'netlify.toml')).toBe(`[build]\n  command = "astro build"\n\n[[headers]]\n  for = "/*"\n  [headers.values]\n    Content-Security-Policy = "${CSP}"\n`);
  });

  it('SvelteKit: snippet in app.html, header in a new hooks file', async () => {
    const plan = await planOf({ 'package.json': pkg('@sveltejs/kit'), 'src/app.html': '<body>%sveltekit.body%</body>' });

    expect(plan.framework).toBe(Framework.SvelteKit);
    expect(editOf(plan, 'src/app.html')).toBe(`<body>%sveltekit.body%${SCRIPT}</body>`);
    expect(editOf(plan, 'src/hooks.server.ts')).toContain(`: "${CSP}"`);
  });

  it('SvelteKit with an existing hooks file asks for a manual header', async () => {
    const plan = await planOf({ 'package.json': pkg('@sveltejs/kit'), 'src/app.html': '<body></body>', 'src/hooks.server.ts': 'export const handle = async () => {};' });

    expect(editOf(plan, 'src/hooks.server.ts')).toBeUndefined();
    expect(plan.problems.join(' ')).toContain(CSP);
  });

  it('SvelteKit with kit.csp asks for a manual header instead of replacing the CSP', async () => {
    const plan = await planOf({ 'package.json': pkg('@sveltejs/kit'), 'src/app.html': '<body></body>', 'svelte.config.js': "export default { kit: { csp: { directives: { 'script-src': ['self'] } } } };" });

    expect(editOf(plan, 'src/hooks.server.ts')).toBeUndefined();
    expect(plan.problems.join(' ')).toContain(CSP);
  });

  it('SvelteKit with adapter-static asks for a manual header', async () => {
    const plan = await planOf({ 'package.json': pkg('@sveltejs/kit'), 'src/app.html': '<body></body>', 'svelte.config.js': "import adapter from '@sveltejs/adapter-static';\nexport default { kit: { adapter: adapter() } };" });

    expect(editOf(plan, 'src/hooks.server.ts')).toBeUndefined();
    expect(plan.problems.join(' ')).toContain(CSP);
  });

  it('SvelteKit hooks append frame-ancestors to an existing CSP', async () => {
    const plan = await planOf({ 'package.json': pkg('@sveltejs/kit'), 'src/app.html': '<body></body>' });
    const hooks = editOf(plan, 'src/hooks.server.ts')!;

    expect(hooks).toContain(`\${current}; ${CSP}`);
    expect(hooks).toContain("headers.get('Content-Security-Policy')");
  });

  it('Next: headers go only into the exported config object', async () => {
    const config = "const securityHeaders = {\n  a: 1\n};\nconst nextConfig = {\n  reactStrictMode: true\n};\nexport default nextConfig;";
    const plan = await planOf({ 'package.json': pkg('next'), 'src/app/layout.tsx': '<body></body>', 'next.config.mjs': config });

    expect(editOf(plan, 'next.config.mjs')).toMatch(/const securityHeaders = \{\n  a: 1\n\};\nconst nextConfig = \{\n\s*async headers\(\)/);
  });

  it('Next: asks for a manual header when the exported object is not found', async () => {
    const plan = await planOf({ 'package.json': pkg('next'), 'src/app/layout.tsx': '<body></body>', 'next.config.mjs': "const env = {\n  a: 1\n};\nexport default withPlugins(env);" });

    expect(editOf(plan, 'next.config.mjs')).toBeUndefined();
    expect(plan.problems.join(' ')).toContain(CSP);
  });

  it('SvelteKit on Vercel: headers go into vercel.json', async () => {
    const plan = await planOf({ 'package.json': pkg('@sveltejs/kit'), 'src/app.html': '<body></body>', '.vercel/project.json': '{}' });

    expect(plan.headers).toBe(HeaderTarget.VercelJson);
    expect(JSON.parse(editOf(plan, 'vercel.json')!).headers).toHaveLength(1);
  });

  it('plain HTML: snippet in every top-level page, _headers at the root', async () => {
    const plan = await planOf({ 'index.html': '<body>a</body>', 'about.html': '<body>b</body>' });

    expect(plan.framework).toBe(Framework.Html);
    expect(editOf(plan, 'index.html')).toBe(`<body>a${SCRIPT}</body>`);
    expect(editOf(plan, 'about.html')).toBe(`<body>b${SCRIPT}</body>`);
    expect(editOf(plan, '_headers')).toBe(`/*\n  Content-Security-Policy: ${CSP}\n`);
  });

  it('writes nothing when the snippet and the header are already there', async () => {
    const plan = await planOf({ 'package.json': pkg('astro'), 'src/layouts/Layout.astro': `<body>${SCRIPT}</body>`, 'public/_headers': `/*\n  Content-Security-Policy: ${CSP}\n` });

    expect(plan.edits).toEqual([]);
    expect(plan.problems).toEqual([]);
  });

  it('does not overwrite a different frame-ancestors policy', async () => {
    const plan = await planOf({ 'package.json': pkg('astro'), 'src/layouts/Layout.astro': '<body></body>', 'public/_headers': "/*\n  Content-Security-Policy: frame-ancestors 'none'\n" });

    expect(editOf(plan, 'public/_headers')).toBeUndefined();
    expect(plan.problems.join(' ')).toContain('frame-ancestors');
  });

  it('reports when no page can take the snippet', async () => {
    const plan = await planOf({ 'package.json': pkg('astro') });

    expect(plan.edits.find((edit) => edit.content.includes('feega-site.js'))).toBeUndefined();
    expect(plan.problems.join(' ')).toContain(SCRIPT);
  });

  it('reports an unknown project', async () => {
    const plan = await planOf({ 'main.py': 'print(1)' });

    expect(plan.framework).toBeNull();
    expect(plan.edits).toEqual([]);
    expect(plan.problems).not.toEqual([]);
  });
});

describe('planCode with unreadable config', () => {
  it('asks for a manual header when vercel.json is not valid JSON', async () => {
    const plan = await planOf({ 'package.json': pkg('astro'), 'src/layouts/Layout.astro': '<body></body>', 'vercel.json': '{ // comment' });

    expect(plan.edits.map((edit) => edit.path)).toEqual(['src/layouts/Layout.astro']);
    expect(plan.problems.join(' ')).toContain(CSP);
  });
});
