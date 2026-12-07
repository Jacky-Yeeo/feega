import { describe, expect, it } from 'vitest';
import type { SandboxRow } from '$lib/server/cloud-sandbox/ledger-db';
import { SandboxState } from '$lib/server/cloud-sandbox/states';
import { ReconcileAction } from '$lib/server/cloud-sandbox/reconcile';
import { snapshotStatsOf, sandboxStatsOf } from './sandbox-stats';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 11, 6, 12, 0, 0);
const MIDNIGHT = Date.UTC(2026, 11, 6, 0, 0, 0);

const session = (startedAtMs: number, stoppedAtMs: number | null, costMicros: number) => ({ startedAtMs, stoppedAtMs, costMicros });
const action = (kind: ReconcileAction, atMs: number) => ({ id: `${kind}-${atMs}`, action: kind, providerName: 'fs-x', reason: 'r', atMs });
const row = (over: Partial<SandboxRow>): SandboxRow => ({ id: 'row-1', orgId: 'org', projectId: 'p', providerName: 'fs-x', region: 'fra1', repo: 'acme/shop', shareSessionId: null, state: SandboxState.Running, failedStage: null, baseSha: null, lockHash: null, hostVersion: 'feega@1', providerSessionId: null, createdBy: 'ada', createdAtMs: NOW - 3 * HOUR, startedAtMs: NOW - 3 * HOUR, stoppedAtMs: null, lastActivityAtMs: null, lastActivityBy: null, deadlineAtMs: null, snapshotBytes: null, ...over });

describe('the sandbox stats', () => {
  it('sums the hours and the cost of today since midnight UTC and of the last seven days', () => {
    const stats = sandboxStatsOf({
      sessions: [session(MIDNIGHT + HOUR, MIDNIGHT + 3 * HOUR, 200), session(NOW - 3 * DAY, NOW - 3 * DAY + HOUR, 50), session(NOW - 9 * DAY, NOW - 9 * DAY + HOUR, 999)],
      reconciles: [],
      rows: [],
      nowMs: NOW
    });

    expect(stats.today).toEqual({ hours: 2, costMicros: 200 });
    expect(stats.week).toEqual({ hours: 3, costMicros: 250 });
  });

  it('counts a session that is still running up to now, at its running cost', () => {
    const stats = sandboxStatsOf({ sessions: [session(NOW - 2 * HOUR, null, 0)], reconciles: [], rows: [], nowMs: NOW });

    expect(stats.today.hours).toBe(2);
    expect(stats.today.costMicros).toBeGreaterThan(0);
  });

  it('counts the orphans it stopped today and in the week', () => {
    const stats = sandboxStatsOf({
      sessions: [],
      reconciles: [action(ReconcileAction.StopStray, NOW - HOUR), action(ReconcileAction.RemoveOrphan, NOW - 2 * DAY), action(ReconcileAction.Close, NOW - HOUR), action(ReconcileAction.StopStray, NOW - 10 * DAY)],
      rows: [],
      nowMs: NOW
    });

    expect(stats.orphansToday).toBe(1);
    expect(stats.orphansWeek).toBe(2);
  });

  it('flags a sandbox running over two hours, and one that would not stop', () => {
    const stats = sandboxStatsOf({
      sessions: [],
      reconciles: [],
      rows: [row({ id: 'long', startedAtMs: NOW - 2 * HOUR - 1 }), row({ id: 'short', startedAtMs: NOW - HOUR }), row({ id: 'bad', state: SandboxState.Failed, failedStage: 'stop_failed' })],
      nowMs: NOW
    });

    expect(stats.overTwoHours.map((one) => one.id)).toEqual(['long']);
    expect(stats.stopFailed).toBe(1);
    expect(stats.alert).toBe(true);
  });

  it('raises no alert when nothing is long, stuck or orphaned today', () => {
    const stats = sandboxStatsOf({ sessions: [], reconciles: [], rows: [row({ startedAtMs: NOW - HOUR })], nowMs: NOW });

    expect(stats.alert).toBe(false);
  });

  it('lists the latest actions first, at most twenty', () => {
    const many = Array.from({ length: 30 }, (_, index) => action(ReconcileAction.Close, NOW - index * 1000));

    const stats = sandboxStatsOf({ sessions: [], reconciles: many, rows: [], nowMs: NOW });

    expect(stats.recent).toHaveLength(20);
    expect(stats.recent[0].atMs).toBe(NOW);
  });
});

describe('the snapshot storage stats', () => {
  const GB = 1_000_000_000;
  const snap = (sizeBytes: number) => ({ id: `s${sizeBytes}`, sizeBytes, createdAtMs: NOW, expiresAtMs: null });

  it('counts the live snapshots, their gigabytes and what a month of storage costs', () => {
    const stats = snapshotStatsOf([snap(2 * GB), snap(GB)]);

    expect(stats).toEqual({ count: 2, gigabytes: 3, monthlyMicros: 240_000, alert: false });
  });

  it('alerts above five gigabytes, not at five', () => {
    expect(snapshotStatsOf([snap(5 * GB)]).alert).toBe(false);
    expect(snapshotStatsOf([snap(5 * GB + 1)]).alert).toBe(true);
  });

  it('is empty and quiet with no snapshot', () => {
    expect(snapshotStatsOf([])).toEqual({ count: 0, gigabytes: 0, monthlyMicros: 0, alert: false });
  });
});
