import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { serveStatic, staticFolderOf, type Served } from './static-dev';

function site(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'static-'));
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(join(dir, path, '..'), { recursive: true });
    writeFileSync(join(dir, path), body);
  }

  return dir;
}

describe('the folder a plain site lives in', () => {
  it('is the root when it holds index.html', async () => {
    expect(await staticFolderOf(site({ 'index.html': '<h1>x</h1>' }))).toBe('');
  });

  it('is src for a project whose page sits there', async () => {
    expect(await staticFolderOf(site({ 'src/index.html': 'x', 'package.json': '{}' }))).toBe('src');
  });

  it('prefers the root over the folders below', async () => {
    expect(await staticFolderOf(site({ 'index.html': 'x', 'docs/index.html': 'y' }))).toBe('');
  });

  it('is the root for a single page that is not called index, as in a one-page tutorial', async () => {
    expect(await staticFolderOf(site({ 'tutorial.html': '<h1>x</h1>', 'style.css': '' }))).toBe('');
  });

  it('is none when two pages are there and none is the index, since neither is the front', async () => {
    expect(await staticFolderOf(site({ 'a.html': 'x', 'b.html': 'y' }))).toBeNull();
  });

  it('is none when no page is there', async () => {
    expect(await staticFolderOf(site({ 'readme.md': 'x' }))).toBeNull();
  });
});

describe('serving a plain site', () => {
  let served: Served | null = null;
  const start = async (files: Record<string, string>, folder = '') => (served = await serveStatic(join(site(files), folder)));
  const get = (path: string) => fetch(`${served!.url}${path.replace(/^\//, '')}`);

  afterEach(() => served?.close());

  it('answers the page at the root with its type', async () => {
    await start({ 'index.html': '<h1>hello</h1>' });
    const reply = await get('/');

    expect(reply.status).toBe(200);
    expect(reply.headers.get('content-type')).toContain('text/html');
    expect(await reply.text()).toBe('<h1>hello</h1>');
  });

  it('answers the root with the single page of a folder that has no index', async () => {
    await start({ 'tutorial.html': '<h1>only</h1>' });

    expect(await (await get('/')).text()).toBe('<h1>only</h1>');
  });

  it('answers files in folders, a folder with its index, and a missing file with 404', async () => {
    await start({ 'index.html': 'x', 'css/site.css': 'body{}', 'about/index.html': 'about' });

    expect((await get('/css/site.css')).headers.get('content-type')).toContain('text/css');
    expect(await (await get('/about/')).text()).toBe('about');
    expect((await get('/nope.html')).status).toBe(404);
  });

  it('serves only the folder it was given', async () => {
    await start({ 'index.html': 'x', 'src/index.html': 'in', 'secret.txt': 'out' }, 'src');

    expect(await (await get('/')).text()).toBe('in');
    expect((await get('/secret.txt')).status).toBe(404);
  });

  it('does not hand out a file that sits above the folder', async () => {
    await start({ 'src/index.html': 'in', 'secret.txt': 'out' }, 'src');

    expect(await (await get('/..%2fsecret.txt')).text()).not.toBe('out');
  });

  it('refuses to climb out of the folder, and never serves node_modules or dotfiles', async () => {
    await start({ 'index.html': 'x', '.env': 'KEY=1', 'node_modules/p/index.js': 'x' });

    expect((await get('/..%2f..%2fetc%2fpasswd')).status).not.toBe(200);
    expect((await get('/.env')).status).toBe(403);
    expect((await get('/node_modules/p/index.js')).status).toBe(403);
  });
});
