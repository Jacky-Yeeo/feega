import type { Db } from '$lib/server/db/client';
import { ProductEvent, track } from '$lib/server/product-events/track';
import { assignableRoles, can, isOrgRole, OrgAction, OrgRoleName, type OrgRole } from '$lib/org-roles';
import { handOverOrg, listMembers, memberRole, orgName, removeMember, setMemberRole, setOrgName } from '$lib/server/repos/orgs';
import {
  createInvite,
  deleteLinkInvite,
  LINK_EXPIRES_IN_DAYS,
  LINK_INVITE_EMAIL,
  listInvites,
  renewInvite,
  revokeInvite,
  type Invite
} from '$lib/server/repos/invites';
import { recordInvite } from '$lib/server/referrals/referrals';
import { isBypassOrg } from '$lib/server/cloud/plan';
import { BILLING_ONLY_DETAIL, editorSeatsLeft, editorsUsed, needsSeat, PAST_DUE_DETAIL, seatLimitDetail, SeatPlan } from '$lib/server/team/seats';
import { MAX_TEAM_NAME } from '$lib/team/name';
import { INVITE_PARAM } from '$lib/server/tenancy/landing';
import { editorSeatGate, SeatGate, seatStatus, syncedOrLogged, type SeatStatus } from '$lib/server/team/seat-billing';

export type InviteMail = { to: string; orgName: string; role: OrgRole; inviterId: string; acceptUrl: string };

export type TeamCtx = { db: Db; writer: Db; userId: string; orgId: string; origin: string; mail: (mail: InviteMail) => Promise<boolean> };

export enum TeamOp {
  Invite = 'invite',
  ResendInvite = 'resend_invite',
  RevokeInvite = 'revoke_invite',
  InviteLink = 'invite_link',
  DisableInviteLink = 'disable_invite_link',
  SetRole = 'set_role',
  RemoveMember = 'remove_member',
  Leave = 'leave',
  TransferOwnership = 'transfer_ownership',
  Rename = 'rename'
}

export enum TeamRefusal {
  NotMember = 'not_member',
  Forbidden = 'forbidden',
  InvalidEmail = 'invalid_email',
  InvalidRole = 'invalid_role',
  AlreadyInvited = 'already_invited',
  AlreadyMember = 'already_member',
  NotFound = 'not_found',
  OwnerProtected = 'owner_protected',
  Self = 'self',
  SeatLimit = 'seat_limit',
  BillingOnly = 'billing_only',
  InvalidName = 'invalid_name'
}

export type TeamRequest =
  | { op: TeamOp.Invite; email: string; role: string }
  | { op: TeamOp.ResendInvite | TeamOp.RevokeInvite; inviteId: string }
  | { op: TeamOp.InviteLink | TeamOp.DisableInviteLink | TeamOp.Leave }
  | { op: TeamOp.SetRole; userId: string; role: string }
  | { op: TeamOp.RemoveMember | TeamOp.TransferOwnership; userId: string }
  | { op: TeamOp.Rename; name: string };

export type TeamResult = { ok: true; data: Record<string, unknown> } | { ok: false; refusal: TeamRefusal; detail?: Record<string, unknown> };

export type TeamMember = { userId: string; email: string; name: string | null; avatarUrl: string | null; role: OrgRole };

export type Team = { orgId: string; role: OrgRole; members: TeamMember[]; invites: Invite[]; linkActive: boolean; seats: SeatStatus | null };

const OP_ACTION: Record<TeamOp, OrgAction> = {
  [TeamOp.Invite]: OrgAction.Invite,
  [TeamOp.ResendInvite]: OrgAction.Invite,
  [TeamOp.RevokeInvite]: OrgAction.Invite,
  [TeamOp.InviteLink]: OrgAction.Invite,
  [TeamOp.DisableInviteLink]: OrgAction.Invite,
  [TeamOp.SetRole]: OrgAction.ManageMembers,
  [TeamOp.RemoveMember]: OrgAction.ManageMembers,
  [TeamOp.Leave]: OrgAction.Leave,
  [TeamOp.TransferOwnership]: OrgAction.TransferOwnership,
  [TeamOp.Rename]: OrgAction.Rename
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UNIQUE_VIOLATION = '23505';
const LINK_ROLE = OrgRoleName.Viewer;

const done = (data: Record<string, unknown> = {}): TeamResult => ({ ok: true, data });
const refused = (refusal: TeamRefusal): TeamResult => ({ ok: false, refusal });

const acceptUrl = (ctx: TeamCtx, token: string) => `${ctx.origin}/login?${INVITE_PARAM}=${encodeURIComponent(token)}`;

export async function listTeam(ctx: Pick<TeamCtx, 'db' | 'userId' | 'orgId'>): Promise<Team | null> {
  const role = await memberRole(ctx.db, { userId: ctx.userId, orgId: ctx.orgId });
  if (!role) {
    return null;
  }

  const members = await listMembers(ctx.db, ctx.orgId);
  const invites = can(role, OrgAction.Invite) ? await listInvites(ctx.db, ctx.orgId) : [];
  const open = invites.filter((i) => i.status !== 'accepted');

  return {
    orgId: ctx.orgId,
    role,
    members,
    invites: open.filter((i) => i.email !== LINK_INVITE_EMAIL),
    linkActive: open.some((i) => i.email === LINK_INVITE_EMAIL && i.status === 'pending'),
    seats: await seatStatus(ctx.db, ctx.orgId).catch((e) => {
      console.error('[seats] seat state unreadable on the team page', ctx.orgId, e);
      return null;
    })
  };
}

async function freeSeatRefusal(ctx: TeamCtx): Promise<TeamResult | null> {
  const [members, invites] = await Promise.all([listMembers(ctx.db, ctx.orgId), listInvites(ctx.db, ctx.orgId)]);
  const pendingInviteRoles = invites.filter((i) => i.status === 'pending' && i.email !== LINK_INVITE_EMAIL).map((i) => i.role);
  const use = { members: members.map((m) => m.role), pendingInviteRoles };
  if (editorSeatsLeft(SeatPlan.Free, use) > 0) {
    return null;
  }
  return { ok: false, refusal: TeamRefusal.SeatLimit, detail: seatLimitDetail(SeatPlan.Free, editorsUsed(use) + 1) };
}

const SEAT_REFUSAL: Record<SeatGate, (ctx: TeamCtx, actor: OrgRole) => Promise<TeamResult | null>> = {
  [SeatGate.Free]: freeSeatRefusal,
  [SeatGate.PastDue]: async () => ({ ok: false, refusal: TeamRefusal.SeatLimit, detail: PAST_DUE_DETAIL }),
  [SeatGate.Charged]: async (_ctx, actor) => (can(actor, OrgAction.Billing) ? null : { ok: false, refusal: TeamRefusal.BillingOnly, detail: BILLING_ONLY_DETAIL }),
  [SeatGate.Included]: async () => null
};

async function seatRefusal(ctx: TeamCtx, actor: OrgRole, role: string): Promise<TeamResult | null> {
  if (!needsSeat(role) || isBypassOrg(ctx.orgId)) {
    return null;
  }
  return SEAT_REFUSAL[await editorSeatGate(ctx.db, ctx.orgId)](ctx, actor);
}

async function sendInvite(ctx: TeamCtx, to: string, role: OrgRole, token: string): Promise<Record<string, unknown>> {
  const url = acceptUrl(ctx, token);
  const name = (await orgName(ctx.db, ctx.orgId)) ?? 'feega';
  const emailSent = await ctx.mail({ to, orgName: name, role, inviterId: ctx.userId, acceptUrl: url }).catch(() => false);
  return { accept_url: url, email_sent: emailSent };
}

async function invite(ctx: TeamCtx, actor: OrgRole, input: { email: string; role: string }): Promise<TeamResult> {
  const email = input.email.trim().toLowerCase();
  if (!EMAIL.test(email)) {
    return refused(TeamRefusal.InvalidEmail);
  }
  if (!isOrgRole(input.role) || !assignableRoles(actor).includes(input.role)) {
    return refused(TeamRefusal.InvalidRole);
  }

  const members = await listMembers(ctx.db, ctx.orgId);
  if (members.some((m) => m.email.toLowerCase() === email)) {
    return refused(TeamRefusal.AlreadyMember);
  }

  const noSeat = await seatRefusal(ctx, actor, input.role);
  if (noSeat) {
    return noSeat;
  }

  try {
    const { invite: created, token } = await createInvite(ctx.writer, { orgId: ctx.orgId, email, role: input.role, invitedBy: ctx.userId });
    await track(ProductEvent.TeamInviteSent, { userId: ctx.userId, orgId: ctx.orgId }, { role: input.role, via: 'email' });
    await recordInvite(ctx.writer, { inviterId: ctx.userId, orgId: ctx.orgId, email, inviteId: created.id });
    return done({ invite_id: created.id, email, ...(await sendInvite(ctx, email, input.role, token)) });
  } catch (e) {
    if ((e as { code?: string } | null)?.code === UNIQUE_VIOLATION) {
      return refused(TeamRefusal.AlreadyInvited);
    }
    throw e;
  }
}

async function resend(ctx: TeamCtx, inviteId: string): Promise<TeamResult> {
  const renewed = await renewInvite(ctx.writer, { orgId: ctx.orgId, inviteId });
  if (!renewed) {
    return refused(TeamRefusal.NotFound);
  }
  return done(await sendInvite(ctx, renewed.email, renewed.role, renewed.token));
}

async function inviteLink(ctx: TeamCtx): Promise<TeamResult> {
  await deleteLinkInvite(ctx.db, ctx.orgId);
  const { token } = await createInvite(ctx.writer, {
    orgId: ctx.orgId,
    email: LINK_INVITE_EMAIL,
    role: LINK_ROLE,
    invitedBy: ctx.userId,
    expiresInDays: LINK_EXPIRES_IN_DAYS
  });
  await track(ProductEvent.TeamInviteSent, { userId: ctx.userId, orgId: ctx.orgId }, { role: LINK_ROLE, via: 'link' });
  return done({ url: acceptUrl(ctx, token), role: LINK_ROLE });
}

async function targetRole(ctx: TeamCtx, userId: string): Promise<OrgRole | null> {
  return memberRole(ctx.db, { userId, orgId: ctx.orgId });
}

async function setRole(ctx: TeamCtx, actor: OrgRole, input: { userId: string; role: string }): Promise<TeamResult> {
  const current = await targetRole(ctx, input.userId);
  if (!current) {
    return refused(TeamRefusal.NotFound);
  }
  if (current === OrgRoleName.Owner) {
    return refused(TeamRefusal.OwnerProtected);
  }
  if (!isOrgRole(input.role) || !assignableRoles(actor).includes(input.role)) {
    return refused(TeamRefusal.InvalidRole);
  }

  const noSeat = needsSeat(current) ? null : await seatRefusal(ctx, actor, input.role);
  if (noSeat) {
    return noSeat;
  }

  await setMemberRole(ctx.writer, { orgId: ctx.orgId, userId: input.userId, role: input.role });
  if (needsSeat(current) !== needsSeat(input.role)) {
    await syncedOrLogged(ctx.db, ctx.orgId);
  }
  return done({ user_id: input.userId, role: input.role });
}

async function rename(ctx: TeamCtx, input: { name: string }): Promise<TeamResult> {
  const name = input.name.trim();
  if (!name || name.length > MAX_TEAM_NAME) {
    return refused(TeamRefusal.InvalidName);
  }

  await setOrgName(ctx.writer, { orgId: ctx.orgId, name });
  return done({ name });
}

async function remove(ctx: TeamCtx, userId: string): Promise<TeamResult> {
  if (userId === ctx.userId) {
    return refused(TeamRefusal.Self);
  }
  const current = await targetRole(ctx, userId);
  if (!current) {
    return refused(TeamRefusal.NotFound);
  }
  if (current === OrgRoleName.Owner) {
    return refused(TeamRefusal.OwnerProtected);
  }

  await removeMember(ctx.db, { orgId: ctx.orgId, userId });
  if (needsSeat(current)) {
    await syncedOrLogged(ctx.db, ctx.orgId);
  }
  return done({ user_id: userId });
}

async function transfer(ctx: TeamCtx, actor: OrgRole, userId: string): Promise<TeamResult> {
  if (userId === ctx.userId) {
    return refused(TeamRefusal.Self);
  }
  const target = await targetRole(ctx, userId);
  if (!target) {
    return refused(TeamRefusal.NotFound);
  }

  const addsEditor = !needsSeat(target);
  const seated = !addsEditor || !(await seatRefusal(ctx, actor, OrgRoleName.Admin));
  await handOverOrg(ctx.writer, { orgId: ctx.orgId, from: ctx.userId, to: userId, fromRole: seated ? OrgRoleName.Admin : target });
  if (addsEditor && seated) {
    await syncedOrLogged(ctx.db, ctx.orgId);
  }
  return done({ owner: userId });
}

export async function runTeamOp(ctx: TeamCtx, request: TeamRequest): Promise<TeamResult> {
  const actor = await memberRole(ctx.db, { userId: ctx.userId, orgId: ctx.orgId });
  if (!actor) {
    return refused(TeamRefusal.NotMember);
  }
  if (!can(actor, OP_ACTION[request.op])) {
    return refused(TeamRefusal.Forbidden);
  }

  switch (request.op) {
    case TeamOp.Invite:
      return invite(ctx, actor, request);
    case TeamOp.ResendInvite:
      return resend(ctx, request.inviteId);
    case TeamOp.RevokeInvite:
      await revokeInvite(ctx.db, { orgId: ctx.orgId, inviteId: request.inviteId });
      return done();
    case TeamOp.InviteLink:
      return inviteLink(ctx);
    case TeamOp.DisableInviteLink:
      await deleteLinkInvite(ctx.db, ctx.orgId);
      return done();
    case TeamOp.SetRole:
      return setRole(ctx, actor, request);
    case TeamOp.RemoveMember:
      return remove(ctx, request.userId);
    case TeamOp.Leave:
      await removeMember(ctx.db, { orgId: ctx.orgId, userId: ctx.userId });
      if (needsSeat(actor)) {
        await syncedOrLogged(ctx.db, ctx.orgId);
      }
      return done();
    case TeamOp.TransferOwnership:
      return transfer(ctx, actor, request.userId);
    case TeamOp.Rename:
      return rename(ctx, request);
  }
}
