import type { Db } from '$lib/server/db/client';
import { isTourStatus, type TourStatus } from '$lib/onboarding/tour';

export async function tourSeen(db: Db, userId: string): Promise<boolean> {
  const { data } = await db.from('profiles').select('onboarding_status').eq('id', userId).maybeSingle();

  return isTourStatus(data?.onboarding_status);
}

export async function saveTour(db: Db, userId: string, status: TourStatus): Promise<void> {
  const { error } = await db.from('profiles').update({ onboarding_status: status }).eq('id', userId);

  if (error) {
    throw new Error(`onboarding_status: ${error.message}`);
  }
}
