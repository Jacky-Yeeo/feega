import type { Subject } from '$lib/server/cloud-sandbox/anomaly';
import type { FlagRow, SandboxRow } from '$lib/server/cloud-sandbox/ledger-db';
import { HOUR_MS } from '$lib/server/cloud-sandbox/limits';
import type { ReconcileRow } from '$lib/server/cloud-sandbox/reconcile';
import type { ProviderSnapshot } from '$lib/server/cloud-sandbox/provider';
import { sandboxStatsOf, snapshotStatsOf, type SandboxStats, type SnapshotStats, type SpendSession } from './sandbox-stats';

export const RECENT_LIMIT = 50;
const STATS_ROWS = 200;
const STATS_WINDOW_MS = 7 * 24 * HOUR_MS;

const SHORT_ID_LENGTH = 8;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type AbusePort = {
  flags: () => Promise<FlagRow[]>;
  recent: (limit: number) => Promise<SandboxRow[]>;
  resolve: (id: string, by: string, nowMs: number) => Promise<void>;
  emailOf: (userId: string) => Promise<string | null>;
  sessionsSince: (sinceMs: number) => Promise<SpendSession[]>;
  reconcilesSince: (sinceMs: number) => Promise<ReconcileRow[]>;
  snapshots: () => Promise<ProviderSnapshot[]>;
};

export type FlagView = { id: string; subject: Subject; who: string; reason: string; atMs: number };

export type RecentView = { id: string; userId: string; user: string; org: string; project: string; repo: string; state: string; atMs: number };

export type AbuseView = { flags: FlagView[]; recent: RecentView[]; stats: SandboxStats; snapshots: SnapshotStats };

export type Outcome = { ok: true } | { ok: false; error: string };

export type Revealed = { ok: true; userId: string; email: string | null } | { ok: false; error: string };

const short = (id: string) => id.slice(0, SHORT_ID_LENGTH);

export function abuseView(flags: FlagRow[], recent: SandboxRow[]): Omit<AbuseView, 'stats' | 'snapshots'> {
  return {
    flags: flags.map((flag) => ({ id: flag.id, subject: flag.subject, who: short(flag.subjectId), reason: flag.reason, atMs: flag.createdAtMs })),
    recent: recent.map((row) => ({ id: row.id, userId: row.createdBy, user: short(row.createdBy), org: short(row.orgId), project: short(row.projectId), repo: row.repo, state: row.state, atMs: row.createdAtMs }))
  };
}

export async function loadAbuse(port: AbusePort, nowMs: number = Date.now()): Promise<AbuseView> {
  const [flags, recent, rows, sessions, reconciles, snapshots] = await Promise.all([port.flags(), port.recent(RECENT_LIMIT), port.recent(STATS_ROWS), port.sessionsSince(nowMs - STATS_WINDOW_MS), port.reconcilesSince(nowMs - STATS_WINDOW_MS), port.snapshots()]);

  return { ...abuseView(flags, recent), stats: sandboxStatsOf({ sessions, reconciles, rows, nowMs }), snapshots: snapshotStatsOf(snapshots) };
}

export async function unpause(port: AbusePort, form: URLSearchParams, by: string, nowMs: number): Promise<Outcome> {
  const id = form.get('flag_id') ?? '';
  if (!UUID.test(id)) {
    return { ok: false, error: 'Not a flag id.' };
  }

  await port.resolve(id, by, nowMs);

  return { ok: true };
}

export async function revealEmail(port: AbusePort, form: URLSearchParams): Promise<Revealed> {
  const userId = form.get('user_id') ?? '';
  if (!UUID.test(userId)) {
    return { ok: false, error: 'Not a user id.' };
  }

  return { ok: true, userId, email: await port.emailOf(userId) };
}
