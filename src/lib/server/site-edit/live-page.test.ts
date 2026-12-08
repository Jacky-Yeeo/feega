import { describe, expect, it, vi } from 'vitest';

vi.mock('node:dns/promises', () => ({ lookup: async () => [{ address: '93.184.216.34', family: 4 }] }));
import { fetchLive, HostPolicy, isPublicHost, publicAddress, resolvesPublic } from './live-page';

const html = (body: string, status = 200, headers: Record<string, string> = { 'content-type': 'text/html; charset=utf-8' }) => new Response(body, { status, headers });

describe('isPublicHost', () => {
  it('refuses loopback, private and link-local hosts', () => {
    for (const host of ['localhost', '127.0.0.1', '10.0.0.5', '192.168.1.2', '172.16.0.1', '169.254.169.254', '[::1]', 'printer.local', '0.0.0.0']) {
      expect(isPublicHost(host)).toBe(false);
    }
    expect(isPublicHost('cliente.com')).toBe(true);
    expect(isPublicHost('93.184.216.34')).toBe(true);
  });
});

describe('resolvesPublic', () => {
  const answering = (...addresses: string[]) => async () => addresses.map((address) => ({ address, family: address.includes(':') ? 6 : 4 }));

  it('refuses a public-looking name that resolves to a private, metadata or mapped address', async () => {
    expect(await resolvesPublic('169.254.169.254.nip.io', answering('169.254.169.254'))).toBe(false);
    expect(await resolvesPublic('evil.example', answering('93.184.216.34', '10.0.0.1'))).toBe(false);
    expect(await resolvesPublic('evil.example', answering('::ffff:127.0.0.1'))).toBe(false);
    expect(await resolvesPublic('evil.example', answering('fd00::1'))).toBe(false);
    expect(await resolvesPublic('evil.example', answering('fe80::1'))).toBe(false);
    expect(await resolvesPublic('evil.example', answering('::1'))).toBe(false);
  });

  it('accepts a name whose every address is public', async () => {
    expect(await resolvesPublic('cliente.com:443', answering('93.184.216.34', '2606:2800:220:1::1'))).toBe(true);
  });

  it('refuses a name that does not resolve', async () => {
    expect(await resolvesPublic('nowhere.example', async () => Promise.reject(new Error('ENOTFOUND')))).toBe(false);
  });
});

describe('fetchLive', () => {
  it('reads the page of a registered origin', async () => {
    const seen: string[] = [];
    const reply = await fetchLive('https://cliente.com', '/about', HostPolicy.PublicOnly, async (url) => (seen.push(String(url)), html('<p>x</p>')));

    expect(reply).toEqual({ ok: true, html: '<p>x</p>' });
    expect(seen).toEqual(['https://cliente.com/about']);
  });

  it('refuses private hosts without fetching', async () => {
    const reply = await fetchLive('http://127.0.0.1:8080', '/', HostPolicy.PublicOnly, async () => html('secret'));

    expect(reply.ok).toBe(false);
  });

  it('allows private hosts when the policy says so', async () => {
    expect((await fetchLive('http://127.0.0.1:8080', '/', HostPolicy.AnyHost, async () => html('ok'))).ok).toBe(true);
  });

  it('refuses a route that escapes the origin', async () => {
    for (const route of ['//evil.com/x', 'https://evil.com', '/\\evil.com', 'x']) {
      expect((await fetchLive('https://cliente.com', route, HostPolicy.PublicOnly, async () => html('x'))).ok).toBe(false);
    }
  });

  it('follows same-origin redirects and refuses cross-origin ones', async () => {
    const hop = async (url: URL | string) => (String(url).endsWith('/old') ? new Response(null, { status: 301, headers: { location: '/new' } }) : html('new'));
    const away = async () => new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/' } });

    expect(await fetchLive('https://cliente.com', '/old', HostPolicy.PublicOnly, hop)).toEqual({ ok: true, html: 'new' });
    expect((await fetchLive('https://cliente.com', '/old', HostPolicy.PublicOnly, away)).ok).toBe(false);
  });

  it('refuses non-html answers and oversized pages', async () => {
    expect((await fetchLive('https://cliente.com', '/', HostPolicy.PublicOnly, async () => html('{}', 200, { 'content-type': 'application/json' }))).ok).toBe(false);
    expect((await fetchLive('https://cliente.com', '/', HostPolicy.PublicOnly, async () => html('x'.repeat(3_000_000)))).ok).toBe(false);
    expect((await fetchLive('https://cliente.com', '/', HostPolicy.PublicOnly, async () => html('nope', 404))).ok).toBe(false);
  });
});

describe('address pinning', () => {
  it('hands the validated address to the connection', async () => {
    const pins: (string | undefined)[] = [];
    await fetchLive('https://cliente.com', '/', HostPolicy.PublicOnly, async (_, init) => (pins.push(init?.pin), html('x')));

    expect(pins).toEqual(['93.184.216.34']);
  });

  it('does not pin when private hosts are allowed', async () => {
    const pins: (string | undefined)[] = [];
    await fetchLive('http://127.0.0.1:8080', '/', HostPolicy.AnyHost, async (_, init) => (pins.push(init?.pin), html('x')));

    expect(pins).toEqual([undefined]);
  });

  it('keeps the first answer when the name is rebound afterwards', async () => {
    const answers = [['93.184.216.34'], ['127.0.0.1']];
    const resolve = async () => (answers.shift() ?? ['127.0.0.1']).map((address) => ({ address }));

    expect(await publicAddress('rebind.example', resolve)).toBe('93.184.216.34');
    expect(await publicAddress('rebind.example', resolve)).toBeNull();
  });
});
