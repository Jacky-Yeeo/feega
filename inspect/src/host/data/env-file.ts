import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { CLOUD_SANDBOX_HOST, HOST_ENV } from '../../sources';
import { NAMES_ENV } from '../redact';

const ENV_FILES = ['.env', '.env.development', '.env.local', '.env.development.local'];
const PLACEHOLDER = /\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g;
const MIN_SCRUBBED_CHARS = 6;
const MASK = '***';

export type Env = { value: (name: string) => string; fill: (text: string) => string; scrub: (text: string) => string };

export function parseEnv(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim().replace(/^export\s+/, '');
    const eq = line.indexOf('=');
    if (!line || line.startsWith('#') || eq < 1) {
      continue;
    }
    out[line.slice(0, eq).trim()] = valueOf(line.slice(eq + 1).trim());
  }

  return out;
}

function valueOf(raw: string): string {
  const quote = raw[0];
  if ((quote === '"' || quote === "'") && raw.indexOf(quote, 1) > 0) {
    return raw.slice(1, raw.indexOf(quote, 1));
  }

  return raw.replace(/\s+#.*$/, '');
}

type HostEnv = Record<string, string | undefined>;

function cloudVarsOf(host: HostEnv): Record<string, string> {
  if (host[HOST_ENV] !== CLOUD_SANDBOX_HOST) {
    return {};
  }
  const names = (host[NAMES_ENV] ?? '').split(',').filter(Boolean);

  return Object.fromEntries(names.flatMap((name) => (host[name] ? [[name, host[name] as string]] : [])));
}

export async function envOf(root: string, host: HostEnv = process.env): Promise<Env> {
  const files = await Promise.all(ENV_FILES.map((name) => readFile(join(root, name), 'utf8').catch(() => '')));
  const vars = { ...Object.assign({}, ...files.map(parseEnv)), ...cloudVarsOf(host) } as Record<string, string>;

  function value(name: string): string {
    const found = vars[name];
    if (found === undefined || found === '') {
      throw new Error(`Missing env var ${name}. Add it to .env`);
    }

    return found;
  }

  const fill = (text: string) => text.replace(PLACEHOLDER, (_, name: string) => value(name));
  const secrets = Object.values(vars).filter((v) => v.length >= MIN_SCRUBBED_CHARS);
  const scrub = (text: string) => secrets.reduce((out, secret) => out.split(secret).join(MASK), text);

  return { value, fill, scrub };
}
