import { describe, expect, it } from 'vitest';
import { HostPolicy } from './live-page';
import { SiteState, checkSite } from './site-status';

const FEEGA = 'https://oh.feega.app';
const SCRIPT = `<html><body><script src="${FEEGA}/feega-site.js" defer></script></body></html>`;

const serve = (html: string, headers: Record<string, string> = {}, status = 200) => async () => new Response(html, { status, headers: { 'content-type': 'text/html', ...headers } });

const check = (send: Parameters<typeof checkSite>[3]) => checkSite('https://client.com', FEEGA, HostPolicy.AnyHost, send);

describe('checkSite', () => {
  it('is ready when the snippet is there and nothing blocks framing', async () => {
    expect(await check(serve(SCRIPT))).toEqual({ state: SiteState.Ready, snippet: true, framing: true });
  });

  it('is ready when frame-ancestors lists Feega', async () => {
    const state = await check(serve(SCRIPT, { 'content-security-policy': `default-src 'self'; frame-ancestors ${FEEGA}` }));

    expect(state.state).toBe(SiteState.Ready);
  });

  it('waits for the snippet', async () => {
    const state = await check(serve('<html><body>hi</body></html>'));

    expect(state).toMatchObject({ state: SiteState.Waiting, snippet: false, framing: true });
  });

  it('waits for the header when X-Frame-Options denies', async () => {
    const state = await check(serve(SCRIPT, { 'x-frame-options': 'DENY' }));

    expect(state).toMatchObject({ state: SiteState.Waiting, snippet: true, framing: false });
  });

  it('waits when frame-ancestors excludes Feega', async () => {
    const state = await check(serve(SCRIPT, { 'content-security-policy': "frame-ancestors 'self'" }));

    expect(state).toMatchObject({ state: SiteState.Waiting, framing: false });
  });

  it('is ready when frame-ancestors is a wildcard', async () => {
    expect((await check(serve(SCRIPT, { 'content-security-policy': 'frame-ancestors *' }))).state).toBe(SiteState.Ready);
  });

  it('is unreachable when the site cannot be fetched', async () => {
    const state = await check(async () => {
      throw new Error('down');
    });

    expect(state.state).toBe(SiteState.Unreachable);
  });

  it('refuses a private address under the public-only policy without fetching', async () => {
    let fetched = false;
    const state = await checkSite('http://127.0.0.1:8080', FEEGA, HostPolicy.PublicOnly, async () => ((fetched = true), new Response('')));

    expect(state.state).toBe(SiteState.Unreachable);
    expect(fetched).toBe(false);
  });

  it('reads the headers of the page after a redirect, not the redirect', async () => {
    let calls = 0;
    const state = await check(async () => (++calls === 1 ? new Response(null, { status: 302, headers: { location: '/home', 'x-frame-options': 'DENY' } }) : new Response(SCRIPT, { headers: { 'content-type': 'text/html' } })));

    expect(state.state).toBe(SiteState.Ready);
  });
});
