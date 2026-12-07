export enum ReconcileAction {
  Close = 'close',
  FailStuck = 'fail_stuck',
  StopExpired = 'stop_expired',
  StopOverdue = 'stop_overdue',
  StopCapped = 'stop_capped',
  StopIdle = 'stop_idle',
  RestopParked = 'restop_parked',
  StopStray = 'stop_stray',
  RemoveOrphan = 'remove_orphan',
  StopUnverified = 'stop_unverified',
  DeleteIdle = 'delete_idle',
  DeleteSnapshot = 'delete_snapshot',
  RemoveLeftover = 'remove_leftover'
}

export const ORPHAN_ACTIONS: ReadonlySet<ReconcileAction> = new Set([ReconcileAction.StopStray, ReconcileAction.RemoveOrphan]);

export type ReconcileRecord = { action: ReconcileAction; providerName: string; sandboxId: string | null; orgId: string | null; projectId: string | null; reason: string };

export type ReconcileRow = { id: string; action: ReconcileAction; providerName: string; reason: string; atMs: number };
