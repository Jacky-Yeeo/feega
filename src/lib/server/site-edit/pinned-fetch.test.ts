import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { pinnedFetch } from './pinned-fetch';

let server: Server | undefined;

const serving = async (): Promise<number> => {
  server = createServer((request, response) => {
    response.setHeader('content-type', 'text/plain');
    response.end(`host=${request.headers.host}`);
  });
  await new Promise<void>((done) => server!.listen(0, '127.0.0.1', done));

  return (server.address() as AddressInfo).port;
};

afterEach(() => server?.close());

describe('pinnedFetch', () => {
  it('connects to the pinned address, never to what the name resolves to', async () => {
    const port = await serving();
    const response = await pinnedFetch(new URL(`http://does-not-resolve.invalid:${port}/x`), { pin: '127.0.0.1' });

    expect(response.status).toBe(200);
    expect(await response.text()).toBe(`host=does-not-resolve.invalid:${port}`);
  });

  it('does not follow redirects', async () => {
    server = createServer((_, response) => {
      response.writeHead(302, { location: 'http://169.254.169.254/' }).end();
    });
    await new Promise<void>((done) => server!.listen(0, '127.0.0.1', done));
    const port = (server.address() as AddressInfo).port;
    const response = await pinnedFetch(new URL(`http://x.invalid:${port}/`), { pin: '127.0.0.1' });

    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe('http://169.254.169.254/');
  });
});
