import { fail, redirect, type ActionFailure, type RequestEvent } from '@sveltejs/kit';
import { SEAT_ROLES } from '$lib/org-roles';
import { DASHBOARD_PATH } from '$lib/app-routes';
import { appOrigin } from '$lib/server/app-url';
import { ensureProfile } from '$lib/server/repos/profiles';
import { listMembers } from '$lib/server/repos/orgs';
import { ORG_COOKIE } from '$lib/server/tenancy/context';
import { inviteMailer } from '$lib/server/team/invite-mail';
import { currentTeam, signedInUser } from '$lib/server/team/page';
import { REFUSAL_STATUS } from '$lib/server/team/refusal-status';
import { runTeamOp, TeamOp, TeamRefusal, type TeamCtx, type TeamRequest, type TeamResult } from '$lib/server/team/team';
import { teamWriter } from '$lib/server/team/writer';

export const SEATS_REQUIRED = 'seats_required';
export const PAST_DUE = 'past_due';

const SEAT_REFUSALS: ReadonlySet<string> = new Set([TeamRefusal.SeatLimit, SEATS_REQUIRED]);
const LEFT_TEAM_REDIRECT = 303;

type Detail = Record<string, unknown> | undefined;

export type ActionDone = { done: TeamOp; email?: string; email_sent?: boolean; accept_url?: string; url?: string; name?: string };
export type ActionFailed = { error: string; op: TeamOp; needed?: number; message?: string };

type Form = FormData;
type Build = (form: Form) => TeamRequest;

const text = (form: Form, key: string) => String(form.get(key) ?? '');

export const REQUESTS = {
  invite: (f) => ({ op: TeamOp.Invite, email: text(f, 'email'), role: text(f, 'role') }),
  resend: (f) => ({ op: TeamOp.ResendInvite, inviteId: text(f, 'inviteId') }),
  revoke: (f) => ({ op: TeamOp.RevokeInvite, inviteId: text(f, 'inviteId') }),
  enableLink: () => ({ op: TeamOp.InviteLink }),
  disableLink: () => ({ op: TeamOp.DisableInviteLink }),
  setRole: (f) => ({ op: TeamOp.SetRole, userId: text(f, 'userId'), role: text(f, 'role') }),
  remove: (f) => ({ op: TeamOp.RemoveMember, userId: text(f, 'userId') }),
  leave: () => ({ op: TeamOp.Leave }),
  transfer: (f) => ({ op: TeamOp.TransferOwnership, userId: text(f, 'userId') }),
  rename: (f) => ({ op: TeamOp.Rename, name: text(f, 'name') })
} satisfies Record<string, Build>;

export type TeamActionName = keyof typeof REQUESTS;

async function neededEditors(ctx: TeamCtx, detail: Detail): Promise<number> {
  const given = detail?.editors_needed ?? detail?.needed;
  if (typeof given === 'number') {
    return given;
  }
  const members = await listMembers(ctx.db, ctx.orgId);
  return members.filter((m) => SEAT_ROLES.includes(m.role)).length + 1;
}

async function failureOf(ctx: TeamCtx, op: TeamOp, result: Extract<TeamResult, { ok: false }>): Promise<ActionFailure<ActionFailed>> {
  const { refusal, detail } = result;
  const status = REFUSAL_STATUS[refusal] ?? REFUSAL_STATUS[TeamRefusal.SeatLimit];
  const message = typeof detail?.message === 'string' ? detail.message : undefined;

  if (SEAT_REFUSALS.has(refusal) && detail && 'limit' in detail) {
    return fail(status, { error: SEATS_REQUIRED, op, needed: await neededEditors(ctx, detail), message });
  }
  if (SEAT_REFUSALS.has(refusal)) {
    return fail(status, { error: PAST_DUE, op, message });
  }
  return fail(status, { error: refusal, op, message });
}

export async function teamContext(event: RequestEvent): Promise<TeamCtx> {
  const { db, user } = await signedInUser(event);
  const { membership } = await currentTeam(db, user, event.cookies.get(ORG_COOKIE) ?? null);
  const profile = await ensureProfile(db, user);
  const origin = appOrigin(event.url);

  return {
    db,
    writer: teamWriter(),
    userId: user.id,
    orgId: membership.org.id,
    origin,
    mail: inviteMailer({ inviterName: profile.name, inviterEmail: user.email, origin })
  };
}

export const runTeamAction =
  (build: Build) =>
  async (event: RequestEvent): Promise<ActionDone | ActionFailure<ActionFailed>> => {
    const [ctx, form] = await Promise.all([teamContext(event), event.request.formData()]);
    const request = build(form);
    const result = await runTeamOp(ctx, request);

    if (!result.ok) {
      return failureOf(ctx, request.op, result);
    }
    if (request.op === TeamOp.Leave) {
      throw redirect(LEFT_TEAM_REDIRECT, DASHBOARD_PATH);
    }
    return { done: request.op, ...result.data } as ActionDone;
  };
