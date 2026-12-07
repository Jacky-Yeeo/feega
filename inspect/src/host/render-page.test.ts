import { describe, expect, it, vi } from 'vitest';
import { Viewport } from '../../../packages/share-protocol/src/ask';
import { browserIn, pageRenderer, type RenderDeps } from './render-page';

const APP = 'http://127.0.0.1:5173';
const BROWSER = '/vercel/browsers/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell';

const deps = (over: Partial<RenderDeps> = {}): RenderDeps => ({
  appUrl: () => APP,
  browser: async () => BROWSER,
  run: vi.fn(async () => ({ code: 0, err: '' })),
  read: vi.fn(async () => Buffer.from('png-bytes')),
  scratch: () => '/tmp/feega-shot.png',
  ...over
});

const argsOf = (run: RenderDeps['run']) => (run as ReturnType<typeof vi.fn>).mock.calls[0][1] as string[];

describe('pageRenderer', () => {
  it('shoots the route of the running app and answers the png as base64', async () => {
    const own = deps();

    const out = await pageRenderer(own)('/wiki/en/a/b', Viewport.Desktop);

    expect(out).toEqual({ png: Buffer.from('png-bytes').toString('base64') });
    expect(argsOf(own.run)).toContain(`${APP}/wiki/en/a/b`);
    expect(argsOf(own.run)).toContain('--screenshot=/tmp/feega-shot.png');
    expect(argsOf(own.run)).toContain('--window-size=1280,800');
  });

  it('shoots a phone width for mobile', async () => {
    const own = deps();

    await pageRenderer(own)('/', Viewport.Mobile);

    expect(argsOf(own.run)).toContain('--window-size=390,844');
    expect(argsOf(own.run).some((arg) => arg.startsWith('--user-agent='))).toBe(true);
  });

  it('says so when the dev server is not running', async () => {
    const out = await pageRenderer(deps({ appUrl: () => null }))('/', Viewport.Desktop);

    expect(out).toEqual({ error: expect.stringMatching(/dev server is not running/i) });
  });

  it('says so when this machine has no headless browser', async () => {
    const own = deps({ browser: async () => null });

    expect(await pageRenderer(own)('/', Viewport.Desktop)).toEqual({ error: expect.stringMatching(/no headless browser/i) });
    expect(own.run).not.toHaveBeenCalled();
  });

  it('carries the last line the browser printed when it fails', async () => {
    const out = await pageRenderer(deps({ run: async () => ({ code: 1, err: 'noise\nFailed to launch: missing libnss3\n' }) }))('/', Viewport.Desktop);

    expect(out).toEqual({ error: expect.stringContaining('missing libnss3') });
  });

  it('says so when the browser wrote no picture', async () => {
    const out = await pageRenderer(deps({ read: async () => Promise.reject(new Error('ENOENT')) }))('/x', Viewport.Desktop);

    expect(out).toEqual({ error: expect.stringContaining('/x') });
  });

  it('never leaves the origin of the app', async () => {
    const out = await pageRenderer(deps())('//evil.com/x', Viewport.Desktop);

    expect(out).toEqual({ error: expect.stringMatching(/route/i) });
  });
});

describe('browserIn', () => {
  it('finds the headless shell a Playwright install left in a cache folder', async () => {
    const files = new Map([['/cache', ['chromium_headless_shell-1200']], ['/cache/chromium_headless_shell-1200', ['chrome-headless-shell-linux64']], ['/cache/chromium_headless_shell-1200/chrome-headless-shell-linux64', ['chrome-headless-shell']]]);

    const found = await browserIn('/cache', async (dir) => files.get(dir) ?? []);

    expect(found).toBe('/cache/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell');
  });

  it('finds nothing in an empty cache', async () => {
    expect(await browserIn('/cache', async () => [])).toBeNull();
  });
});
