import { isSid } from './sid';
import { isAskKind, isLevel, type AskKind, type Level } from './ask';
import type { TokenRole } from './frame';
import { legacyAccepted } from './transition';

export enum Audience {
  Host = 'host',
  Visitor = 'visitor',
  Agent = 'agent',
  Auth = 'auth'
}

export type Claims = { sid: string; role: TokenRole; sub: string; org: string; exp: number; aud?: Audience; sx?: number; name?: string; avatar?: string; guest?: true; ask?: AskKind; lvl?: Level };

export type SigningKey = { kid: string; secret: string };

export type Keys = string | readonly SigningKey[];

export enum TokenFault {
  Malformed = 'malformed',
  Signature = 'signature',
  Claims = 'claims',
  Expired = 'expired'
}

export type Verified = { ok: true; claims: Claims } | { ok: false; fault: TokenFault };

const HEADER = { alg: 'HS256', typ: 'JWT' };
const ROLES: readonly string[] = ['host', 'editor', 'viewer', 'client', 'agent'] satisfies TokenRole[];
const AUDIENCES: readonly string[] = Object.values(Audience);
const PARTS = 3;
const encoder = new TextEncoder();

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

function fromB64url(text: string): Uint8Array<ArrayBuffer> | null {
  try {
    const padded = text.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(text.length / 4) * 4, '=');
    return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

const jsonPart = (value: unknown) => b64url(encoder.encode(JSON.stringify(value)));

function parsedPart(text: string): Record<string, unknown> | null {
  const bytes = fromB64url(text);
  try {
    const value = bytes && JSON.parse(new TextDecoder().decode(bytes));
    return value && typeof value === 'object' ? value : null;
  } catch {
    return null;
  }
}

const hmacKey = (secret: string, usage: KeyUsage) => crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [usage]);

export async function signToken(claims: Claims, key: string | SigningKey): Promise<string> {
  const { secret, kid } = typeof key === 'string' ? { secret: key, kid: undefined } : key;
  if (!secret) {
    throw new Error('signing secret is empty');
  }
  const signed = `${jsonPart(kid ? { ...HEADER, kid } : HEADER)}.${jsonPart(claims)}`;
  const mac = await crypto.subtle.sign('HMAC', await hmacKey(secret, 'sign'), encoder.encode(signed));
  return `${signed}.${b64url(new Uint8Array(mac))}`;
}

const nonEmpty = (value: unknown): value is string => typeof value === 'string' && value !== '';

function claimsOf(value: Record<string, unknown>): Claims | null {
  const valid = isSid(value.sid) && ROLES.includes(value.role as string) && nonEmpty(value.sub) && nonEmpty(value.org) && typeof value.exp === 'number' && Number.isFinite(value.exp) && (value.name === undefined || typeof value.name === 'string') && (value.avatar === undefined || typeof value.avatar === 'string') && (value.guest === undefined || value.guest === true) && (value.ask === undefined || isAskKind(value.ask)) && (value.lvl === undefined || isLevel(value.lvl)) && (value.aud === undefined || AUDIENCES.includes(value.aud as string)) && (value.sx === undefined || (typeof value.sx === 'number' && Number.isFinite(value.sx)));
  return valid ? (value as Claims) : null;
}

function candidates(keys: Keys, kid: unknown): string[] {
  if (typeof keys === 'string') {
    return keys === '' ? [] : [keys];
  }
  const named = typeof kid === 'string' ? keys.filter((key) => key.kid === kid) : keys;

  return named.map((key) => key.secret).filter((secret) => secret !== '');
}

async function intact(secrets: string[], signature: Uint8Array<ArrayBuffer>, signed: string): Promise<boolean> {
  for (const secret of secrets) {
    if (await crypto.subtle.verify('HMAC', await hmacKey(secret, 'verify'), signature, encoder.encode(signed))) {
      return true;
    }
  }

  return false;
}

export async function verifyToken(token: string, keys: Keys, nowSeconds = Math.floor(Date.now() / 1000)): Promise<Verified> {
  const parts = token.split('.');
  const secrets = parts.length === PARTS ? candidates(keys, parsedPart(parts[0])?.kid) : [];
  const header = secrets.length > 0 || typeof keys !== 'string' ? parsedPart(parts[0]) : null;
  const signature = header ? fromB64url(parts[2]) : null;
  if (header?.alg !== HEADER.alg || !signature || parts.length !== PARTS) {
    return { ok: false, fault: TokenFault.Malformed };
  }
  if (!(await intact(secrets, signature, `${parts[0]}.${parts[1]}`))) {
    return { ok: false, fault: TokenFault.Signature };
  }
  const body = parsedPart(parts[1]);
  const claims = body && claimsOf(body);
  if (!claims) {
    return { ok: false, fault: TokenFault.Claims };
  }
  return claims.exp > nowSeconds ? { ok: true, claims } : { ok: false, fault: TokenFault.Expired };
}

export function audienceOk(claims: Claims, expected: Audience, nowSeconds = Math.floor(Date.now() / 1000)): boolean {
  return claims.aud === undefined ? legacyAccepted(nowSeconds) : claims.aud === expected;
}
