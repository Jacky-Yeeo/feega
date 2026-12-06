import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const KEY_BYTES = 32;
const IV_BYTES = 12;
const VERSION = 'v1';
const SEPARATOR = ':';
const ENCODING = 'base64';
const KEY_ENV = 'CLOUD_ENV_KEY';

export enum KeyProblem {
  Missing = 'missing',
  Length = 'length'
}

export type Bound = { projectId: string; name: string };

export type KeyOutcome = { key: string; problem?: undefined } | { key?: undefined; problem: KeyProblem };

export function keyOf(env: Record<string, string | undefined>): KeyOutcome {
  const key = env[KEY_ENV];
  if (!key) {
    return { problem: KeyProblem.Missing };
  }

  return Buffer.from(key, ENCODING).length === KEY_BYTES ? { key } : { problem: KeyProblem.Length };
}

const aadOf = ({ projectId, name }: Bound): Buffer => Buffer.from(`${projectId}${SEPARATOR}${name}`);

export function sealValue(key: string, bound: Bound, plaintext: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, Buffer.from(key, ENCODING), iv);
  cipher.setAAD(aadOf(bound));
  const body = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);

  return [VERSION, iv.toString(ENCODING), cipher.getAuthTag().toString(ENCODING), body.toString(ENCODING)].join(SEPARATOR);
}

export function openValue(key: string, bound: Bound, sealed: string): string {
  const [version, iv, tag, body] = sealed.split(SEPARATOR);
  if (version !== VERSION || iv === undefined || tag === undefined || body === undefined) {
    throw new Error('env value: unknown format');
  }

  try {
    const decipher = createDecipheriv(ALGORITHM, Buffer.from(key, ENCODING), Buffer.from(iv, ENCODING));
    decipher.setAAD(aadOf(bound));
    decipher.setAuthTag(Buffer.from(tag, ENCODING));

    return Buffer.concat([decipher.update(Buffer.from(body, ENCODING)), decipher.final()]).toString('utf8');
  } catch {
    throw new Error('env value: cannot be opened');
  }
}
