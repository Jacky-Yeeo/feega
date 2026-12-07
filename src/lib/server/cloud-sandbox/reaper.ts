import { anomaliesOf } from './anomaly';
import { ALERT_RUNNING_MS, DAY_WINDOW_MS, HOUR_MS, IDLE_DELETE_MS, IDLE_WINDOW_MS, MAX_SESSION_MS, REAP_GRACE_MS, SANDBOX_TIMEOUT_MS, STUCK_MS } from './limits';
import { NotReady, type SandboxRow } from './ledger-db';
import { leftoverOf, staleSnapshot } from './leftovers';
import { RunState, type ProviderView } from './provider';
import { ReconcileAction } from './reconcile';
import { StopCause, StopResult, closeRow, fail, headroom, noteReconcile, stopSandbox, type Deps } from './service';
import { SandboxState, isLive } from './states';

export type Tally = { closed: number; stopped: number; failed: number; capped: number; orphans: number; strays: number; expired: number; idle: number; errors: number; deleted: number; flagged: number; snapshots: number; held: number; leftovers: number };

enum Verdict {
  Keep = 'keep',
  Close = 'close',
  Fail = 'fail',
  Expire = 'expire',
  Overdue = 'overdue',
  Cap = 'cap',
  Idle = 'idle',
  Restop = 'restop',
  Orphan = 'orphan',
  Stray = 'stray'
}

type Acting = Exclude<Verdict, Verdict.Keep>;

const TAG_APP = { app: 'feega-sandbox' };
const FAILED_STAGE_STUCK = 'stuck';

const GONE: ReadonlySet<RunState> = new Set([RunState.Stopped, RunState.Missing, RunState.Failed]);
const BILLING: ReadonlySet<RunState> = new Set([RunState.Running, RunState.Pending]);
const BUILDING: ReadonlySet<SandboxState> = new Set([SandboxState.Creating, SandboxState.Installing, SandboxState.Starting]);
const SERVING: ReadonlySet<SandboxState> = new Set([SandboxState.Running, SandboxState.Warning]);

type Case = { row: SandboxRow; view: ProviderView; nowMs: number; overCap: boolean };

const startOf = (row: SandboxRow) => row.startedAtMs ?? row.createdAtMs;

const lastLifeOf = (row: SandboxRow) => Math.max(row.lastActivityAtMs ?? 0, startOf(row));

const RULES: { when: (input: Case) => boolean; verdict: Verdict }[] = [
  { when: ({ view }) => GONE.has(view.state), verdict: Verdict.Close },
  { when: ({ row, nowMs }) => BUILDING.has(row.state) && nowMs - startOf(row) > STUCK_MS, verdict: Verdict.Fail },
  { when: ({ row, nowMs }) => SERVING.has(row.state) && nowMs - startOf(row) > MAX_SESSION_MS, verdict: Verdict.Expire },
  { when: ({ row, nowMs }) => SERVING.has(row.state) && nowMs > (row.deadlineAtMs ?? 0) + REAP_GRACE_MS, verdict: Verdict.Overdue },
  { when: ({ row, overCap }) => SERVING.has(row.state) && overCap, verdict: Verdict.Cap },
  { when: ({ row, nowMs }) => SERVING.has(row.state) && nowMs - lastLifeOf(row) > IDLE_WINDOW_MS + REAP_GRACE_MS, verdict: Verdict.Idle },
  { when: ({ row, view }) => row.state === SandboxState.Stopping && BILLING.has(view.state), verdict: Verdict.Restop }
];

type Found = { row: SandboxRow | null; view: ProviderView };

const STRAY_RULES: { when: (input: Found) => boolean; verdict: Verdict }[] = [
  { when: ({ row }) => row === null, verdict: Verdict.Orphan },
  { when: ({ row, view }) => row !== null && !isLive(row.state) && BILLING.has(view.state), verdict: Verdict.Stray }
];

const verdictOf = (input: Case): Verdict => RULES.find((rule) => rule.when(input))?.verdict ?? Verdict.Keep;

const strayOf = (input: Found): Verdict => STRAY_RULES.find((rule) => rule.when(input))?.verdict ?? Verdict.Keep;

const empty = (): Tally => ({ closed: 0, stopped: 0, failed: 0, capped: 0, orphans: 0, strays: 0, expired: 0, idle: 0, errors: 0, deleted: 0, flagged: 0, snapshots: 0, held: 0, leftovers: 0 });

const OUTCOME: Record<Acting, { tally: keyof Tally; action: ReconcileAction; reason: string }> = {
  [Verdict.Close]: { tally: 'closed', action: ReconcileAction.Close, reason: 'provider already stopped it' },
  [Verdict.Fail]: { tally: 'failed', action: ReconcileAction.FailStuck, reason: 'did not finish booting' },
  [Verdict.Expire]: { tally: 'expired', action: ReconcileAction.StopExpired, reason: 'past the maximum lifetime' },
  [Verdict.Overdue]: { tally: 'stopped', action: ReconcileAction.StopOverdue, reason: 'past its deadline' },
  [Verdict.Cap]: { tally: 'capped', action: ReconcileAction.StopCapped, reason: 'org over its cap' },
  [Verdict.Idle]: { tally: 'idle', action: ReconcileAction.StopIdle, reason: 'no activity inside the idle window' },
  [Verdict.Restop]: { tally: 'stopped', action: ReconcileAction.RestopParked, reason: 'stuck stopping while still running' },
  [Verdict.Orphan]: { tally: 'orphans', action: ReconcileAction.RemoveOrphan, reason: 'no row knows it' },
  [Verdict.Stray]: { tally: 'strays', action: ReconcileAction.StopStray, reason: 'running while its row is not live' }
};

const ACT: Record<Acting, (deps: Deps, row: SandboxRow, name: string) => Promise<unknown>> = {
  [Verdict.Close]: (deps, row) => closeRow(deps, row),
  [Verdict.Fail]: (deps, row) => fail(deps, row, FAILED_STAGE_STUCK),
  [Verdict.Expire]: (deps, row) => stopSandbox(deps, row, StopCause.Expired),
  [Verdict.Overdue]: (deps, row) => stopSandbox(deps, row, StopCause.Overdue),
  [Verdict.Cap]: (deps, row) => stopSandbox(deps, row, StopCause.Capped),
  [Verdict.Idle]: (deps, row) => stopSandbox(deps, row, StopCause.Idle),
  [Verdict.Restop]: (deps, row) => stopSandbox(deps, row, StopCause.Restop),
  [Verdict.Orphan]: (deps, _row, name) => deps.provider.remove(name),
  [Verdict.Stray]: (deps, row) => stopSandbox(deps, row, StopCause.Stray)
};

async function keepAlive(deps: Deps, row: SandboxRow): Promise<void> {
  const view = await deps.provider.extend(row.providerName, SANDBOX_TIMEOUT_MS);

  await deps.store.patch(row.id, [row.state], { deadlineAtMs: view.deadlineMs });
}

async function settle(deps: Deps, tally: Tally, verdict: Acting, row: SandboxRow | null, name: string): Promise<void> {
  const { tally: key, action, reason } = OUTCOME[verdict];

  const done = await ACT[verdict](deps, row as SandboxRow, name);
  if (done === StopResult.Unsaved) {
    console.warn(JSON.stringify({ event: 'sandbox_held_unsaved', providerName: name, verdict }));
    tally.held++;
    await keepAlive(deps, row as SandboxRow);

    return;
  }

  await noteReconcile(deps, action, { row, providerName: name }, reason);
  tally[key]++;
}

async function attempt(tally: Tally, name: string, work: () => Promise<void>): Promise<void> {
  try {
    await work();
  } catch (error) {
    tally.errors++;
    console.error(JSON.stringify({ event: 'sandbox_reap_error', providerName: name, message: error instanceof Error ? error.message : String(error) }));
  }
}

async function flagAnomalies(deps: Deps): Promise<number> {
  const nowMs = deps.nowMs();
  const uses = await deps.store.usageSince(nowMs - DAY_WINDOW_MS - MAX_SESSION_MS);
  const resolved = await deps.store.resolvedSince(nowMs - DAY_WINDOW_MS);
  let flagged = 0;

  for (const one of anomaliesOf(uses, nowMs, resolved)) {
    flagged += Number(await deps.store.flag(one.subject, one.id, one.reason, nowMs));
  }

  return flagged;
}

async function flagWhereReady(deps: Deps): Promise<number> {
  try {
    return await flagAnomalies(deps);
  } catch (error) {
    if (error instanceof NotReady) {
      return 0;
    }
    throw error;
  }
}

function warnLong(row: SandboxRow, nowMs: number): void {
  if (SERVING.has(row.state) && nowMs - startOf(row) > ALERT_RUNNING_MS) {
    console.error(JSON.stringify({ event: 'sandbox_running_long', providerName: row.providerName, hours: Math.round(((nowMs - startOf(row)) / HOUR_MS) * 10) / 10 }));
  }
}

async function reapLive(deps: Deps, tally: Tally, nowMs: number): Promise<Set<string>> {
  const capped = new Map<string, boolean>();
  const seen = new Set<string>();

  for (const row of await deps.store.live()) {
    seen.add(row.providerName);

    await attempt(tally, row.providerName, async () => {
      const view = await deps.provider.view(row.providerName);
      if (!capped.has(row.orgId)) {
        capped.set(row.orgId, (await headroom(deps, row.orgId)) !== null);
      }

      const verdict = verdictOf({ row, view, nowMs, overCap: capped.get(row.orgId) ?? false });
      if (verdict === Verdict.Keep) {
        warnLong(row, nowMs);
        row.shareSessionId && SERVING.has(row.state) && (await deps.shares.touch(row.shareSessionId, nowMs));

        return;
      }

      await settle(deps, tally, verdict, row, row.providerName);
    });
  }

  return seen;
}

async function reapStrays(deps: Deps, tally: Tally, seen: Set<string>): Promise<void> {
  for (const name of await deps.provider.tagged(TAG_APP)) {
    if (seen.has(name)) {
      continue;
    }

    await attempt(tally, name, async () => {
      const found = { row: await deps.store.byName(name), view: await deps.provider.view(name) };
      const verdict = strayOf(found);
      if (verdict !== Verdict.Keep) {
        await settle(deps, tally, verdict as Acting, found.row, name);
      }
    });
  }
}

async function reapIdle(deps: Deps, tally: Tally, nowMs: number): Promise<void> {
  for (const row of await deps.store.idle(nowMs - IDLE_DELETE_MS)) {
    await attempt(tally, row.providerName, async () => {
      await deps.provider.remove(row.providerName);
      await deps.store.move(row.id, [SandboxState.Stopped], SandboxState.Deleted);
      await noteReconcile(deps, ReconcileAction.DeleteIdle, { row, providerName: row.providerName }, 'idle for the retention period');
      tally.deleted++;
    });
  }
}

async function reapSnapshots(deps: Deps, tally: Tally, nowMs: number): Promise<void> {
  const baseId = deps.baseSnapshotId ?? null;

  for (const snapshot of await deps.provider.snapshots()) {
    if (!staleSnapshot(snapshot, { nowMs, baseId })) {
      continue;
    }

    await attempt(tally, snapshot.id, async () => {
      await deps.provider.dropSnapshot(snapshot.id);
      await noteReconcile(deps, ReconcileAction.DeleteSnapshot, { row: null, providerName: snapshot.id }, 'only the base snapshot is kept');
      tally.snapshots++;
    });
  }
}

async function reapLeftovers(deps: Deps, tally: Tally, nowMs: number, seen: Set<string>): Promise<void> {
  for (const box of await deps.provider.all()) {
    const leftover = seen.has(box.name) ? null : leftoverOf(box, { nowMs });
    if (!leftover) {
      continue;
    }

    await attempt(tally, box.name, async () => {
      await deps.provider.remove(box.name);
      await noteReconcile(deps, ReconcileAction.RemoveLeftover, { row: null, providerName: box.name }, leftover);
      tally.leftovers++;
    });
  }
}

export async function reap(deps: Deps): Promise<Tally> {
  const tally = empty();
  const nowMs = deps.nowMs();

  const seen = await reapLive(deps, tally, nowMs);
  await reapStrays(deps, tally, seen);
  await attempt(tally, 'leftovers', () => reapLeftovers(deps, tally, nowMs, seen));
  await reapIdle(deps, tally, nowMs);
  await attempt(tally, 'snapshots', () => reapSnapshots(deps, tally, nowMs));
  tally.flagged = await flagWhereReady(deps);

  return tally;
}

export async function stopAll(deps: Deps): Promise<{ stopped: number }> {
  const names = await deps.provider.tagged(TAG_APP);

  for (const name of names) {
    await deps.provider.stop(name);
  }
  const rows = await deps.store.live().catch((error: unknown) => {
    if (error instanceof NotReady) {
      return [];
    }
    throw error;
  });
  for (const row of rows.filter((one) => isLive(one.state))) {
    await closeRow(deps, row);
  }

  return { stopped: names.length };
}
