import { createHash } from 'node:crypto';
import { EnvProblem, EnvProblemKind } from '../cloud-env/problem';
import { hide } from '../cloud-env/redact';
import type { AppStatus } from './bootstrap';
import { HOST_TARBALL, STAGE_FILE, Stage, appOf, appProbe, bootstrapScript, changesProbe, failureOf, hostEnv, hostRestart, hostScript, hostUpgradeScript, parseFailure, stageOf, storeFailure, wakeProbe } from './bootstrap';
import { Denial, Takeover, gateOf, swapOf, type Account, type Allowance, type Facts, type Rival } from './abuse';
import { CapHit, headroomOf } from './caps';
import { Availability, availabilityOf, capsOf, type Env } from './config';
import { bookSession } from './cost';
import { LeaseMove, leaseOf, warningIn } from './lease';
import { DAY_WINDOW_MS, MAX_SESSION_MS, MONTH_WINDOW_MS, SANDBOX_TIMEOUT_MS, STOP_ATTEMPTS, STUCK_MS } from './limits';
import { ReconcileAction } from './reconcile';
import { NotReady, type SandboxRow, type SandboxStore } from './ledger-db';
import { networkPolicyOf, type Brokering } from './policy';
import { NotRunning, RunState, type ProviderSession, type SandboxProvider } from './provider';
import { SandboxState, isLive, statesFrom } from './states';

export type SharedSession = { sid: string; url: string; expiresAtMs: number; ended: boolean };

export type SharePort = {
  fresh: (projectId: string, nowMs: number) => Promise<string | null>;
  session: (sid: string) => Promise<SharedSession | null>;
  visitors: (sid: string, exceptUserId: string) => Promise<number>;
  start: (request: { orgId: string; hostId: string; projectName: string; projectId: string }, nowMs: number) => Promise<SharedSession>;
  touch: (sid: string, nowMs: number) => Promise<void>;
  close: (sid: string, nowMs: number) => Promise<void>;
  hostToken: (input: { sid: string; orgId: string; hostId: string; expMs: number }) => Promise<string>;
};

export type Deps = {
  provider: SandboxProvider;
  store: SandboxStore;
  shares: SharePort;
  env: Env;
  projectEnv: (projectId: string) => Promise<Record<string, string>>;
  nowMs: () => number;
  host: { spec: string; bytes?: Uint8Array };
  region: string;
  baseSnapshotId?: string | null;
};

export type OpenInput = { userId: string; orgId: string; project: { id: string; name: string; repo: string }; sha: string | null; githubToken: string | null; account: Account; allowance: Allowance; appDir?: string | null };

export enum Outcome {
  Refused = 'refused',
  Joined = 'joined',
  Started = 'started',
  Running = 'running',
  Busy = 'busy'
}

export enum Refusal {
  NotAllowed = 'not_allowed',
  Killed = 'killed',
  Unconfigured = 'unconfigured',
  NotReady = 'not_ready',
  CapDaily = 'cap_daily',
  CapMonthly = 'cap_monthly',
  NoCommit = 'no_commit',
  UnsavedChanges = 'unsaved_changes',
  EnvKeyMissing = 'env_key_missing',
  EnvUnreadable = 'env_unreadable'
}

const ENV_REFUSAL: Record<EnvProblemKind, Refusal> = {
  [EnvProblemKind.KeyMissing]: Refusal.EnvKeyMissing,
  [EnvProblemKind.Unreadable]: Refusal.EnvUnreadable
};

const APP_ENV_NAMES = 'FEEGA_APP_ENV_NAMES';

export type Opened = { outcome: Outcome.Refused; why: Refusal | Denial; retryAtMs?: number | null; rival?: string } | { outcome: Exclude<Outcome, Outcome.Refused>; sid: string | null; state: SandboxState | null; paused?: string };

export enum Readiness {
  Live = 'live',
  NoApp = 'ready-no-app'
}

export type Status = { state: SandboxState | null; sid: string | null; deadlineMs: number | null; warnInMs: number | null; failedStage: string | null; failedReason: string | null; app: AppStatus | null; readiness: Readiness | null };

const TAG_APP = 'feega-sandbox';
const NAME_PREFIX = 'fs-';
const NAME_HEX = 24;
const FAILED_STAGE_CREATE = 'create';
const FAILED_STAGE_WAKE = 'wake';
const FAILED_STAGE_TIMEOUT = 'timeout';
const MINUTE_MS = 60_000;
const STAGE_STOP_FAILED = 'stop_failed';
const QUIET: ReadonlySet<RunState> = new Set([RunState.Stopped, RunState.Stopping, RunState.Missing, RunState.Failed]);
const HOST_DOWN: ReadonlySet<SandboxState> = new Set([SandboxState.Stopping, SandboxState.Stopped, SandboxState.Failed, SandboxState.Deleted]);

const REFUSAL_OF: Record<Availability, Refusal | null> = {
  [Availability.Open]: null,
  [Availability.NotAllowed]: Refusal.NotAllowed,
  [Availability.Killed]: Refusal.Killed,
  [Availability.Unconfigured]: Refusal.Unconfigured
};

const CAP_REFUSAL: Record<CapHit, Refusal> = { [CapHit.Daily]: Refusal.CapDaily, [CapHit.Monthly]: Refusal.CapMonthly };

const READY_STAGES: ReadonlySet<Stage | null> = new Set([Stage.Ready, Stage.ReadyNoApp]);

const PROBE_OF: Partial<Record<SandboxState, string>> = {
  [SandboxState.Creating]: `cat ${STAGE_FILE}`,
  [SandboxState.Installing]: `cat ${STAGE_FILE}`,
  [SandboxState.Starting]: wakeProbe()
};

export const nameOf = (orgId: string, projectId: string): string => `${NAME_PREFIX}${createHash('sha256').update(`${orgId}:${projectId}`).digest('hex').slice(0, NAME_HEX)}`;

type Started = Exclude<Opened, { outcome: Outcome.Refused }>;

const refused = (why: Refusal | Denial, retryAtMs?: number | null, rival?: string): Opened => ({ outcome: Outcome.Refused, why, ...(retryAtMs !== undefined && { retryAtMs }), ...(rival && { rival }) });

const opened = (outcome: Exclude<Outcome, Outcome.Refused>, row: SandboxRow | null, sid: string | null = row?.shareSessionId ?? null): Started => ({ outcome, sid, state: row?.state ?? null });

export async function headroom(deps: Deps, orgId: string): Promise<CapHit | null> {
  const nowMs = deps.nowMs();
  const sessions = await deps.store.sessionsSince(orgId, nowMs - MONTH_WINDOW_MS);
  const snapshotBytes = await deps.store.snapshotBytesOf(orgId);
  const { hit } = headroomOf({ caps: capsOf(deps.env), sessions, snapshotBytes, nowMs });

  return hit;
}

async function factsOf(deps: Deps, input: OpenInput, live: SandboxRow[]): Promise<Facts> {
  const nowMs = deps.nowMs();
  const [sessions, paused] = await Promise.all([
    deps.store.userSessionsSince(input.userId, nowMs - DAY_WINDOW_MS - MAX_SESSION_MS),
    deps.store.pausedBy(input.userId, input.orgId)
  ]);

  return { account: input.account, allowance: input.allowance, userId: input.userId, orgId: input.orgId, live, sessions, paused, nowMs };
}

async function rivalsOf(deps: Deps, input: OpenInput, live: SandboxRow[]): Promise<Rival[]> {
  const own = live.filter((row) => row.createdBy === input.userId);

  return Promise.all(own.map(async (row) => ({ id: row.id, projectId: row.projectId, startedAtMs: row.startedAtMs ?? row.createdAtMs, visitors: row.shareSessionId ? await deps.shares.visitors(row.shareSessionId, input.userId) : 0 })));
}

async function sharedFor(deps: Deps, input: OpenInput): Promise<SharedSession> {
  return deps.shares.start({ orgId: input.orgId, hostId: input.userId, projectName: input.project.name, projectId: input.project.id }, deps.nowMs());
}

type Hosted = Pick<OpenInput, 'userId' | 'orgId'> & { projectId: string };

const hostedOf = ({ userId, orgId, project }: OpenInput): Hosted => ({ userId, orgId, projectId: project.id });

async function envOf(deps: Deps, share: SharedSession, input: Hosted): Promise<Record<string, string>> {
  const expMs = Math.min(share.expiresAtMs, deps.nowMs() + MAX_SESSION_MS);
  const hostToken = await deps.shares.hostToken({ sid: share.sid, orgId: input.orgId, hostId: input.userId, expMs });

  const vars = await deps.projectEnv(input.projectId);
  const names = Object.keys(vars);

  return { ...vars, ...(names.length && { [APP_ENV_NAMES]: names.join(',') }), ...hostEnv({ sid: share.sid, hostToken, url: share.url, expiresAt: new Date(expMs).toISOString(), project: input.projectId }) };
}

async function startHost(deps: Deps, name: string, share: SharedSession, input: OpenInput): Promise<void> {
  await deps.provider.run(name, { cmd: 'bash', args: ['-c', hostScript(input.appDir ?? null)], env: await envOf(deps, share, hostedOf(input)), detached: true });
}

async function upgradeHost(deps: Deps, name: string): Promise<void> {
  if (deps.host.bytes) {
    return;
  }

  await deps.provider.run(name, { cmd: 'bash', args: ['-c', hostUpgradeScript(deps.host.spec)] });
}

const brokeringOf = ({ githubToken, sha, project }: OpenInput): Brokering | null => (githubToken && sha ? { token: githubToken, repo: project.repo, sha } : null);

async function bootstrap(deps: Deps, name: string, share: SharedSession, input: OpenInput): Promise<void> {
  const env = await envOf(deps, share, hostedOf(input));
  const hostPackage = deps.host.bytes ? HOST_TARBALL : deps.host.spec;

  if (deps.host.bytes) {
    await deps.provider.write(name, HOST_TARBALL, deps.host.bytes);
  }

  await deps.provider.run(name, { cmd: 'bash', args: ['-c', bootstrapScript({ repo: input.project.repo, sha: input.sha as string, hostPackage, appDir: input.appDir ?? null })], env, detached: true });
}

export enum Switched {
  Restarted = 'restarted',
  NotRunning = 'not_running'
}

export type SwitchInput = { projectId: string; orgId: string; userId: string; appDir: string | null };

export async function switchApp(deps: Deps, { projectId, orgId, userId, appDir }: SwitchInput): Promise<Switched> {
  const row = await deps.store.byProject(projectId);
  if (!row || ![SandboxState.Running, SandboxState.Warning].includes(row.state) || !row.shareSessionId) {
    return Switched.NotRunning;
  }

  const share = await deps.shares.session(row.shareSessionId);
  if (!share || share.ended) {
    return Switched.NotRunning;
  }

  await deps.provider.run(row.providerName, { cmd: 'bash', args: ['-c', hostRestart(appDir)], env: await envOf(deps, share, { userId, orgId, projectId }), detached: true });

  return Switched.Restarted;
}

export async function fail(deps: Deps, row: SandboxRow, stage: string): Promise<void> {
  if (!(await confirmedStopped(deps, row.providerName))) {
    await noteReconcile(deps, ReconcileAction.StopUnverified, { row, providerName: row.providerName }, `still running after ${STOP_ATTEMPTS} stops while failing at ${stage}`);
  }
  await bookSessions(deps, row);
  await deps.store.move(row.id, statesFrom(SandboxState.Failed), SandboxState.Failed, { failedStage: stage, stoppedAtMs: deps.nowMs() });
}

async function create(deps: Deps, input: OpenInput, row: SandboxRow | null): Promise<Started> {
  const nowMs = deps.nowMs();
  const name = nameOf(input.orgId, input.project.id);
  const claimed = row
    ? await deps.store.move(row.id, [SandboxState.Stopped, SandboxState.Failed, SandboxState.Deleted], SandboxState.Creating, { failedStage: null, startedAtMs: nowMs })
    : await deps.store.insert({ orgId: input.orgId, projectId: input.project.id, providerName: name, region: deps.region, repo: input.project.repo, shareSessionId: null, hostVersion: deps.host.spec, createdBy: input.userId, baseSha: input.sha }, nowMs);
  if (!claimed) {
    return opened(Outcome.Busy, await deps.store.byProject(input.project.id));
  }

  try {
    if (row) {
      await deps.provider.remove(name).catch(() => undefined);
    }

    const [share, view] = await Promise.all([
      sharedFor(deps, input),
      deps.provider.create({ name, tags: { app: TAG_APP, org: input.orgId, project: input.project.id }, timeoutMs: SANDBOX_TIMEOUT_MS, networkPolicy: networkPolicyOf({ github: brokeringOf(input) }), baseSnapshotId: deps.baseSnapshotId })
    ]);
    const moved = await deps.store.move(claimed.id, [SandboxState.Creating], SandboxState.Installing, { shareSessionId: share.sid, providerSessionId: view.sessionId, startedAtMs: nowMs, deadlineAtMs: view.deadlineMs, baseSha: input.sha, stoppedAtMs: null });
    await recordStart(deps, moved ?? claimed, view.sessionId, nowMs);
    await bootstrap(deps, name, share, input);

    return opened(Outcome.Started, moved, share.sid);
  } catch (error) {
    await fail(deps, claimed, FAILED_STAGE_CREATE);
    throw error;
  }
}

async function recordStart(deps: Deps, row: SandboxRow, sessionId: string | null, nowMs: number): Promise<void> {
  if (!sessionId) {
    return;
  }

  await deps.store.book({ providerSessionId: sessionId, sandboxId: row.id, orgId: row.orgId, projectId: row.projectId, startedAtMs: nowMs, stoppedAtMs: null, stopReason: null, durationMs: null, activeCpuMs: null, ingressBytes: null, egressBytes: null, costMicros: 0, costIsWorstCase: true, reconciledAtMs: null });
}

export async function openSandbox(deps: Deps, input: OpenInput): Promise<Opened> {
  const why = REFUSAL_OF[availabilityOf(input.orgId, deps.env)];
  if (why) {
    return refused(why);
  }

  try {
    return await open(deps, input);
  } catch (error) {
    if (error instanceof NotReady) {
      return refused(Refusal.NotReady);
    }
    throw error;
  }
}

type Pass = { rival: SandboxRow | null } | { refusal: Opened };

async function passOf(deps: Deps, input: OpenInput): Promise<Pass> {
  const live = await deps.store.live();
  const facts = await factsOf(deps, input, live);
  const gate = gateOf(facts);
  if (gate.open) {
    return { rival: null };
  }

  const swap = gate.why === Denial.LimitConcurrent ? swapOf(facts, await rivalsOf(deps, input, live)) : { takeover: Takeover.Refuse as const };
  if (swap.takeover === Takeover.Refuse) {
    return { refusal: refused(gate.why, gate.retryAtMs) };
  }
  if (swap.takeover === Takeover.Ask) {
    return { refusal: refused(gate.why, gate.retryAtMs, swap.rival.projectId) };
  }

  return { rival: live.find((row) => row.id === swap.rival.id) ?? null };
}

async function pause(deps: Deps, row: SandboxRow): Promise<{ projectId: string; stopped: StopResult }> {
  return { projectId: row.projectId, stopped: await stopSandbox(deps, row, StopCause.Swap) };
}

async function open(deps: Deps, input: OpenInput): Promise<Opened> {
  const row = await deps.store.byProject(input.project.id);
  const live = await deps.shares.fresh(input.project.id, deps.nowMs());
  if (live && !(row?.shareSessionId === live && HOST_DOWN.has(row.state))) {
    return { outcome: Outcome.Joined, sid: live, state: null };
  }
  if (row && [SandboxState.Running, SandboxState.Warning].includes(row.state)) {
    return opened(Outcome.Running, row);
  }
  if (row && isLive(row.state)) {
    return opened(Outcome.Busy, row);
  }

  const pass = await passOf(deps, input);
  if ('refusal' in pass) {
    return pass.refusal;
  }

  const hit = await headroom(deps, input.orgId);
  if (hit) {
    return refused(CAP_REFUSAL[hit]);
  }
  if (!input.sha) {
    return refused(Refusal.NoCommit);
  }

  const unusable = await envRefusal(deps, input.project.id);
  if (unusable) {
    return unusable;
  }

  const swap = pass.rival ? await pause(deps, pass.rival) : null;
  if (swap?.stopped === StopResult.Unsaved) {
    return refused(Refusal.UnsavedChanges, null, swap.projectId);
  }

  const paused = swap?.projectId ?? null;
  const started = await create(deps, input, row);

  return paused ? { ...started, paused } : started;
}

export async function bookSessions(deps: Deps, row: SandboxRow): Promise<ProviderSession[]> {
  const nowMs = deps.nowMs();
  const sessions = await deps.provider.sessions(row.providerName);

  for (const one of sessions) {
    const startedAtMs = one.startedAtMs ?? row.startedAtMs ?? nowMs;
    const finished = one.stoppedAtMs !== null;
    const { micros, worstCase } = finished ? bookSession({ durationMs: one.durationMs, activeCpuMs: one.activeCpuMs, deadlineWallMs: (row.deadlineAtMs ?? nowMs) - startedAtMs }) : { micros: 0, worstCase: true };

    await deps.store.book({ providerSessionId: one.id, sandboxId: row.id, orgId: row.orgId, projectId: row.projectId, startedAtMs, stoppedAtMs: one.stoppedAtMs, stopReason: null, durationMs: one.durationMs, activeCpuMs: one.activeCpuMs, ingressBytes: one.ingressBytes, egressBytes: one.egressBytes, costMicros: micros, costIsWorstCase: worstCase, reconciledAtMs: finished ? nowMs : null });
  }

  return sessions;
}

export async function closeRow(deps: Deps, row: SandboxRow): Promise<void> {
  await bookSessions(deps, row);
  const snapshotBytes = await deps.provider.snapshotBytes(row.providerName).catch(() => null);

  await deps.store.move(row.id, statesFrom(SandboxState.Stopped), SandboxState.Stopped, { stoppedAtMs: deps.nowMs(), ...(snapshotBytes !== null && { snapshotBytes }) });

  if (row.shareSessionId) {
    await deps.shares.close(row.shareSessionId, deps.nowMs());
  }
}

export enum StopResult {
  Stopped = 'stopped',
  Unverified = 'unverified',
  Unsaved = 'unsaved'
}

export enum StopCause {
  User = 'user',
  Confirmed = 'confirmed',
  Swap = 'swap',
  Idle = 'idle',
  Overdue = 'overdue',
  Expired = 'expired',
  Capped = 'capped',
  Restop = 'restop',
  Stray = 'stray'
}

enum Discard {
  Refuse = 'refuse',
  Allow = 'allow'
}

const DISCARD_OF: Record<StopCause, Discard> = {
  [StopCause.User]: Discard.Refuse,
  [StopCause.Confirmed]: Discard.Allow,
  [StopCause.Swap]: Discard.Refuse,
  [StopCause.Idle]: Discard.Refuse,
  [StopCause.Overdue]: Discard.Refuse,
  [StopCause.Expired]: Discard.Allow,
  [StopCause.Capped]: Discard.Allow,
  [StopCause.Restop]: Discard.Allow,
  [StopCause.Stray]: Discard.Allow
};

async function unsavedOf(deps: Deps, row: SandboxRow): Promise<number> {
  try {
    const { stdout } = await deps.provider.run(row.providerName, { cmd: 'bash', args: ['-c', changesProbe()] });

    return Number.parseInt(stdout.trim(), 10) || 0;
  } catch (error) {
    if (error instanceof NotRunning) {
      return 0;
    }
    throw error;
  }
}

type Subject = { row: SandboxRow | null; providerName: string };

export async function noteReconcile(deps: Deps, action: ReconcileAction, { row, providerName }: Subject, reason: string): Promise<void> {
  const log = action === ReconcileAction.StopUnverified ? console.error : console.warn;
  log(JSON.stringify({ event: 'sandbox_reconcile', action, providerName, reason }));

  await deps.store.recordReconcile({ action, providerName, sandboxId: row?.id ?? null, orgId: row?.orgId ?? null, projectId: row?.projectId ?? null, reason }, deps.nowMs());
}

async function confirmedStopped(deps: Deps, name: string): Promise<boolean> {
  for (let attempt = 0; attempt < STOP_ATTEMPTS; attempt++) {
    await deps.provider.stop(name).catch(() => undefined);
    const view = await deps.provider.view(name).catch(() => null);
    if (view && QUIET.has(view.state)) {
      return true;
    }
  }

  return false;
}

async function refuseToStop(deps: Deps, row: SandboxRow): Promise<void> {
  await deps.store.move(row.id, statesFrom(SandboxState.Failed), SandboxState.Failed, { failedStage: STAGE_STOP_FAILED });
  await noteReconcile(deps, ReconcileAction.StopUnverified, { row, providerName: row.providerName }, `still running after ${STOP_ATTEMPTS} stops`);
}

export async function stopSandbox(deps: Deps, row: SandboxRow, cause: StopCause = StopCause.Confirmed): Promise<StopResult> {
  if (DISCARD_OF[cause] === Discard.Refuse && (await unsavedOf(deps, row)) > 0) {
    return StopResult.Unsaved;
  }

  const parked = await deps.store.move(row.id, [...statesFrom(SandboxState.Stopping), SandboxState.Stopping], SandboxState.Stopping);
  if (!(await confirmedStopped(deps, row.providerName))) {
    await refuseToStop(deps, parked ?? row);

    return StopResult.Unverified;
  }

  await (parked ? closeRow(deps, parked) : bookSessions(deps, row));

  return StopResult.Stopped;
}

async function readStage(deps: Deps, row: SandboxRow): Promise<string | null> {
  const probe = PROBE_OF[row.state];
  if (!probe) {
    return null;
  }

  try {
    const { stdout } = await deps.provider.run(row.providerName, { cmd: 'bash', args: ['-c', probe] });

    return stdout;
  } catch (error) {
    if (error instanceof NotRunning) {
      return null;
    }
    throw error;
  }
}

async function readApp(deps: Deps, row: SandboxRow): Promise<AppStatus | null> {
  try {
    const { stdout } = await deps.provider.run(row.providerName, { cmd: 'bash', args: ['-c', appProbe()] });

    return await shown(deps, row.projectId, appOf(stdout));
  } catch (error) {
    if (error instanceof NotRunning) {
      return null;
    }
    throw error;
  }
}

async function secretsOf(deps: Deps, projectId: string): Promise<string[]> {
  try {
    return Object.values(await deps.projectEnv(projectId));
  } catch (error) {
    if (error instanceof EnvProblem) {
      return [];
    }
    throw error;
  }
}

async function envRefusal(deps: Deps, projectId: string): Promise<Opened | null> {
  try {
    await deps.projectEnv(projectId);

    return null;
  } catch (error) {
    if (error instanceof EnvProblem) {
      return { outcome: Outcome.Refused, why: ENV_REFUSAL[error.kind], ...(error.key && { detail: error.key }) };
    }
    throw error;
  }
}

async function shown(deps: Deps, projectId: string, app: AppStatus | null): Promise<AppStatus | null> {
  if (!app?.reason) {
    return app;
  }

  return { ...app, reason: hide(app.reason, await secretsOf(deps, projectId)) };
}

const readinessOf = (app: AppStatus | null): Readiness => (app?.state === 'down' ? Readiness.NoApp : Readiness.Live);

const overdue = (deps: Deps, row: SandboxRow): boolean => deps.nowMs() - (row.startedAtMs ?? row.createdAtMs) > STUCK_MS;

async function advance(deps: Deps, row: SandboxRow): Promise<SandboxRow> {
  const output = await readStage(deps, row);
  const stage = output === null ? null : stageOf(output);
  const failure = output === null ? null : failureOf(output);
  if (stage === Stage.Failed && failure) {
    const reason = failure.reason ? hide(failure.reason, await secretsOf(deps, row.projectId)) : failure.reason;
    await fail(deps, row, storeFailure({ ...failure, reason }));

    return (await deps.store.byProject(row.projectId)) ?? row;
  }
  if (!READY_STAGES.has(stage) && overdue(deps, row)) {
    await fail(deps, row, storeFailure({ stage: FAILED_STAGE_TIMEOUT, reason: `Did not start within ${STUCK_MS / MINUTE_MS} minutes` }));

    return (await deps.store.byProject(row.projectId)) ?? row;
  }
  if (!READY_STAGES.has(stage)) {
    return row;
  }

  const view = await deps.provider.view(row.providerName);

  return (await deps.store.move(row.id, [SandboxState.Installing, SandboxState.Starting], SandboxState.Running, { deadlineAtMs: view.deadlineMs ?? row.deadlineAtMs })) ?? row;
}

export async function statusOf(deps: Deps, { projectId }: { projectId: string }): Promise<Status> {
  const first = await deps.store.byProject(projectId);
  if (!first) {
    return { state: null, sid: null, deadlineMs: null, warnInMs: null, failedStage: null, failedReason: null, app: null, readiness: null };
  }

  const row = [SandboxState.Creating, SandboxState.Installing, SandboxState.Starting].includes(first.state) ? await advance(deps, first) : first;
  const running = row.state === SandboxState.Running;
  if (running && row.shareSessionId) {
    await deps.shares.touch(row.shareSessionId, deps.nowMs());
  }

  const failure = row.state === SandboxState.Failed && row.failedStage ? parseFailure(row.failedStage) : null;
  const app = running ? await readApp(deps, row) : null;

  return { state: row.state, sid: row.shareSessionId, deadlineMs: row.deadlineAtMs, warnInMs: running ? warningIn(row.deadlineAtMs, deps.nowMs()) : null, failedStage: failure?.stage ?? null, failedReason: failure?.reason || null, app, readiness: running ? readinessOf(app) : null };
}

export async function activity(deps: Deps, { projectId, userId }: { projectId: string; userId: string }): Promise<{ extended: boolean }> {
  const row = await deps.store.byProject(projectId);
  if (!row) {
    return { extended: false };
  }

  const nowMs = deps.nowMs();
  const lease = leaseOf({ state: row.state, deadlineMs: row.deadlineAtMs, startedAtMs: row.startedAtMs }, nowMs);
  if (lease.move !== LeaseMove.Extend) {
    return { extended: false };
  }

  const share = row.shareSessionId ? await deps.shares.session(row.shareSessionId) : null;
  if (share?.ended) {
    return { extended: false };
  }

  const won = await deps.store.extend(row.id, { readMs: row.deadlineAtMs as number, nextMs: lease.deadlineMs, by: userId, atMs: nowMs });
  if (!won) {
    return { extended: false };
  }

  try {
    const view = await deps.provider.extend(row.providerName, lease.byMs);
    await deps.store.move(row.id, [SandboxState.Running], SandboxState.Running, { deadlineAtMs: view.deadlineMs ?? lease.deadlineMs });
  } catch (error) {
    if (!(error instanceof NotRunning)) {
      throw error;
    }
    await closeRow(deps, won);

    return { extended: false };
  }

  if (row.shareSessionId) {
    await deps.shares.touch(row.shareSessionId, nowMs);
  }

  return { extended: true };
}
