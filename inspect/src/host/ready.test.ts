import { describe, expect, it } from 'vitest';
import { Failure, FailureAction } from './dev-output';
import { until, type Probes, type Watched } from './ready';

const PLANNED = 5173;
const FALLBACK = 5174;

const alive = { exitCode: null } as { exitCode: number | null };

function probes(listeningOn: number[], ours: number[]): Probes {
  let tick = 0;
  return {
    listening: async (port) => listeningOn.includes(port),
    ours: async (port) => ours.includes(port),
    wait: () => Promise.resolve(),
    now: () => (tick += 1),
    timeoutMs: 50
  };
}

describe('the url the preview opens', () => {
  it('is the one the dev server prints when a stranger holds the planned port', async () => {
    const seen: Watched = { url: `http://localhost:${FALLBACK}/`, failed: null };
    const ready = await until(PLANNED, alive, seen, probes([PLANNED, FALLBACK], [FALLBACK]));
    expect(ready).toBe(`http://localhost:${FALLBACK}/`);
  });

  it('is never a stranger on the planned port while the dev server prints nothing yet', async () => {
    const seen: Watched = { url: null, failed: null };
    const ready = await until(PLANNED, alive, seen, probes([PLANNED], []));
    expect(ready).toBeNull();
  });

  it('is the planned port when our own server listens there and prints nothing', async () => {
    const seen: Watched = { url: null, failed: null };
    const ready = await until(PLANNED, alive, seen, probes([PLANNED], [PLANNED]));
    expect(ready).toBe(`http://127.0.0.1:${PLANNED}/`);
  });
});

describe('a warning that looks like a failure', () => {
  const warning = { failure: Failure.MissingModule, line: "Cannot find module 'data:text/javascript;base64,AAAA'", message: 'A dependency is missing', action: FailureAction.Install };

  it('does not stop a dev server that goes on to listen', async () => {
    const seen: Watched = { url: `http://localhost:${FALLBACK}/`, failed: warning };
    const ready = await until(PLANNED, alive, seen, probes([FALLBACK], [FALLBACK]));
    expect(ready).toBe(`http://localhost:${FALLBACK}/`);
  });

  it('is the failure once the dev server has exited', async () => {
    const seen: Watched = { url: null, failed: warning };
    const ready = await until(PLANNED, { exitCode: 1 }, seen, probes([], []));
    expect(ready).toBe(warning);
  });

  it('is the failure when the dev server never listens', async () => {
    const seen: Watched = { url: null, failed: warning };
    const ready = await until(PLANNED, alive, seen, probes([], []));
    expect(ready).toBe(warning);
  });
});

describe('a failure the dev server cannot recover from', () => {
  const FATAL_GRACE_MS = 30_000;
  const fatal = { failure: Failure.NeedsEnv, line: 'Invalid environment variables', message: 'The app needs environment variables', action: FailureAction.ShowLogs };

  const ticking = (timeoutMs: number) => {
    const clock = { now: 0 };
    const probe: Probes = { listening: async () => false, ours: async () => false, wait: async () => void (clock.now += 1000), now: () => clock.now, timeoutMs };

    return { clock, probe };
  };

  it('ends the wait once it has stood for the grace period with nothing listening, not at the full budget', async () => {
    const { clock, probe } = ticking(300_000);

    expect(await until(PLANNED, alive, { url: null, failed: fatal }, probe)).toBe(fatal);
    expect(clock.now).toBeLessThanOrEqual(FATAL_GRACE_MS + 2000);
  });

  it('waits the whole budget for a failure that may recover', async () => {
    const { clock, probe } = ticking(100_000);

    await until(PLANNED, alive, { url: null, failed: { ...fatal, failure: Failure.MissingModule } }, probe);

    expect(clock.now).toBeGreaterThanOrEqual(100_000);
  });

  it('still returns the app when it comes up within the grace period', async () => {
    const seen: Watched = { url: `http://localhost:${FALLBACK}/`, failed: fatal };

    expect(await until(PLANNED, alive, seen, probes([FALLBACK], [FALLBACK]))).toBe(`http://localhost:${FALLBACK}/`);
  });
});
