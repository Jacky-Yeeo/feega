import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const REPO = resolve(__dirname, '../../..');
const IMPORT = /^\s*import\s+(?!type\b)[^'"]*?['"]([^'"]+)['"]/gm;

const resolveSpec = (from: string, spec: string): string | null => {
  const base = spec.startsWith('@feega/') ? join(REPO, 'packages', spec.slice(7).replace('/', '/src/')) : spec.startsWith('.') ? join(dirname(from), spec) : null;
  if (!base) {
    return null;
  }
  return [base, `${base}.ts`, join(base, 'index.ts')].find((path) => existsSync(path) && path.endsWith('.ts')) ?? null;
};

function nodeImports(entry: string): string[] {
  const seen = new Set<string>();
  const found: string[] = [];
  const queue = [entry];
  while (queue.length) {
    const file = queue.pop()!;
    if (seen.has(file)) {
      continue;
    }
    seen.add(file);
    for (const [, spec] of readFileSync(file, 'utf8').matchAll(IMPORT)) {
      if (spec.startsWith('node:')) {
        found.push(`${file.slice(REPO.length + 1)} -> ${spec}`);
        continue;
      }
      const next = resolveSpec(file, spec);
      if (next) {
        queue.push(next);
      }
    }
  }
  return found;
}

describe('team overlay in the webview', () => {
  it('reaches no Node-only module', () => {
    expect(nodeImports(join(__dirname, 'team-overlay.ts'))).toEqual([]);
  });
});
