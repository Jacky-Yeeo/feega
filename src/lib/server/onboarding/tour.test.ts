import { describe, expect, it, vi } from 'vitest';
import { saveTour, tourSeen } from './tour';

const reading = (status: string | null) => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { onboarding_status: status } }) }) }) }) }) as never;

describe('tour memory', () => {
  it.each([['completed', true], ['dismissed', true], [null, false]])('reads %s as seen=%s', async (status, seen) => {
    expect(await tourSeen(reading(status), 'u1')).toBe(seen);
  });

  it('writes the status on the profile of that user', async () => {
    const eq = vi.fn(async () => ({ error: null }));
    const update = vi.fn(() => ({ eq }));
    const db = { from: vi.fn(() => ({ update })) } as never;

    await saveTour(db, 'u1', 'completed' as never);

    expect(update).toHaveBeenCalledWith({ onboarding_status: 'completed' });
    expect(eq).toHaveBeenCalledWith('id', 'u1');
  });
});
