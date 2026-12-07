import { Sandbox } from '@vercel/sandbox';
import { baseSetupScript } from '../src/lib/server/cloud-sandbox/bootstrap';
import { credentialsOf } from '../src/lib/server/cloud-sandbox/config';
import { SANDBOX_IMAGE, VCPUS } from '../src/lib/server/cloud-sandbox/limits';

const SETUP_TIMEOUT_MS = 10 * 60 * 1000;
const NEVER_EXPIRES = 0;
const FAILED = 1;

const credentials = credentialsOf(process.env);
const hostPackage = process.env.SANDBOX_HOST_PACKAGE;
if (!credentials || !hostPackage) {
  console.error('VERCEL_SANDBOX_* and a pinned SANDBOX_HOST_PACKAGE (feega@x.y.z) are required');
  process.exit(FAILED);
}

const box = await Sandbox.create({ image: SANDBOX_IMAGE, resources: { vcpus: VCPUS }, timeout: SETUP_TIMEOUT_MS, region: process.env.SANDBOX_REGION || 'fra1', ...credentials } as never);

try {
  const done = await box.runCommand({ cmd: 'bash', args: ['-c', baseSetupScript(hostPackage)] });
  if (done.exitCode !== 0) {
    throw new Error(await done.stderr());
  }

  const snapshot = await box.snapshot({ expiration: NEVER_EXPIRES });
  console.log(`SANDBOX_BASE_SNAPSHOT_ID=${snapshot.snapshotId}`);

  const previous = process.env.SANDBOX_BASE_SNAPSHOT_ID;
  if (previous && previous !== snapshot.snapshotId) {
    console.log(`After the env var is updated and the new base is verified, delete the old one:\n  vercel sandbox snapshots delete ${previous}`);
  }
} catch (error) {
  await box.stop().catch(() => undefined);
  throw error;
}
