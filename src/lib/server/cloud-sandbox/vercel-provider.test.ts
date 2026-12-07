import { describe, expect, it } from 'vitest';
import { NotRunning, RunState } from './provider';
import { vercelProvider, type SdkSandbox, type Sdk } from './vercel-provider';

const CREDENTIALS = { token: 'tok', teamId: 'team_1', projectId: 'prj_1' };
const NAME = 'fs-abc';

type Calls = { op: string; args: unknown }[];

function fakeSandbox(calls: Calls, status: string, overrides: Partial<SdkSandbox> = {}): SdkSandbox {
  const record = (op: string) => async (args?: unknown) => {
    calls.push({ op, args });
  };

  return {
    name: NAME,
    status,
    expiresAt: new Date(2_000_000),
    currentSession: () => ({ sessionId: 'sess_1' }),
    runCommand: async (params: unknown) => {
      calls.push({ op: 'runCommand', args: params });

      return { exitCode: 0, stdout: async () => 'out', stderr: async () => '' };
    },
    writeFiles: record('writeFiles'),
    extendTimeout: record('extendTimeout'),
    stop: record('stop'),
    update: record('update'),
    delete: record('delete'),
    listSessions: async () => ({
      toArray: async () => [{ id: 'sess_1', startedAt: 1000, stoppedAt: 4000, duration: 3000, activeCpuUsageMs: 500, networkTransfer: { ingress: 10, egress: 20 }, stopReason: 'timeout' }]
    }),
    ...overrides
  } as unknown as SdkSandbox;
}

function fakeSdk(calls: Calls, status: string, found = true): Sdk {
  return {
    create: async (params) => {
      calls.push({ op: 'create', args: params });

      return fakeSandbox(calls, 'running');
    },
    get: async (params) => {
      calls.push({ op: 'get', args: params });
      if (!found) {
        throw Object.assign(new Error('not found'), { response: { status: 404 } });
      }

      return fakeSandbox(calls, status);
    },
    list: async (params) => {
      calls.push({ op: 'list', args: params });

      return { toArray: async () => [{ name: 'fs-a' }, { name: 'fs-b' }] };
    },
    listSnapshots: async (params) => {
      calls.push({ op: 'listSnapshots', args: params });

      return { toArray: async () => [{ id: 'snap_old', status: 'created', sizeBytes: 5, createdAt: 7, expiresAt: 9 }, { id: 'snap_gone', status: 'deleted', sizeBytes: 5, createdAt: 8 }] };
    },
    deleteSnapshot: async (id) => {
      calls.push({ op: 'deleteSnapshot', args: id });
    }
  };
}

const opsOf = (calls: Calls) => calls.map((call) => call.op);

function provider(status: string, found = true) {
  const calls: Calls = [];

  return { calls, port: vercelProvider({ sdk: fakeSdk(calls, status, found), credentials: CREDENTIALS, region: 'fra1' }) };
}

describe('the Vercel provider', () => {
  it('reads a stopped sandbox without resuming it', async () => {
    const { calls, port } = provider('stopped');

    const view = await port.view(NAME);

    expect(view.state).toBe(RunState.Stopped);
    expect(calls[0]).toEqual({ op: 'get', args: expect.objectContaining({ name: NAME, resume: false }) });
  });

  it('answers missing for a sandbox the provider does not know', async () => {
    const { port } = provider('stopped', false);

    expect((await port.view(NAME)).state).toBe(RunState.Missing);
  });

  it('creates not persistent, so stopping keeps no snapshot: 2 vCPU, the Node 24 image', async () => {
    const { calls, port } = provider('running');

    await port.create({ name: NAME, tags: { org: 'o', project: 'p' }, timeoutMs: 300_000, networkPolicy: 'deny-all' });

    expect(calls[0].args).toEqual(
      expect.objectContaining({
        name: NAME,
        persistent: false,
        image: 'vercel/sandbox/node:24',
        resources: { vcpus: 2 },
        timeout: 300_000,
        region: 'fra1',
        tags: { org: 'o', project: 'p' },
        networkPolicy: 'deny-all',
        ...CREDENTIALS
      })
    );
  });

  it('creates from the base snapshot when one is given: no image, the snapshot as the source', async () => {
    const { calls, port } = provider('running');

    await port.create({ name: NAME, tags: {}, timeoutMs: 300_000, networkPolicy: 'deny-all', baseSnapshotId: 'snap_base' });

    expect(calls[0].args).toEqual(expect.objectContaining({ name: NAME, persistent: false, source: { type: 'snapshot', snapshotId: 'snap_base' } }));
    expect(calls[0].args).not.toHaveProperty('image');
  });

  it('falls back to the image when the base snapshot is gone, so a deleted base never blocks an open', async () => {
    const calls: Calls = [];
    const sdk = fakeSdk(calls, 'running');
    const create = sdk.create;
    sdk.create = async (params) => {
      if (params.source) {
        calls.push({ op: 'create', args: params });
        throw Object.assign(new Error('snapshot not found'), { response: { status: 404 } });
      }

      return create(params);
    };

    await vercelProvider({ sdk, credentials: CREDENTIALS, region: 'fra1' }).create({ name: NAME, tags: {}, timeoutMs: 300_000, networkPolicy: 'deny-all', baseSnapshotId: 'snap_base' });

    expect(calls.filter((call) => call.op === 'create').map((call) => (call.args as { image?: string }).image)).toEqual([undefined, 'vercel/sandbox/node:24']);
  });

  it('stops a sandbox that is still pending, so a boot in progress cannot outlive its stop', async () => {
    const { calls, port } = provider('pending');

    await port.stop(NAME);

    expect(opsOf(calls)).toContain('stop');
  });

  it('does not stop a sandbox that is already stopped', async () => {
    const { calls, port } = provider('stopped');

    await port.stop(NAME);

    expect(opsOf(calls)).not.toContain('stop');
  });

  it('refuses to extend a sandbox that is not running, and never calls extend', async () => {
    for (const status of ['stopped', 'stopping', 'snapshotting', 'pending', 'failed']) {
      const { calls, port } = provider(status);

      await expect(port.extend(NAME, 60_000)).rejects.toBeInstanceOf(NotRunning);
      expect(opsOf(calls)).not.toContain('extendTimeout');
    }
  });

  it('extends a running sandbox', async () => {
    const { calls, port } = provider('running');

    await port.extend(NAME, 60_000);

    expect(opsOf(calls)).toContain('extendTimeout');
    expect(calls.find((call) => call.op === 'extendTimeout')?.args).toBe(60_000);
  });

  it('refuses to run a command or write a file on a sandbox that is not running', async () => {
    const { calls, port } = provider('stopped');

    await expect(port.run(NAME, { cmd: 'ls' })).rejects.toBeInstanceOf(NotRunning);
    await expect(port.write(NAME, '/a', 'x')).rejects.toBeInstanceOf(NotRunning);

    expect(opsOf(calls)).not.toContain('runCommand');
    expect(opsOf(calls)).not.toContain('writeFiles');
  });

  it('runs a detached command with its own env', async () => {
    const { calls, port } = provider('running');

    await port.run(NAME, { cmd: 'sh', args: ['-c', 'echo'], env: { A: '1' }, detached: true });

    expect(calls.find((call) => call.op === 'runCommand')?.args).toEqual(expect.objectContaining({ cmd: 'sh', args: ['-c', 'echo'], env: { A: '1' }, detached: true }));
  });

  it('changes the network policy without waking a stopped sandbox', async () => {
    const { calls, port } = provider('stopped');

    await port.retarget(NAME, 'deny-all');

    expect(opsOf(calls)).toEqual(['get', 'update']);
    expect(calls[0].args).toEqual(expect.objectContaining({ resume: false }));
    expect(calls[1].args).toEqual({ networkPolicy: 'deny-all' });
  });

  it('stops only a running sandbox', async () => {
    const stopped = provider('stopped');
    await stopped.port.stop(NAME);
    expect(opsOf(stopped.calls)).not.toContain('stop');

    const running = provider('running');
    await running.port.stop(NAME);
    expect(opsOf(running.calls)).toContain('stop');
  });

  it('removes a sandbox together with its orphan snapshots', async () => {
    const { calls, port } = provider('stopped');

    await port.remove(NAME);

    expect(calls.find((call) => call.op === 'delete')?.args).toEqual({ deleteOrphanSnapshots: true });
  });

  it('removes the snapshots that outlive a missing sandbox, skipping deleted ones', async () => {
    const { calls, port } = provider('stopped', false);

    await port.remove(NAME);

    expect(calls.filter((call) => call.op === 'deleteSnapshot').map((call) => call.args)).toEqual(['snap_old']);
  });

  it('lists provider sessions with what the ledger needs', async () => {
    const { port } = provider('stopped');

    expect(await port.sessions(NAME)).toEqual([
      { id: 'sess_1', startedAtMs: 1000, stoppedAtMs: 4000, durationMs: 3000, activeCpuMs: 500, ingressBytes: 10, egressBytes: 20, stopReason: 'timeout' }
    ]);
  });

  it('sums the size of the live snapshots of a sandbox, leaving deleted ones out', async () => {
    const { port } = provider('stopped');

    expect(await port.snapshotBytes(NAME)).toBe(5);
  });

  it('lists every live snapshot of the project, whoever made it, leaving deleted ones out', async () => {
    const { calls, port } = provider('stopped');

    expect(await port.snapshots()).toEqual([{ id: 'snap_old', sizeBytes: 5, createdAtMs: 7, expiresAtMs: 9 }]);
    expect(calls.find((call) => call.op === 'listSnapshots')!.args).toEqual(CREDENTIALS);
  });

  it('deletes one snapshot by id', async () => {
    const { calls, port } = provider('stopped');

    await port.dropSnapshot('snap_old');

    expect(calls.find((call) => call.op === 'deleteSnapshot')!.args).toBe('snap_old');
  });

  it('writes bytes as well as text', async () => {
    const { calls, port } = provider('running');

    await port.write(NAME, '/vercel/feega.tgz', new Uint8Array([1, 2]));

    expect(calls.find((call) => call.op === 'writeFiles')?.args).toEqual([{ path: '/vercel/feega.tgz', content: new Uint8Array([1, 2]) }]);
  });

  it('lists every sandbox of the project with its tags and creation time, tagged or not', async () => {
    const { port } = provider('running');

    expect(await port.all()).toEqual([{ name: 'fs-a', tags: {}, createdAtMs: 0 }, { name: 'fs-b', tags: {}, createdAtMs: 0 }]);
  });

  it('lists sandbox names by tag', async () => {
    const { calls, port } = provider('running');

    expect(await port.tagged({ app: 'feega' })).toEqual(['fs-a', 'fs-b']);
    expect(calls[0].args).toEqual(expect.objectContaining({ tags: { app: 'feega' } }));
  });
});
