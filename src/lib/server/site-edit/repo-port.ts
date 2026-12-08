import { MAX_FILES, MAX_FILE_BYTES, isTextBearing } from '@feega/site-text/kinds';
import type { Source } from '@feega/site-text/match';
import type { RepoPort } from '@feega/site-text/service';
import type { github } from '$lib/server/cloud-vm/github';
import type { Target } from './handlers';

export type SiteHub = Pick<ReturnType<typeof github>, 'headOf' | 'treeAt' | 'blobText' | 'commitFiles' | 'permissionsOf'>;

const BLOB_BATCH = 8;

async function inBatches<T, R>(items: T[], run: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let at = 0; at < items.length; at += BLOB_BATCH) {
    out.push(...(await Promise.all(items.slice(at, at + BLOB_BATCH).map(run))));
  }

  return out;
}

export const underRoot = (root: string | undefined, path: string): boolean => !root || path.startsWith(`${root}/`);

export const withinRoot = (root: string | undefined, path: string): string => (root && path.startsWith(`${root}/`) ? path.slice(root.length + 1) : path);

export function githubRepoPort(hub: SiteHub, { repo, branch, root }: Target): RepoPort {
  let seen: string | null = null;

  const head = async () => (seen ??= await hub.headOf(repo, branch));

  async function files(): Promise<Source[]> {
    const entries = (await hub.treeAt(repo, await head())).filter((entry) => underRoot(root, entry.path) && isTextBearing(entry.path) && entry.size <= MAX_FILE_BYTES).slice(0, MAX_FILES);

    return inBatches(entries, async (entry) => ({ path: entry.path, text: await hub.blobText(repo, entry.sha) }));
  }

  const commit: RepoPort['commit'] = (changed, message, parent) => hub.commitFiles({ repo, branch, parent, message, files: Object.fromEntries(changed.map(({ path, text }) => [path, text])) });

  return { head, files, commit };
}
