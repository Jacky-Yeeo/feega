import { describe, expect, it } from 'vitest';
import { LEFTOVER_GRACE_MS, Leftover, TEST_APPS, leftoverOf, staleSnapshot } from './leftovers';
import { SNAPSHOT_GRACE_MS } from './limits';

const NOW = Date.UTC(2026, 11, 7, 12, 0, 0);
const OLD = NOW - LEFTOVER_GRACE_MS - 1;

describe('what is a leftover', () => {
  it('lists the test tags in one place', () => {
    expect([...TEST_APPS]).toEqual(['feega-parity', 'feega-sweep', 'feega-devtry', 'feega-devtry2', 'feega-e2e']);
  });

  it('is a test sandbox, or one that is not a Feega sandbox, once old enough', () => {
    expect(leftoverOf({ name: 'a', tags: { app: 'feega-e2e' }, createdAtMs: OLD }, { nowMs: NOW })).toBe(Leftover.Test);
    expect(leftoverOf({ name: 'a', tags: {}, createdAtMs: OLD }, { nowMs: NOW })).toBe(Leftover.Foreign);
    expect(leftoverOf({ name: 'a', tags: { app: 'feega-sandbox' }, createdAtMs: OLD }, { nowMs: NOW })).toBeNull();
    expect(leftoverOf({ name: 'a', tags: {}, createdAtMs: NOW }, { nowMs: NOW })).toBeNull();
  });

  it('is a snapshot that is not the base and is past its grace', () => {
    const snap = (id: string, createdAtMs: number) => ({ id, sizeBytes: 1, createdAtMs, expiresAtMs: null });

    expect(staleSnapshot(snap('s', NOW - SNAPSHOT_GRACE_MS), { nowMs: NOW, baseId: 'b' })).toBe(true);
    expect(staleSnapshot(snap('b', 0), { nowMs: NOW, baseId: 'b' })).toBe(false);
    expect(staleSnapshot(snap('s', NOW), { nowMs: NOW, baseId: 'b' })).toBe(false);
  });
});
