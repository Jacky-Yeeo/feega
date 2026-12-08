import type { SupabaseClient } from '@supabase/supabase-js';
import { createServiceRoleDb, type Db } from '$lib/server/db/client';
import { SERVICE_ROLE_USES } from '$lib/server/db/service-role-uses';
import { ProductEvent, track } from '$lib/server/product-events/track';

const UNIQUE_VIOLATION = '23505';

const REFERRALS_USE = SERVICE_ROLE_USES.find((use) => use.path.startsWith('src/lib/server/referrals/referrals.ts'))!;

export const referralsDb = (): Db => createServiceRoleDb(REFERRALS_USE);

const loose = (db: Db) => db as unknown as SupabaseClient;

export async function recordInvite(db: Db, input: { inviterId: string; orgId: string; email: string; inviteId: string }): Promise<void> {
  try {
    const { error } = await loose(db)
      .from('referrals')
      .insert({ inviter_id: input.inviterId, org_id: input.orgId, invitee_email: input.email.trim().toLowerCase(), invite_id: input.inviteId });

    if (error && error.code !== UNIQUE_VIOLATION) {
      console.warn('[referrals] invite not recorded', error.message);
    }
  } catch (e) {
    console.warn('[referrals] invite not recorded', e);
  }
}

export async function markAccepted(db: Db, input: { inviteId: string; userId: string; now?: Date }): Promise<void> {
  const { error } = await loose(db)
    .from('referrals')
    .update({ invitee_id: input.userId, accepted_at: (input.now ?? new Date()).toISOString() })
    .eq('invite_id', input.inviteId)
    .neq('inviter_id', input.userId)
    .is('accepted_at', null);

  if (error) {
    console.warn('[referrals] acceptance not recorded', error.message);
  }
}

export async function qualifyOnOpen(db: Db, userId: string, record: typeof track = track): Promise<number> {
  const { data, error } = await loose(db)
    .from('referrals')
    .update({ qualified_at: new Date().toISOString() })
    .eq('invitee_id', userId)
    .not('accepted_at', 'is', null)
    .is('qualified_at', null)
    .select('inviter_id, org_id');

  if (error) {
    console.warn('[referrals] qualification not recorded', error.message);
    return 0;
  }

  const rows = (data ?? []) as { inviter_id: string; org_id: string }[];
  for (const row of rows) {
    await record(ProductEvent.ReferralQualified, { userId, orgId: row.org_id }, { inviter_id: row.inviter_id });
  }

  return rows.length;
}

export async function qualifyReferral(userId: string): Promise<void> {
  try {
    await qualifyOnOpen(referralsDb(), userId);
  } catch (e) {
    console.warn('[referrals] qualification skipped', e);
  }
}
