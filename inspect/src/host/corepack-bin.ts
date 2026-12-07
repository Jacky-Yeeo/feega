import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export type Spawnable = { argv: string[]; env: Record<string, string> };

const NPX = 'npx';
const PINNED_PNPM = /^pnpm@\d+\.\d+\.\d+/;
const PINNED_YARN = /^yarn@\d+\.\d+\.\d+/;
const PINNED_BERRY = /^@yarnpkg\/cli-dist@\d+\.\d+\.\d+/;
const NO_PROMPT = { COREPACK_ENABLE_DOWNLOAD_PROMPT: '0' };

function corepackCommand(argv: string[]): string[] | null {
  const [, ...words] = argv;
  const rest = words[0] === '-y' ? words.slice(1) : words;
  const [first, second, third] = rest;
  if (PINNED_PNPM.test(first ?? '')) {
    return ['corepack', 'pnpm', ...rest.slice(1)];
  }
  if (PINNED_YARN.test(first ?? '')) {
    return ['corepack', 'yarn', ...rest.slice(1)];
  }

  return first === '-p' && PINNED_BERRY.test(second ?? '') && third === 'yarn' ? ['corepack', 'yarn', ...rest.slice(3)] : null;
}

export function viaCorepack(argv: string[], available: boolean): Spawnable {
  const command = available && argv[0] === NPX ? corepackCommand(argv) : null;

  return command ? { argv: command, env: NO_PROMPT } : { argv, env: {} };
}

let found: boolean | null = null;

export function corepackAvailable(): boolean {
  found ??= spawnSync('corepack', ['--version'], { shell: process.platform === 'win32', stdio: 'ignore' }).status === 0;

  return found;
}

export function corepackWanted(dir: string, available = corepackAvailable()): boolean {
  if (!available) {
    return false;
  }

  try {
    return readFileSync(join(dir, 'package.json'), 'utf8').includes('"devEngines"');
  } catch {
    return false;
  }
}
