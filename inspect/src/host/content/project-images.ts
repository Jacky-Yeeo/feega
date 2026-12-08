import { readdir } from 'node:fs/promises';
import { join, relative } from 'node:path';

const IMAGE = /\.(png|jpe?g|webp|avif|gif|svg)$/i;
const SKIPPED = new Set(['node_modules', '.git', 'dist', 'build', '.next', '.svelte-kit']);
const DEPTH = 3;
const LIMIT = 60;

async function walk(root: string, dir: string, depth: number): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  const nested = await Promise.all(entries.filter((e) => e.isDirectory() && !SKIPPED.has(e.name) && depth < DEPTH).map((e) => walk(root, join(dir, e.name), depth + 1)));
  const here = entries.filter((e) => e.isFile() && IMAGE.test(e.name)).map((e) => `/${relative(root, join(dir, e.name))}`);

  return [...here, ...nested.flat()];
}

export async function projectImages(root: string): Promise<string[]> {
  return (await walk(root, root, 0)).sort().slice(0, LIMIT);
}
