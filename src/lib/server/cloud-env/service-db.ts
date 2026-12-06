import type { SupabaseClient } from '@supabase/supabase-js';
import { createServiceRoleDb } from '$lib/server/db/client';
import { SERVICE_ROLE_USES } from '$lib/server/db/service-role-uses';

const ENV_PATH = 'src/lib/server/cloud-env/service-db.ts';

export function envDb(): SupabaseClient {
  const use = SERVICE_ROLE_USES.find((entry) => entry.path.startsWith(ENV_PATH));
  if (!use) {
    throw new Error(`service role use missing: ${ENV_PATH}`);
  }

  return createServiceRoleDb(use) as unknown as SupabaseClient;
}
