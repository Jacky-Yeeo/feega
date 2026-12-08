import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { StartCause, startDev, type Refused, type Running, type StartHooks } from './dev-server';
import { InstallPolicy } from './install-policy';

const LAUNCHER = mkdtempSync(join(tmpdir(), 'feega-launcher-'));

const hooks = () => ({ log: vi.fn(), installing: vi.fn(), waiting: vi.fn(), spawned: vi.fn(), declined: vi.fn(), install: InstallPolicy.Skip, signal: new AbortController().signal }) satisfies StartHooks;

function folder(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'feega-static-'));
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(join(root, path, '..'), { recursive: true });
    writeFileSync(join(root, path), body);
  }

  return root;
}

describe('a folder of plain pages', () => {
  it('is served as a site when it has no package.json', async () => {
    const out = (await startDev(folder({ 'index.html': '<h1>hi</h1>' }), LAUNCHER, hooks())) as Running;

    expect(await (await fetch(out.upstream)).text()).toBe('<h1 data-feega-src="index.html:1:1">hi</h1>');
    expect(out).toMatchObject({ attached: false, pid: null });
    out.stop();
  });

  it('is served from src when the project has a package.json with no dev script', async () => {
    const out = (await startDev(folder({ 'package.json': JSON.stringify({ scripts: { build: 'x' } }), 'src/index.html': '<p>src</p>' }), LAUNCHER, hooks())) as Running;

    expect(await (await fetch(out.upstream)).text()).toBe('<p data-feega-src="src/index.html:1:1">src</p>');
    out.stop();
  });

  it('shows the page through the preview', async () => {
    const out = (await startDev(folder({ 'index.html': '<html><body>hi</body></html>' }), LAUNCHER, hooks())) as Running;

    expect(await (await fetch(out.url)).text()).toContain('hi');
    out.stop();
  });

  it('stamps each element so the editor can select it and write the edit back to the file', async () => {
    const out = (await startDev(folder({ 'public/index.html': '<html><body>\n<h1>hi</h1>\n</body></html>' }), LAUNCHER, hooks())) as Running;

    expect(await (await fetch(out.upstream)).text()).toContain('<h1 data-feega-src="public/index.html:2:1">hi</h1>');
    out.stop();
  });

  it('is still refused when there is no page at all', async () => {
    expect(await startDev(folder({ 'readme.md': 'x' }), LAUNCHER, hooks())).toMatchObject({ cause: StartCause.NoPackage });
  });

  it('keeps the refusal for a project with a framework and no script, which is not a static site', async () => {
    const out = (await startDev(folder({ 'package.json': JSON.stringify({ devDependencies: { astro: '5' } }), 'index.html': 'x' }), LAUNCHER, hooks())) as Refused | Running;

    expect('refused' in out ? out.cause : null).not.toBeNull();
  });
});
