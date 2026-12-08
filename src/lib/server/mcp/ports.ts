import type { AppChoice } from '../../../../packages/share-protocol/src/apps';
import type { Answered, AskArgs, AskKind, Level } from '../../../../packages/share-protocol/src/ask';

export enum ProjectSandbox {
  Running = 'running',
  Starting = 'starting',
  Paused = 'paused',
  NeverOpened = 'never opened'
}

export type ProjectInfo = {
  id: string;
  orgId: string;
  name: string;
  repo: string | null;
  branch: string | null;
  lastEditedAt: string | null;
  lastEditedBy: string | null;
};

export type ProjectStatus = { sandbox: ProjectSandbox; attached: boolean; viewers: number };

export type ProjectListing = ProjectInfo & ProjectStatus;

export type Presence = { name: string; surface: 'local' | 'cloud'; device: string | null; since: string };

export type ProjectsPort = {
  list: (orgIds: string[]) => Promise<ProjectListing[]>;
  find: (orgIds: string[], ref: string) => Promise<ProjectInfo | null>;
  presence: (project: ProjectInfo) => Promise<Presence[]>;
};

export type RepoTarget = { repo: string; branch: string; userId: string };

export type FileEdit = { path: string; content: string; message: string };

export type RepoPort = {
  read: (target: RepoTarget, path: string) => Promise<string>;
  edit: (target: RepoTarget, edit: FileEdit) => Promise<{ commitUrl: string }>;
};

export enum Surface {
  Relay = 'relay',
  Cloud = 'cloud'
}

export type Place = { surface: Surface; seenAt: string; session: string | null };

export type Question = { project: ProjectInfo; caller: Caller; kind: AskKind; place: Place; args?: AskArgs };

export type Asker = (question: Question) => Promise<Answered>;

export type Landed = Answered & { place: Place };

export type LivePort = {
  ask: (project: ProjectInfo, caller: Caller, kind: AskKind, args?: AskArgs) => Promise<Landed | null>;
  places: (project: ProjectInfo) => Promise<Place[]>;
};

export type CloudLink = { ok: true; url: string } | { ok: false; reason: string };

export type CloudPort = { link: (project: ProjectInfo, caller: Caller) => Promise<CloudLink>; liveLink: (session: string) => string };

export enum Phase {
  Asleep = 'asleep',
  Waking = 'waking',
  Awake = 'awake',
  Failed = 'failed'
}

export type SandboxView = { phase: Phase; failure: string | null; appDown?: string | null; appStarting?: boolean; apps?: AppChoice[] };

export type Opening = { ok: true; paused: string | null } | { ok: false; reason: string };

export type SandboxPort = {
  status: (project: ProjectInfo) => Promise<SandboxView>;
  open: (project: ProjectInfo, caller: Caller, app?: string) => Promise<Opening>;
  chooseApp: (project: ProjectInfo, caller: Caller, app: string) => Promise<Opening>;
};

export type Clock = { now: () => number; sleep: (ms: number) => Promise<void> };

export enum AuditResult {
  Ok = 'ok',
  Refused = 'refused',
  Failed = 'failed'
}

export type AuditEntry = { orgId: string; userId: string; client: string; projectId: string; tool: string; args: Record<string, unknown>; result: AuditResult; detail: string; durationMs: number };

export type AuditPort = { record: (entry: AuditEntry) => Promise<void> };

export type McpPorts = { projects: ProjectsPort; repo: RepoPort; live: LivePort; cloud: CloudPort; sandbox: SandboxPort; clock: Clock; audit: AuditPort };

export type Caller = { userId: string; orgIds: string[]; editOrgIds: string[]; client?: string; grant?: Level };

export class ToolRefusal extends Error {}
