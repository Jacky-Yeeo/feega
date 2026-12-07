import { sandboxStore } from '$lib/server/cloud-sandbox/ledger-db';
import { sandboxProvider } from '$lib/server/cloud-sandbox/runtime';
import { sandboxDb } from '$lib/server/cloud-sandbox/service-db';
import type { AbusePort } from './sandbox-abuse';

export function liveAbuse(): AbusePort {
  const db = sandboxDb();
  const store = sandboxStore(db);

  return {
    flags: store.flags,
    recent: store.recent,
    resolve: store.resolve,
    sessionsSince: store.allSessionsSince,
    reconcilesSince: store.reconcilesSince,
    snapshots: async () => (await sandboxProvider()?.snapshots()) ?? [],
    emailOf: async (userId) => {
      const { data } = await db.from('profiles').select('email').eq('id', userId).maybeSingle();

      return (data as { email: string | null } | null)?.email ?? null;
    }
  };
}
