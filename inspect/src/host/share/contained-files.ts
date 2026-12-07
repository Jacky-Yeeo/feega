import { realpath } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';
import { Access, guardedPath } from '../../../../packages/share-protocol/src/file-path';

type Files<Written = void> = { read: (path: string) => Promise<string | null>; write: (path: string, content: string) => Promise<Written> };

const OUTSIDE = 'The path resolves outside the project.';

async function nearestReal(path: string): Promise<string> {
  try {
    return await realpath(path);
  } catch {
    const parent = dirname(path);

    return parent === path ? path : nearestReal(parent);
  }
}

async function resolved(root: string, path: string): Promise<{ base: string; target: string }> {
  const [base, target] = await Promise.all([realpath(root), nearestReal(join(root, path))]);

  return { base, target };
}

const isInside = ({ base, target }: { base: string; target: string }): boolean => target === base || target.startsWith(base + sep);

export async function realInside(root: string, path: string): Promise<boolean> {
  return isInside(await resolved(root, path));
}

async function refusalOf(root: string, path: string, access: Access): Promise<string | null> {
  const real = await resolved(root, path);
  if (!isInside(real)) {
    return OUTSIDE;
  }

  const inside = relative(real.base, real.target);
  const guarded = inside === '' ? null : guardedPath(inside, access);

  return guarded?.ok === false ? guarded.reason : null;
}

export function contained<Written>(root: string, { read, write }: Files<Written>): Files<Written> {
  return {
    read: async (path) => ((await refusalOf(root, path, Access.Read)) === null ? read(path) : null),
    write: async (path, content) => {
      const refusal = await refusalOf(root, path, Access.Write);
      if (refusal !== null) {
        throw new Error(refusal);
      }

      return write(path, content);
    }
  };
}
