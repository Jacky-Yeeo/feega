import type { NetworkPolicy, Sandbox } from '@vercel/sandbox';
import { SANDBOX_IMAGE, VCPUS } from './limits';
import { NotRunning, RunState, type Command, type CreateSpec, type ProviderSession, type ProviderView, type RunResult, type SandboxProvider } from './provider';

export type SdkSandbox = Pick<Sandbox, 'name' | 'status' | 'expiresAt' | 'currentSession' | 'runCommand' | 'writeFiles' | 'extendTimeout' | 'stop' | 'update' | 'delete' | 'listSessions'>;

type Page<T> = { toArray: () => Promise<T[]> };

export type Sdk = {
  create: (params: Record<string, unknown>) => Promise<SdkSandbox>;
  get: (params: Record<string, unknown>) => Promise<SdkSandbox>;
  list: (params: Record<string, unknown>) => Promise<Page<{ name: string; createdAt?: number; tags?: Record<string, string> }>>;
  listSnapshots: (params: Record<string, unknown>) => Promise<Page<{ id: string; status: string; sizeBytes: number; createdAt: number; expiresAt?: number }>>;
  deleteSnapshot: (id: string) => Promise<void>;
};

export type Credentials = { token: string; teamId: string; projectId: string };

type Config = { sdk: Sdk; credentials: Credentials; region: string };

type Finished = { exitCode: number | null; stdout: () => Promise<string>; stderr: () => Promise<string> };

const NOT_FOUND = 404;
const STOPPABLE: ReadonlySet<RunState> = new Set([RunState.Running, RunState.Pending]);
const SNAPSHOT_DELETED = 'deleted';

const STATE_OF: Record<string, RunState> = {
  pending: RunState.Pending,
  running: RunState.Running,
  stopping: RunState.Stopping,
  snapshotting: RunState.Stopping,
  stopped: RunState.Stopped,
  failed: RunState.Failed,
  aborted: RunState.Failed
};

const isMissing = (error: unknown) => (error as { response?: { status?: number } }).response?.status === NOT_FOUND;

const orNull = (value: unknown) => (typeof value === 'number' ? value : null);

const GONE = (name: string): ProviderView => ({ name, state: RunState.Missing, sessionId: null, deadlineMs: null });

function viewOf(box: SdkSandbox): ProviderView {
  return {
    name: box.name,
    state: STATE_OF[box.status] ?? RunState.Failed,
    sessionId: box.currentSession()?.sessionId ?? null,
    deadlineMs: box.expiresAt?.getTime() ?? null
  };
}

function sessionOf(one: Record<string, unknown>): ProviderSession {
  const transfer = one.networkTransfer as { ingress: number; egress: number } | undefined;

  return {
    id: one.id as string,
    startedAtMs: orNull(one.startedAt),
    stoppedAtMs: orNull(one.stoppedAt),
    durationMs: orNull(one.duration),
    activeCpuMs: orNull(one.activeCpuUsageMs),
    ingressBytes: orNull(transfer?.ingress),
    egressBytes: orNull(transfer?.egress),
    stopReason: (one.stopReason as string | undefined) ?? null
  };
}

export function vercelProvider({ sdk, credentials, region }: Config): SandboxProvider {
  const find = async (name: string, resume: boolean): Promise<SdkSandbox | null> => {
    try {
      return await sdk.get({ name, resume, ...credentials });
    } catch (error) {
      if (isMissing(error)) {
        return null;
      }
      throw error;
    }
  };

  const running = async (name: string): Promise<SdkSandbox> => {
    const box = await find(name, false);
    const state = box ? viewOf(box).state : RunState.Missing;
    if (!box || state !== RunState.Running) {
      throw new NotRunning(name, state);
    }

    return box;
  };

  const dropSnapshots = async (name: string) => {
    const page = await sdk.listSnapshots({ name, ...credentials });

    for (const snapshot of (await page.toArray()).filter((one) => one.status !== SNAPSHOT_DELETED)) {
      await sdk.deleteSnapshot(snapshot.id);
    }
  };

  return {
    async view(name) {
      const box = await find(name, false);

      return box ? viewOf(box) : GONE(name);
    },

    async create(spec: CreateSpec) {
      const params = {
        name: spec.name,
        persistent: false,
        resources: { vcpus: VCPUS },
        timeout: spec.timeoutMs,
        region,
        tags: spec.tags,
        networkPolicy: spec.networkPolicy,
        ...credentials
      };
      const fromImage = () => sdk.create({ ...params, image: SANDBOX_IMAGE });
      if (!spec.baseSnapshotId) {
        return viewOf(await fromImage());
      }

      try {
        return viewOf(await sdk.create({ ...params, source: { type: 'snapshot', snapshotId: spec.baseSnapshotId } }));
      } catch (error) {
        if (!isMissing(error)) {
          throw error;
        }

        return viewOf(await fromImage());
      }
    },

    async stop(name) {
      const box = await find(name, false);
      if (!box || !STOPPABLE.has(viewOf(box).state)) {
        return;
      }

      await box.stop();
    },

    async remove(name) {
      const box = await find(name, false);
      if (!box) {
        await dropSnapshots(name);

        return;
      }

      await box.delete({ deleteOrphanSnapshots: true });
    },

    async extend(name, ms) {
      const box = await running(name);
      await box.extendTimeout(ms);

      return viewOf(box);
    },

    async retarget(name, policy: NetworkPolicy) {
      const box = await find(name, false);
      if (!box) {
        throw new NotRunning(name, RunState.Missing);
      }

      await box.update({ networkPolicy: policy });
    },

    async run(name, command: Command): Promise<RunResult> {
      const box = await running(name);
      const done = await box.runCommand({ ...command, detached: command.detached ?? false } as never);
      if (command.detached) {
        return { exitCode: null, stdout: '', stderr: '' };
      }

      const finished = done as unknown as Finished;

      return { exitCode: finished.exitCode, stdout: await finished.stdout(), stderr: await finished.stderr() };
    },

    async write(name, path, content) {
      const box = await running(name);

      await box.writeFiles([{ path, content }]);
    },

    async snapshotBytes(name) {
      const page = await sdk.listSnapshots({ name, ...credentials });

      return (await page.toArray()).filter((one) => one.status !== SNAPSHOT_DELETED).reduce((sum, one) => sum + one.sizeBytes, 0);
    },

    async snapshots() {
      const page = await sdk.listSnapshots({ ...credentials });

      return (await page.toArray())
        .filter((one) => one.status !== SNAPSHOT_DELETED)
        .map((one) => ({ id: one.id, sizeBytes: one.sizeBytes, createdAtMs: one.createdAt, expiresAtMs: one.expiresAt ?? null }));
    },

    async dropSnapshot(id) {
      await sdk.deleteSnapshot(id);
    },

    async sessions(name) {
      const box = await find(name, false);
      if (!box) {
        return [];
      }

      const page = (await box.listSessions()) as unknown as Page<Record<string, unknown>>;

      return (await page.toArray()).map(sessionOf);
    },

    async all() {
      const page = await sdk.list({ ...credentials });

      return (await page.toArray()).map((one) => ({ name: one.name, tags: one.tags ?? {}, createdAtMs: one.createdAt ?? 0 }));
    },

    async tagged(tags) {
      const page = await sdk.list({ tags, ...credentials });

      return (await page.toArray()).map((one) => one.name);
    }
  };
}
