import type { SupabaseClient } from '@supabase/supabase-js';
import { createServiceRoleDb } from '$lib/server/db/client';
import { SERVICE_ROLE_USES } from '$lib/server/db/service-role-uses';

const SCHEDULE_PATH = 'src/lib/server/site-edit/service-db.ts';

export function scheduleDb(): SupabaseClient {
  const use = SERVICE_ROLE_USES.find((entry) => entry.path.startsWith(SCHEDULE_PATH));
  if (!use) {
    throw new Error(`service role use missing: ${SCHEDULE_PATH}`);
  }

  return createServiceRoleDb(use) as unknown as SupabaseClient;
}
