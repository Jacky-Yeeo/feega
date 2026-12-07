import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { NotReady, sandboxStore, type NewSandbox } from './ledger-db';
import { SandboxState } from './states';

const UNIQUE = { cloud_sandboxes: ['project_id'], cloud_sandbox_sessions: ['provider_session_id'] };
const NOW = Date.UTC(2026, 11, 5, 12, 0, 0);

const fresh = (over: Partial<NewSandbox> = {}): NewSandbox => ({
  orgId: 'org-1',
  projectId: 'proj-1',
  providerName: 'fs-abc',
  region: 'fra1',
  repo: 'acme/shop',
  shareSessionId: 'sid1',
  hostVersion: '0.5.9',
  createdBy: 'ada',
  baseSha: 'abc',
  ...over
});

const setup = () => {
  const db = fakeDb({}, { unique: UNIQUE });

  return { db, store: sandboxStore(db) };
};

describe('the sandbox ledger', () => {
  it('opens one row per project, and the second claim loses', async () => {
    const { store } = setup();

    const first = await store.insert(fresh(), NOW);
    const second = await store.insert(fresh({ createdBy: 'bo' }), NOW);

    expect(first).toMatchObject({ projectId: 'proj-1', state: SandboxState.Creating, createdBy: 'ada' });
    expect(second).toBeNull();
    expect((await store.byProject('proj-1'))?.createdBy).toBe('ada');
  });

  it('moves a row only from the states the caller names: a compare-and-swap on state', async () => {
    const { store } = setup();
    const row = (await store.insert(fresh(), NOW))!;

    expect(await store.move(row.id, [SandboxState.Stopped], SandboxState.Starting)).toBeNull();
    expect(await store.move(row.id, [SandboxState.Creating], SandboxState.Installing)).toMatchObject({ state: SandboxState.Installing });
    expect(await store.move(row.id, [SandboxState.Creating], SandboxState.Installing)).toBeNull();
  });

  it('writes the patch with the move', async () => {
    const { store } = setup();
    const row = (await store.insert(fresh(), NOW))!;

    const moved = await store.move(row.id, [SandboxState.Creating], SandboxState.Running, { startedAtMs: NOW, deadlineAtMs: NOW + 300_000, providerSessionId: 'sess_1' });

    expect(moved).toMatchObject({ startedAtMs: NOW, deadlineAtMs: NOW + 300_000, providerSessionId: 'sess_1' });
  });

  it('extends the lease only if the deadline is still the one the caller read, and the row is running', async () => {
    const { store } = setup();
    const row = (await store.insert(fresh(), NOW))!;
    await store.move(row.id, [SandboxState.Creating], SandboxState.Running, { startedAtMs: NOW, deadlineAtMs: NOW + 300_000 });

    const stale = await store.extend(row.id, { readMs: NOW + 1, nextMs: NOW + 600_000, by: 'ada', atMs: NOW });
    const won = await store.extend(row.id, { readMs: NOW + 300_000, nextMs: NOW + 600_000, by: 'ada', atMs: NOW + 1000 });

    expect(stale).toBeNull();
    expect(won).toMatchObject({ deadlineAtMs: NOW + 600_000, lastActivityBy: 'ada', lastActivityAtMs: NOW + 1000 });
  });

  it('never extends a row that is not running, even with the right deadline', async () => {
    const { store } = setup();
    const row = (await store.insert(fresh(), NOW))!;
    await store.move(row.id, [SandboxState.Creating], SandboxState.Running, { startedAtMs: NOW, deadlineAtMs: NOW + 300_000 });
    await store.move(row.id, [SandboxState.Running], SandboxState.Stopping);

    expect(await store.extend(row.id, { readMs: NOW + 300_000, nextMs: NOW + 600_000, by: 'ada', atMs: NOW })).toBeNull();
  });

  it('lists the live rows for the reaper', async () => {
    const { store } = setup();
    const a = (await store.insert(fresh(), NOW))!;
    await store.insert(fresh({ projectId: 'proj-2', providerName: 'fs-def' }), NOW);
    await store.move(a.id, [SandboxState.Creating], SandboxState.Stopped);

    expect((await store.live()).map((row) => row.projectId)).toEqual(['proj-2']);
  });

  it('finds a row by provider name, stopped ones included, so the reaper can tell an orphan', async () => {
    const { store } = setup();
    const a = (await store.insert(fresh(), NOW))!;
    await store.move(a.id, [SandboxState.Creating], SandboxState.Stopped);

    expect(await store.byName('fs-abc')).toMatchObject({ id: a.id, state: SandboxState.Stopped });
    expect(await store.byName('fs-none')).toBeNull();
  });

  it('books a provider session once, and updates it when it is reconciled', async () => {
    const { store, db } = setup();
    const row = (await store.insert(fresh(), NOW))!;
    const session = { providerSessionId: 'sess_1', sandboxId: row.id, orgId: 'org-1', projectId: 'proj-1', startedAtMs: NOW, stoppedAtMs: null, stopReason: null, durationMs: null, activeCpuMs: null, ingressBytes: null, egressBytes: null, costMicros: 0, costIsWorstCase: true, reconciledAtMs: null };

    await store.book(session);
    await store.book({ ...session, stoppedAtMs: NOW + 1000, durationMs: 1000, costMicros: 707, costIsWorstCase: false, reconciledAtMs: NOW + 2000 });

    expect(db.tables.cloud_sandbox_sessions).toHaveLength(1);
    expect(await store.sessionsSince('org-1', NOW - 1)).toEqual([expect.objectContaining({ providerSessionId: 'sess_1', costMicros: 707, costIsWorstCase: false })]);
  });

  it('lists only the sessions of one org inside the window', async () => {
    const { store } = setup();
    const row = (await store.insert(fresh(), NOW))!;
    const base = { sandboxId: row.id, projectId: 'proj-1', stoppedAtMs: null, stopReason: null, durationMs: null, activeCpuMs: null, ingressBytes: null, egressBytes: null, costMicros: 5, costIsWorstCase: true, reconciledAtMs: null };
    await store.book({ ...base, providerSessionId: 'a', orgId: 'org-1', startedAtMs: NOW });
    await store.book({ ...base, providerSessionId: 'b', orgId: 'org-2', startedAtMs: NOW });
    await store.book({ ...base, providerSessionId: 'c', orgId: 'org-1', startedAtMs: NOW - 100_000_000 });

    expect((await store.sessionsSince('org-1', NOW - 1000)).map((s) => s.providerSessionId)).toEqual(['a']);
  });
});

describe('before the migration is applied', () => {
  const missing = (code: string) =>
    ({
      from: () => {
        const builder: Record<string, unknown> = {};
        for (const name of ['select', 'eq', 'in', 'is', 'gte', 'lt', 'order', 'limit', 'update', 'insert', 'upsert']) {
          builder[name] = () => builder;
        }
        builder.then = (resolve: (value: unknown) => unknown) => resolve({ data: null, error: { code, message: 'relation "public.cloud_sandboxes" does not exist' } });
        builder.maybeSingle = async () => ({ data: null, error: { code, message: 'no table' } });
        builder.single = builder.maybeSingle;

        return builder;
      }
    }) as unknown as SupabaseClient;

  it('says NotReady for a missing table, from Postgres or from PostgREST', async () => {
    for (const code of ['42P01', 'PGRST205']) {
      const store = sandboxStore(missing(code));

      await expect(store.byProject('proj-1')).rejects.toBeInstanceOf(NotReady);
      await expect(store.live()).rejects.toBeInstanceOf(NotReady);
    }
  });

  it('keeps any other database error an error', async () => {
    const store = sandboxStore(missing('XX000'));

    await expect(store.byProject('proj-1')).rejects.not.toBeInstanceOf(NotReady);
  });
});
