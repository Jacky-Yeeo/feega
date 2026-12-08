import { Decision } from '@feega/cms-ui/port';
import { surfaceOf } from '@feega/site-text/service';
import { can, OrgAction } from '$lib/org-roles';
import type { Studio } from './access';
import { draftsOf, DraftKind, DraftStatus, markAs, saveDraft, type Change, type Draft } from './drafts';
import { Http, type Reply } from './handlers';
import { Approval, publishChanges } from './publish';
import { cancelSchedule, createSchedule, rescheduleSchedule, schedulesOf } from './schedules';
import { realVault, type Vault } from './vault';
import { existingProject, keyStates, namesUsedBy, projectOf, publishKeys } from './view-keys';
import { Audience, loadViews, runView, summariesOf } from './views';

type Body = Record<string, unknown> | null;

const MAX_TEXT = 2000;
const KINDS = new Set<string>(Object.values(DraftKind));
const NOT_CONNECTED = 'Your agency has not connected GitHub to Feega yet';
const BAD_TIME = 'Pick a time in the future';
const NOT_ALLOWED = 'Only an owner, admin or developer publishes keys';
const NO_SCHEDULE = 'This schedule can no longer be changed';
const NOT_REVIEWER = 'Only your agency approves these changes';
const NOTHING_WAITING = 'Nothing is waiting for approval';

const DECISIONS = new Set<string>(Object.values(Decision));

const reply = (status: Http, body: Record<string, unknown>): Reply => ({ status, body });
const bad = (error: string): Reply => reply(Http.BadRequest, { ok: false, error });
const textOf = (value: unknown): value is string => typeof value === 'string' && value.length <= MAX_TEXT;

const view = ({ route, key, kind, status, original, text, by, at }: Draft) => ({ route, key, kind, status, original, text, by, at });

const changeOf = ({ route, original, text, kind }: Draft): Change => ({ route, original, text, kind });

const scopeOf = (studio: Studio) => studio.site;

function whoOf(studio: Studio) {
  return { userId: studio.userId, name: studio.editor.name };
}

async function chosen(studio: Studio, routes: unknown, status: DraftStatus = DraftStatus.Draft): Promise<Draft[]> {
  const asked = Array.isArray(routes) ? routes.filter((route): route is string => typeof route === 'string') : null;
  const all = (await draftsOf(studio.db, scopeOf(studio))).filter((draft) => draft.status === status);

  return asked ? all.filter((draft) => asked.includes(draft.route)) : all;
}

export async function listDrafts(studio: Studio): Promise<Reply> {
  return reply(Http.Ok, { ok: true, drafts: (await draftsOf(studio.db, scopeOf(studio))).map(view), reviewer: can(studio.role, OrgAction.Edit), now: new Date().toISOString() });
}

export async function putDraft(studio: Studio, body: Body): Promise<Reply> {
  const kind = body?.kind ?? DraftKind.Text;
  if (typeof body?.route !== 'string' || !body.route.startsWith('/') || !textOf(body.original) || !textOf(body.text) || typeof kind !== 'string' || !KINDS.has(kind)) {
    return bad('route, original and text are required');
  }
  await saveDraft(studio.db, scopeOf(studio), whoOf(studio), { route: body.route, original: body.original, text: body.text, kind: kind as DraftKind });

  return reply(Http.Ok, { ok: true });
}

export async function publish(studio: Studio, body: Body): Promise<Reply> {
  const drafts = await chosen(studio, body?.routes);

  return publishChanges({ db: studio.db, hub: studio.hub, scope: scopeOf(studio), editor: studio.editor, surface: surfaceOf(body?.surface) }, drafts.map(changeOf));
}

export async function reviewPending(studio: Studio, body: Body): Promise<Reply> {
  if (!can(studio.role, OrgAction.Edit)) {
    return reply(Http.Forbidden, { ok: false, error: NOT_REVIEWER });
  }
  if (typeof body?.decision !== 'string' || !DECISIONS.has(body.decision)) {
    return bad('decision is required');
  }
  const waiting = (await chosen(studio, body.routes, DraftStatus.Pending)).map(changeOf);
  if (waiting.length === 0) {
    return bad(NOTHING_WAITING);
  }
  if (body.decision === Decision.Reject) {
    await markAs(studio.db, scopeOf(studio), waiting, DraftStatus.Draft);

    return reply(Http.Ok, { ok: true, rejected: waiting.length });
  }

  return publishChanges({ db: studio.db, hub: studio.hub, scope: scopeOf(studio), editor: studio.editor, surface: surfaceOf(body.surface) }, waiting, Approval.Granted);
}

function timeOf(value: unknown): string | null {
  const at = typeof value === 'string' ? Date.parse(value) : NaN;

  return Number.isFinite(at) && at > Date.now() ? new Date(at).toISOString() : null;
}

export async function schedule(studio: Studio, body: Body): Promise<Reply> {
  const runAt = timeOf(body?.runAt);
  if (!runAt) {
    return bad(BAD_TIME);
  }
  const drafts = await chosen(studio, body?.routes);
  if (drafts.length === 0) {
    return bad('There is nothing to schedule');
  }
  await createSchedule(studio.db, scopeOf(studio), { ...whoOf(studio), email: studio.editor.email }, surfaceOf(body?.surface), runAt, drafts.map(changeOf));

  return reply(Http.Ok, { ok: true });
}

export async function listSchedules(studio: Studio): Promise<Reply> {
  return reply(Http.Ok, { ok: true, schedules: await schedulesOf(studio.db, scopeOf(studio)) });
}

export async function changeSchedule(studio: Studio, body: Body): Promise<Reply> {
  if (typeof body?.id !== 'string') {
    return bad('id is required');
  }
  const runAt = body.runAt === undefined ? null : timeOf(body.runAt);
  if (body.runAt !== undefined && !runAt) {
    return bad(BAD_TIME);
  }
  const done = runAt ? await rescheduleSchedule(studio.db, scopeOf(studio), body.id, runAt) : await cancelSchedule(studio.db, scopeOf(studio), body.id);

  return done ? reply(Http.Ok, { ok: true }) : reply(Http.Conflict, { ok: false, error: NO_SCHEDULE });
}

export const audienceOf = (studio: Studio): Audience => (can(studio.role, OrgAction.Edit) ? Audience.Agency : Audience.Client);

export async function listViews(studio: Studio): Promise<Reply> {
  if (!studio.hub) {
    return reply(Http.Forbidden, { ok: false, error: NOT_CONNECTED });
  }

  return reply(Http.Ok, { ok: true, views: summariesOf(await loadViews(studio.hub, scopeOf(studio)), audienceOf(studio)) });
}

export async function readView(studio: Studio, id: unknown, vault: Vault = realVault()): Promise<Reply> {
  if (!studio.hub) {
    return reply(Http.Forbidden, { ok: false, error: NOT_CONNECTED });
  }
  if (typeof id !== 'string') {
    return bad('id is required');
  }
  const site = scopeOf(studio);
  const project = await vault.projectOf(site);
  const values = project ? await vault.values(project) : {};
  const result = await runView(await loadViews(studio.hub, site), id, { hub: studio.hub, site, values, audience: audienceOf(studio) });

  return reply(Http.Ok, { ok: true, result });
}

export async function listKeys(studio: Studio, vault: Vault = realVault()): Promise<Reply> {
  if (!studio.hub || !can(studio.role, OrgAction.UploadViewKeys)) {
    return reply(Http.Forbidden, { ok: false, error: NOT_ALLOWED });
  }
  const names = namesUsedBy(await loadViews(studio.hub, scopeOf(studio)));
  const project = await existingProject(studio.db, scopeOf(studio));

  return reply(Http.Ok, { ok: true, keys: project ? await keyStates(vault, project, names) : names.map((name) => ({ name, published: false })) });
}

export async function putKeys(studio: Studio, body: Body, vault: Vault = realVault()): Promise<Reply> {
  if (!studio.hub || !can(studio.role, OrgAction.UploadViewKeys)) {
    return reply(Http.Forbidden, { ok: false, error: NOT_ALLOWED });
  }
  const vars = Array.isArray(body?.vars) ? (body.vars as { key?: unknown; value?: unknown }[]) : [];
  if (vars.length === 0 || !vars.every((one) => typeof one.key === 'string' && typeof one.value === 'string')) {
    return bad('vars are required');
  }
  const allowed = namesUsedBy(await loadViews(studio.hub, scopeOf(studio)));
  const project = await projectOf(studio.db, scopeOf(studio), studio.userId);
  const stored = await publishKeys(vault, project, studio.userId, allowed, vars as { key: string; value: string }[]);
  if ('refused' in stored) {
    return bad(`${stored.refused} is not used by a view of this site`);
  }

  return reply(Http.Ok, { ok: true, stored: stored.stored, keys: await keyStates(vault, project, allowed) });
}
