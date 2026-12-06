import { readFileSync } from 'node:fs';
import { env } from '$env/dynamic/private';
import { keyOf } from '../cloud-env/seal';
import { envOf } from '../cloud-env/store';
import { sandboxStore } from './ledger-db';
import { sandboxProvider } from './runtime';
import type { Deps } from './service';
import { sandboxDb } from './service-db';
import { sharesDb } from './shares-db';

const DEFAULT_HOST_PACKAGE = 'feega@latest';
const DEFAULT_REGION = 'fra1';

export function sandboxDeps(): Deps | null {
  const provider = sandboxProvider();
  const secret = env.RELAY_SIGNING_SECRET;
  if (!provider || !secret) {
    return null;
  }

  const db = sandboxDb();
  const sealed = keyOf(env);

  return {
    provider,
    store: sandboxStore(db),
    shares: sharesDb(db, secret),
    env,
    projectEnv: async (projectId) => (sealed.problem === undefined ? envOf(db, sealed.key, projectId) : {}),
    nowMs: Date.now,
    host: { spec: env.SANDBOX_HOST_PACKAGE || DEFAULT_HOST_PACKAGE, ...(env.SANDBOX_HOST_TARBALL && { bytes: readFileSync(env.SANDBOX_HOST_TARBALL) }) },
    region: env.SANDBOX_REGION || DEFAULT_REGION,
    baseSnapshotId: env.SANDBOX_BASE_SNAPSHOT_ID || null
  };
}
