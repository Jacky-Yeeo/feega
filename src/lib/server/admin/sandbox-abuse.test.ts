import { describe, expect, it, vi } from 'vitest';
import { Subject } from '$lib/server/cloud-sandbox/anomaly';
import type { SandboxRow } from '$lib/server/cloud-sandbox/ledger-db';
import { SandboxState } from '$lib/server/cloud-sandbox/states';
import { abuseView, loadAbuse, revealEmail, unpause, type AbusePort } from './sandbox-abuse';

const NOW = Date.UTC(2026, 11, 6, 12, 0, 0);
const USER = 'a1b2c3d4-e5f6-4718-8a9b-0c1d2e3f4a5b';
const ORG = '11111111-1111-4111-8111-111111111111';
const PROJECT = '33333333-3333-4333-8333-333333333333';
const FLAG = '99999999-9999-4999-8999-999999999999';

const row = (over: Partial<SandboxRow> = {}): SandboxRow =>
  ({ id: 'row-1', orgId: ORG, projectId: PROJECT, createdBy: USER, state: SandboxState.Running, repo: 'acme/shop', createdAtMs: NOW, ...over }) as SandboxRow;

const port = (over: Partial<AbusePort> = {}): AbusePort => ({
  flags: async () => [],
  recent: async () => [],
  resolve: vi.fn(async () => undefined),
  emailOf: async () => 'ada@example.com',
  sessionsSince: async () => [],
  reconcilesSince: async () => [],
  snapshots: async () => [],
  ...over
});

describe('the sandbox abuse view', () => {
  it('shortens ids and shows no email', () => {
    const view = abuseView([{ id: FLAG, subject: Subject.User, subjectId: USER, reason: 'user opens 21 > 20', createdAtMs: NOW }], [row()]);

    expect(view.flags).toEqual([{ id: FLAG, subject: Subject.User, who: 'a1b2c3d4', reason: 'user opens 21 > 20', atMs: NOW }]);
    expect(view.recent).toEqual([{ id: 'row-1', userId: USER, user: 'a1b2c3d4', org: '11111111', project: '33333333', repo: 'acme/shop', state: SandboxState.Running, atMs: NOW }]);
    expect(JSON.stringify(view)).not.toContain('@');
  });

  it('asks for the last 50 sandboxes', async () => {
    const recent = vi.fn(async (_limit: number) => [] as SandboxRow[]);

    await loadAbuse(port({ recent }));

    expect(recent).toHaveBeenCalledWith(50);
  });
});

describe('the sandbox stats in the view', () => {
  it('reads the week of sessions and reconcile actions, and the rows to inspect', async () => {
    const sessionsSince = vi.fn(async (_since: number) => [{ startedAtMs: NOW - 3_600_000, stoppedAtMs: NOW, costMicros: 400 }]);
    const reconcilesSince = vi.fn(async (_since: number) => []);

    const view = await loadAbuse(port({ sessionsSince, reconcilesSince }), NOW);

    expect(sessionsSince).toHaveBeenCalledWith(NOW - 7 * 24 * 3_600_000);
    expect(reconcilesSince).toHaveBeenCalledWith(NOW - 7 * 24 * 3_600_000);
    expect(view.stats.today).toEqual({ hours: 1, costMicros: 400 });
  });
});

describe('the snapshot stats in the view', () => {
  it('reads the live snapshots of the provider', async () => {
    const snapshots = vi.fn(async () => [{ id: 's1', sizeBytes: 6_000_000_000, createdAtMs: NOW, expiresAtMs: null }]);

    const view = await loadAbuse(port({ snapshots }), NOW);

    expect(view.snapshots).toMatchObject({ count: 1, gigabytes: 6, alert: true });
  });
});

describe('lifting a pause', () => {
  it('resolves the flag as the admin, now', async () => {
    const resolve = vi.fn(async () => undefined);

    expect(await unpause(port({ resolve }), new URLSearchParams({ flag_id: FLAG }), 'boss', NOW)).toEqual({ ok: true });
    expect(resolve).toHaveBeenCalledWith(FLAG, 'boss', NOW);
  });

  it('refuses an id that is not a uuid, and touches nothing', async () => {
    const resolve = vi.fn(async () => undefined);

    expect(await unpause(port({ resolve }), new URLSearchParams({ flag_id: "x'; drop" }), 'boss', NOW)).toEqual({ ok: false, error: 'Not a flag id.' });
    expect(resolve).not.toHaveBeenCalled();
  });
});

describe('opening a row to see who it was', () => {
  it('returns the email of the user of that row only', async () => {
    const emailOf = vi.fn(async () => 'ada@example.com');

    expect(await revealEmail(port({ emailOf }), new URLSearchParams({ user_id: USER }))).toEqual({ ok: true, userId: USER, email: 'ada@example.com' });
    expect(emailOf).toHaveBeenCalledWith(USER);
  });

  it('says so when the account is gone', async () => {
    expect(await revealEmail(port({ emailOf: async () => null }), new URLSearchParams({ user_id: USER }))).toEqual({ ok: true, userId: USER, email: null });
  });

  it('refuses an id that is not a uuid', async () => {
    expect(await revealEmail(port(), new URLSearchParams({ user_id: 'nope' }))).toEqual({ ok: false, error: 'Not a user id.' });
  });
});
