import { readdir, readFile } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import type { Files } from './files';

const inside = (root: string, path: string): string | null => {
  const full = resolve(root, path);

  return full === resolve(root) || full.startsWith(resolve(root) + sep) ? full : null;
};

export function diskFiles(root: string): Files {
  return {
    read: async (path) => {
      const full = inside(root, path);

      return full ? readFile(full, 'utf8').catch(() => null) : null;
    },
    list: async (dir) => {
      const full = inside(root, join(dir));
      const entries = full ? await readdir(full, { withFileTypes: true }).catch(() => []) : [];

      return entries.filter((entry) => entry.isFile()).map((entry) => entry.name);
    }
  };
}
