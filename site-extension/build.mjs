import { cp, mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { build as vite } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const DIST = here('dist/');

await rm(DIST, { recursive: true, force: true });
await mkdir(DIST, { recursive: true });
await build({
  entryPoints: { background: here('src/background.ts'), content: here('src/content.ts') },
  outdir: DIST,
  bundle: true,
  format: 'esm',
  target: 'chrome120',
  logLevel: 'warning'
});
await build({
  entryPoints: { 'local-target': here('local-target/local-target.ts') },
  outdir: here('dist-tools/'),
  outExtension: { '.js': '.mjs' },
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node20',
  external: ['pg'],
  alias: { $lib: here('../src/lib'), '$env/dynamic/public': here('local-target/env-stub.ts'), '$env/dynamic/private': here('local-target/env-stub.ts'), '$app/environment': here('local-target/env-stub.ts') },
  logLevel: 'warning'
});
await cp(here('manifest.json'), `${DIST}manifest.json`);
await vite({
  configFile: false,
  root: here('.'),
  logLevel: 'warn',
  resolve: { alias: { $lib: here('../src/lib') } },
  plugins: [svelte({ configFile: false })],
  build: {
    outDir: DIST,
    emptyOutDir: false,
    cssCodeSplit: false,
    rollupOptions: { input: here('src/sidepanel.ts'), output: { entryFileNames: 'sidepanel.js', assetFileNames: 'sidepanel.[ext]', format: 'iife' } }
  }
});
await cp(here('sidepanel.html'), `${DIST}sidepanel.html`);
