import { createServer as listen, type Server as Listener } from 'node:net';
import { createServer, type Server } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { AppState, SHARES_WHEN, appStateOf } from './page-answers';

const servers: Server[] = [];
const mutes: Listener[] = [];

async function serve(status: number): Promise<string> {
  const server = createServer((_req, res) => res.writeHead(status).end());
  servers.push(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  return `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
}

afterEach(() => {
  servers.splice(0).forEach((s) => s.close());
  mutes.splice(0).forEach((s) => s.close());
});

describe('appStateOf', () => {
  it('reads a page that loads', async () => {
    expect(await appStateOf(await serve(200))).toBe(AppState.Loads);
  });

  it('reads a page the server rejects', async () => {
    expect(await appStateOf(await serve(401))).toBe(AppState.Rejects);
  });

  it('reads a server with no page at the root as a server that is up, as VitePress or a docs site answers', async () => {
    expect(await appStateOf(await serve(404))).toBe(AppState.NoIndex);
  });

  it('reads an app that crashes on its own page', async () => {
    expect(await appStateOf(await serve(500))).toBe(AppState.Crashes);
  });

  it('reads a server that is gone', async () => {
    expect(await appStateOf('http://127.0.0.1:1/')).toBe(AppState.Silent);
  });

  it('reads a server that listens but has not answered yet as warming up, not silent', async () => {
    const mute = listen();
    mutes.push(mute);
    await new Promise<void>((r) => mute.listen(0, '127.0.0.1', r));
    const { port } = mute.address() as { port: number };

    expect(await appStateOf(`http://127.0.0.1:${port}/`, 100)).toBe(AppState.Warming);
  });

  it('gives a heavy app two seconds at most to answer, so the share does not wait out its first compile', async () => {
    const mute = listen();
    mutes.push(mute);
    await new Promise<void>((r) => mute.listen(0, '127.0.0.1', r));
    const { port } = mute.address() as { port: number };
    const startedAt = Date.now();

    expect(await appStateOf(`http://127.0.0.1:${port}/`)).toBe(AppState.Warming);
    expect(Date.now() - startedAt).toBeLessThan(2000);
  });
});

describe('the share decision', () => {
  it.each([
    [AppState.Loads, true],
    [AppState.Crashes, true],
    [AppState.Warming, true],
    [AppState.NoIndex, true],
    [AppState.Rejects, false],
    [AppState.Silent, false]
  ])('for an app that %s, shares: %s', (state, shares) => {
    expect(SHARES_WHEN[state]).toBe(shares);
  });
});
