import { describe, expect, it, vi } from 'vitest';
import { Audience, Role } from '$lib/onboarding/profile';
import { ProductEvent } from '$lib/server/product-events/track';
import { profilePending, readAnswers, saveAnswers, SaveAnswers, skipProfile } from './profile';

type Reply = { data?: unknown; error?: { code: string; message: string } | null };

function fakeDb(reply: Reply) {
  const updates: Record<string, unknown>[] = [];
  const eq = vi.fn(async () => ({ error: reply.error ?? null }));
  const db = {
    from: vi.fn(() => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: reply.data ?? null, error: reply.error ?? null }) }) }),
      update: (values: Record<string, unknown>) => (updates.push(values), { eq })
    }))
  } as never;

  return { db, updates, eq };
}

const MISSING_COLUMN = { code: '42703', message: 'column profiles.onboarding_profile_at does not exist' };

describe('profilePending', () => {
  it('is pending for a new profile that has not answered or skipped', async () => {
    expect(await profilePending(fakeDb({ data: { onboarding_profile_at: null } }).db, 'u1')).toBe(true);
  });

  it('is done once answered or skipped', async () => {
    expect(await profilePending(fakeDb({ data: { onboarding_profile_at: '2026-12-08T10:00:00Z' } }).db, 'u1')).toBe(false);
  });

  it('is done while the column does not exist yet', async () => {
    expect(await profilePending(fakeDb({ error: MISSING_COLUMN }).db, 'u1')).toBe(false);
    expect(await profilePending(fakeDb({ data: { name: 'Ada' } }).db, 'u1')).toBe(false);
  });
});

describe('saveAnswers', () => {
  const ctx = { userId: 'u1', orgId: 'o1' };
  const sink = () => vi.fn(async () => {});

  it('writes role, audience and the stamp on the profile of that user', async () => {
    const { db, updates, eq } = fakeDb({});
    const events = sink();

    const outcome = await saveAnswers(db, ctx, { role: 'other', audience: 'clients', other: 'Copywriter' }, events);

    expect(outcome).toBe(SaveAnswers.Saved);
    expect(updates[0]).toMatchObject({ work_role: 'other', audience: 'clients', role_other: 'Copywriter' });
    expect(updates[0].onboarding_profile_at).toEqual(expect.any(String));
    expect(eq).toHaveBeenCalledWith('id', 'u1');
  });

  it('records the answers as a product event with no free text', async () => {
    const events = sink();

    await saveAnswers(fakeDb({}).db, ctx, { role: 'other', audience: 'me', other: 'Copywriter' }, events);

    expect(events).toHaveBeenCalledWith(ProductEvent.ProfileAnswered, { userId: 'u1', orgId: 'o1' }, { role: Role.Other, audience: Audience.Me });
  });

  it('refuses an unknown answer and writes nothing', async () => {
    const { db, updates } = fakeDb({});
    const events = sink();

    expect(await saveAnswers(db, ctx, { role: 'x', audience: 'me' }, events)).toBe(SaveAnswers.Invalid);
    expect(updates).toEqual([]);
    expect(events).not.toHaveBeenCalled();
  });

  it('degrades without throwing while the columns do not exist', async () => {
    const events = sink();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    expect(await saveAnswers(fakeDb({ error: MISSING_COLUMN }).db, ctx, { role: 'developer', audience: 'me' }, events)).toBe(SaveAnswers.Unavailable);
    expect(events).toHaveBeenCalledOnce();
    warn.mockRestore();
  });
});

describe('skipProfile', () => {
  it('stamps the profile without answers and records the skip', async () => {
    const { db, updates } = fakeDb({});
    const events = vi.fn(async () => {});

    await skipProfile(db, { userId: 'u1', orgId: 'o1' }, events);

    expect(Object.keys(updates[0])).toEqual(['onboarding_profile_at']);
    expect(events).toHaveBeenCalledWith(ProductEvent.ProfileSkipped, { userId: 'u1', orgId: 'o1' }, {});
  });

  it('does not throw while the column does not exist', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    await expect(skipProfile(fakeDb({ error: MISSING_COLUMN }).db, { userId: 'u1', orgId: 'o1' }, vi.fn(async () => {}))).resolves.toBeUndefined();
    warn.mockRestore();
  });
});

describe('readAnswers', () => {
  it('reads what was saved', async () => {
    expect(await readAnswers(fakeDb({ data: { work_role: 'founder', audience: 'startup' } }).db, 'u1')).toEqual({ role: Role.Founder, audience: Audience.Startup, roleOther: null });
  });

  it('is null before any answer and while the columns do not exist', async () => {
    expect(await readAnswers(fakeDb({ data: { work_role: null, audience: null } }).db, 'u1')).toBeNull();
    expect(await readAnswers(fakeDb({ error: MISSING_COLUMN }).db, 'u1')).toBeNull();
  });
});
