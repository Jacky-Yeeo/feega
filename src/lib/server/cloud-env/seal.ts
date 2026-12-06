import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const VERSION = 'v2';
const SEPARATOR = ':';
const ENCODING = 'base64';
const KEYS_ENV = 'CLOUD_ENV_KEYS';
const KEY_ID = /^[a-z0-9_-]{1,16}$/;

export enum KeyProblem {
  Missing = 'missing',
  Length = 'length',
  Format = 'format'
}

export type Bound = { projectId: string; name: string };

export type Keyring = { id: string; key: string }[];

export type KeyringOutcome = { ring: Keyring; problem?: undefined } | { ring?: undefined; problem: KeyProblem };

export function keyringOf(env: Record<string, string | undefined>): KeyringOutcome {
  const text = env[KEYS_ENV];
  if (!text) {
    return { problem: KeyProblem.Missing };
  }

  const ring: Keyring = [];
  for (const entry of text.split(',')) {
    const at = entry.indexOf(SEPARATOR);
    const id = entry.slice(0, at);
    const key = entry.slice(at + 1);
    if (at < 0 || !KEY_ID.test(id) || ring.some((one) => one.id === id)) {
      return { problem: KeyProblem.Format };
    }
    if (Buffer.from(key, ENCODING).length !== KEY_BYTES) {
      return { problem: KeyProblem.Length };
    }
    ring.push({ id, key });
  }

  return { ring };
}

const aadOf = ({ projectId, name }: Bound): Buffer => Buffer.from(`${projectId}${SEPARATOR}${name}`);

export function sealValue(ring: Keyring, bound: Bound, plaintext: string): string {
  const { id, key } = ring[0];
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, Buffer.from(key, ENCODING), iv, { authTagLength: TAG_BYTES });
  cipher.setAAD(aadOf(bound));
  const body = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);

  return [VERSION, id, iv.toString(ENCODING), cipher.getAuthTag().toString(ENCODING), body.toString(ENCODING)].join(SEPARATOR);
}

export function openValue(ring: Keyring, bound: Bound, sealed: string): string {
  const [version, id, iv, tag, body] = sealed.split(SEPARATOR);
  const key = ring.find((one) => one.id === id)?.key;
  if (version !== VERSION || !key || iv === undefined || tag === undefined || body === undefined) {
    throw new Error('env value: unknown format or key');
  }

  try {
    const decipher = createDecipheriv(ALGORITHM, Buffer.from(key, ENCODING), Buffer.from(iv, ENCODING), { authTagLength: TAG_BYTES });
    decipher.setAAD(aadOf(bound));
    decipher.setAuthTag(Buffer.from(tag, ENCODING));

    return Buffer.concat([decipher.update(Buffer.from(body, ENCODING)), decipher.final()]).toString('utf8');
  } catch {
    throw new Error('env value: cannot be opened');
  }
}
