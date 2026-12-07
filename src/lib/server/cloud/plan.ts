import type { SupabaseClient } from '@supabase/supabase-js';
import { env } from '$env/dynamic/private';
import { OrgRoleName, type OrgRole } from '$lib/org-roles';
import type { Db } from '$lib/server/db/client';
import { cloudSeatCount } from '$lib/server/stripe';
import { editorCount } from '$lib/server/team/seat-billing';
import type { Allowance } from '$lib/server/cloud-sandbox/abuse';
import { Visibility } from './sessions';

export enum PlanState {
  SoloFree = 'solo_free',
  TeamUnpaid = 'team_unpaid',
  TeamPaid = 'team_paid',
  Bypass = 'bypass'
}

export enum CloudAction {
  UseCloud = 'use_cloud',
  ShareLink = 'share_link',
  ShareOrg = 'share_org',
  AddEditor = 'add_editor',
  ClientPreview = 'client_preview'
}

export enum Who {
  Everyone = 'everyone',
  Owner = 'owner',
  Nobody = 'nobody'
}

export enum PlanRefusal {
  SeatsRequired = 'seats_required',
  TeamRequired = 'team_required',
  CloudRequired = 'cloud_required'
}

export type Plan = { state: PlanState; editors: number; seats: number };

const { Everyone, Owner, Nobody } = Who;

export const PLAN_RULES: Record<PlanState, Record<CloudAction, Who>> = {
  [PlanState.SoloFree]: { [CloudAction.UseCloud]: Everyone, [CloudAction.ShareLink]: Nobody, [CloudAction.ShareOrg]: Nobody, [CloudAction.AddEditor]: Nobody, [CloudAction.ClientPreview]: Nobody },
  [PlanState.TeamUnpaid]: { [CloudAction.UseCloud]: Owner, [CloudAction.ShareLink]: Nobody, [CloudAction.ShareOrg]: Nobody, [CloudAction.AddEditor]: Nobody, [CloudAction.ClientPreview]: Nobody },
  [PlanState.TeamPaid]: { [CloudAction.UseCloud]: Everyone, [CloudAction.ShareLink]: Everyone, [CloudAction.ShareOrg]: Everyone, [CloudAction.AddEditor]: Owner, [CloudAction.ClientPreview]: Everyone },
  [PlanState.Bypass]: { [CloudAction.UseCloud]: Everyone, [CloudAction.ShareLink]: Everyone, [CloudAction.ShareOrg]: Everyone, [CloudAction.AddEditor]: Everyone, [CloudAction.ClientPreview]: Everyone }
};

const FREE_SANDBOX: Allowance = { concurrentPerUser: 1, concurrentPerOrg: 2, dailyHoursPerUser: 4, skipsAccountAge: false, onCloudPlan: false };
const PAID_SANDBOX: Allowance = { concurrentPerUser: 2, concurrentPerOrg: 5, dailyHoursPerUser: 12, skipsAccountAge: true, onCloudPlan: true };

export const SANDBOX_ALLOWANCE: Record<PlanState, Allowance> = {
  [PlanState.SoloFree]: FREE_SANDBOX,
  [PlanState.TeamUnpaid]: FREE_SANDBOX,
  [PlanState.TeamPaid]: PAID_SANDBOX,
  [PlanState.Bypass]: { concurrentPerUser: 5, concurrentPerOrg: 20, dailyHoursPerUser: 24, skipsAccountAge: true, onCloudPlan: true }
};

const REFUSAL_OF: Record<CloudAction, PlanRefusal> = {
  [CloudAction.UseCloud]: PlanRefusal.SeatsRequired,
  [CloudAction.ShareLink]: PlanRefusal.SeatsRequired,
  [CloudAction.ShareOrg]: PlanRefusal.TeamRequired,
  [CloudAction.AddEditor]: PlanRefusal.SeatsRequired,
  [CloudAction.ClientPreview]: PlanRefusal.CloudRequired
};

export const SHARE_ACTION: Record<Visibility, CloudAction> = {
  [Visibility.Link]: CloudAction.ShareLink,
  [Visibility.Org]: CloudAction.ShareOrg
};

const SEPARATOR = ',';
const NO_SEATS = 0;
const FREE_EDITORS = 1;

const SEATS_OF: Record<PlanState, (seats: number) => number> = {
  [PlanState.SoloFree]: () => NO_SEATS,
  [PlanState.TeamUnpaid]: () => NO_SEATS,
  [PlanState.TeamPaid]: (seats) => seats,
  [PlanState.Bypass]: () => Infinity
};

export function cloudOrgIds(): ReadonlySet<string> {
  const listed = (env.CLOUD_ORG_IDS ?? '').split(SEPARATOR).map((id) => id.trim());

  return new Set(listed.filter(Boolean));
}

export const isBypassOrg = (orgId: string): boolean => cloudOrgIds().has(orgId);

function cloudPriceIds(): string[] {
  return [env.STRIPE_PRICE_CLOUD_MONTHLY, env.STRIPE_PRICE_CLOUD_ANNUAL].filter((id): id is string => Boolean(id));
}

export async function cloudSeats(db: SupabaseClient, orgId: string): Promise<number> {
  if (isBypassOrg(orgId)) {
    return Infinity;
  }

  const priceIds = cloudPriceIds();
  if (!priceIds.length) {
    return NO_SEATS;
  }

  const { data } = await db.from('orgs').select('stripe_customer_id').eq('id', orgId).maybeSingle();
  const customerId = (data as { stripe_customer_id: string | null } | null)?.stripe_customer_id;
  if (!customerId) {
    return NO_SEATS;
  }

  return cloudSeatCount(customerId, priceIds);
}

export function planStateOf(input: { bypass: boolean; editors: number; seats: number }): PlanState {
  if (input.bypass) {
    return PlanState.Bypass;
  }
  if (input.seats > NO_SEATS) {
    return PlanState.TeamPaid;
  }

  return input.editors > FREE_EDITORS ? PlanState.TeamUnpaid : PlanState.SoloFree;
}

export async function planOf(db: SupabaseClient, orgId: string): Promise<Plan> {
  const editors = await editorCount(db as unknown as Db, orgId);
  const seats = await cloudSeats(db, orgId);
  const state = planStateOf({ bypass: isBypassOrg(orgId), editors, seats });

  return { state, editors, seats: Number.isFinite(seats) ? seats : NO_SEATS };
}

export function allows(plan: Plan, action: CloudAction, role: OrgRole): boolean {
  const who = PLAN_RULES[plan.state][action];

  return who === Everyone || (who === Owner && role === OrgRoleName.Owner);
}

export function refusalFor(plan: Plan, action: CloudAction, role: OrgRole): PlanRefusal | null {
  return allows(plan, action, role) ? null : REFUSAL_OF[action];
}

export const paidSeats = (plan: Plan): number => SEATS_OF[plan.state](plan.seats);
