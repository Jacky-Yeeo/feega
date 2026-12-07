import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { Metric, Subject, THRESHOLDS } from './anomaly';
import { HOUR_MS } from './limits';
import { sandboxStore, type SandboxStore } from './ledger-db';
import { reap } from './reaper';
import { SandboxState } from './states';
import type { Deps } from './service';
import { fakeProvider } from './testing/fake-provider';

const NOW = Date.UTC(2026, 11, 6, 12, 0, 0);
const ORG = '11111111-1111-4111-8111-111111111111';
const UNIQUE = { cloud_sandboxes: ['project_id'], cloud_sandbox_sessions: ['provider_session_id'], cloud_sandbox_flags: ['subject_kind', 'subject_id', 'resolved_at'] };
const OPENS = THRESHOLDS[Subject.User][Metric.Opens] + 1;

function setup(db: SupabaseClient = fakeDb({}, { unique: UNIQUE })) {
  const store = sandboxStore(db);
  const deps: Deps = {
    provider: fakeProvider(NOW),
    store,
    env: {},
    nowMs: () => NOW,
    host: { spec: 'feega@0.5.9' },
    projectEnv: async () => ({}),
    region: 'fra1',
    shares: { fresh: async () => null, visitors: async () => 0, session: async () => null, start: async () => ({ sid: 's', url: 'u', expiresAtMs: NOW, ended: false }), touch: async () => undefined, close: async () => undefined, hostToken: async () => 'h' }
  };

  return { deps, store };
}

async function opensBy(store: SandboxStore, userId: string, count: number, startedAtMs = NOW - 2 * HOUR_MS) {
  const row = (await store.insert({ orgId: ORG, projectId: crypto.randomUUID(), providerName: `fs-${userId}`, region: 'fra1', repo: 'acme/shop', shareSessionId: null, hostVersion: '0.5.9', createdBy: userId, baseSha: null }, startedAtMs))!;
  await store.move(row.id, [SandboxState.Creating], SandboxState.Stopped);

  for (let index = 0; index < count; index++) {
    await store.book({ providerSessionId: `${userId}-${index}`, sandboxId: row.id, orgId: ORG, projectId: row.projectId, startedAtMs, stoppedAtMs: startedAtMs + 60_000, stopReason: null, durationMs: 60_000, activeCpuMs: 0, ingressBytes: 0, egressBytes: 0, costMicros: 1, costIsWorstCase: false, reconciledAtMs: NOW });
  }
}

describe('the reaper flags anomalous use', () => {
  it('flags nothing for ordinary use', async () => {
    const { deps, store } = setup();
    await opensBy(store, 'ada', 3);

    expect((await reap(deps)).flagged).toBe(0);
    expect(await store.flags()).toEqual([]);
  });

  it('flags a user who opened too many sandboxes, and pauses them', async () => {
    const { deps, store } = setup();
    await opensBy(store, 'ada', OPENS);

    expect((await reap(deps)).flagged).toBe(1);
    expect(await store.flags()).toEqual([expect.objectContaining({ subject: Subject.User, subjectId: 'ada', reason: expect.stringContaining('opens') })]);
    expect(await store.pausedBy('ada', ORG)).toBe(true);
    expect(await store.pausedBy('bo', ORG)).toBe(false);
  });

  it('flags an account once, however many times the cron runs', async () => {
    const { deps, store } = setup();
    await opensBy(store, 'ada', OPENS);

    await reap(deps);

    expect((await reap(deps)).flagged).toBe(0);
    expect(await store.flags()).toHaveLength(1);
  });

  it('does not flag again right after an admin lifted the pause', async () => {
    const { deps, store } = setup();
    await opensBy(store, 'ada', OPENS);
    await reap(deps);
    await store.resolve((await store.flags())[0].id, 'boss', NOW - 1000);

    expect((await reap(deps)).flagged).toBe(0);
  });

  it('flags an org whose users each stay under the user limits', async () => {
    const { deps, store } = setup();
    const perUser = Math.floor(THRESHOLDS[Subject.User][Metric.Opens] * 0.6);
    const users = ['a', 'b', 'c', 'd'];

    for (const user of users) {
      await opensBy(store, user, perUser);
    }
    await reap(deps);

    expect((await store.flags()).map((flag) => [flag.subject, flag.subjectId])).toEqual([[Subject.Org, ORG]]);
  });

  it('keeps reaping and flags nothing while the flags table is not in the database', async () => {
    const db = fakeDb({}, { unique: UNIQUE });
    const withoutFlags = {
      from: (table: string) => {
        if (table !== 'cloud_sandbox_flags') {
          return db.from(table);
        }
        const builder: Record<string, unknown> = {};
        for (const name of ['select', 'eq', 'in', 'is', 'gte', 'order', 'limit', 'update', 'insert']) {
          builder[name] = () => builder;
        }
        builder.then = (resolve: (value: unknown) => unknown) => resolve({ data: null, error: { code: 'PGRST205', message: 'no table' } });

        return builder;
      }
    } as unknown as SupabaseClient;
    const { deps, store } = setup(withoutFlags);
    await opensBy(store, 'ada', OPENS);

    expect((await reap(deps)).flagged).toBe(0);
  });
});
