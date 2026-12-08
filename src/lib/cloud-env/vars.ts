import { z } from 'zod';

export const MAX_VARS = 100;
export const MAX_VALUE_CHARS = 8192;

const NAME = /^[A-Z_][A-Z0-9_]*$/;
const RESERVED_PREFIX = 'FEEGA_';
const RESERVED_NAMES: ReadonlySet<string> = new Set(['PATH', 'HOME', 'SHELL', 'USER', 'PWD', 'NODE_OPTIONS', 'NODE_PATH', 'LD_PRELOAD', 'LD_LIBRARY_PATH', 'DYLD_INSERT_LIBRARIES']);
const COMMENT = '#';
const EXPORT = /^export\s+/;
const QUOTES = ['"', "'"];

export enum Rejection {
  Shape = 'shape',
  BadName = 'bad_name',
  Reserved = 'reserved',
  BadValue = 'bad_value',
  TooLong = 'too_long',
  TooMany = 'too_many',
  Duplicate = 'duplicate'
}

export type Var = { key: string; value: string };

export type Checked = { vars: Var[]; rejection?: undefined } | { rejection: Rejection; key: string; vars?: undefined };

const pairs = z.array(z.object({ key: z.string(), value: z.string() }));

const reject = (rejection: Rejection, key = ''): Checked => ({ rejection, key });

const isReserved = (key: string): boolean => key.startsWith(RESERVED_PREFIX) || RESERVED_NAMES.has(key);

function problemOf({ key, value }: Var): Rejection | null {
  if (!NAME.test(key)) {
    return Rejection.BadName;
  }
  if (isReserved(key)) {
    return Rejection.Reserved;
  }
  if (value.includes('\0')) {
    return Rejection.BadValue;
  }

  return value.length > MAX_VALUE_CHARS ? Rejection.TooLong : null;
}

export function checkVars(input: unknown): Checked {
  const parsed = pairs.safeParse(input);
  if (!parsed.success) {
    return reject(Rejection.Shape);
  }
  if (parsed.data.length > MAX_VARS) {
    return reject(Rejection.TooMany);
  }

  const seen = new Set<string>();
  for (const one of parsed.data) {
    const problem = problemOf(one);
    if (problem) {
      return reject(problem, one.key);
    }
    if (seen.has(one.key)) {
      return reject(Rejection.Duplicate, one.key);
    }
    seen.add(one.key);
  }

  return { vars: parsed.data };
}

function unquoted(raw: string): string {
  const quote = raw[0];
  const closed = raw.length > 1 && QUOTES.includes(quote) && raw.endsWith(quote);

  return closed ? raw.slice(1, -1) : raw;
}

export function parseDotenv(text: string): Var[] {
  const found = new Map<string, string>();

  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith(COMMENT)) {
      continue;
    }

    const body = trimmed.replace(EXPORT, '');
    const at = body.indexOf('=');
    const key = (at < 0 ? body : body.slice(0, at)).trim();
    found.set(key, at < 0 ? '' : unquoted(body.slice(at + 1).trim()));
  }

  return [...found].map(([key, value]) => ({ key, value }));
}
