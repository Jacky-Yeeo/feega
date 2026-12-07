import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage } from 'node:http';
import { join } from 'node:path';
import { WebSocketServer, type WebSocket } from 'ws';
import { SOCKET_PATH, type HostMessage, type ViewMessage } from '../messages';
import type { Transport } from './platform';
import { FeegaServer, feegaHeaders } from './feega-server';
import { panelHtml, type PanelTheme } from './panel-html';
import { authorOf } from './content/content-role';
import { editGate } from './share/gate';
import { serveLanding, type Landing } from './landing-server';
import { CONTEXT_HEADER, Standing, standingOf } from './share/visitor-registry';

const HOST = '127.0.0.1';
const HTTP_OK = 200;
const HTTP_NOT_FOUND = 404;
const ASSETS: Record<string, string> = { '/panel.js': 'text/javascript', '/panel.css': 'text/css' };

const DARK: PanelTheme = {
  bodyClass: 'vscode-dark',
  variables: {
    '--vscode-editor-background': '#1e1e1e',
    '--vscode-sideBar-background': '#181818',
    '--vscode-foreground': '#cccccc',
    '--vscode-panel-border': '#2b2b2b',
    '--vscode-font-family': 'system-ui, -apple-system, sans-serif'
  }
};

export type EditorServer = { url: string; transport: Transport; close: () => Promise<void> };

export enum SocketOrigin {
  Own = 'own',
  Tunneled = 'tunneled'
}

const ownOrigins = (port: number) => [`http://${HOST}:${port}`, `http://localhost:${port}`];

const ORIGINS: Record<SocketOrigin, (port: number) => (string | undefined)[]> = {
  [SocketOrigin.Own]: ownOrigins,
  [SocketOrigin.Tunneled]: (port) => [...ownOrigins(port), undefined]
};

const allowedFrom = (origins: (string | undefined)[]) => (request: IncomingMessage) => origins.includes(request.headers.origin);

const parsed = (text: string): HostMessage | null => {
  try {
    return JSON.parse(text) as HostMessage;
  } catch {
    return null;
  }
};

export async function editorServer(webview: string, port: number, origin = SocketOrigin.Own, landing: Landing | null = null): Promise<EditorServer> {
  const sockets = new Set<WebSocket>();
  const handlers: ((message: HostMessage) => unknown)[] = [];
  const gate = editGate();

  const server = createServer(async (request, response) => {
    if (landing && (await serveLanding(landing, webview, request, response, { origins: ownOrigins(bound), hosts: [`${HOST}:${bound}`, `localhost:${bound}`] }))) {
      return;
    }
    const path = new URL(request.url ?? '/', 'http://x').pathname;
    const type = ASSETS[path];
    if (type) {
      response.writeHead(HTTP_OK, { 'content-type': type, 'cache-control': 'no-store', ...feegaHeaders(FeegaServer.Editor) });
      response.end(await readFile(join(webview, path)));
      return;
    }
    if (path !== '/') {
      response.writeHead(HTTP_NOT_FOUND, feegaHeaders(FeegaServer.Editor)).end();
      return;
    }
    const html = panelHtml({ script: '/panel.js', style: '/panel.css', cspSource: "'self'", nonce: randomBytes(16).toString('base64'), theme: DARK });
    response.writeHead(HTTP_OK, { 'content-type': 'text/html; charset=utf-8', ...feegaHeaders(FeegaServer.Editor) }).end(html);
  });

  await new Promise<void>((resolve, reject) => server.once('error', reject).listen(port, HOST, resolve));
  const bound = (server.address() as { port: number }).port;
  const allowed = allowedFrom(ORIGINS[origin](bound));

  const wss = new WebSocketServer({ server, path: SOCKET_PATH, verifyClient: ({ req }: { req: IncomingMessage }) => allowed(req) });
  const heard = (context: string | string[] | undefined, message: HostMessage): HostMessage | null => {
    const known = standingOf(context);
    if (known.standing !== Standing.Visitor) {
      return known.standing === Standing.Host ? message : null;
    }
    const { visitor } = known;

    return gate.check(visitor, message as { kind?: string }).ok ? { ...message, by: authorOf(visitor) } : null;
  };

  wss.on('connection', (socket, request) => {
    const context = request.headers[CONTEXT_HEADER];
    const arrived = standingOf(context);
    sockets.add(socket);
    socket.on('close', () => {
      sockets.delete(socket);
      arrived.standing === Standing.Visitor && gate.release(arrived.visitor.userId);
    });
    socket.on('message', (data, isBinary) => {
      const message = isBinary ? null : parsed(String(data));
      const accepted = message && heard(context, message);
      accepted && handlers.forEach((handle) => handle(accepted));
    });
  });

  const transport: Transport = {
    send: (message: ViewMessage) => sockets.forEach((socket) => socket.send(JSON.stringify(message))),
    receive: (handle) => void handlers.push(handle)
  };

  const close = () =>
    new Promise<void>((resolve) => {
      sockets.forEach((socket) => socket.terminate());
      wss.close();
      server.close(() => resolve());
      server.closeAllConnections();
    });

  return { url: `http://${HOST}:${bound}/`, transport, close };
}
