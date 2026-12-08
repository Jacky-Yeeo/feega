import { request as httpRequest, type IncomingHttpHeaders } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { isIP } from 'node:net';

export type PinnedInit = RequestInit & { pin?: string };

type LookupDone = (error: Error | null, address: string | { address: string; family: number }[], family?: number) => void;

const pinnedLookup = (address: string) => (_host: string, options: { all?: boolean }, done: LookupDone) => {
  const family = isIP(address);

  return options.all ? done(null, [{ address, family }]) : done(null, address, family);
};

const headersOf = (raw: IncomingHttpHeaders): Headers => {
  const headers = new Headers();
  for (const [name, value] of Object.entries(raw)) {
    for (const one of [value ?? []].flat()) {
      headers.append(name, one);
    }
  }

  return headers;
};

export function pinnedFetch(url: URL | string, { pin, headers, signal }: PinnedInit = {}): Promise<Response> {
  const target = new URL(url);
  if (!pin) {
    return fetch(target, { headers, signal, redirect: 'manual' });
  }
  const send = target.protocol === 'https:' ? httpsRequest : httpRequest;

  return new Promise((resolve, reject) => {
    const outgoing = send(target, { headers: Object.fromEntries(new Headers(headers)), lookup: pinnedLookup(pin), signal: signal ?? undefined }, (incoming) => {
      const chunks: Buffer[] = [];
      incoming.on('data', (chunk: Buffer) => chunks.push(chunk));
      incoming.on('end', () => resolve(new Response(incoming.statusCode === 204 || incoming.statusCode === 304 || (incoming.statusCode ?? 0) < 200 ? null : Buffer.concat(chunks), { status: incoming.statusCode, headers: headersOf(incoming.headers) })));
      incoming.on('error', reject);
    });
    outgoing.on('error', reject);
    outgoing.end();
  });
}
