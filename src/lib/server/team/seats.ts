import { SEAT_ROLES, type OrgRole } from '$lib/org-roles';
import { BILLING_PATH } from '$lib/billing-path';
import { FREE_EDITOR_SEATS } from '$lib/credit-ladder';
import { CLOUD_CURRENCY_SYMBOL, CLOUD_PRICES, CloudInterval } from '$lib/cloud-pricing';

export enum SeatPlan {
  Free = 'free',
  Paid = 'paid'
}

export const SEAT_LIMITS: Record<SeatPlan, number> = {
  [SeatPlan.Free]: FREE_EDITOR_SEATS,
  [SeatPlan.Paid]: Infinity
};

const PRICE_TEXT = `${CLOUD_CURRENCY_SYMBOL}${CLOUD_PRICES[CloudInterval.Monthly].perMonth} per editor per month, ${CLOUD_CURRENCY_SYMBOL}${CLOUD_PRICES[CloudInterval.Annual].perMonth} billed annually`;

export type SeatUse = { members: string[]; pendingInviteRoles: string[] };

const isEditor = (role: string) => SEAT_ROLES.includes(role as OrgRole);

export const editorsUsed = (use: SeatUse): number => [...use.members, ...use.pendingInviteRoles].filter(isEditor).length;

export function editorSeatsLeft(plan: SeatPlan, use: SeatUse): number {
  return SEAT_LIMITS[plan] - editorsUsed(use);
}

export function seatLimitDetail(plan: SeatPlan, editorsNeeded: number) {
  return {
    limit: SEAT_LIMITS[plan],
    editors_needed: editorsNeeded,
    upgrade_path: BILLING_PATH,
    message: `Free teams have ${SEAT_LIMITS[plan]} editor. Subscribe (${PRICE_TEXT}, ${BILLING_PATH}) to add editors, or invite as a viewer: viewers are free.`
  };
}

export const PAST_DUE_DETAIL = {
  upgrade_path: BILLING_PATH,
  message: `The team's payment is past due. Editors can be added again once it is paid (${BILLING_PATH}); viewers are free.`
};

export const BILLING_ONLY_DETAIL = {
  message: `An editor is a paid seat (${PRICE_TEXT}). Only the team owner can add one; you can invite viewers for free.`
};

export function needsSeat(role: string): boolean {
  return isEditor(role);
}
