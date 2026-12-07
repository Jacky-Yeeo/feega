import { AGENT_RULES, isAskKind, levelAllows } from '../../packages/share-protocol/src/ask';
import { VISITOR_HEADER, encodeVisitor, isVisitorRole } from '../../packages/share-protocol/src/visitor';
import { Audience, audienceOk, signToken, verifyToken, type Claims } from '../../packages/share-protocol/src/token';
import type { VisitorInfo, VisitorRole } from '../../packages/share-protocol/src/frame';
import { AGENT_HEADER, ASK_HEADER, EXP_HEADER, INTENT_HEADER, Intent, SID_HEADER, keysOf, signingKeyOf, type Env } from './env';
import { Route, fromOwnPage, isUpgrade, loginUrl, routeOf, safeNext, visitCookie, visitTokenOf } from './routing';

export { Session } from './session';

const MS = 1000;
const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_METHOD_NOT_ALLOWED = 405;
const HTTP_UPGRADE_REQUIRED = 426;
const HTTP_FOUND = 302;
const FALLBACK_NAME = 'Guest';
const AGENT_NAME = 'Claude';
const INTERNAL_PREFIX = 'x-feega-';
const BEARER = /^Bearer /;

const bearerOf = (request: Request) => (request.headers.get('authorization') ?? '').replace(BEARER, '');

const text = (status: number, body: string) => new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });

const stubOf = (env: Env, sid: string) => env.SESSION.get(env.SESSION.idFromName(sid));

function internalRequest(request: Request, set: Record<string, string>): Request {
  const headers = new Headers(request.headers);
  [...headers.keys()].filter((name) => name.startsWith(INTERNAL_PREFIX)).forEach((name) => headers.delete(name));
  Object.entries(set).forEach(([name, value]) => headers.set(name, value));
  return new Request(request, { headers });
}

async function host(request: Request, env: Env): Promise<Response> {
  if (!isUpgrade(request)) {
    return text(HTTP_UPGRADE_REQUIRED, 'websocket required');
  }
  const verified = await verifyToken(bearerOf(request) || (new URL(request.url).searchParams.get('token') ?? ''), keysOf(env));
  if (!verified.ok) {
    return text(HTTP_UNAUTHORIZED, 'invalid token. Update Feega if this keeps happening');
  }
  if (verified.claims.role !== 'host' || !audienceOk(verified.claims, Audience.Host)) {
    return text(HTTP_FORBIDDEN, 'host token required');
  }
  const { sid, exp, sx } = verified.claims;
  return stubOf(env, sid).fetch(internalRequest(request, { [INTENT_HEADER]: Intent.Host, [EXP_HEADER]: String((sx ?? exp) * MS) }));
}

async function ask(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'POST') {
    return text(HTTP_METHOD_NOT_ALLOWED, 'post required');
  }
  const verified = await verifyToken(bearerOf(request), keysOf(env));
  if (!verified.ok) {
    return text(HTTP_UNAUTHORIZED, 'invalid token');
  }
  const kind = new URL(request.url).searchParams.get('kind');
  const { role, ask: signed, sid, lvl, sub, name } = verified.claims;
  if (role !== 'agent' || !audienceOk(verified.claims, Audience.Agent) || !isAskKind(kind) || signed !== kind) {
    return text(HTTP_FORBIDDEN, 'agent token for this question required');
  }
  if (lvl !== undefined && !levelAllows(lvl, AGENT_RULES[kind].level)) {
    return text(HTTP_FORBIDDEN, 'this token is not allowed to ask this question');
  }
  return stubOf(env, sid).fetch(internalRequest(request, { [INTENT_HEADER]: Intent.Ask, [ASK_HEADER]: kind, [AGENT_HEADER]: JSON.stringify({ userId: sub, name: name ?? AGENT_NAME }) }));
}

async function close(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'POST') {
    return text(HTTP_METHOD_NOT_ALLOWED, 'post required');
  }
  const verified = await verifyToken(bearerOf(request), keysOf(env));
  if (!verified.ok) {
    return text(HTTP_UNAUTHORIZED, 'invalid token');
  }
  if (verified.claims.role !== 'host' || !audienceOk(verified.claims, Audience.Host)) {
    return text(HTTP_FORBIDDEN, 'host token required');
  }
  return stubOf(env, verified.claims.sid).fetch(internalRequest(request, { [INTENT_HEADER]: Intent.Close }));
}

async function auth(url: URL, sid: string, env: Env): Promise<Response> {
  const token = url.searchParams.get('token') ?? '';
  const verified = await verifyToken(token, keysOf(env));
  if (!verified.ok) {
    return text(HTTP_UNAUTHORIZED, 'invalid token');
  }
  const { claims } = verified;
  if (claims.sid !== sid || !isVisitorRole(claims.role) || !audienceOk(claims, Audience.Auth)) {
    return text(HTTP_FORBIDDEN, 'token is not for this session');
  }
  const ends = claims.aud === Audience.Auth ? (claims.sx ?? claims.exp) : claims.exp;
  const cookieToken = claims.aud === Audience.Auth ? await signToken({ ...claims, aud: Audience.Visitor, exp: ends, sx: undefined }, signingKeyOf(env)) : token;
  const maxAge = ends - Math.floor(Date.now() / MS);
  const headers = { location: safeNext(url.searchParams.get('next')), 'set-cookie': visitCookie(cookieToken, maxAge, url.protocol) };
  return new Response(null, { status: HTTP_FOUND, headers });
}

async function visitorOf(request: Request, sid: string, env: Env): Promise<Claims | null> {
  const token = visitTokenOf(request.headers.get('cookie'));
  const verified = token ? await verifyToken(token, keysOf(env)) : null;
  return verified?.ok && verified.claims.sid === sid && isVisitorRole(verified.claims.role) && audienceOk(verified.claims, Audience.Visitor) ? verified.claims : null;
}

async function visitor(request: Request, sid: string, env: Env): Promise<Response> {
  const claims = await visitorOf(request, sid, env);
  if (!claims) {
    const url = new URL(request.url);
    return isUpgrade(request) ? text(HTTP_UNAUTHORIZED, 'sign in required') : Response.redirect(loginUrl(env.WEB_ORIGIN, sid, url.pathname + url.search), HTTP_FOUND);
  }
  if (isUpgrade(request) && !fromOwnPage(request.headers.get('origin'), new URL(request.url).host)) {
    return text(HTTP_FORBIDDEN, 'foreign origin');
  }
  const info: VisitorInfo = { userId: claims.sub, name: claims.name ?? FALLBACK_NAME, role: claims.role as VisitorRole, avatar: claims.avatar, guest: claims.guest };
  return stubOf(env, sid).fetch(internalRequest(request, { [INTENT_HEADER]: Intent.Visitor, [SID_HEADER]: sid, [VISITOR_HEADER]: encodeVisitor(info) }));
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const route = routeOf(url, env.VISITOR_BASE);
    if (route.kind === Route.Host) {
      return host(request, env);
    }
    if (route.kind === Route.Ask) {
      return ask(request, env);
    }
    if (route.kind === Route.Close) {
      return close(request, env);
    }
    if (route.kind === Route.Auth) {
      return auth(url, route.sid, env);
    }
    if (route.kind === Route.Visitor) {
      return visitor(request, route.sid, env);
    }
    return text(HTTP_NOT_FOUND, 'not found');
  }
} satisfies ExportedHandler<Env>;
