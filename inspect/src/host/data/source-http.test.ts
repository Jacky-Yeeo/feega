import { describe, expect, it } from 'vitest';
import { SourceKind } from './data-model';
import type { Env } from './env-file';
import { readHttp, type HttpPort } from './source-http';

const env: Env = {
  value: () => '',
  fill: (t) => t.replaceAll('${KEY}', 'k-123'),
  scrub: (t) => t
};

const spec = (over: Partial<{ url: string; headers: Record<string, string>; path: string }> = {}) => ({ kind: SourceKind.Http as const, url: '/api/visits', headers: {}, ...over });
const reply = (body: unknown, status = 200): HttpPort => async () => ({ status, text: typeof body === 'string' ? body : JSON.stringify(body) });

describe('readHttp', () => {
  it('resolves an app route against the running dev server', async () => {
    const seen: string[] = [];
    const http: HttpPort = async (url) => (seen.push(url), { status: 200, text: '[{"a":1}]' });
    expect(await readHttp(spec(), { env, http, appUrl: 'http://localhost:5199/' })).toEqual([{ a: 1 }]);
    expect(seen).toEqual(['http://localhost:5199/api/visits']);
  });

  it('says the dev server is down when an app route has no app', async () => {
    await expect(readHttp(spec(), { env, http: reply([]), appUrl: null })).rejects.toThrow(/dev server is not running/);
  });

  it('fills env placeholders in headers on the host', async () => {
    let got: Record<string, string> = {};
    const http: HttpPort = async (_, headers) => ((got = headers), { status: 200, text: '[]' });
    await readHttp(spec({ url: 'https://x.test/r', headers: { apikey: '${KEY}' } }), { env, http, appUrl: null });
    expect(got).toEqual({ apikey: 'k-123' });
  });

  it('digs a list out of the response by path', async () => {
    expect(await readHttp(spec({ path: 'data.items' }), { env, http: reply({ data: { items: [{ n: 1 }, { n: 2 }] } }), appUrl: 'http://a' })).toEqual([{ n: 1 }, { n: 2 }]);
  });

  it('names a path that is not there', async () => {
    await expect(readHttp(spec({ path: 'nope' }), { env, http: reply({ a: 1 }), appUrl: 'http://a' })).rejects.toThrow('Nothing at "nope"');
  });

  it('shows one object as one row and scalars as a value column', async () => {
    expect(await readHttp(spec(), { env, http: reply({ a: 1 }), appUrl: 'http://a' })).toEqual([{ a: 1 }]);
    expect(await readHttp(spec(), { env, http: reply([1, 2]), appUrl: 'http://a' })).toEqual([{ value: 1 }, { value: 2 }]);
  });

  it('reports an error status with the address', async () => {
    await expect(readHttp(spec(), { env, http: reply('boom', 500), appUrl: 'http://a' })).rejects.toThrow('HTTP 500 from http://a/api/visits');
  });

  it('reports a body that is not JSON', async () => {
    await expect(readHttp(spec(), { env, http: reply('<html>'), appUrl: 'http://a' })).rejects.toThrow(/did not return JSON/);
  });

  it('reports a refused connection plainly', async () => {
    const http: HttpPort = async () => {
      throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } });
    };
    await expect(readHttp(spec({ url: 'http://localhost:1/x' }), { env, http, appUrl: null })).rejects.toThrow('Could not reach http://localhost:1/x: connection refused');
  });

  it('refuses a relative URL without a leading slash', async () => {
    await expect(readHttp(spec({ url: 'api/x' }), { env, http: reply([]), appUrl: 'http://a' })).rejects.toThrow(/must start with/);
  });
});
