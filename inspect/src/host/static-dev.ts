import { access, readFile, readdir, stat } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';

export const STATIC_FOLDERS = ['', 'public', 'src', 'docs', 'www', 'site'];

const INDEX = 'index.html';
const HOST = '127.0.0.1';
const NOT_FOUND = 404;
const FORBIDDEN = 403;
const OK = 200;

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm'
};

const FALLBACK_MIME = 'application/octet-stream';
const HIDDEN = /(^|[\\/])(\.|node_modules([\\/]|$))/;

const exists = (path: string) => access(path).then(() => true, () => false);

const PAGE = /\.html?$/i;

export async function entryOf(dir: string): Promise<string | null> {
  if (await exists(join(dir, INDEX))) {
    return INDEX;
  }

  const pages = (await readdir(dir).catch(() => [])).filter((name) => PAGE.test(name));

  return pages.length === 1 ? pages[0] : null;
}

export async function staticFolderOf(root: string): Promise<string | null> {
  for (const folder of STATIC_FOLDERS) {
    if ((await entryOf(join(root, folder))) !== null) {
      return folder;
    }
  }

  return null;
}

async function fileOf(dir: string, urlPath: string, entry: string): Promise<string | null | 'forbidden'> {
  const relative = normalize(decodeURIComponent(urlPath.split('?')[0])).replace(/^[\\/]+/, '');
  if (relative.startsWith('..') || HIDDEN.test(relative)) {
    return 'forbidden';
  }

  const path = join(dir, relative);
  if (!path.startsWith(dir + sep) && path !== dir) {
    return 'forbidden';
  }

  const info = await stat(path).catch(() => null);
  if (info?.isDirectory()) {
    return path === dir ? join(dir, entry) : (await exists(join(path, INDEX))) ? join(path, INDEX) : null;
  }

  return info ? path : null;
}

export type Served = { url: string; port: number; close: () => void };

export type PageStamp = (page: string, path: string) => string;

const unstamped: PageStamp = (page) => page;

async function bodyOf(dir: string, file: string, stamp: PageStamp): Promise<Buffer | string> {
  const bytes = await readFile(file);

  return PAGE.test(file) ? stamp(bytes.toString('utf8'), file.slice(dir.length + 1).split(sep).join('/')) : bytes;
}

export async function serveStatic(dir: string, stamp: PageStamp = unstamped): Promise<Served> {
  const entry = (await entryOf(dir)) ?? INDEX;
  const server: Server = createServer(async (request, reply) => {
    const file = await fileOf(dir, request.url ?? '/', entry).catch(() => null);
    if (file === 'forbidden') {
      return void reply.writeHead(FORBIDDEN).end();
    }
    if (file === null) {
      return void reply.writeHead(NOT_FOUND, { 'content-type': MIME['.txt'] }).end('Not found');
    }

    reply.writeHead(OK, { 'content-type': MIME[extname(file).toLowerCase()] ?? FALLBACK_MIME, 'cache-control': 'no-store' }).end(await bodyOf(dir, file, stamp));
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, HOST, () => {
      const { port } = server.address() as { port: number };
      resolve({ url: `http://${HOST}:${port}/`, port, close: () => (server.closeAllConnections(), server.close()) });
    });
  });
}
