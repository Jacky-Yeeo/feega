import { runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { exports } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { CloseCode } from '../../packages/share-protocol/src/close';
import { FrameType, bytesFrame, emptyFrame, jsonFrame, jsonOf, textFrame, textOf } from '../../packages/share-protocol/src/frame';
import { decodeVisitor, GUEST_PREFIX, VISITOR_HEADER } from '../../packages/share-protocol/src/visitor';
import { GUEST_ADMITS_PER_MINUTE, IDLE_MS, MAX_BODY_BYTES, MAX_GUESTS, MAX_MESSAGE_BYTES, MAX_OPEN_REQUESTS, MAX_VISITORS } from '../src/limits';
import { Audience, signToken } from '../../packages/share-protocol/src/token';
import { HOST_VISIT_COOKIE } from '../../packages/share-protocol/src/visitor';
import { legacyAccepted } from '../../packages/share-protocol/src/transition';
import { HOUR_S, ORIGIN, PREVIOUS_SECRET, SECRET, Via, claimsFor, connectHost, connectVisitor, cookieFor, freshSid, headOf, nowS, sessionStub, ticketFor, tokenFor, visit, visitorUrl, type Peer } from './harness';

const CLOSE_NORMAL = 1000;
const TEST_MESSAGE_BURST = 20;
const encode = (text: string) => new TextEncoder().encode(text);

async function answer(host: Peer, body: string, status = 200) {
  const head = await host.next((f) => f.type === FrameType.ReqHead);
  host.sendJson(head.streamId, FrameType.ResHead, { status, headers: { 'content-type': 'text/plain' } });
  host.send(bytesFrame(head.streamId, FrameType.ResBody, encode(body)));
  host.send(emptyFrame(head.streamId, FrameType.ResEnd));
  return head;
}

describe('host endpoint', () => {
  it('refuses a missing, bad or non-host token', async () => {
    const sid = freshSid();
    const get = (query: string) => exports.default.fetch(`http://127.0.0.1:8787/host${query}`, { headers: { Upgrade: 'websocket' } });

    expect((await get('')).status).toBe(401);
    expect((await get('?token=garbage')).status).toBe(401);
    expect((await get(`?token=${await tokenFor(sid, { role: 'viewer' })}`)).status).toBe(403);
    expect((await get(`?token=${await tokenFor(sid, { role: 'host', exp: nowS() - 5 })}`)).status).toBe(401);
  });

  it('requires a websocket upgrade', async () => {
    const response = await exports.default.fetch(`http://127.0.0.1:8787/host?token=${await tokenFor(freshSid(), { role: 'host' })}`);

    expect(response.status).toBe(426);
  });

  it('takes the sid from the token and replaces an earlier host socket', async () => {
    const sid = freshSid();
    const first = await connectHost(sid);
    await connectHost(sid);

    await expect.poll(() => first.closes.length).toBe(1);
    expect(first.closes[0].code).toBe(4001);
  });
});

describe('visitor auth', () => {
  it('redirects a visitor without a valid cookie to the web login', async () => {
    const sid = freshSid();
    const bare = await exports.default.fetch(visitorUrl(sid, '/a?b=1'), { redirect: 'manual' });
    const other = await exports.default.fetch(visitorUrl(sid, '/a?b=1'), { redirect: 'manual', headers: { cookie: await cookieFor(freshSid()) } });
    const garbage = await exports.default.fetch(visitorUrl(sid, '/'), { redirect: 'manual', headers: { cookie: 'feega_visit=nope' } });

    expect(bare.status).toBe(302);
    expect(bare.headers.get('location')).toBe(`http://web.test/s/${sid}?next=%2Fa%3Fb%3D1`);
    expect(other.status).toBe(302);
    expect(garbage.status).toBe(302);
  });

  it('refuses a websocket upgrade without a cookie', async () => {
    const response = await exports.default.fetch(visitorUrl(freshSid(), '/feega-host'), { headers: { Upgrade: 'websocket' } });

    expect(response.status).toBe(401);
  });

  it('refuses a websocket upgrade from a page that is not the session own origin', async () => {
    const sid = freshSid();
    const upgrade = async (origin?: string) => (await visit(sid, '/feega-host', {}, { headers: { Upgrade: 'websocket', ...(origin && { Origin: origin }) } })).status;

    expect(await upgrade('https://evil.example')).toBe(403);
    expect(await upgrade(`http://${freshSid()}.${ORIGIN}`)).toBe(403);
    expect(await upgrade(`http://${sid}.${ORIGIN}`)).not.toBe(403);
    expect(await upgrade()).not.toBe(403);
  });

  it('sets the cookie and redirects to next', async () => {
    const sid = freshSid();
    const token = await ticketFor(sid, { role: 'editor' });

    const response = await exports.default.fetch(visitorUrl(sid, `/__feega/auth?token=${token}&next=%2Fdocs%3Fx%3D1`), { redirect: 'manual' });

    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe('/docs?x=1');
    const cookie = response.headers.get('set-cookie')!;
    expect(cookie).toContain('feega_visit=');
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
    expect(cookie).not.toMatch(/Domain/i);
    expect(Number(cookie.match(/Max-Age=(\d+)/)![1])).toBeLessThanOrEqual(HOUR_S);
  });

  it('does not redirect to another origin', async () => {
    const sid = freshSid();
    const response = await exports.default.fetch(visitorUrl(sid, `/__feega/auth?token=${await ticketFor(sid)}&next=https%3A%2F%2Fevil.com`), { redirect: 'manual' });

    expect(response.headers.get('location')).toBe('/');
  });

  it('refuses a token for another session, an expired one, or a host token', async () => {
    const sid = freshSid();
    const auth = async (token: string) => (await exports.default.fetch(visitorUrl(sid, `/__feega/auth?token=${token}`), { redirect: 'manual' })).status;

    expect(await auth(await tokenFor(freshSid()))).toBe(403);
    expect(await auth(await tokenFor(sid, { exp: nowS() - 1 }))).toBe(401);
    expect(await auth(await tokenFor(sid, { role: 'host' }))).toBe(403);
    expect(await auth('garbage')).toBe(401);
  });
});

describe('http through the tunnel', () => {
  it('says the host is offline when nobody is connected', async () => {
    const response = await visit(freshSid(), '/');

    expect(response.status).toBe(503);
  });

  it('sends a browser page visit to the offline page of the web app', async () => {
    const sid = freshSid();

    const response = await visit(sid, '/deep?x=1', {}, { headers: { accept: 'text/html,application/xhtml+xml' } });

    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe(`http://web.test/s/${sid}?offline=1`);
  });

  it('streams a request to the host and the answer back', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);

    const pending = visit(sid, '/hello?x=1', { role: 'editor', sub: 'u-9', name: 'Zoë' }, { headers: { accept: 'text/html' } });
    const head = await answer(host, 'hi there');
    const response = await pending;

    const request = headOf(head);
    expect(request.method).toBe('GET');
    expect(request.path).toBe('/hello?x=1');
    expect(request.headers.accept).toBe('text/html');
    expect(decodeVisitor(request.headers[VISITOR_HEADER])).toEqual({ userId: 'u-9', name: 'Zoë', role: 'editor' });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/plain');
    expect(await response.text()).toBe('hi there');
  });

  it('never lets a visitor choose the visitor header or leak the visit cookie', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);

    const cookie = `app=1; ${await cookieFor(sid, { role: 'viewer', sub: 'real' })}`;
    const pending = exports.default.fetch(visitorUrl(sid, '/'), { headers: { cookie, [VISITOR_HEADER]: JSON.stringify({ userId: 'x', name: 'Mallory', role: 'editor' }), 'x-feega-intent': 'host' } });
    const head = await answer(host, 'ok');
    await pending;

    const { headers } = headOf(head);
    expect(decodeVisitor(headers[VISITOR_HEADER])?.userId).toBe('real');
    expect(decodeVisitor(headers[VISITOR_HEADER])?.role).toBe('viewer');
    expect(headers.cookie).toBe('app=1');
  });

  it('forwards a request body in order and ends the stream', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);

    const pending = visit(sid, '/save', { role: 'editor' }, { method: 'POST', body: 'payload-123' });
    const head = await host.next((f) => f.type === FrameType.ReqHead);
    const body = await host.next((f) => f.type === FrameType.ReqBody);
    await host.next((f) => f.type === FrameType.ReqEnd);
    host.sendJson(head.streamId, FrameType.ResHead, { status: 201, headers: {} });
    host.send(emptyFrame(head.streamId, FrameType.ResEnd));
    const response = await pending;

    expect(headOf(head).method).toBe('POST');
    expect(textOf(body.payload)).toBe('payload-123');
    expect(response.status).toBe(201);
  });

  it('serves bodyless statuses without a body', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);

    const pending = visit(sid, '/cached');
    const head = await host.next((f) => f.type === FrameType.ReqHead);
    host.sendJson(head.streamId, FrameType.ResHead, { status: 304, headers: {} });
    host.send(emptyFrame(head.streamId, FrameType.ResEnd));

    expect((await pending).status).toBe(304);
  });

  it('answers 502 when the host reports an error on the stream', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);

    const pending = visit(sid, '/boom');
    const head = await host.next((f) => f.type === FrameType.ReqHead);
    host.sendJson(head.streamId, FrameType.Error, { message: 'local server down' });

    expect((await pending).status).toBe(502);
  });

  it('answers 502 to requests in flight when the host drops', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);

    const pending = visit(sid, '/slow');
    await host.next((f) => f.type === FrameType.ReqHead);
    host.socket.close(CLOSE_NORMAL, 'bye');

    expect((await pending).status).toBe(502);
  });

  it('keeps two concurrent requests apart', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);

    const first = visit(sid, '/one');
    const second = visit(sid, '/two');
    const heads = [await host.next((f) => f.type === FrameType.ReqHead), await host.next((f) => f.type === FrameType.ReqHead)];
    for (const head of heads.reverse()) {
      const path = headOf(head).path;
      host.sendJson(head.streamId, FrameType.ResHead, { status: 200, headers: {} });
      host.send(bytesFrame(head.streamId, FrameType.ResBody, encode(`for ${path}`)));
      host.send(emptyFrame(head.streamId, FrameType.ResEnd));
    }

    expect(await (await first).text()).toBe('for /one');
    expect(await (await second).text()).toBe('for /two');
  });
});

describe('websockets through the tunnel', () => {
  it('opens a stream on the host with the path, protocols and visitor, then relays text both ways', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);

    const visitor = await connectVisitor(sid, '/?token=abc', { role: 'editor', sub: 'u-3' }, { 'Sec-WebSocket-Protocol': 'vite-hmr' });
    const open = await host.next((f) => f.type === FrameType.WsOpen);
    const info = jsonOf<{ path: string; headers: Record<string, string>; protocols: string[] }>(open)!;

    expect(info.path).toBe('/?token=abc');
    expect(info.protocols).toEqual(['vite-hmr']);
    expect(decodeVisitor(info.headers[VISITOR_HEADER])?.userId).toBe('u-3');

    visitor.socket.send('from visitor');
    const up = await host.next((f) => f.type === FrameType.WsText);
    expect(up.streamId).toBe(open.streamId);
    expect(textOf(up.payload)).toBe('from visitor');

    host.send(textFrame(open.streamId, 'from host'));
    await expect.poll(() => visitor.texts).toEqual(['from host']);
  });

  it('drops binary messages a visitor sends on the editor channel', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);
    const visitor = await connectVisitor(sid, '/feega-host?x=1');
    await host.next((f) => f.type === FrameType.WsOpen);

    visitor.socket.send(new Uint8Array([1, 2, 3]));
    visitor.socket.send('after');
    const up = await host.next((f) => f.type === FrameType.WsText || f.type === FrameType.WsBinary);

    expect(up.type).toBe(FrameType.WsText);
    expect(textOf(up.payload)).toBe('after');
  });

  it('relays binary messages on a tunneled app websocket', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);
    const visitor = await connectVisitor(sid, '/_hmr');
    const open = await host.next((f) => f.type === FrameType.WsOpen);

    visitor.socket.send(new Uint8Array([1, 2, 3]));
    const up = await host.next((f) => f.type === FrameType.WsBinary);

    expect([...up.payload]).toEqual([1, 2, 3]);
    expect(up.streamId).toBe(open.streamId);
  });

  it('tells the host when a visitor closes and closes the visitor when the host does', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);
    const gone = await connectVisitor(sid);
    const kept = await connectVisitor(sid, '/feega-host', { sub: 'user-2' });
    const goneOpen = await host.next((f) => f.type === FrameType.WsOpen);
    const keptOpen = await host.next((f) => f.type === FrameType.WsOpen);

    gone.socket.close(CLOSE_NORMAL, 'tab closed');
    const closed = await host.next((f) => f.type === FrameType.WsClose);
    expect(closed.streamId).toBe(goneOpen.streamId);

    host.sendJson(keptOpen.streamId, FrameType.WsClose, { code: CLOSE_NORMAL, reason: 'server closed' });
    await expect.poll(() => kept.closes.length).toBe(1);
  });

  it('closes every visitor when the host leaves', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);
    const visitor = await connectVisitor(sid);
    await host.next((f) => f.type === FrameType.WsOpen);

    host.socket.close(CLOSE_NORMAL, 'stopped');

    await expect.poll(() => visitor.closes.length).toBe(1);
  });

  it('refuses a websocket when the host is offline', async () => {
    const sid = freshSid();

    await expect(connectVisitor(sid)).rejects.toThrow(/503/);
  });
});

describe('presence and kick', () => {
  const presence = async (host: Peer) => jsonOf<{ visitors: { userId: string; name: string; role: string }[] }>(await host.next((f) => f.type === FrameType.Presence))!.visitors;
  const latest = async (host: Peer, size: number) => {
    let visitors = await presence(host);
    while (visitors.length !== size) {
      visitors = await presence(host);
    }
    return visitors;
  };

  it('tells the host the picture and guest marker the visitor signed in with', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);
    await presence(host);

    await connectVisitor(sid, '/feega-host', { sub: 'ada', name: 'Ada', role: 'editor', avatar: 'https://s.co/a.webp', guest: true });

    expect(await latest(host, 1)).toEqual([{ userId: 'ada', name: 'Ada', role: 'editor', avatar: 'https://s.co/a.webp', guest: true }]);
  });

  it('tells the host who is here, once per person, on join and leave', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);
    expect(await presence(host)).toEqual([]);

    const ada = await connectVisitor(sid, '/feega-host', { sub: 'ada', name: 'Ada', role: 'editor' });
    await connectVisitor(sid, '/hmr', { sub: 'ada', name: 'Ada', role: 'editor' });
    const bo = await connectVisitor(sid, '/feega-host', { sub: 'bo', name: 'Bo', role: 'viewer' });

    expect(await latest(host, 2)).toEqual([
      { userId: 'ada', name: 'Ada', role: 'editor' },
      { userId: 'bo', name: 'Bo', role: 'viewer' }
    ]);

    bo.socket.close(CLOSE_NORMAL, 'bye');
    expect(await latest(host, 1)).toEqual([{ userId: 'ada', name: 'Ada', role: 'editor' }]);
    ada.socket.close(CLOSE_NORMAL, 'bye');
  });

  it('kicks a user off: their sockets close and they cannot come back', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);
    const mallory = await connectVisitor(sid, '/feega-host', { sub: 'mallory', name: 'M' });
    const ada = await connectVisitor(sid, '/feega-host', { sub: 'ada', name: 'Ada' });

    host.sendJson(0, FrameType.Kick, { userId: 'mallory' });

    await expect.poll(() => mallory.closes.map((c) => c.code)).toEqual([4003]);
    expect(ada.closes).toEqual([]);
    expect((await visit(sid, '/', { sub: 'mallory' })).status).toBe(403);
    await expect(connectVisitor(sid, '/feega-host', { sub: 'mallory' })).rejects.toThrow(/403/);
  });
});

describe('role changes from the host', () => {
  const lastPresence = async (host: Peer) => jsonOf<{ visitors: { userId: string; role: string }[] }>(await host.next((f) => f.type === FrameType.Presence))!.visitors;

  it('forces a guest to viewer even when the token says editor', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);

    const pending = visit(sid, '/', { sub: `${GUEST_PREFIX}abc`, name: 'Guest', role: 'editor' });
    const head = await host.next((f) => f.type === FrameType.ReqHead);
    host.sendJson(head.streamId, FrameType.ResHead, { status: 200, headers: {} });
    host.send(emptyFrame(head.streamId, FrameType.ResEnd));
    await pending;

    expect(decodeVisitor(headOf(head).headers[VISITOR_HEADER])).toEqual({ userId: `${GUEST_PREFIX}abc`, name: 'Guest', role: 'viewer' });
  });

  it('refuses to promote a guest', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);
    const guest = { sub: `${GUEST_PREFIX}abc`, name: 'Guest', role: 'viewer' as const };

    host.sendJson(0, FrameType.Role, { userId: guest.sub, role: 'editor' });
    const response = visit(sid, '/a', guest);
    const head = await host.next((f) => f.type === FrameType.ReqHead);
    host.sendJson(head.streamId, FrameType.ResHead, { status: 200, headers: {} });
    host.send(emptyFrame(head.streamId, FrameType.ResEnd));
    await response;

    expect(decodeVisitor(headOf(head).headers[VISITOR_HEADER])?.role).toBe('viewer');
  });

  it('promotes a visitor over the role in the cookie and announces it', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);
    await connectVisitor(sid, '/feega-host', { sub: 'ada', name: 'Ada', role: 'viewer' });
    await host.next((f) => f.type === FrameType.WsOpen);

    host.sendJson(0, FrameType.Role, { userId: 'ada', role: 'editor' });

    let visitors = await lastPresence(host);
    while (visitors.find((v) => v.userId === 'ada')?.role !== 'editor') {
      visitors = await lastPresence(host);
    }
    const again = await connectVisitor(sid, '/hmr', { sub: 'ada', name: 'Ada', role: 'viewer' });
    const open = await host.next((f) => f.type === FrameType.WsOpen);
    expect(decodeVisitor(jsonOf<{ headers: Record<string, string> }>(open)!.headers[VISITOR_HEADER])?.role).toBe('editor');
    again.socket.close(CLOSE_NORMAL, 'bye');
  });

  const roleOnRequest = async (host: Peer, sid: string, cookieRole: 'viewer' | 'editor') => {
    const response = visit(sid, '/a', { sub: 'ada', role: cookieRole });
    const head = await host.next((f) => f.type === FrameType.ReqHead);
    host.sendJson(head.streamId, FrameType.ResHead, { status: 200, headers: {} });
    host.send(emptyFrame(head.streamId, FrameType.ResEnd));
    await response;
    return decodeVisitor(headOf(head).headers[VISITOR_HEADER])?.role;
  };

  it('applies the new role to plain requests too, and demotes', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);

    host.sendJson(0, FrameType.Role, { userId: 'ada', role: 'editor' });
    expect(await roleOnRequest(host, sid, 'viewer')).toBe('editor');

    host.sendJson(0, FrameType.Role, { userId: 'ada', role: 'viewer' });
    expect(await roleOnRequest(host, sid, 'editor')).toBe('viewer');
  });

  it('ignores a role frame with a bad role', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);

    host.sendJson(0, FrameType.Role, { userId: 'ada', role: 'host' });

    expect(await roleOnRequest(host, sid, 'viewer')).toBe('viewer');
  });
});

describe('a closed session', () => {
  const snapshotPage = (sid: string) => `http://web.test/s/${sid}`;

  it('redirects every visitor request to the snapshot page once the host closed it', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);
    const visitor = await connectVisitor(sid);

    host.send(emptyFrame(0, FrameType.Close));
    host.socket.close(CLOSE_NORMAL, 'stopped');

    await expect.poll(() => visitor.closes.length).toBe(1);
    expect(visitor.closes[0].code).toBe(CloseCode.Closed);
    await expect.poll(async () => (await visit(sid, '/deep?x=1')).headers.get('location')).toBe(snapshotPage(sid));
    expect((await visit(sid, '/deep?x=1')).status).toBe(302);
    await expect(connectVisitor(sid)).rejects.toThrow(/410/);
  });

  it('stays closed when the host connects again', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);
    host.send(emptyFrame(0, FrameType.Close));
    await expect.poll(async () => (await visit(sid, '/')).status).toBe(302);

    await expect(connectHost(sid)).rejects.toThrow(/410/);
    expect((await visit(sid, '/')).headers.get('location')).toBe(snapshotPage(sid));
  });

  it('keeps saying the host is offline when the host merely dropped', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);

    host.socket.close(CLOSE_NORMAL, 'dropped');

    await expect.poll(async () => (await visit(sid, '/')).status).toBe(503);
    const back = await connectHost(sid);
    const pending = visit(sid, '/again');
    await answer(back, 'welcome back');
    expect(await (await pending).text()).toBe('welcome back');
  });
});

describe('limits', () => {
  it('admits ten people and refuses the eleventh, but lets a present one open more sockets', async () => {
    const sid = freshSid();
    await connectHost(sid);
    for (let i = 0; i < MAX_VISITORS; i++) {
      await connectVisitor(sid, '/feega-host', { sub: `user-${i}` });
    }

    await expect(connectVisitor(sid, '/feega-host', { sub: 'user-extra' })).rejects.toThrow(/503/);
    expect((await visit(sid, '/', { sub: 'user-extra' })).status).toBe(503);
    await expect(connectVisitor(sid, '/hmr', { sub: 'user-0' })).resolves.toBeDefined();
  });

  it('closes the session after 30 minutes with no visitor', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);
    await runInDurableObject(sessionStub(sid), async (_instance, state) => state.storage.put('emptySince', Date.now() - IDLE_MS - 1000));

    expect(await runDurableObjectAlarm(sessionStub(sid))).toBe(true);

    await expect.poll(() => host.closes.map((c) => c.code)).toEqual([4000]);
    expect((await visit(sid, '/')).status).toBe(503);
  });

  it('keeps the session while a visitor is here, however long the host has been alone before', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);
    await runInDurableObject(sessionStub(sid), async (_instance, state) => state.storage.put('emptySince', Date.now() - IDLE_MS - 1000));
    await connectVisitor(sid);

    await runDurableObjectAlarm(sessionStub(sid));

    expect(host.closes).toEqual([]);
  });

  it('closes everything at the session expiry', async () => {
    const sid = freshSid();
    const host = await connectHost(sid, { exp: nowS() + HOUR_S });
    const visitor = await connectVisitor(sid);
    await runInDurableObject(sessionStub(sid), async (_instance, state) => state.storage.put('expMs', Date.now() - 1));

    await runDurableObjectAlarm(sessionStub(sid));

    await expect.poll(() => host.closes.map((c) => c.code)).toEqual([4002]);
    await expect.poll(() => visitor.closes.length).toBe(1);
  });
});

describe('asking the host', () => {
  const ASK_URL = (kind: string) => `http://127.0.0.1:8787/ask?kind=${kind}`;
  const asking = async (sid: string, kind: string, over: Record<string, unknown> = {}, body?: unknown) => {
    const token = await tokenFor(sid, { role: 'agent', ask: kind as never, exp: nowS() + 60, ...over });
    return exports.default.fetch(ASK_URL(kind), { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: body === undefined ? undefined : JSON.stringify(body) });
  };

  it('hands the host the path and content of a file question', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);

    const pending = asking(sid, 'write_file', {}, { path: './src//a.ts', content: 'x' });
    const ask = await host.next((f) => f.type === FrameType.Ask);
    expect(jsonOf(ask)).toEqual({ kind: 'write_file', args: { path: 'src/a.ts', content: 'x' } });
    host.sendJson(ask.streamId, FrameType.Answer, { text: 'written', png: null });

    expect(await (await pending).json()).toEqual({ text: 'written', png: null });
  });

  it('hands the host the text of a message from the agent, and the step to undo', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);

    const say = asking(sid, 'say', { lvl: 'write' }, { text: 'Shortening the headline', say: 'note' });
    const said = await host.next((f) => f.type === FrameType.Ask);
    expect(jsonOf(said)).toEqual({ kind: 'say', args: { path: '', text: 'Shortening the headline', say: 'note' } });
    host.sendJson(said.streamId, FrameType.Answer, { text: 'shown', png: null });
    await say;

    const undo = asking(sid, 'undo', { lvl: 'write' }, { id: 4 });
    const undone = await host.next((f) => f.type === FrameType.Ask && jsonOf(f).kind === 'undo');
    expect(jsonOf(undone)).toEqual({ kind: 'undo', args: { path: '', id: 4 } });
    host.sendJson(undone.streamId, FrameType.Answer, { text: 'undone', png: null });
    await undo;
  });

  it('lets a token that only reads search and list, and refuses it a message or an undo', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);

    expect((await asking(sid, 'say', { lvl: 'read' }, { text: 'hi', say: 'note' })).status).toBe(403);
    expect((await asking(sid, 'undo', { lvl: 'read' }, { id: 1 })).status).toBe(403);

    const search = asking(sid, 'search_files', { lvl: 'read' }, { query: 'hero' });
    const asked = await host.next((f) => f.type === FrameType.Ask);
    expect(jsonOf(asked)).toEqual({ kind: 'search_files', args: { path: '', query: 'hero' } });
    host.sendJson(asked.streamId, FrameType.Answer, { text: 'No matches.', png: null });
    expect((await search).status).toBe(200);
  });

  it('carries the refusal of a host back to the agent', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);

    const pending = asking(sid, 'read_file', {}, { path: 'src/a.ts' });
    const ask = await host.next((f) => f.type === FrameType.Ask);
    host.sendJson(ask.streamId, FrameType.Answer, { text: null, png: null, error: 'no such file' });

    expect(await (await pending).json()).toEqual({ text: null, png: null, error: 'no such file' });
  });

  it('rejects a file question whose path leaves the project, without waking the host', async () => {
    const sid = freshSid();
    await connectHost(sid);

    expect((await asking(sid, 'read_file', {}, { path: '../etc/passwd' })).status).toBe(400);
    expect((await asking(sid, 'write_file', {}, { path: '.env', content: 'x' })).status).toBe(400);
    expect((await asking(sid, 'read_file')).status).toBe(400);
  });

  it('puts the question to the host and returns its answer', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);

    const pending = asking(sid, 'selection');
    const ask = await host.next((f) => f.type === FrameType.Ask);
    expect(jsonOf(ask)).toEqual({ kind: 'selection' });
    host.sendJson(ask.streamId, FrameType.Answer, { text: 'src/App.svelte:4:2', png: null });
    const response = await pending;

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ text: 'src/App.svelte:4:2', png: null });
  });

  it('refuses a request without a server signed agent token for that question', async () => {
    const sid = freshSid();
    await connectHost(sid);
    const post = (token: string | null, kind = 'selection') => exports.default.fetch(ASK_URL(kind), { method: 'POST', headers: token ? { authorization: `Bearer ${token}` } : {} });

    expect((await post(null)).status).toBe(401);
    expect((await post('garbage')).status).toBe(401);
    expect((await post(await tokenFor(sid, { role: 'viewer', ask: 'selection' }))).status).toBe(403);
    expect((await post(await tokenFor(sid, { role: 'agent', ask: 'changes' }))).status).toBe(403);
    expect((await post(await tokenFor(sid, { role: 'agent' }))).status).toBe(403);
    expect((await post(await tokenFor(sid, { role: 'agent', ask: 'selection', exp: nowS() - 1 }))).status).toBe(401);
    expect((await exports.default.fetch(ASK_URL('selection'), { method: 'GET' })).status).toBe(405);
  });

  it('refuses a token granted a lower level than the question needs', async () => {
    const sid = freshSid();
    await connectHost(sid);

    expect((await asking(sid, 'write_file', { lvl: 'read' }, { path: 'a.ts', content: 'x' })).status).toBe(403);
    expect((await asking(sid, 'read_file', { lvl: 'bogus' }, { path: 'a.ts' })).status).toBe(401);
  });

  it('lets a token granted the level of the question through', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);

    const pending = asking(sid, 'write_file', { lvl: 'write' }, { path: 'a.ts', content: 'x' });
    const ask = await host.next((f) => f.type === FrameType.Ask);
    host.sendJson(ask.streamId, FrameType.Answer, { text: 'written', png: null });

    expect((await pending).status).toBe(200);
  });

  it('gives each question the time its rule allows', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);

    const screenshot = asking(sid, 'screenshot');
    const ask = await host.next((f) => f.type === FrameType.Ask);
    await new Promise((resolve) => setTimeout(resolve, 150));
    host.sendJson(ask.streamId, FrameType.Answer, { text: null, png: 'iVBOR' });

    expect((await screenshot).status).toBe(200);
    expect((await asking(sid, 'selection')).status).toBe(504);
  });

  it('tells the host an agent is connected while it keeps asking, then that it left', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);
    const agents = async () => jsonOf<{ agents?: { userId: string; name: string }[] }>(await host.next((f) => f.type === FrameType.Presence))!.agents ?? [];

    const pending = asking(sid, 'selection', { name: undefined });
    const ask = await host.next((f) => f.type === FrameType.Ask);
    host.sendJson(ask.streamId, FrameType.Answer, { text: null, png: null });
    await pending;

    let present = await agents();
    while (present.length === 0) {
      present = await agents();
    }
    expect(present).toEqual([{ userId: 'user-1', name: 'Claude' }]);
    while (present.length > 0) {
      present = await agents();
    }
    expect(present).toEqual([]);
  });

  it('says 503 when the host is not connected', async () => {
    expect((await asking(freshSid(), 'changes')).status).toBe(503);
  });

  it('says 504 when the host does not answer in time', async () => {
    const sid = freshSid();
    await connectHost(sid);

    expect((await asking(sid, 'screenshot')).status).toBe(504);
  });

  it('fails the question when the host leaves meanwhile', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);

    const pending = asking(sid, 'changes');
    await host.next((f) => f.type === FrameType.Ask);
    host.socket.close(CLOSE_NORMAL);

    expect((await pending).status).toBe(503);
  });

  it('keeps two questions apart', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);

    const first = asking(sid, 'selection');
    const firstAsk = await host.next((f) => f.type === FrameType.Ask);
    const second = asking(sid, 'changes');
    const secondAsk = await host.next((f) => f.type === FrameType.Ask);
    host.sendJson(secondAsk.streamId, FrameType.Answer, { text: 'two', png: null });
    host.sendJson(firstAsk.streamId, FrameType.Answer, { text: 'one', png: null });

    expect(await (await first).json()).toEqual({ text: 'one', png: null });
    expect(await (await second).json()).toEqual({ text: 'two', png: null });
  });

  it('drops a screenshot above the cap', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);

    const pending = asking(sid, 'screenshot');
    const ask = await host.next((f) => f.type === FrameType.Ask);
    host.sendJson(ask.streamId, FrameType.Answer, { text: null, png: 'x'.repeat(1_500_001) });

    expect(await (await pending).json()).toEqual({ text: null, png: null });
  });

  it('never lets an agent token sign a visitor in', async () => {
    const sid = freshSid();
    const token = await tokenFor(sid, { role: 'agent', ask: 'selection' });
    const auth = await exports.default.fetch(visitorUrl(sid, `/__feega/auth?token=${token}`), { redirect: 'manual' });
    const visitor = await visit(sid, '/', { role: 'agent' as never, ask: 'selection' });

    expect(auth.status).toBe(403);
    expect(visitor.headers.get('location')).toContain('next=');
  });
});

describe('what a viewer may do to the shared app', () => {
  it('refuses a viewer a write and never wakes the host, while an editor writes', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);

    const refused = await visit(sid, '/api/x', { role: 'viewer' }, { method: 'POST', body: 'x' });
    expect(refused.status).toBe(405);
    expect(host.frames.filter((f) => f.type === FrameType.ReqHead)).toEqual([]);

    const pending = visit(sid, '/api/x', { role: 'editor', sub: 'ed' }, { method: 'POST', body: 'x' });
    const head = await answer(host, 'saved');
    expect(headOf(head).method).toBe('POST');
    expect(await (await pending).text()).toBe('saved');
  });

  it('refuses a launcher and a secret file path before they reach the host', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);

    expect((await visit(sid, '/__open-in-editor?file=a', { role: 'editor' })).status).toBe(403);
    expect((await visit(sid, '/@fs/Users/me/app/.env', { role: 'editor' })).status).toBe(403);
    expect(host.frames.filter((f) => f.type === FrameType.ReqHead)).toEqual([]);
  });

  it('applies the role the host gave over the role in the cookie', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);
    host.sendJson(0, FrameType.Role, { userId: 'ada', role: 'viewer' });
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect((await visit(sid, '/api/x', { role: 'editor', sub: 'ada' }, { method: 'POST', body: 'x' })).status).toBe(405);
  });
});

describe('seats kept for signed in people', () => {
  const guest = (n: number) => ({ sub: `${GUEST_PREFIX}${n}`, guest: true as const });

  it('stops guests short of the cap so members can still come in', async () => {
    const sid = freshSid();
    await connectHost(sid);
    for (let i = 0; i < MAX_GUESTS; i++) {
      await connectVisitor(sid, '/feega-host', guest(i));
    }

    await expect(connectVisitor(sid, '/feega-host', guest(MAX_GUESTS))).rejects.toThrow(/503/);
    await expect(connectVisitor(sid, '/feega-host', { sub: 'member-1' })).resolves.toBeDefined();
    await expect(connectVisitor(sid, '/hmr', guest(0))).resolves.toBeDefined();
  });

  it('refuses new guests when too many arrive within a minute', async () => {
    const sid = freshSid();
    for (let i = 0; i < GUEST_ADMITS_PER_MINUTE; i++) {
      expect((await visit(sid, '/', guest(i))).status).not.toBe(429);
    }

    expect((await visit(sid, '/', guest(GUEST_ADMITS_PER_MINUTE))).status).toBe(429);
    expect((await visit(sid, '/', guest(0))).status).not.toBe(429);
    expect((await visit(sid, '/', { sub: 'member-1' })).status).not.toBe(429);
  });
});

describe('flooding the relay', () => {
  it('answers 413 to a request that declares a body above the cap, without waking the host', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);

    const response = await visit(sid, '/upload', { role: 'editor' }, { method: 'POST', headers: { 'content-length': String(MAX_BODY_BYTES + 1) }, body: 'x' });

    expect(response.status).toBe(413);
    expect(host.frames.filter((f) => f.type === FrameType.ReqHead)).toEqual([]);
  });

  it('answers 413 and tells the host to stop when a streamed body grows past the cap', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);
    const chunk = new Uint8Array(1024 * 1024);
    let sent = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += chunk.length;
        sent > MAX_BODY_BYTES + chunk.length ? controller.close() : controller.enqueue(chunk);
      }
    });

    const pending = visit(sid, '/upload', { role: 'editor' }, { method: 'POST', body, duplex: 'half' } as RequestInit);

    expect((await pending).status).toBe(413);
    expect((await host.next((f) => f.type === FrameType.Error)).streamId).toBeGreaterThan(0);
  });

  it('answers 503 when too many requests wait on the host', async () => {
    const sid = freshSid();
    await connectHost(sid);
    const waiting = Array.from({ length: MAX_OPEN_REQUESTS }, (_, i) => visit(sid, `/slow/${i}`, { role: 'viewer' }));
    await new Promise((resolve) => setTimeout(resolve, 200));

    expect((await visit(sid, '/one-more', { role: 'viewer' })).status).toBe(503);
    expect(waiting).toHaveLength(MAX_OPEN_REQUESTS);
  });

  it('closes a socket that sends a message above the cap', async () => {
    const sid = freshSid();
    await connectHost(sid);
    const visitor = await connectVisitor(sid, '/hmr');

    visitor.socket.send('x'.repeat(MAX_MESSAGE_BYTES + 1));

    await expect.poll(() => visitor.closes.map((c) => c.code)).toEqual([1009]);
  });

  it('closes a socket that sends faster than the burst allows, and tells the host', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);
    const visitor = await connectVisitor(sid, '/hmr');

    for (let i = 0; i < TEST_MESSAGE_BURST + 5; i++) {
      visitor.socket.send('ping');
    }

    await expect.poll(() => visitor.closes.map((c) => c.code)).toEqual([1008]);
    await host.next((f) => f.type === FrameType.WsClose);
  });
});

describe('closing from the dashboard', () => {
  const closeUrl = 'http://127.0.0.1:8787/close';
  const closeWith = async (sid: string, token: string | null, method = 'POST') => exports.default.fetch(closeUrl, { method, headers: token ? { authorization: `Bearer ${token}` } : {} });

  it('ends the session when the web app says so, with a host token', async () => {
    const sid = freshSid();
    await connectHost(sid);
    const visitor = await connectVisitor(sid);

    expect((await closeWith(sid, await tokenFor(sid, { role: 'host' }))).status).toBe(200);

    await expect.poll(() => visitor.closes.map((c) => c.code)).toEqual([4004]);
    expect((await visit(sid, '/')).status).toBe(302);
    await expect(connectHost(sid)).rejects.toThrow(/410/);
  });

  it('refuses anyone without a host token for that session', async () => {
    const sid = freshSid();
    await connectHost(sid);

    expect((await closeWith(sid, null)).status).toBe(401);
    expect((await closeWith(sid, await tokenFor(sid, { role: 'viewer' }))).status).toBe(403);
    expect((await closeWith(sid, await tokenFor(sid, { role: 'host' }), 'GET')).status).toBe(405);
    await expect(connectVisitor(sid)).resolves.toBeDefined();
  });

  it('tells a visitor the session ended when its time ran out', async () => {
    const sid = freshSid();
    await connectHost(sid);
    const visitor = await connectVisitor(sid);
    await runInDurableObject(sessionStub(sid), async (_instance, state) => state.storage.put('expMs', Date.now() - 1));

    await runDurableObjectAlarm(sessionStub(sid));

    await expect.poll(() => visitor.closes.map((close) => close.code)).toEqual([CloseCode.Closed]);
  });

  it('keeps the session closed once its time ran out', async () => {
    const sid = freshSid();
    await connectHost(sid);
    await runInDurableObject(sessionStub(sid), async (_instance, state) => state.storage.put('expMs', Date.now() - 1));

    await runDurableObjectAlarm(sessionStub(sid));

    await expect.poll(async () => (await visit(sid, '/')).status).toBe(302);
  });
});

describe('a link that cannot crash the relay', () => {
  it('answers 302 to the root when next carries a line break', async () => {
    const sid = freshSid();
    const response = await exports.default.fetch(visitorUrl(sid, `/__feega/auth?token=${await ticketFor(sid)}&next=%2Fa%0d%0aSet-Cookie%3Ax`), { redirect: 'manual' });

    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe('/');
  });
});

describe('host tickets', () => {
  const upgrade = (headers: Record<string, string>, query = '') => exports.default.fetch(`http://127.0.0.1:8787/host${query}`, { headers: { Upgrade: 'websocket', ...headers } });

  it('takes the token in an Authorization header, so it stays out of the URL', async () => {
    const sid = freshSid();

    const host = await connectHost(sid, {}, Via.Header);

    expect(host.socket).toBeDefined();
    expect((await upgrade({ authorization: 'Bearer garbage' })).status).toBe(401);
    expect((await upgrade({})).status).toBe(401);
  });

  it('keeps taking the token in the URL for hosts that were released before', async () => {
    await expect(connectHost(freshSid(), {}, Via.Query)).resolves.toBeDefined();
  });

  it('closes the session at the time the ticket names, not at the ticket own expiry', async () => {
    const sid = freshSid();
    const sessionEnds = nowS() + HOUR_S;

    await connectHost(sid, { exp: nowS() + 60, sx: sessionEnds }, Via.Header);

    expect(await runInDurableObject(sessionStub(sid), async (_instance, state) => state.storage.get('expMs'))).toBe(sessionEnds * 1000);
  });

  it('refuses a token made for another purpose', async () => {
    const sid = freshSid();
    const token = await tokenFor(sid, { role: 'host', aud: Audience.Visitor });

    expect((await upgrade({ authorization: `Bearer ${token}` })).status).toBe(403);
  });
});

describe('keys that rotate', () => {
  it('accepts a token of the previous key by its kid, and refuses a kid with the wrong secret', async () => {
    const sid = freshSid();
    const old = await signToken(claimsFor(sid, { role: 'host' }), { kid: 'k1', secret: PREVIOUS_SECRET });
    const forged = await signToken(claimsFor(sid, { role: 'host' }), { kid: 'k1', secret: SECRET });
    const attempt = (token: string) => exports.default.fetch('http://127.0.0.1:8787/host', { headers: { Upgrade: 'websocket', authorization: `Bearer ${token}` } });

    expect((await attempt(old)).status).toBe(101);
    expect((await attempt(forged)).status).toBe(401);
  });

  it('accepts a token of the current key by its kid', async () => {
    const sid = freshSid();
    const token = await signToken(claimsFor(sid, { role: 'host' }), { kid: 'k2', secret: SECRET });

    expect((await exports.default.fetch('http://127.0.0.1:8787/host', { headers: { Upgrade: 'websocket', authorization: `Bearer ${token}` } })).status).toBe(101);
  });
});

describe('the short ticket in the sign in link', () => {
  const authWith = async (sid: string, over: Parameters<typeof tokenFor>[1]) => exports.default.fetch(visitorUrl(sid, `/__feega/auth?token=${await tokenFor(sid, over)}`), { redirect: 'manual' });

  it('is exchanged for a cookie that lasts as long as the session, signed by the relay', async () => {
    const sid = freshSid();
    const sessionEnds = nowS() + HOUR_S;

    const response = await authWith(sid, { aud: Audience.Auth, exp: nowS() + 60, sx: sessionEnds });

    const cookie = response.headers.get('set-cookie')!;
    expect(Number(cookie.match(/Max-Age=(\d+)/)![1])).toBeGreaterThan(HOUR_S - 60);
    const cookieToken = cookie.match(/feega_visit=([^;]+)/)![1];
    const { verifyToken } = await import('../../packages/share-protocol/src/token');
    expect(await verifyToken(cookieToken, [{ kid: 'k2', secret: SECRET }], nowS())).toMatchObject({ ok: true, claims: { sid, aud: Audience.Visitor, exp: sessionEnds } });
    expect((await visit(sid, '/', { role: 'viewer' }, { headers: { cookie: `${HOST_VISIT_COOKIE}=${cookieToken}` } })).status).not.toBe(302);
  });

  it('is no use as a cookie, and a cookie is no use as a ticket', async () => {
    const sid = freshSid();
    const ticket = await tokenFor(sid, { aud: Audience.Auth, exp: nowS() + 60 });

    expect((await exports.default.fetch(visitorUrl(sid, '/'), { redirect: 'manual', headers: { cookie: `${HOST_VISIT_COOKIE}=${ticket}` } })).status).toBe(302);
    expect((await authWith(sid, { aud: Audience.Visitor })).status).toBe(403);
  });

  it.runIf(legacyAccepted(nowS()))('still takes the long token an older web app puts in the link, until the cutoff', async () => {
    const sid = freshSid();
    const token = await tokenFor(sid, { role: 'editor', aud: undefined });

    const response = await exports.default.fetch(visitorUrl(sid, `/__feega/auth?token=${token}`), { redirect: 'manual' });

    expect(response.headers.get('set-cookie')).toContain(token);
  });
});

describe('a guest the host removed', () => {
  it('closes the session to new guests, whoever they are', async () => {
    const sid = freshSid();
    const host = await connectHost(sid);
    const mallory = await connectVisitor(sid, '/feega-host', { sub: `${GUEST_PREFIX}mallory`, guest: true });

    host.sendJson(0, FrameType.Kick, { userId: `${GUEST_PREFIX}mallory` });

    await expect.poll(() => mallory.closes.map((c) => c.code)).toEqual([4003]);
    await expect(connectVisitor(sid, '/feega-host', { sub: `${GUEST_PREFIX}fresh-id`, guest: true })).rejects.toThrow(/403/);
    await expect(connectVisitor(sid, '/feega-host', { sub: 'member-1' })).resolves.toBeDefined();
  });
});
