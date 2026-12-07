import type { NetworkPolicy } from '@vercel/sandbox';

export enum RunState {
  Missing = 'missing',
  Pending = 'pending',
  Running = 'running',
  Stopping = 'stopping',
  Stopped = 'stopped',
  Failed = 'failed'
}

export type ProviderView = { name: string; state: RunState; sessionId: string | null; deadlineMs: number | null };

export type CreateSpec = { name: string; tags: Record<string, string>; timeoutMs: number; networkPolicy: NetworkPolicy; baseSnapshotId?: string | null };

export type Command = { cmd: string; args?: string[]; env?: Record<string, string>; cwd?: string; detached?: boolean };

export type RunResult = { exitCode: number | null; stdout: string; stderr: string };

export type ProviderSession = {
  id: string;
  startedAtMs: number | null;
  stoppedAtMs: number | null;
  durationMs: number | null;
  activeCpuMs: number | null;
  ingressBytes: number | null;
  egressBytes: number | null;
  stopReason: string | null;
};

export type ProviderSandbox = { name: string; tags: Record<string, string>; createdAtMs: number };

export type ProviderSnapshot = { id: string; sizeBytes: number; createdAtMs: number; expiresAtMs: number | null };

export class NotRunning extends Error {
  constructor(name: string, state: RunState) {
    super(`sandbox ${name} is ${state}, not running`);
  }
}

export interface SandboxProvider {
  view(name: string): Promise<ProviderView>;
  create(spec: CreateSpec): Promise<ProviderView>;
  stop(name: string): Promise<void>;
  remove(name: string): Promise<void>;
  extend(name: string, ms: number): Promise<ProviderView>;
  retarget(name: string, policy: NetworkPolicy): Promise<void>;
  run(name: string, command: Command): Promise<RunResult>;
  write(name: string, path: string, content: string | Uint8Array): Promise<void>;
  snapshotBytes(name: string): Promise<number>;
  sessions(name: string): Promise<ProviderSession[]>;
  snapshots(): Promise<ProviderSnapshot[]>;
  dropSnapshot(id: string): Promise<void>;
  tagged(tags: Record<string, string>): Promise<string[]>;
  all(): Promise<ProviderSandbox[]>;
}
