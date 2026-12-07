import type { SupabaseClient } from '@supabase/supabase-js';
import { Subject, keyOf, type Use } from './anomaly';
import type { ReconcileAction, ReconcileRecord, ReconcileRow } from './reconcile';
import { SandboxState, isLive } from './states';

export class NotReady extends Error {
  constructor() {
    super('cloud_sandboxes is not in the database yet');
  }
}

export type SandboxRow = {
  id: string;
  orgId: string;
  projectId: string;
  providerName: string;
  region: string;
  repo: string;
  shareSessionId: string | null;
  state: SandboxState;
  failedStage: string | null;
  baseSha: string | null;
  lockHash: string | null;
  hostVersion: string;
  providerSessionId: string | null;
  createdBy: string;
  createdAtMs: number;
  startedAtMs: number | null;
  stoppedAtMs: number | null;
  lastActivityAtMs: number | null;
  lastActivityBy: string | null;
  deadlineAtMs: number | null;
  snapshotBytes: number | null;
};

export type NewSandbox = { orgId: string; projectId: string; providerName: string; region: string; repo: string; shareSessionId: string | null; hostVersion: string; createdBy: string; baseSha: string | null };

export type Patch = Partial<Pick<SandboxRow, 'failedStage' | 'baseSha' | 'lockHash' | 'providerSessionId' | 'startedAtMs' | 'stoppedAtMs' | 'deadlineAtMs' | 'snapshotBytes' | 'shareSessionId' | 'hostVersion'>>;

export type FlagRow = { id: string; subject: Subject; subjectId: string; reason: string; createdAtMs: number };

export type Extension = { readMs: number; nextMs: number; by: string; atMs: number };

export type SessionRecord = {
  providerSessionId: string;
  sandboxId: string;
  orgId: string;
  projectId: string;
  startedAtMs: number;
  stoppedAtMs: number | null;
  stopReason: string | null;
  durationMs: number | null;
  activeCpuMs: number | null;
  ingressBytes: number | null;
  egressBytes: number | null;
  costMicros: number;
  costIsWorstCase: boolean;
  reconciledAtMs: number | null;
};

export interface SandboxStore {
  byProject(projectId: string): Promise<SandboxRow | null>;
  byShare(sid: string): Promise<SandboxRow | null>;
  insert(row: NewSandbox, nowMs: number): Promise<SandboxRow | null>;
  move(id: string, from: SandboxState[], to: SandboxState, patch?: Patch): Promise<SandboxRow | null>;
  patch(id: string, within: SandboxState[], patch: Patch): Promise<SandboxRow | null>;
  recordReconcile(record: ReconcileRecord, nowMs: number): Promise<void>;
  reconcilesSince(sinceMs: number): Promise<ReconcileRow[]>;
  extend(id: string, extension: Extension): Promise<SandboxRow | null>;
  live(): Promise<SandboxRow[]>;
  byName(providerName: string): Promise<SandboxRow | null>;
  idle(beforeMs: number): Promise<SandboxRow[]>;
  book(session: SessionRecord): Promise<void>;
  sessionsSince(orgId: string, sinceMs: number): Promise<SessionRecord[]>;
  allSessionsSince(sinceMs: number): Promise<SessionRecord[]>;
  snapshotBytesOf(orgId: string): Promise<number>;
  userSessionsSince(userId: string, sinceMs: number): Promise<SessionRecord[]>;
  usageSince(sinceMs: number): Promise<Use[]>;
  recent(limit: number): Promise<SandboxRow[]>;
  pausedBy(userId: string, orgId: string): Promise<boolean>;
  flag(subject: Subject, subjectId: string, reason: string, nowMs: number): Promise<boolean>;
  flags(): Promise<FlagRow[]>;
  resolve(id: string, by: string, nowMs: number): Promise<void>;
  resolvedSince(sinceMs: number): Promise<Record<string, number>>;
}

type Raw = Record<string, unknown>;

const MISSING_TABLE_CODES: readonly string[] = ['42P01', 'PGRST205'];
const UNIQUE_VIOLATION = '23505';
const REASON_CHARS = 200;

const iso = (ms: number | null | undefined) => (ms === null || ms === undefined ? null : new Date(ms).toISOString());
const ms = (value: unknown) => (typeof value === 'string' ? Date.parse(value) : null);
const text = (value: unknown) => (typeof value === 'string' ? value : null);
const count = (value: unknown) => (typeof value === 'number' ? value : null);

const COLUMNS_OF_PATCH: Record<keyof Patch, string> = {
  failedStage: 'failed_stage',
  baseSha: 'base_sha',
  lockHash: 'lock_hash',
  providerSessionId: 'provider_session_id',
  startedAtMs: 'started_at',
  stoppedAtMs: 'stopped_at',
  deadlineAtMs: 'deadline_at',
  snapshotBytes: 'snapshot_bytes',
  shareSessionId: 'share_session_id',
  hostVersion: 'host_version'
};

const TIME_PATCHES: ReadonlySet<keyof Patch> = new Set(['startedAtMs', 'stoppedAtMs', 'deadlineAtMs']);

function columnsOf(patch: Patch): Raw {
  return Object.fromEntries(
    (Object.keys(patch) as (keyof Patch)[]).map((key) => [COLUMNS_OF_PATCH[key], TIME_PATCHES.has(key) ? iso(patch[key] as number | null) : patch[key]])
  );
}

function rowOf(raw: Raw): SandboxRow {
  return {
    id: raw.id as string,
    orgId: raw.org_id as string,
    projectId: raw.project_id as string,
    providerName: raw.provider_name as string,
    region: raw.region as string,
    repo: raw.repo as string,
    shareSessionId: text(raw.share_session_id),
    state: raw.state as SandboxState,
    failedStage: text(raw.failed_stage),
    baseSha: text(raw.base_sha),
    lockHash: text(raw.lock_hash),
    hostVersion: raw.host_version as string,
    providerSessionId: text(raw.provider_session_id),
    createdBy: raw.created_by as string,
    createdAtMs: ms(raw.created_at) ?? 0,
    startedAtMs: ms(raw.started_at),
    stoppedAtMs: ms(raw.stopped_at),
    lastActivityAtMs: ms(raw.last_activity_at),
    lastActivityBy: text(raw.last_activity_by),
    deadlineAtMs: ms(raw.deadline_at),
    snapshotBytes: count(raw.snapshot_bytes)
  };
}

function sessionOf(raw: Raw): SessionRecord {
  return {
    providerSessionId: raw.provider_session_id as string,
    sandboxId: raw.sandbox_id as string,
    orgId: raw.org_id as string,
    projectId: raw.project_id as string,
    startedAtMs: ms(raw.started_at) ?? 0,
    stoppedAtMs: ms(raw.stopped_at),
    stopReason: text(raw.stop_reason),
    durationMs: count(raw.duration_ms),
    activeCpuMs: count(raw.active_cpu_ms),
    ingressBytes: count(raw.ingress_bytes),
    egressBytes: count(raw.egress_bytes),
    costMicros: (raw.cost_micros as number) ?? 0,
    costIsWorstCase: Boolean(raw.cost_is_worst_case),
    reconciledAtMs: ms(raw.reconciled_at)
  };
}

type Failure = { code?: string; message: string };

function check(error: Failure | null): void {
  if (!error) {
    return;
  }
  if (error.code && MISSING_TABLE_CODES.includes(error.code)) {
    throw new NotReady();
  }

  throw new Error(`cloud sandboxes: ${error.message}`);
}

async function tolerant<T>(read: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await read();
  } catch (error) {
    if (error instanceof NotReady) {
      return fallback;
    }
    throw error;
  }
}

export function sandboxStore(db: SupabaseClient): SandboxStore {
  const sandboxes = () => db.from('cloud_sandboxes');
  const sessions = () => db.from('cloud_sandbox_sessions');
  const flags = () => db.from('cloud_sandbox_flags');
  const reconciles = () => db.from('cloud_sandbox_reconciles');

  const one = async (query: PromiseLike<{ data: unknown; error: Failure | null }>): Promise<SandboxRow | null> => {
    const { data, error } = await query;
    check(error);
    const first = (Array.isArray(data) ? data[0] : data) as Raw | null | undefined;

    return first ? rowOf(first) : null;
  };

  const many = async (query: PromiseLike<{ data: unknown; error: Failure | null }>): Promise<Raw[]> => {
    const { data, error } = await query;
    check(error);

    return (data ?? []) as Raw[];
  };

  return {
    byProject: (projectId) => one(sandboxes().select('*').eq('project_id', projectId).maybeSingle()),

    byShare: (sid) => one(sandboxes().select('*').eq('share_session_id', sid).maybeSingle()),

    async insert(row, nowMs) {
      const { data, error } = await sandboxes()
        .insert({
          org_id: row.orgId,
          project_id: row.projectId,
          provider_name: row.providerName,
          region: row.region,
          repo: row.repo,
          share_session_id: row.shareSessionId,
          host_version: row.hostVersion,
          created_by: row.createdBy,
          base_sha: row.baseSha,
          state: SandboxState.Creating,
          created_at: iso(nowMs)
        })
        .select('*')
        .single();
      if (error?.code === UNIQUE_VIOLATION) {
        return null;
      }
      check(error);

      return data ? rowOf(data as Raw) : null;
    },

    move: (id, from, to, patch = {}) => one(sandboxes().update({ state: to, ...columnsOf(patch) }).eq('id', id).in('state', from).select('*').maybeSingle()),

    patch: (id, within, patch) => one(sandboxes().update(columnsOf(patch)).eq('id', id).in('state', within).select('*').maybeSingle()),

    async recordReconcile(record, nowMs) {
      const { error } = await reconciles().insert({
        action: record.action,
        provider_name: record.providerName,
        sandbox_id: record.sandboxId,
        org_id: record.orgId,
        project_id: record.projectId,
        reason: record.reason.slice(0, REASON_CHARS),
        created_at: iso(nowMs)
      });

      return tolerant(async () => check(error), undefined);
    },

    async reconcilesSince(sinceMs) {
      const rows = await tolerant(() => many(reconciles().select('*').gte('created_at', iso(sinceMs) as string).order('created_at', { ascending: false })), []);

      return rows.map((row) => ({ id: row.id as string, action: row.action as ReconcileAction, providerName: row.provider_name as string, reason: row.reason as string, atMs: ms(row.created_at) ?? 0 }));
    },

    extend: (id, { readMs, nextMs, by, atMs }) =>
      one(
        sandboxes()
          .update({ deadline_at: iso(nextMs), last_activity_at: iso(atMs), last_activity_by: by })
          .eq('id', id)
          .eq('state', SandboxState.Running)
          .eq('deadline_at', iso(readMs))
          .select('*')
          .maybeSingle()
      ),

    async live() {
      const rows = await many(sandboxes().select('*').in('state', Object.values(SandboxState).filter(isLive)));

      return rows.map(rowOf);
    },

    byName: (providerName) => one(sandboxes().select('*').eq('provider_name', providerName).maybeSingle()),

    async idle(beforeMs) {
      const rows = await many(sandboxes().select('*').eq('state', SandboxState.Stopped).lt('stopped_at', iso(beforeMs)));

      return rows.map(rowOf);
    },

    async book(session) {
      const { error } = await sessions().upsert({
        provider_session_id: session.providerSessionId,
        sandbox_id: session.sandboxId,
        org_id: session.orgId,
        project_id: session.projectId,
        started_at: iso(session.startedAtMs),
        stopped_at: iso(session.stoppedAtMs),
        stop_reason: session.stopReason,
        duration_ms: session.durationMs,
        active_cpu_ms: session.activeCpuMs,
        ingress_bytes: session.ingressBytes,
        egress_bytes: session.egressBytes,
        cost_micros: session.costMicros,
        cost_is_worst_case: session.costIsWorstCase,
        reconciled_at: iso(session.reconciledAtMs)
      });
      check(error);
    },

    async sessionsSince(orgId, sinceMs) {
      const rows = await many(sessions().select('*').eq('org_id', orgId).gte('started_at', iso(sinceMs) as string));

      return rows.map(sessionOf);
    },

    async allSessionsSince(sinceMs) {
      const rows = await many(sessions().select('*').gte('started_at', iso(sinceMs) as string));

      return rows.map(sessionOf);
    },

    async snapshotBytesOf(orgId) {
      const rows = await many(sandboxes().select('snapshot_bytes').eq('org_id', orgId));

      return rows.reduce((sum, row) => sum + (count(row.snapshot_bytes) ?? 0), 0);
    },

    async userSessionsSince(userId, sinceMs) {
      const owned = await many(sandboxes().select('id').eq('created_by', userId));
      if (!owned.length) {
        return [];
      }

      const rows = await many(sessions().select('*').in('sandbox_id', owned.map((row) => row.id)).gte('started_at', iso(sinceMs) as string));

      return rows.map(sessionOf);
    },

    async usageSince(sinceMs) {
      const rows = (await many(sessions().select('*').gte('started_at', iso(sinceMs) as string))).map(sessionOf);
      const owners = await many(sandboxes().select('id, created_by').in('id', [...new Set(rows.map((row) => row.sandboxId))]));
      const ownerOf = new Map(owners.map((row) => [row.id as string, row.created_by as string]));

      return rows.filter((row) => ownerOf.has(row.sandboxId)).map((row) => ({ userId: ownerOf.get(row.sandboxId) as string, orgId: row.orgId, startedAtMs: row.startedAtMs, stoppedAtMs: row.stoppedAtMs, costMicros: row.costMicros }));
    },

    async recent(limit) {
      const rows = await many(sandboxes().select('*').order('created_at', { ascending: false }).limit(limit));

      return rows.map(rowOf);
    },

    async pausedBy(userId, orgId) {
      const rows = await tolerant(() => many(flags().select('id').in('subject_id', [userId, orgId]).is('resolved_at', null)), []);

      return rows.length > 0;
    },

    async flag(subject, subjectId, reason, nowMs) {
      const { error } = await flags().insert({ subject_kind: subject, subject_id: subjectId, reason, created_at: iso(nowMs), resolved_at: null });
      if (error?.code === UNIQUE_VIOLATION) {
        return false;
      }
      check(error);

      return true;
    },

    async flags() {
      const rows = await tolerant(() => many(flags().select('*').is('resolved_at', null).order('created_at', { ascending: false })), []);

      return rows.map((row) => ({ id: row.id as string, subject: row.subject_kind as Subject, subjectId: row.subject_id as string, reason: row.reason as string, createdAtMs: ms(row.created_at) ?? 0 }));
    },

    async resolve(id, by, nowMs) {
      const { error } = await flags().update({ resolved_at: iso(nowMs), resolved_by: by }).eq('id', id).is('resolved_at', null);
      check(error);
    },

    async resolvedSince(sinceMs) {
      const rows = await tolerant(() => many(flags().select('subject_kind, subject_id, resolved_at').gte('resolved_at', iso(sinceMs) as string)), []);

      return Object.fromEntries(rows.map((row) => [keyOf(row.subject_kind as Subject, row.subject_id as string), ms(row.resolved_at) ?? 0]));
    }
  };
}
