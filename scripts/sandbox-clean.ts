import { credentialsOf } from '../src/lib/server/cloud-sandbox/config';
import { leftoverOf, staleSnapshot } from '../src/lib/server/cloud-sandbox/leftovers';
import { realSdk } from '../src/lib/server/cloud-sandbox/sdk';
import { vercelProvider } from '../src/lib/server/cloud-sandbox/vercel-provider';

const FAILED = 1;
const APPLY_FLAG = '--apply';

const credentials = credentialsOf(process.env);
if (!credentials) {
  console.error('VERCEL_SANDBOX_* are required');
  process.exit(FAILED);
}

const apply = process.argv.includes(APPLY_FLAG);
const baseId = process.env.SANDBOX_BASE_SNAPSHOT_ID || null;
const nowMs = Date.now();
const provider = vercelProvider({ sdk: realSdk(credentials), credentials, region: process.env.SANDBOX_REGION || 'fra1' });

console.log(apply ? 'Deleting.' : `Dry run. Pass ${APPLY_FLAG} to delete.`);

for (const box of await provider.all()) {
  const leftover = leftoverOf(box, { nowMs });
  if (!leftover) {
    continue;
  }

  console.log(`sandbox ${box.name} (${leftover})`);
  apply && (await provider.remove(box.name));
}

for (const snapshot of await provider.snapshots()) {
  if (!staleSnapshot(snapshot, { nowMs, baseId })) {
    continue;
  }

  console.log(`snapshot ${snapshot.id} (${snapshot.sizeBytes} bytes)`);
  apply && (await provider.dropSnapshot(snapshot.id));
}
