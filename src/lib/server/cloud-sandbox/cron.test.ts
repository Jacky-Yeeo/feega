import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ env: {} as Record<string, string | undefined>, deps: null as unknown }));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));
vi.mock('$env/dynamic/public', () => ({ env: {} }));
vi.mock('$app/environment', () => ({ dev: false, browser: false }));
vi.mock('./deps', () => ({ sandboxDeps: () => mocks.deps }));

import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { sandboxStore } from './ledger-db';
import { reapHandler, stopAllHandler } from './cron';
import { fakeProvider } from './testing/fake-provider';
import type { Deps } from './service';

const NOW = Date.UTC(2026, 11, 5, 12, 0, 0);
const request = (headers: Record<string, string> = {}) => new Request('https://oh.feega.app/api/v1/cloud/sandbox/reap', { headers });

function depsWith(provider = fakeProvider(NOW)): Deps {
  return { provider, store: sandboxStore(fakeDb({}, { unique: { cloud_sandboxes: ['project_id'] } })), env: {}, projectEnv: async () => ({}), nowMs: () => NOW, host: { spec: 'feega@1' }, region: 'fra1', shares: {} as never };
}

beforeEach(() => {
  for (const key of Object.keys(mocks.env)) {
    delete mocks.env[key];
  }
  mocks.env.CRON_SECRET = 'cron';
  mocks.deps = depsWith();
});

describe('the sandbox cron handlers', () => {
  it('refuse a caller without the cron secret, and touch nothing', async () => {
    const provider = fakeProvider(NOW);
    mocks.deps = depsWith(provider);

    expect((await reapHandler(request())).status).toBe(401);
    expect((await stopAllHandler(request())).status).toBe(401);
    expect(provider.calls).toEqual([]);
  });

  it('reap reports what it did', async () => {
    const response = await reapHandler(request({ authorization: 'Bearer cron' }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ closed: 0, stopped: 0, failed: 0, capped: 0, orphans: 0, strays: 0, expired: 0, idle: 0, errors: 0, deleted: 0, flagged: 0, snapshots: 0, held: 0, leftovers: 0 });
  });

  it('reap does nothing when the sandbox is not configured', async () => {
    mocks.deps = null;

    expect(await (await reapHandler(request({ authorization: 'Bearer cron' }))).json()).toEqual({ skipped: 'not_configured' });
  });

  it('reap does nothing before the migration is applied', async () => {
    const deps = depsWith();
    const { NotReady } = await import('./ledger-db');
    deps.store = { ...deps.store, live: async () => { throw new NotReady(); } };
    mocks.deps = deps;

    expect(await (await reapHandler(request({ authorization: 'Bearer cron' }))).json()).toEqual({ skipped: 'not_ready' });
  });

  it('stop all stops every tagged sandbox', async () => {
    const provider = fakeProvider(NOW);
    await provider.create({ name: 'fs-a', tags: { app: 'feega-sandbox' }, timeoutMs: 1000, networkPolicy: 'deny-all' });
    mocks.deps = depsWith(provider);

    const response = await stopAllHandler(request({ authorization: 'Bearer cron' }));

    expect(await response.json()).toEqual({ stopped: 1 });
    expect(provider.boxes.get('fs-a')!.state).toBe('stopped');
  });

  it('stop all still works with the provider only, when the database is not ready', async () => {
    const provider = fakeProvider(NOW);
    await provider.create({ name: 'fs-a', tags: { app: 'feega-sandbox' }, timeoutMs: 1000, networkPolicy: 'deny-all' });
    const deps = depsWith(provider);
    const { NotReady } = await import('./ledger-db');
    deps.store = { ...deps.store, live: async () => { throw new NotReady(); } };
    mocks.deps = deps;

    const response = await stopAllHandler(request({ authorization: 'Bearer cron' }));

    expect(await response.json()).toEqual({ stopped: 1 });
    expect(provider.boxes.get('fs-a')!.state).toBe('stopped');
  });
});
