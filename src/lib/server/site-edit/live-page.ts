import { lookup } from 'node:dns/promises';
import { pinnedFetch, type PinnedInit } from './pinned-fetch';

export enum HostPolicy {
  PublicOnly = 'public-only',
  AnyHost = 'any-host'
}

export enum Want {
  Html = 'html',
  Xml = 'xml'
}

const ACCEPTED: Record<Want, RegExp> = { [Want.Html]: /text\/html|application\/xhtml/, [Want.Xml]: /xml|text\/plain/ };

export type Fetch = (url: URL | string, init?: PinnedInit) => Promise<Response>;

export type Live = { ok: true; html: string } | { ok: false; error: string };

const MAX_BYTES = 2_000_000;
const MAX_HOPS = 3;
const TIMEOUT_MS = 8000;
const REDIRECTS = new Set([301, 302, 303, 307, 308]);
const PRIVATE_V4 = [/^10\./, /^127\./, /^0\./, /^192\.168\./, /^169\.254\./, /^172\.(1[6-9]|2\d|3[01])\./, /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./];
const PRIVATE_NAME = /^(localhost|.*\.local|.*\.internal|.*\.localhost)$/i;
const PRIVATE_V6 = [/^::1?$/, /^f[cd]/i, /^fe[89ab]/i];
const MAPPED_V4 = /^::ffff:/i;
const ROUTE = /^\/(?![/\\])[^\s\\]*$/;

export const policyOf = (env: Record<string, string | undefined>): HostPolicy => (env.FEEGA_STUDIO_ALLOW_PRIVATE_SITES === '1' ? HostPolicy.AnyHost : HostPolicy.PublicOnly);

export function isPublicHost(host: string): boolean {
  const bare = host.replace(/:\d+$/, '');
  const ipv6 = bare.startsWith('[');

  return !ipv6 && !PRIVATE_NAME.test(bare) && !PRIVATE_V4.some((range) => range.test(bare));
}

export type Lookup = (host: string, options: { all: true }) => Promise<{ address: string }[]>;

function isPublicAddress(address: string): boolean {
  if (MAPPED_V4.test(address)) {
    const v4 = address.replace(MAPPED_V4, '');

    return /^\d+\.\d+\.\d+\.\d+$/.test(v4) && isPublicAddress(v4);
  }
  if (address.includes(':')) {
    return !PRIVATE_V6.some((range) => range.test(address));
  }

  return !PRIVATE_V4.some((range) => range.test(address));
}

export async function publicAddress(host: string, resolve: Lookup = lookup as Lookup): Promise<string | null> {
  if (!isPublicHost(host)) {
    return null;
  }
  const addresses = await resolve(host.replace(/:\d+$/, ''), { all: true }).catch(() => []);

  return addresses.length > 0 && addresses.every(({ address }) => isPublicAddress(address)) ? addresses[0].address : null;
}

export async function resolvesPublic(host: string, resolve: Lookup = lookup as Lookup): Promise<boolean> {
  return (await publicAddress(host, resolve)) !== null;
}

const fail = (error: string): Live => ({ ok: false, error });

async function bodyOf(response: Response, want: Want): Promise<Live> {
  const type = response.headers.get('content-type') ?? '';
  if (!response.ok || !ACCEPTED[want].test(type)) {
    return fail(`The site answered ${response.status} ${type}`.trim());
  }
  const text = await response.text();

  return text.length > MAX_BYTES ? fail('The page is too large to preview') : { ok: true, html: text };
}

export async function fetchLive(origin: string, route: string, policy: HostPolicy, send: Fetch = pinnedFetch, want: Want = Want.Html): Promise<Live> {
  const base = new URL(origin);
  if (!ROUTE.test(route)) {
    return fail('Invalid page route');
  }
  const pin = policy === HostPolicy.PublicOnly ? await publicAddress(base.host) : undefined;
  if (pin === null) {
    return fail('This site address is not reachable from Feega');
  }
  let url = new URL(route, base);
  for (let hop = 0; hop <= MAX_HOPS; hop += 1) {
    let response: Response;
    try {
      response = await send(url, { pin, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS), headers: { accept: want === Want.Html ? 'text/html' : 'application/xml', 'user-agent': 'FeegaStudio/1.0' } });
    } catch {
      return fail('Cannot reach the site');
    }
    if (!REDIRECTS.has(response.status)) {
      return bodyOf(response, want);
    }
    url = new URL(response.headers.get('location') ?? '/', url);
    if (url.origin !== base.origin) {
      return fail('The site redirects to another address');
    }
  }

  return fail('Too many redirects');
}
