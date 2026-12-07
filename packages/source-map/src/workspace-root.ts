import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const ROOT_FILES = ['pnpm-workspace.yaml', 'lerna.json'];
const MANIFEST = 'package.json';

function declaresWorkspaces(dir: string): boolean {
  try {
    return Boolean((JSON.parse(readFileSync(join(dir, MANIFEST), 'utf8')) as { workspaces?: unknown }).workspaces);
  } catch {
    return false;
  }
}

function packageRootOf(current: string, fallback = current): string {
  if (existsSync(join(current, MANIFEST))) {
    return current;
  }

  const parent = dirname(current);

  return parent === current ? fallback : packageRootOf(parent, fallback);
}

export function workspaceRootOf(current: string, packageRoot = packageRootOf(current)): string {
  if (ROOT_FILES.some((file) => existsSync(join(current, file))) || declaresWorkspaces(current)) {
    return current;
  }

  const parent = dirname(current);

  return parent === current ? packageRoot : workspaceRootOf(parent, packageRoot);
}
