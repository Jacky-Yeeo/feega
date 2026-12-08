import type { SupabaseClient } from '@supabase/supabase-js';
import type { Editor, Surface } from '@feega/site-text/service';
import type { Change, DraftWho } from './drafts';
import type { Site } from './sites';

export enum ScheduleStatus {
  Scheduled = 'scheduled',
  Running = 'running',
  Published = 'published',
  Failed = 'failed',
  Cancelled = 'cancelled'
}

export type Schedule = { id: string; status: ScheduleStatus; runAt: string; by: string; error: string | null; changes: number };

export type Claimed = { id: string; orgId: string; origin: string; by: Editor; surface: Surface; snapshot: Change[] };

type Scope = Site & { orgId: string };

type Row = { id: string; org_id: string; origin: string; status: ScheduleStatus; run_at: string; created_by_name: string; created_by_email: string; surface: Surface; error: string | null; snapshot: Change[] };

const TABLE = 'site_schedules';
const MAX_LISTED = 50;
const MAX_ERROR = 500;
const STALE_RUN_MS = 15 * 60_000;
const REOPENS = [ScheduleStatus.Scheduled, ScheduleStatus.Failed];

const failed = (what: string, message: string) => new Error(`schedules ${what}: ${message}`);

const scheduleOf = (row: Row): Schedule => ({ id: row.id, status: row.status, runAt: row.run_at, by: row.created_by_name, error: row.error, changes: row.snapshot.length });

export async function createSchedule(db: SupabaseClient, scope: Scope, who: DraftWho & { email: string }, surface: Surface, runAt: string, snapshot: Change[]): Promise<void> {
  const { error } = await db.from(TABLE).insert({ org_id: scope.orgId, origin: scope.origin, snapshot, run_at: runAt, status: ScheduleStatus.Scheduled, created_by: who.userId, created_by_name: who.name, created_by_email: who.email, surface });
  if (error) {
    throw failed('create', error.message);
  }
}

export async function schedulesOf(db: SupabaseClient, scope: Scope): Promise<Schedule[]> {
  const { data, error } = await db.from(TABLE).select('id, org_id, origin, status, run_at, created_by_name, error, snapshot').eq('org_id', scope.orgId).eq('origin', scope.origin).order('run_at', { ascending: false }).limit(MAX_LISTED);
  if (error) {
    throw failed('list', error.message);
  }

  return ((data ?? []) as Row[]).map(scheduleOf);
}

export async function cancelSchedule(db: SupabaseClient, scope: Scope, id: string): Promise<boolean> {
  const { data, error } = await db.from(TABLE).update({ status: ScheduleStatus.Cancelled, finished_at: new Date().toISOString() }).eq('id', id).eq('org_id', scope.orgId).eq('origin', scope.origin).eq('status', ScheduleStatus.Scheduled).select('id');
  if (error) {
    throw failed('cancel', error.message);
  }

  return (data ?? []).length > 0;
}

export async function rescheduleSchedule(db: SupabaseClient, scope: Scope, id: string, runAt: string): Promise<boolean> {
  const { data, error } = await db.from(TABLE).update({ status: ScheduleStatus.Scheduled, run_at: runAt, error: null, finished_at: null }).eq('id', id).eq('org_id', scope.orgId).eq('origin', scope.origin).in('status', REOPENS).select('id');
  if (error) {
    throw failed('reschedule', error.message);
  }

  return (data ?? []).length > 0;
}

const CLAIMED = 'id, org_id, origin, created_by_name, created_by_email, surface, snapshot';

export async function claimDue(db: SupabaseClient, now: Date): Promise<Claimed[]> {
  const running = { status: ScheduleStatus.Running, started_at: now.toISOString() };
  const due = await db.from(TABLE).update(running).eq('status', ScheduleStatus.Scheduled).lte('run_at', now.toISOString()).select(CLAIMED);
  const stale = await db.from(TABLE).update(running).eq('status', ScheduleStatus.Running).lt('started_at', new Date(now.getTime() - STALE_RUN_MS).toISOString()).select(CLAIMED);
  const error = due.error ?? stale.error;
  if (error) {
    throw failed('claim', error.message);
  }

  return ([...(due.data ?? []), ...(stale.data ?? [])] as Row[]).map((row) => ({ id: row.id, orgId: row.org_id, origin: row.origin, by: { name: row.created_by_name, email: row.created_by_email }, surface: row.surface, snapshot: row.snapshot }));
}

export async function settleSchedule(db: SupabaseClient, id: string, outcome: ScheduleStatus.Published | ScheduleStatus.Failed, reason?: string): Promise<void> {
  const { error } = await db.from(TABLE).update({ status: outcome, error: reason?.slice(0, MAX_ERROR) ?? null, finished_at: new Date().toISOString() }).eq('id', id);
  if (error) {
    throw failed('settle', error.message);
  }
}
