import type { SupabaseClient } from '@supabase/supabase-js';
import { can, OrgAction, type OrgRole } from '$lib/org-roles';
import { orgConnectionOf } from '$lib/server/repos/github-connections';
import type { Studio } from './access';
import { Http, type Reply } from './handlers';
import type { Vault } from './vault';
import { projectOf, publishKeys } from './view-keys';
import { membershipsOf } from './access';

const REQUESTS = 'org_access_requests';
const ORIGIN = /^https?:\/\/[^/]+$/;
const MAX_ORIGIN = 255;
const REPO = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const ENV_NAME = /^[A-Za-z_][A-Za-z0-9_]{0,127}$/;
const KIND_GITHUB = 'github';
const MAX_KEYS = 50;

const reply = (status: Http, body: Record<string, unknown>): Reply => ({ status, body });
const bad = (error: string): Reply => reply(Http.BadRequest, { ok: false, error });

export async function inviteStatus(db: SupabaseClient, userId: string, orgId: string, adopt: (orgId: string) => Promise<void>): Promise<Reply> {
  const role = (await membershipsOf(db, userId)).find((membership) => membership.orgId === orgId)?.role;
  if (!role) {
    return reply(Http.Forbidden, { ok: false, error: 'Not a member of this team' });
  }
  await adopt(orgId);

  return reply(Http.Ok, { ok: true, orgId, role, github: (await orgConnectionOf(db, orgId)) !== null });
}

type Asker = { db: SupabaseClient; userId: string; orgId: string; role: string };

type Notify = { admins: () => Promise<string[]>; mail: (to: string, text: string) => Promise<void> };

export async function requestGithub(who: Asker, body: { repo?: unknown; origin?: unknown }, notify: Notify): Promise<Reply> {
  if (!can(who.role as OrgRole, OrgAction.UseGithub)) {
    return reply(Http.Forbidden, { ok: false, error: 'Only your team can ask for this' });
  }
  if (typeof body.repo !== 'string' || !REPO.test(body.repo) || typeof body.origin !== 'string' || !ORIGIN.test(body.origin) || body.origin.length > MAX_ORIGIN) {
    return bad('repo and origin are required');
  }
  const open = await who.db.from(REQUESTS).select('id').eq('org_id', who.orgId).eq('kind', KIND_GITHUB).eq('repo', body.repo).is('resolved_at', null).maybeSingle();
  if (open.data) {
    return reply(Http.Ok, { ok: true, already: true });
  }
  const made = await who.db.from(REQUESTS).insert({ org_id: who.orgId, requested_by: who.userId, kind: KIND_GITHUB, repo: body.repo, origin: body.origin });
  if (made.error) {
    throw new Error(`access request: ${made.error.message}`);
  }
  const text = `A teammate asked you to connect GitHub to Feega so ${body.repo} can be edited from Studio. Connect it at /app/studios.`;
  await Promise.all((await notify.admins()).map((to) => notify.mail(to, text).catch(() => undefined)));

  return reply(Http.Ok, { ok: true });
}

export async function openRequests(db: SupabaseClient, orgId: string, role: string): Promise<Reply> {
  if (!can(role as OrgRole, OrgAction.ManageGithub)) {
    return reply(Http.Ok, { ok: true, requests: [] });
  }
  const { data, error } = await db.from(REQUESTS).select('id, kind, repo, origin, created_at').eq('org_id', orgId).is('resolved_at', null);
  if (error) {
    throw new Error(`access requests: ${error.message}`);
  }

  return reply(Http.Ok, { ok: true, requests: data ?? [] });
}

export async function putLocalKeys(studio: Studio, body: Record<string, unknown> | null, vault: Vault): Promise<Reply> {
  if (!can(studio.role, OrgAction.UploadViewKeys)) {
    return reply(Http.Forbidden, { ok: false, error: 'Only an owner, admin or developer publishes keys' });
  }
  const vars = Array.isArray(body?.vars) ? (body.vars as { key?: unknown; value?: unknown }[]) : [];
  const valid = vars.length > 0 && vars.length <= MAX_KEYS && vars.every((one) => typeof one.key === 'string' && ENV_NAME.test(one.key) && typeof one.value === 'string');
  if (!valid) {
    return bad('vars must be environment variable names with values');
  }
  const typed = vars as { key: string; value: string }[];
  const project = await projectOf(studio.db, studio.site, studio.userId);
  const stored = await publishKeys(vault, project, studio.userId, typed.map((one) => one.key), typed);
  if ('refused' in stored) {
    return bad(`${stored.refused} cannot be stored`);
  }

  return reply(Http.Ok, { ok: true, stored: stored.stored, names: typed.map((one) => one.key) });
}
