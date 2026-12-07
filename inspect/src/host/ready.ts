import { isFatal, type Failed } from './dev-output';

export type Watched = { url: string | null; failed: Failed | null };

export type Patience = { everyMs: number; still: (elapsedMs: number) => void };

export type Probes = {
  listening: (port: number) => Promise<boolean>;
  ours: (port: number) => Promise<boolean>;
  wait: () => Promise<void>;
  now: () => number;
  timeoutMs: number;
  patience?: Patience;
};

const HOST = '127.0.0.1';
export const FATAL_GRACE_MS = 30_000;

export const portOf = (url: string) => Number(new URL(url).port) || 80;

export async function until(port: number, child: { exitCode: number | null }, seen: Watched, probes: Probes): Promise<string | Failed | null> {
  const begun = probes.now();
  const end = begun + probes.timeoutMs;
  let reports = 0;
  let failedAt: number | null = null;
  while (probes.now() < end && child.exitCode === null) {
    const printed = seen.url;
    if (printed && (await probes.listening(portOf(printed)))) {
      return printed;
    }
    if (await probes.ours(port)) {
      return `http://${HOST}:${port}/`;
    }
    failedAt ??= seen.failed && isFatal(seen.failed) ? probes.now() : null;
    if (failedAt !== null && probes.now() - failedAt >= FATAL_GRACE_MS) {
      return seen.failed;
    }
    await probes.wait();
    const waited = probes.now() - begun;
    if (probes.patience && waited >= probes.patience.everyMs * (reports + 1)) {
      reports += 1;
      probes.patience.still(probes.patience.everyMs * reports);
    }
  }
  return seen.failed;
}
