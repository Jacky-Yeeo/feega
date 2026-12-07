import { runningCost, snapshotMicrosPerMonth } from '$lib/server/cloud-sandbox/cost';
import type { SandboxRow } from '$lib/server/cloud-sandbox/ledger-db';
import { ALERT_RUNNING_MS, HOUR_MS, SNAPSHOT_ALERT_BYTES } from '$lib/server/cloud-sandbox/limits';
import type { ProviderSnapshot } from '$lib/server/cloud-sandbox/provider';
import { ORPHAN_ACTIONS, type ReconcileRow } from '$lib/server/cloud-sandbox/reconcile';
import { SandboxState } from '$lib/server/cloud-sandbox/states';

export type SpendSession = { startedAtMs: number; stoppedAtMs: number | null; costMicros: number };

export type Spend = { hours: number; costMicros: number };

export type LongRunning = { id: string; repo: string; hours: number };

export type SandboxStats = {
  today: Spend;
  week: Spend;
  orphansToday: number;
  orphansWeek: number;
  overTwoHours: LongRunning[];
  stopFailed: number;
  alert: boolean;
  recent: ReconcileRow[];
};

export type SnapshotStats = { count: number; gigabytes: number; monthlyMicros: number; alert: boolean };

type Input = { sessions: SpendSession[]; reconciles: ReconcileRow[]; rows: SandboxRow[]; nowMs: number };

const BYTES_PER_GB = 1_000_000_000;
const DAY_MS = 24 * HOUR_MS;
const WEEK_MS = 7 * DAY_MS;
const RECENT_ACTIONS = 20;
const STAGE_STOP_FAILED = 'stop_failed';
const SERVING: ReadonlySet<SandboxState> = new Set([SandboxState.Running, SandboxState.Warning]);

const startOfDay = (nowMs: number) => nowMs - (nowMs % DAY_MS);

function spendSince(sessions: SpendSession[], fromMs: number, nowMs: number): Spend {
  const inside = sessions.filter((one) => (one.stoppedAtMs ?? nowMs) > fromMs);
  const ms = inside.reduce((sum, one) => sum + (one.stoppedAtMs ?? nowMs) - Math.max(one.startedAtMs, fromMs), 0);
  const costMicros = inside.filter((one) => one.startedAtMs >= fromMs).reduce((sum, one) => sum + (one.stoppedAtMs === null ? runningCost(one, nowMs) : one.costMicros), 0);

  return { hours: ms / HOUR_MS, costMicros };
}

const orphansSince = (reconciles: ReconcileRow[], fromMs: number) => reconciles.filter((one) => ORPHAN_ACTIONS.has(one.action) && one.atMs >= fromMs).length;

export function sandboxStatsOf({ sessions, reconciles, rows, nowMs }: Input): SandboxStats {
  const dayMs = startOfDay(nowMs);
  const weekMs = nowMs - WEEK_MS;
  const overTwoHours = rows
    .filter((row) => SERVING.has(row.state) && nowMs - (row.startedAtMs ?? row.createdAtMs) > ALERT_RUNNING_MS)
    .map((row) => ({ id: row.id, repo: row.repo, hours: (nowMs - (row.startedAtMs ?? row.createdAtMs)) / HOUR_MS }));
  const stopFailed = rows.filter((row) => row.state === SandboxState.Failed && row.failedStage === STAGE_STOP_FAILED).length;
  const orphansToday = orphansSince(reconciles, dayMs);

  return {
    today: spendSince(sessions, dayMs, nowMs),
    week: spendSince(sessions, weekMs, nowMs),
    orphansToday,
    orphansWeek: orphansSince(reconciles, weekMs),
    overTwoHours,
    stopFailed,
    alert: overTwoHours.length > 0 || stopFailed > 0 || orphansToday > 0,
    recent: [...reconciles].sort((a, b) => b.atMs - a.atMs).slice(0, RECENT_ACTIONS)
  };
}

export function snapshotStatsOf(snapshots: ProviderSnapshot[]): SnapshotStats {
  const bytes = snapshots.reduce((sum, one) => sum + one.sizeBytes, 0);

  return { count: snapshots.length, gigabytes: bytes / BYTES_PER_GB, monthlyMicros: snapshotMicrosPerMonth(bytes), alert: bytes > SNAPSHOT_ALERT_BYTES };
}
