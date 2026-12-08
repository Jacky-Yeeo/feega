import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import type { Plugin } from 'vite';

const VIRTUAL = 'virtual:site-overlay-runtime';
const RESOLVED = `\0${VIRTUAL}`;
const ENTRY = fileURLToPath(new URL('../packages/site-overlay/src/runtime.ts', import.meta.url));

export function siteOverlayRuntime(): Plugin {
  return {
    name: 'site-overlay-runtime',
    resolveId: (id) => (id === VIRTUAL ? RESOLVED : null),
    async load(id) {
      if (id !== RESOLVED) {
        return null;
      }
      const { outputFiles } = await build({ entryPoints: [ENTRY], bundle: true, write: false, format: 'iife', target: 'es2020', minify: true });

      return `export default ${JSON.stringify(outputFiles[0].text)};`;
    }
  };
}
