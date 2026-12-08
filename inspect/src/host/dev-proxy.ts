import { readFile } from 'node:fs/promises';
import { createServer, request, type IncomingMessage, type ServerResponse } from 'node:http';
import { connect } from 'node:net';
import { join } from 'node:path';
import bridgeFiles from './bridge-files.json';
import { FeegaServer, feegaHeaders } from './feega-server';
import { requestHeaders, responseHeaders, type Origins } from './preview-headers';

export const BRIDGE_PATH = '/__feega/';

const HOST = '127.0.0.1';
const HTML = /text\/html|application\/xhtml\+xml/;
const BRIDGE_FILES = new Set<string>(bridgeFiles);
const SCRIPT = `<script type="module" src="${BRIDGE_PATH}bridge.js"></script>`;
const DROPPED = ['content-length', 'content-encoding', 'transfer-encoding', 'content-security-policy', 'content-security-policy-report-only'];
const POLICY_META = /<meta\b[^>]*http-equiv\s*=\s*["']?content-security-policy[^>]*>/gi;

export type Stamp = (html: string) => Promise<string>;

const PLACEMENTS: { find: RegExp; place: (found: string) => string }[] = [
  { find: /<\/head>/i, place: (found) => `${SCRIPT}${found}` },
  { find: /<body[^>]*>/i, place: (found) => `${found}${SCRIPT}` },
  { find: /<html[^>]*>/i, place: (found) => `${found}${SCRIPT}` },
  { find: /^\s*<!doctype[^>]*>/i, place: (found) => `${found}${SCRIPT}` }
];

export function withBridge(html: string): string {
  const page = html.replace(POLICY_META, '');
  const placement = PLACEMENTS.find(({ find }) => find.test(page));

  return placement ? page.replace(placement.find, placement.place) : `${SCRIPT}${page}`;
}

const bridgeFileOf = (url: string | undefined): string | null => {
  const name = url?.startsWith(BRIDGE_PATH) ? url.slice(BRIDGE_PATH.length).split('?')[0] : '';
  return BRIDGE_FILES.has(name) ? name : null;
};

async function serveBridge(dir: string, name: string, res: ServerResponse) {
  const body = await readFile(join(dir, name)).catch(() => null);
  if (!body) {
    res.writeHead(404, feegaHeaders(FeegaServer.Proxy)).end();
    return;
  }
  res.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'no-store', ...feegaHeaders(FeegaServer.Proxy) }).end(body);
}

function forward(origins: Origins, stamp: Stamp, req: IncomingMessage, res: ServerResponse) {
  const target = origins.app;
  const headers = { ...requestHeaders(req.headers, origins), host: target.host, 'accept-encoding': 'identity' };
  const upstream = request({ host: target.hostname, port: target.port, path: req.url, method: req.method, headers }, (reply) => {
    const replyHeaders = responseHeaders(reply.headers, origins);
    if (!HTML.test(String(reply.headers['content-type'] ?? ''))) {
      res.writeHead(reply.statusCode ?? 502, { ...replyHeaders, ...feegaHeaders(FeegaServer.Proxy) });
      reply.pipe(res);
      return;
    }
    const chunks: Buffer[] = [];
    reply.on('data', (c: Buffer) => chunks.push(c));
    reply.on('end', async () => {
      const headers = { ...Object.fromEntries(Object.entries(replyHeaders).filter(([k]) => !DROPPED.includes(k))), ...feegaHeaders(FeegaServer.Proxy) };
      const page = Buffer.concat(chunks).toString('utf8');
      const stamped = await stamp(page).catch(() => page);
      res.writeHead(reply.statusCode ?? 200, headers).end(withBridge(stamped));
    });
  });
  upstream.on('error', () => res.writeHead(502, feegaHeaders(FeegaServer.Proxy)).end());
  req.pipe(upstream);
}

const unstamped: Stamp = async (html) => html;

export async function devProxy(targetUrl: string, bridgeDir: string, stamp: Stamp = unstamped): Promise<{ url: string; close: () => void }> {
  const target = new URL(targetUrl);
  const origins: Origins = { app: target, preview: '' };
  const server = createServer((req, res) => {
    const bridgeFile = bridgeFileOf(req.url);
    if (bridgeFile) {
      serveBridge(bridgeDir, bridgeFile, res);
      return;
    }
    forward(origins, stamp, req, res);
  });

  server.on('upgrade', (req, socket, head) => {
    const upstream = connect(Number(target.port), target.hostname, () => {
      const lines = [`${req.method} ${req.url} HTTP/${req.httpVersion}`, ...Object.entries(req.headers).map(([k, v]) => `${k}: ${k === 'host' ? target.host : v}`)];
      upstream.write(`${lines.join('\r\n')}\r\n\r\n`);
      upstream.write(head);
      upstream.pipe(socket);
      socket.pipe(upstream);
    });
    upstream.on('error', () => socket.destroy());
    socket.on('error', () => upstream.destroy());
  });

  await new Promise<void>((resolve) => server.listen(0, HOST, resolve));
  const { port } = server.address() as { port: number };
  origins.preview = `http://${HOST}:${port}`;
  return { url: `${origins.preview}/`, close: () => (server.closeAllConnections(), server.close()) };
}
