import type { SupabaseClient } from '@supabase/supabase-js';
import { json } from '@sveltejs/kit';
import { can, OrgAction, type OrgRole } from '$lib/org-roles';
import { authenticate, openOrg, type OrgCall } from '$lib/server/cli-auth';
import { CloudAction, planOf, refusalFor, type Plan, type PlanRefusal } from './plan';
import { isSid } from './sid';
import { roleIn, sessionById, sessionFor, type SessionRole, type SessionRow } from './sessions';
import { relaySecret } from './relay-key';
import { Audience, TokenCheck, verifyToken, type TokenClaims } from './token';
import { legacyAccepted } from '../../../../packages/share-protocol/src/transition';
import { visitorDb } from './visitor-db';

const BEARER_PREFIX = 'Bearer ';
const MS_PER_SECOND = 1000;

export enum Http {
  Ok = 200,
  Created = 201,
  BadRequest = 400,
  Unauthorized = 401,
  PaymentRequired = 402,
  Forbidden = 403,
  NotFound = 404,
  Conflict = 409,
  ServerError = 500,
  BadGateway = 502,
  Unavailable = 503
}

export function reject(error: string, status: Http): Response {
  return json({ error }, { status });
}

export async function orgRoleOf(db: SupabaseClient, orgId: string, userId: string): Promise<OrgRole | null> {
  const { data } = await db.from('orgs_members').select('role').eq('org_id', orgId).eq('user_id', userId).maybeSingle();

  return (data as { role: OrgRole } | null)?.role ?? null;
}

export function refusePlan(refusal: PlanRefusal, plan: Plan): Response {
  return json({ error: refusal, editors: plan.editors, seats: plan.seats }, { status: Http.PaymentRequired });
}

export async function bodyOf(request: Request): Promise<Record<string, unknown>> {
  const body = await request.json().catch(() => null);

  return body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
}

export type SessionCall = { call: OrgCall; session: SessionRow; role: SessionRole };

export async function openSessionCall(request: Request, id: string): Promise<SessionCall | Response> {
  const opened = await openOrg(request);
  if (opened.error) {
    return opened.error;
  }

  const { call } = opened;
  const session = isSid(id) ? await sessionFor(call.supabase, id, call.orgId) : null;
  if (!session) {
    return reject('session_not_found', Http.NotFound);
  }

  const role = await roleIn(call.supabase, session, call.user.id);
  if (!role) {
    return reject('removed_from_session', Http.Forbidden);
  }

  return { call, session, role };
}

export type MemberCall = { db: SupabaseClient; user: { id: string }; session: SessionRow; role: SessionRole };

export enum HostRoute {
  Comments = 'comments',
  Revisions = 'revisions'
}

const HOST_METHODS: Record<HostRoute, readonly string[]> = {
  [HostRoute.Comments]: ['GET', 'POST'],
  [HostRoute.Revisions]: ['GET']
};

function hostAudience(claims: TokenClaims, nowMs: number): boolean {
  return claims.aud === undefined ? legacyAccepted(Math.floor(nowMs / MS_PER_SECOND)) : claims.aud === Audience.Host;
}

async function sandboxHostOf(request: Request, session: SessionRow, route: HostRoute): Promise<{ id: string } | null> {
  const header = request.headers.get('authorization');
  const secret = relaySecret();
  if (!header?.startsWith(BEARER_PREFIX) || !secret || !HOST_METHODS[route].includes(request.method)) {
    return null;
  }

  const verdict = await verifyToken(header.slice(BEARER_PREFIX.length), secret);
  if (verdict.check !== TokenCheck.Valid) {
    return null;
  }

  const { claims } = verdict;
  const nowMs = Date.now();
  const bound = claims.role === 'host' && claims.sid === session.id && claims.org === session.org_id && claims.sub === session.host_user_id && hostAudience(claims, nowMs);
  const live = session.status === 'live' && Date.parse(session.expires_at) > nowMs;

  return bound && live ? { id: claims.sub } : null;
}

export async function openMemberCall(request: Request, id: string, route: HostRoute): Promise<MemberCall | Response> {
  const db = visitorDb();
  const session = isSid(id) ? await sessionById(db, id) : null;
  const sandboxHost = session ? await sandboxHostOf(request, session, route) : null;
  const { user, error } = sandboxHost ? { user: sandboxHost, error: undefined } : await authenticate(request);
  if (error) {
    return error;
  }
  if (!session) {
    return reject('session_not_found', Http.NotFound);
  }

  const role = await roleIn(db, session, user.id);
  if (!role) {
    return reject('removed_from_session', Http.Forbidden);
  }

  return { db, user, session, role };
}

export async function openCloudSessionCall(request: Request, id: string): Promise<SessionCall | Response> {
  const opened = await openSessionCall(request, id);
  if (opened instanceof Response) {
    return opened;
  }

  const { supabase, orgId, user } = opened.call;
  const role = await orgRoleOf(supabase, orgId, user.id);
  if (!role || !can(role, OrgAction.Edit)) {
    return opened;
  }

  const plan = await planOf(supabase, orgId);
  const refusal = refusalFor(plan, CloudAction.UseCloud, role);

  return refusal ? refusePlan(refusal, plan) : opened;
}
