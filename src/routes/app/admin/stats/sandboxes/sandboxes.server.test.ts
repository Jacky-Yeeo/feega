import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isHttpError } from '@sveltejs/kit';

const adminEmails = vi.hoisted(() => ({ value: 'boss@feega.app' as string | undefined }));
const port = vi.hoisted(() => ({ flags: vi.fn(), recent: vi.fn(), resolve: vi.fn(), emailOf: vi.fn(), sessionsSince: vi.fn(), reconcilesSince: vi.fn(), snapshots: vi.fn() }));

vi.mock('$env/dynamic/private', () => ({
  env: {
    get ADMIN_EMAILS() {
      return adminEmails.value;
    }
  }
}));
vi.mock('$lib/server/admin/sandbox-abuse-live', () => ({ liveAbuse: () => port }));

const { load, actions } = await import('./+page.server');
const { NotReady } = await import('$lib/server/cloud-sandbox/ledger-db');

const FLAG = '99999999-9999-4999-8999-999999999999';
const USER = 'a1b2c3d4-e5f6-4718-8a9b-0c1d2e3f4a5b';
const BOSS = { id: 'boss-id', email: 'boss@feega.app' };

const formEvent = (user: { id?: string; email: string } | null, entries: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(entries)) {
    data.set(name, value);
  }

  return { locals: { safeGetSession: async () => ({ session: user ? {} : null, user }) }, request: { formData: async () => data } };
};

beforeEach(() => {
  adminEmails.value = 'boss@feega.app';
  port.flags.mockReset().mockResolvedValue([{ id: FLAG, subject: 'user', subjectId: USER, reason: 'user opens 21 > 20', createdAtMs: 1 }]);
  port.recent.mockReset().mockResolvedValue([]);
  port.resolve.mockReset().mockResolvedValue(undefined);
  port.emailOf.mockReset().mockResolvedValue('ada@example.com');
  port.sessionsSince.mockReset().mockResolvedValue([]);
  port.reconcilesSince.mockReset().mockResolvedValue([]);
  port.snapshots.mockReset().mockResolvedValue([]);
});

describe('sandboxes page load', () => {
  it('lists the flags and the last sandboxes', async () => {
    const data = await (load as any)({ parent: async () => ({}) });

    expect(data.view.flags).toEqual([{ id: FLAG, subject: 'user', who: 'a1b2c3d4', reason: 'user opens 21 > 20', atMs: 1 }]);
    expect(port.recent).toHaveBeenCalledWith(50);
  });

  it('says it is not ready while the sandbox tables are not in the database', async () => {
    port.recent.mockRejectedValue(new NotReady());

    expect(((await (load as any)({ parent: async () => ({}) })) as { view: unknown }).view).toBeNull();
  });
});

describe('sandboxes page actions', () => {
  it('unpauses a flag as the signed-in admin', async () => {
    const result = await (actions as any).unpause(formEvent(BOSS, { flag_id: FLAG }));

    expect(result).toEqual({ ok: true });
    expect(port.resolve).toHaveBeenCalledWith(FLAG, 'boss-id', expect.any(Number));
  });

  it('refuses a bad flag id with a 400', async () => {
    const result = await (actions as any).unpause(formEvent(BOSS, { flag_id: 'x' }));

    expect(result.status).toBe(400);
    expect(port.resolve).not.toHaveBeenCalled();
  });

  it('shows the email only when an admin opens the row', async () => {
    const result = await (actions as any).reveal(formEvent(BOSS, { user_id: USER }));

    expect(result).toEqual({ ok: true, userId: USER, email: 'ada@example.com' });
  });

  it('answers 404 to a signed-in user who is not an admin, and touches nothing', async () => {
    const stranger = { id: 'x', email: 'someone@else.com' };

    for (const run of [() => (actions as any).unpause(formEvent(stranger, { flag_id: FLAG })), () => (actions as any).reveal(formEvent(stranger, { user_id: USER }))]) {
      expect(isHttpError(await run().catch((e: unknown) => e), 404)).toBe(true);
    }
    expect(port.resolve).not.toHaveBeenCalled();
    expect(port.emailOf).not.toHaveBeenCalled();
  });
});
