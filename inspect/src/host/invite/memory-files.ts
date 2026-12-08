import type { Files } from './files';

export function memoryFiles(map: Record<string, string>): Files {
  return {
    read: async (path) => map[path] ?? null,
    list: async (dir) => {
      const prefix = dir === '' ? '' : `${dir}/`;

      return Object.keys(map)
        .filter((path) => path.startsWith(prefix) && !path.slice(prefix.length).includes('/'))
        .map((path) => path.slice(prefix.length));
    }
  };
}
