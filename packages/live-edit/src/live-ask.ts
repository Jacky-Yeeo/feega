import { readFile, realpath } from 'node:fs/promises';
import { dirname, join, normalize, relative, sep } from 'node:path';
import { Access, protectedPath } from '../../share-protocol/src/file-path';
import { LiveProp, type Side } from './live-fields';
import { liveTheme, tokenFor } from './live-tokens';

export type LiveEditAsk = { at: string; prop: LiveProp; family?: string; value?: string; token?: string; side?: Side; was?: string; instance?: number; rem?: number; viewport?: number };

export { liveAtOf } from './live-at';

export const inside = (root: string, path: string) => {
  const full = normalize(join(root, path));
  return full.startsWith(normalize(root) + sep) ? full : null;
};

async function nearestReal(path: string): Promise<string> {
  try {
    return await realpath(path);
  } catch {
    const parent = dirname(path);

    return parent === path ? path : nearestReal(parent);
  }
}

export async function containedFull(root: string, path: string): Promise<string | null> {
  const full = inside(root, path);
  if (!full) {
    return null;
  }

  const [base, target] = await Promise.all([realpath(root), nearestReal(full)]);
  const within = target === base || target.startsWith(base + sep);

  return within && !protectedPath(relative(base, target), Access.Read) ? full : null;
}

export const reader = (root: string) => async (path: string) => {
  const full = await containedFull(root, path);
  return full ? readFile(full, 'utf8').catch(() => null) : null;
};

export async function tokenOf(root: string, ask: LiveEditAsk): Promise<string | null> {
  if (ask.prop === LiveProp.Text) {
    return null;
  }
  if (ask.prop === LiveProp.Class) {
    return ask.token ?? ask.value ?? '';
  }
  return ask.token ?? tokenFor(ask.prop, ask.value ?? '', await liveTheme(reader(root), ask.rem));
}
