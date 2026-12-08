import { mkdtempSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BRIDGE_PATH, devProxy, withBridge } from './dev-proxy';

const SCRIPT = `${BRIDGE_PATH}bridge.js`;
const closers: (() => void)[] = [];

afterEach(() => closers.splice(0).forEach((close) => close()));

async function pageThrough(body: string, headers: Record<string, string> = { 'content-type': 'text/html; charset=utf-8' }, map?: (html: string) => Promise<string>) {
  const app: Server = createServer((_req, res) => res.writeHead(200, headers).end(body));
  await new Promise<void>((r) => app.listen(0, '127.0.0.1', r));
  const dir = mkdtempSync(join(tmpdir(), 'bridge-'));
  writeFileSync(join(dir, 'bridge.js'), 'export {};');
  const proxy = await devProxy(`http://127.0.0.1:${(app.address() as { port: number }).port}`, dir, map);
  closers.push(() => (proxy.close(), app.close()));
  const reply = await fetch(proxy.url);

  return { html: await reply.text(), headers: reply.headers };
}

describe('a page the preview must always be able to reach', () => {
  it('gets the bridge when the tags are written in capitals', () => {
    expect(withBridge('<HTML><HEAD></HEAD><BODY></BODY></HTML>')).toContain(`${SCRIPT}"></script></HEAD>`);
  });

  it('gets the bridge on a fragment with no head and no body', () => {
    expect(withBridge('<h1>Node</h1>')).toBe(`<script type="module" src="${SCRIPT}"></script><h1>Node</h1>`);
  });

  it('gets the bridge after the doctype when there is only an html tag', () => {
    expect(withBridge('<!doctype html><html lang="en"><h1>x</h1></html>')).toContain(`<html lang="en"><script type="module" src="${SCRIPT}"></script><h1>`);
  });

  it('gets the bridge when the server answers application/xhtml+xml', async () => {
    const { html } = await pageThrough('<html><head></head><body/></html>', { 'content-type': 'application/xhtml+xml' });

    expect(html).toContain(SCRIPT);
  });

  it('is not blocked by a content security policy header', async () => {
    const { html, headers } = await pageThrough('<html><head></head><body></body></html>', { 'content-type': 'text/html', 'content-security-policy': "script-src 'nonce-abc'", 'content-security-policy-report-only': "default-src 'none'" });

    expect(html).toContain(SCRIPT);
    expect(headers.get('content-security-policy')).toBeNull();
    expect(headers.get('content-security-policy-report-only')).toBeNull();
  });

  it('is not blocked by a content security policy meta tag', () => {
    expect(withBridge(`<head><meta http-equiv="Content-Security-Policy" content="script-src 'self' 'nonce-1'"><title>x</title></head>`)).not.toMatch(/content-security-policy/i);
  });

  it('is handed to the mapper that stamps sources before the bridge goes in', async () => {
    const { html } = await pageThrough('<html><head></head><body><h1>Hi</h1></body></html>', undefined, async (page) => page.replace('<h1>', '<h1 data-feega-src="a:1:1">'));

    expect(html).toContain('<h1 data-feega-src="a:1:1">');
    expect(html).toContain(SCRIPT);
  });
});
