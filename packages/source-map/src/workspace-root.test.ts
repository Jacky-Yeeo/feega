import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { searchForWorkspaceRoot } from 'vite';
import { build } from 'esbuild';
import { describe, expect, it } from 'vitest';
import { workspaceRootOf } from './workspace-root';

function tree(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'ws-'));
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(join(root, path, '..'), { recursive: true });
    writeFileSync(join(root, path), body);
  }

  return root;
}

describe('the workspace root the dev server may read from', () => {
  it.each([
    ['a pnpm workspace above the app', { 'pnpm-workspace.yaml': '', 'apps/web/package.json': '{}' }, 'apps/web'],
    ['an npm workspaces package above the app', { 'package.json': '{"workspaces":["apps/*"]}', 'apps/web/package.json': '{}' }, 'apps/web'],
    ['a lerna repo', { 'lerna.json': '{}', 'packages/a/package.json': '{}' }, 'packages/a'],
    ['no workspace, so the package folder', { 'app/package.json': '{}', 'app/src/x.js': '' }, 'app/src']
  ])('is the same as Vite finds it for %s', (_name, files, from) => {
    const root = tree(files);

    expect(workspaceRootOf(join(root, from))).toBe(searchForWorkspaceRoot(join(root, from)));
  });
});

describe('the bridge that runs inside a project that did not install Vite itself', () => {
  it('does not import vite when it runs, since pnpm leaves it out of reach of node_modules/.feega-inspect', async () => {
    const built = await build({ entryPoints: [new URL('./vite.ts', import.meta.url).pathname], bundle: true, write: false, platform: 'node', format: 'esm', external: ['vite', 'svelte', 'svelte/*', '@vue/compiler-sfc', '@astrojs/compiler/sync', './bridge.js', '@babel/preset-*'] });

    expect(built.outputFiles[0].text).not.toMatch(/from\s*["']vite["']/);
  });
});
