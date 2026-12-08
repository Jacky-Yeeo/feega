import { parseEnv } from '../data/env-file';
import { envNamesOf } from '../data/view-env';
import { parseView } from '../data/view-spec';
import type { Files } from './files';

const GITHUB_REMOTE = /github\.com[:/]([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/;
const DEFAULT_BRANCH = 'main';
const DETACHED = 'HEAD';
const VIEWS_DIR = '.feega/views';
const ENV_FILES = ['.env', '.env.development', '.env.local', '.env.development.local'];

export const repoOfRemote = (remote: string): string | null => {
  const match = GITHUB_REMOTE.exec(remote.trim());

  return match ? `${match[1]}/${match[2]}` : null;
};

export function branchOf({ remoteHead, current }: { remoteHead: string | null; current: string | null }): string {
  if (remoteHead) {
    return remoteHead.replace(/^origin\//, '');
  }

  return current && current !== DETACHED ? current : DEFAULT_BRANCH;
}

export async function keyNamesOf(files: Files): Promise<string[]> {
  const names = (await files.list(VIEWS_DIR)).filter((name) => name.endsWith('.json'));
  const lists = await Promise.all(
    names.map(async (name) => {
      const parsed = parseView((await files.read(`${VIEWS_DIR}/${name}`)) ?? '');

      return parsed.ok ? envNamesOf(parsed.view) : [];
    })
  );

  return [...new Set(lists.flat())].sort();
}

export async function keyValues(files: Files, names: string[]): Promise<{ found: { key: string; value: string }[]; missing: string[] }> {
  const env: Record<string, string> = {};
  for (const file of ENV_FILES) {
    Object.assign(env, parseEnv((await files.read(file)) ?? ''));
  }
  const found = names.filter((key) => env[key]).map((key) => ({ key, value: env[key] }));

  return { found, missing: names.filter((key) => !env[key]) };
}
